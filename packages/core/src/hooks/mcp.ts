/**
 * MCP Hooks - MCP Integration and Swarm Coordination
 *
 * Handles MCP server initialization, agent spawning, task orchestration,
 * and swarm coordination with comprehensive tool integration.
 */

import type {
  HookContext,
  HookResult,
  McpPayload,
  McpHookConfig,
  SideEffect
} from './types.js';

export interface McpServerConfig {
  name: string;
  command: string;
  args: string[];
  env?: Record<string, string>;
  timeout?: number;
}

export interface AgentConfig {
  id: string;
  type: string;
  name: string;
  capabilities: string[];
  memory?: string;
  tools?: string[];
}

export interface TaskOrchestration {
  taskId: string;
  description: string;
  agents: string[];
  dependencies: string[];
  priority: 'low' | 'medium' | 'high' | 'critical';
  status: 'pending' | 'running' | 'completed' | 'failed';
  progress: number;
}

interface McpMetadata {
  type: string;
  timestamp: number;
  swarmId?: string;
  server?: string;
  agentId?: string;
  taskId?: string;
  [key: string]: unknown;
}

export interface SwarmState {
  swarmId: string;
  topology: 'hierarchical' | 'mesh' | 'adaptive' | 'ring' | 'star';
  maxAgents: number;
  agents: AgentConfig[];
  tasks: TaskOrchestration[];
  status: 'initializing' | 'active' | 'scaling' | 'shutting_down';
  createdAt: number;
}

export class McpHookManager {
  private config: McpHookConfig;
  private servers: Map<string, McpServerConfig> = new Map();
  private swarms: Map<string, SwarmState> = new Map();
  private agentRegistry: Map<string, AgentConfig> = new Map();
  private taskRegistry: Map<string, TaskOrchestration> = new Map();

  constructor(config: McpHookConfig) {
    this.config = {
      autoInitialize: true,
      defaultServers: [],
      toolTimeout: 30000,
      retryAttempts: 3,
      ...config
    };
  }

  /**
   * Execute MCP hook
   */
  async execute(payload: McpPayload, context: HookContext): Promise<HookResult> {
    if (!this.config.enabled) {
      return { continue: true, reason: 'MCP hooks disabled' };
    }

    const startTime = Date.now();
    const sideEffects: SideEffect[] = [];
    const metadata: McpMetadata = {
      type: payload.type,
      timestamp: startTime
    };

    try {
      switch (payload.type) {
        case 'mcp-initialized':
          return await this.handleMcpInitialized(payload, context, metadata, sideEffects);
        case 'agent-spawned':
          return await this.handleAgentSpawned(payload, context, metadata, sideEffects);
        case 'task-orchestrated':
          return await this.handleTaskOrchestrated(payload, context, metadata, sideEffects);
        default:
          return { continue: false, reason: `Unknown MCP hook type: ${payload.type}` };
      }
    } catch (error) {
      return {
        continue: false,
        reason: `MCP hook failed: ${error instanceof Error ? error.message : String(error)}`,
        metadata: { duration: Date.now() - startTime, error: true }
      };
    }
  }

  /**
   * Handle MCP initialized event
   */
  private async handleMcpInitialized(
    payload: McpPayload,
    context: HookContext,
    metadata: McpMetadata,
    sideEffects: SideEffect[]
  ): Promise<HookResult> {
    const swarmId = payload.swarmId || `swarm-${Date.now()}`;
    const serverName = payload.serverName || 'default';

    // Initialize swarm state
    const swarmState: SwarmState = {
      swarmId,
      topology: 'hierarchical',
      maxAgents: 8,
      agents: [],
      tasks: [],
      status: 'initializing',
      createdAt: Date.now()
    };

    this.swarms.set(swarmId, swarmState);

    // Store swarm configuration
    sideEffects.push({
      type: 'memory',
      action: 'store',
      data: {
        key: `mcp/swarm/${swarmId}/init`,
        value: {
          swarmId,
          server: serverName,
          tools: payload.tools || [],
          status: 'initialized',
          timestamp: Date.now()
        },
        namespace: context.memory.namespace,
        ttl: 86400000
      }
    });

    metadata.swarmId = swarmId;
    metadata.server = serverName;

    return {
      continue: true,
      reason: 'MCP server initialized',
      metadata: {
        ...metadata,
        toolsAvailable: payload.tools?.length || 0,
        duration: Date.now() - metadata.timestamp
      },
      sideEffects
    };
  }

  /**
   * Handle agent spawned event
   */
  private async handleAgentSpawned(
    payload: McpPayload,
    context: HookContext,
    metadata: McpMetadata,
    sideEffects: SideEffect[]
  ): Promise<HookResult> {
    if (!payload.agentId || !payload.agentType) {
      return { continue: false, reason: 'Agent spawn requires agentId and agentType' };
    }

    const agentConfig: AgentConfig = {
      id: payload.agentId,
      type: payload.agentType,
      name: payload.agentId,
      capabilities: this.getCapabilitiesForType(payload.agentType),
      tools: payload.tools || []
    };

    // Register agent
    this.agentRegistry.set(payload.agentId, agentConfig);

    // Add to swarm if specified
    if (payload.swarmId) {
      const swarm = this.swarms.get(payload.swarmId);
      if (swarm) {
        swarm.agents.push(agentConfig);
        metadata.swarmId = payload.swarmId;
      }
    }

    // Store agent info
    sideEffects.push({
      type: 'memory',
      action: 'store',
      data: {
        key: `mcp/agents/${payload.agentId}`,
        value: {
          ...agentConfig,
          spawnedAt: Date.now(),
          status: 'active'
        },
        namespace: context.memory.namespace,
        ttl: 86400000
      }
    });

    return {
      continue: true,
      reason: 'Agent spawned successfully',
      metadata: {
        ...metadata,
        agentId: payload.agentId,
        agentType: payload.agentType,
        capabilities: agentConfig.capabilities.length,
        duration: Date.now() - metadata.timestamp
      },
      sideEffects
    };
  }

  /**
   * Handle task orchestrated event
   */
  private async handleTaskOrchestrated(
    payload: McpPayload,
    context: HookContext,
    metadata: McpMetadata,
    sideEffects: SideEffect[]
  ): Promise<HookResult> {
    if (!payload.taskId) {
      return { continue: false, reason: 'Task orchestration requires taskId' };
    }

    const task: TaskOrchestration = {
      taskId: payload.taskId,
      description: payload.taskId,
      agents: payload.agentId ? [payload.agentId] : [],
      dependencies: [],
      priority: 'medium',
      status: 'pending',
      progress: 0
    };

    this.taskRegistry.set(payload.taskId, task);

    // Add to swarm if specified
    if (payload.swarmId) {
      const swarm = this.swarms.get(payload.swarmId);
      if (swarm) {
        swarm.tasks.push(task);
        metadata.swarmId = payload.swarmId;
      }
    }

    // Store task info
    sideEffects.push({
      type: 'memory',
      action: 'store',
      data: {
        key: `mcp/tasks/${payload.taskId}`,
        value: {
          ...task,
          orchestratedAt: Date.now()
        },
        namespace: context.memory.namespace,
        ttl: 86400000
      }
    });

    return {
      continue: true,
      reason: 'Task orchestrated successfully',
      metadata: {
        ...metadata,
        taskId: payload.taskId,
        status: task.status,
        agentsAssigned: task.agents.length,
        duration: Date.now() - metadata.timestamp
      },
      sideEffects
    };
  }

  /**
   * Initialize MCP server
   */
  async initializeServer(config: McpServerConfig): Promise<boolean> {
    this.servers.set(config.name, config);

    // In real implementation, would spawn MCP server process
    console.log(`[McpHook] Initialized server: ${config.name}`);

    return true;
  }

  /**
   * Spawn agent
   */
  async spawnAgent(
    type: string,
    swarmId?: string,
    customConfig?: Partial<AgentConfig>
  ): Promise<AgentConfig | null> {
    const agentId = `agent-${type}-${Date.now()}`;

    const agent: AgentConfig = {
      id: agentId,
      type,
      name: customConfig?.name || agentId,
      capabilities: customConfig?.capabilities || this.getCapabilitiesForType(type),
      tools: customConfig?.tools || []
    };

    this.agentRegistry.set(agentId, agent);

    if (swarmId) {
      const swarm = this.swarms.get(swarmId);
      if (swarm && swarm.agents.length < swarm.maxAgents) {
        swarm.agents.push(agent);
      }
    }

    return agent;
  }

  /**
   * Initialize swarm
   */
  async initializeSwarm(
    topology: SwarmState['topology'] = 'hierarchical',
    maxAgents = 8
  ): Promise<SwarmState> {
    const swarmId = `swarm-${Date.now()}`;

    const swarm: SwarmState = {
      swarmId,
      topology,
      maxAgents,
      agents: [],
      tasks: [],
      status: 'initializing',
      createdAt: Date.now()
    };

    this.swarms.set(swarmId, swarm);

    return swarm;
  }

  /**
   * Orchestrate task
   */
  async orchestrateTask(
    description: string,
    options: {
      swarmId?: string;
      agents?: string[];
      priority?: TaskOrchestration['priority'];
      dependencies?: string[];
    } = {}
  ): Promise<TaskOrchestration> {
    const taskId = `task-${Date.now()}`;

    const task: TaskOrchestration = {
      taskId,
      description,
      agents: options.agents || [],
      dependencies: options.dependencies || [],
      priority: options.priority || 'medium',
      status: 'pending',
      progress: 0
    };

    this.taskRegistry.set(taskId, task);

    if (options.swarmId) {
      const swarm = this.swarms.get(options.swarmId);
      if (swarm) {
        swarm.tasks.push(task);
      }
    }

    return task;
  }

  /**
   * Get swarm status
   */
  getSwarmStatus(swarmId: string): SwarmState | undefined {
    return this.swarms.get(swarmId);
  }

  /**
   * Get agent status
   */
  getAgentStatus(agentId: string): AgentConfig | undefined {
    return this.agentRegistry.get(agentId);
  }

  /**
   * Get task status
   */
  getTaskStatus(taskId: string): TaskOrchestration | undefined {
    return this.taskRegistry.get(taskId);
  }

  /**
   * Update task progress
   */
  updateTaskProgress(taskId: string, progress: number, status?: TaskOrchestration['status']): void {
    const task = this.taskRegistry.get(taskId);
    if (task) {
      task.progress = Math.min(100, Math.max(0, progress));
      if (status) {
        task.status = status;
      }
    }
  }

  /**
   * List active swarms
   */
  listActiveSwarms(): SwarmState[] {
    return Array.from(this.swarms.values()).filter(s => s.status !== 'shutting_down');
  }

  /**
   * List active agents
   */
  listActiveAgents(): AgentConfig[] {
    return Array.from(this.agentRegistry.values());
  }

  /**
   * List active tasks
   */
  listActiveTasks(): TaskOrchestration[] {
    return Array.from(this.taskRegistry.values()).filter(
      t => t.status === 'pending' || t.status === 'running'
    );
  }

  /**
   * Get capabilities for agent type
   */
  private getCapabilitiesForType(type: string): string[] {
    const capabilityMap: Record<string, string[]> = {
      'coordinator': ['coordination', 'planning', 'monitoring'],
      'coder': ['coding', 'refactoring', 'debugging'],
      'tester': ['testing', 'validation', 'coverage'],
      'reviewer': ['review', 'security', 'quality'],
      'architect': ['design', 'architecture', 'planning'],
      'researcher': ['research', 'analysis', 'documentation'],
      'backend-dev': ['api', 'database', 'server'],
      'task-orchestrator': ['coordination', 'workflow', 'monitoring'],
      'system-architect': ['design', 'architecture', 'infrastructure'],
      'code-analyzer': ['analysis', 'metrics', 'optimization'],
      'planner': ['planning', 'scheduling', 'organization']
    };

    return capabilityMap[type] || ['general'];
  }

  /**
   * Execute MCP tool call
   */
  async executeTool(
    serverName: string,
    toolName: string,
    params: Record<string, unknown>
  ): Promise<unknown> {
    const server = this.servers.get(serverName);
    if (!server) {
      throw new Error(`MCP server not found: ${serverName}`);
    }

    // In real implementation, would make actual MCP tool call
    console.log(`[McpHook] Executing ${toolName} on ${serverName}`, params);

    return { success: true, tool: toolName };
  }

  /**
   * Shutdown swarm
   */
  async shutdownSwarm(swarmId: string): Promise<boolean> {
    const swarm = this.swarms.get(swarmId);
    if (!swarm) {
      return false;
    }

    swarm.status = 'shutting_down';

    // Cleanup agents
    for (const agent of swarm.agents) {
      this.agentRegistry.delete(agent.id);
    }

    this.swarms.delete(swarmId);

    return true;
  }

  /**
   * Get system overview
   */
  getSystemOverview(): {
    servers: number;
    swarms: number;
    agents: number;
    tasks: {
      pending: number;
      running: number;
      completed: number;
      failed: number;
    };
  } {
    const tasks = Array.from(this.taskRegistry.values());

    return {
      servers: this.servers.size,
      swarms: this.swarms.size,
      agents: this.agentRegistry.size,
      tasks: {
        pending: tasks.filter(t => t.status === 'pending').length,
        running: tasks.filter(t => t.status === 'running').length,
        completed: tasks.filter(t => t.status === 'completed').length,
        failed: tasks.filter(t => t.status === 'failed').length
      }
    };
  }

  /**
   * Update configuration
   */
  updateConfig(config: Partial<McpHookConfig>): void {
    this.config = { ...this.config, ...config };
  }

  /**
   * Get current configuration
   */
  getConfig(): McpHookConfig {
    return { ...this.config };
  }
}
