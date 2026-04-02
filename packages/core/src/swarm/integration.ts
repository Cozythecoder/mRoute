/**
 * SwarmAgentManager - Integration layer connecting QueenCoordinator to SpawnerAgentManager
 *
 * This provides the bridge between the strategic task delegation of QueenCoordinator
 * and the actual agent spawning capabilities of SpawnerAgentManager.
 */

import { EventEmitter } from 'events';
import type { QueenCoordinator, ISwarmCoordinator } from './queen-coordinator.js';
import { createQueenCoordinator } from './queen-coordinator.js';
import type {
  AgentState,
  AgentType,
  TaskDefinition,
  TaskType,
  TaskPriority,
  AgentId,
  TaskId,
  AgentDomain,
  DomainConfig,
  DomainStatus,
  CoordinatorMetrics,
  ConsensusResult,
  AgentStatus,
  AgentCapabilities,
  AgentMetrics,
  Message,
} from './types.js';
import type { SpawnerAgentManager } from '../agent-manager.js';
import type {
  SpawnerAgent,
  SpawnerAgentType,
  SpawnerAgentStatus,
  SpawnAgentRequest,
  SpawnerAgentConfig,
  SpawnerAgentOutput,
} from '../agent-types.js';

// =============================================================================
// Types
// =============================================================================

export interface SwarmAgentManagerConfig {
  maxAgents?: number;
  enableHealthMonitoring?: boolean;
  healthCheckIntervalMs?: number;
}

export interface DelegationPlan {
  planId: string;
  taskId: string;
  analysisId: string;
  primaryAgent: AgentAssignment;
  backupAgents: AgentAssignment[];
  parallelAssignments: ParallelAssignment[];
  strategy: ExecutionStrategy;
  estimatedCompletionMs: number;
  timestamp: Date;
}

export interface AgentAssignment {
  agentId: string;
  domain: AgentDomain;
  taskId: string;
  score: number;
  assignedAt: Date;
}

export interface ParallelAssignment {
  subtaskId: string;
  agentId: string;
  domain: AgentDomain;
  dependencies: string[];
}

export type ExecutionStrategy =
  | 'sequential'
  | 'parallel'
  | 'pipeline'
  | 'fan-out-fan-in'
  | 'hybrid';

export interface TaskResult {
  taskId: string;
  success: boolean;
  output?: unknown;
  error?: string;
  durationMs: number;
  agentId: string;
  domain: AgentDomain;
  metrics: TaskMetrics;
}

export interface TaskMetrics {
  startTime: Date;
  endTime: Date;
  retries: number;
  resourceUsage: {
    memoryMb: number;
    cpuPercent: number;
  };
  stepsCompleted: number;
  qualityScore: number;
}

export interface AgentResult {
  agentId: string;
  success: boolean;
  output?: unknown;
  error?: string;
  durationMs: number;
}

// =============================================================================
// SwarmAgentManager Class
// =============================================================================

export class SwarmAgentManager extends EventEmitter {
  private queen: QueenCoordinator;
  private agentManager: SpawnerAgentManager;
  private config: Required<SwarmAgentManagerConfig>;
  private activeTasks = new Map<string, TaskDefinition>();
  private agentToSwarmMapping = new Map<string, AgentState>();
  private healthCheckInterval?: NodeJS.Timeout;

  constructor(agentManager: SpawnerAgentManager, config?: SwarmAgentManagerConfig) {
    super();
    this.agentManager = agentManager;
    this.config = {
      maxAgents: config?.maxAgents ?? 15,
      enableHealthMonitoring: config?.enableHealthMonitoring ?? true,
      healthCheckIntervalMs: config?.healthCheckIntervalMs ?? 30000,
    };

    // Initialize QueenCoordinator with ISwarmCoordinator adapter
    this.queen = createQueenCoordinator(this.createSwarmAdapter(), {
      enableLearning: true,
      healthCheckIntervalMs: this.config.healthCheckIntervalMs,
    });

    // Listen to agent manager events to update swarm state
    this.setupAgentManagerListeners();

    // Start health monitoring if enabled
    if (this.config.enableHealthMonitoring) {
      this.startHealthMonitoring();
    }
  }

  // ===========================================================================
  // Swarm Adapter Factory
  // ===========================================================================

  private createSwarmAdapter(): ISwarmCoordinator {
    return {
      getAgentsByDomain: (domain: AgentDomain) => this.getAgentsByDomain(domain),
      getAllAgents: () => this.getAllAgentStates(),
      getAvailableAgents: () => this.getAvailableAgentStates(),
      getMetrics: () => this.getMetrics(),
      getDomainConfigs: () => this.getDomainConfigs(),
      getStatus: () => this.getStatus(),
      assignTaskToDomain: (taskId: string, domain: AgentDomain) =>
        this.assignTaskToDomain(taskId, domain),
      proposeConsensus: (value: unknown) => this.proposeConsensus(value),
      broadcastMessage: (payload: unknown, priority?: Message['priority']) =>
        this.broadcastMessage(payload, priority),
    };
  }

  // ===========================================================================
  // ISwarmCoordinator Implementation
  // ===========================================================================

  private getAgentsByDomain(domain: AgentDomain): AgentState[] {
    const agents: AgentState[] = [];
    for (const [agentId, swarmAgent] of this.agentToSwarmMapping) {
      if (this.getAgentDomain(swarmAgent) === domain) {
        agents.push(swarmAgent);
      }
    }
    return agents;
  }

  private getAllAgentStates(): AgentState[] {
    return Array.from(this.agentToSwarmMapping.values());
  }

  private getAvailableAgentStates(): AgentState[] {
    return Array.from(this.agentToSwarmMapping.values()).filter(
      (agent) => agent.status === 'idle'
    );
  }

  private getMetrics(): CoordinatorMetrics {
    const agents = this.getAllAgentStates();
    const activeAgents = agents.filter((a) => a.status === 'idle' || a.status === 'busy').length;
    const totalTasks = this.activeTasks.size;

    return {
      uptime: process.uptime(),
      activeAgents,
      totalTasks,
      completedTasks: this.getCompletedTaskCount(),
      failedTasks: this.getFailedTaskCount(),
      avgTaskDurationMs: this.calculateAvgTaskDuration(),
      messagesPerSecond: 0, // Not tracked in this implementation
      consensusSuccessRate: 1.0, // Simplified - always succeeds
      coordinationLatencyMs: 0, // Not tracked in this implementation
      memoryUsageBytes: process.memoryUsage().heapUsed,
    };
  }

  private getDomainConfigs(): Map<AgentDomain, DomainConfig> {
    const configs = new Map<AgentDomain, DomainConfig>();
    const domains: AgentDomain[] = ['queen', 'security', 'core', 'integration', 'support'];

    for (const domain of domains) {
      configs.set(domain, {
        name: domain,
        agentTypes: this.getAgentTypesForDomain(domain),
        minAgents: 0,
        maxAgents: Math.floor(this.config.maxAgents / domains.length),
        capabilities: this.getCapabilitiesForDomain(domain),
        priority: this.getPriorityForDomain(domain),
      });
    }

    return configs;
  }

  private getStatus(): {
    domains: DomainStatus[];
    metrics: CoordinatorMetrics;
  } {
    const domainConfigs = this.getDomainConfigs();
    const domains: DomainStatus[] = [];

    for (const [domain, config] of domainConfigs) {
      const domainAgents = this.getAgentsByDomain(domain);
      domains.push({
        name: domain,
        agentCount: domainAgents.length,
        availableAgents: domainAgents.filter((a) => a.status === 'idle').length,
        busyAgents: domainAgents.filter((a) => a.status === 'busy').length,
        tasksQueued: 0, // Not tracked in this implementation
      });
    }

    return {
      domains,
      metrics: this.getMetrics(),
    };
  }

  private async assignTaskToDomain(
    taskId: string,
    domain: AgentDomain
  ): Promise<string | undefined> {
    const task = this.activeTasks.get(taskId);
    if (!task) return undefined;

    // Find an available agent in the domain or spawn one
    const domainAgents = this.getAgentsByDomain(domain);
    const availableAgent = domainAgents.find((a) => a.status === 'idle');

    if (availableAgent) {
      availableAgent.status = 'busy' as AgentStatus;
      availableAgent.currentTask = task.id;
      task.assignedTo = availableAgent.id;
      this.emit('task.assigned', { taskId, agentId: availableAgent.id.id });
      return availableAgent.id.id;
    }

    // Spawn a new agent if under maxAgents limit
    if (this.agentToSwarmMapping.size < this.config.maxAgents) {
      const agentId = await this.spawnAgentForDomain(domain, task);
      return agentId;
    }

    return undefined;
  }

  private async proposeConsensus(value: unknown): Promise<ConsensusResult> {
    // Simplified consensus - always approves
    return {
      proposalId: `proposal_${Date.now()}`,
      approved: true,
      approvalRate: 1.0,
      participationRate: 1.0,
      finalValue: value,
      rounds: 1,
      durationMs: 0,
    };
  }

  private async broadcastMessage(
    payload: unknown,
    priority: Message['priority'] = 'normal'
  ): Promise<void> {
    const message = {
      id: `msg_${Date.now()}`,
      type: 'broadcast' as const,
      from: 'queen',
      to: 'broadcast' as const,
      payload,
      timestamp: new Date(),
      priority,
      requiresAck: false,
      ttlMs: 60000,
    };

    this.emit('message.broadcast', message);
  }

  // ===========================================================================
  // Core Task Execution
  // ===========================================================================

  async executeTask(task: TaskDefinition): Promise<TaskResult> {
    const startTime = Date.now();

    // Store task as active
    this.activeTasks.set(task.id.id, task);

    // 1. Analyze task with QueenCoordinator
    const analysis = await this.queen.analyzeTask(task);

    // 2. Delegate to agents
    const plan = await this.queen.delegateToAgents(task, analysis);

    // Convert QueenCoordinator's DelegationPlan to local format
    const localPlan: DelegationPlan = {
      planId: plan.planId,
      taskId: plan.taskId,
      analysisId: plan.analysisId,
      primaryAgent: plan.primaryAgent,
      backupAgents: plan.backupAgents,
      parallelAssignments: plan.parallelAssignments,
      strategy: plan.strategy,
      estimatedCompletionMs: plan.estimatedCompletionMs,
      timestamp: plan.timestamp,
    };

    // 3. Execute the plan by spawning actual agents via AgentManager
    const results = await this.executeDelegationPlan(localPlan, task);

    // 4. Compile results
    const result: TaskResult = this.compileResults(task.id.id, results, startTime);

    // 5. Record outcome
    await this.queen.recordOutcome(task, result);

    // Remove from active tasks
    this.activeTasks.delete(task.id.id);

    this.emit('task.completed', { taskId: task.id.id, result });

    return result;
  }

  private async executeDelegationPlan(
    plan: DelegationPlan,
    task: TaskDefinition
  ): Promise<AgentResult[]> {
    // Spawn primary agent
    const primaryAgentId = await this.spawnAgentForAssignment(plan.primaryAgent, task);

    // Spawn backup agents if needed
    const backupAgentIds: string[] = [];
    for (const backup of plan.backupAgents) {
      const backupId = await this.spawnAgentForAssignment(backup, task);
      backupAgentIds.push(backupId);
    }

    // Execute based on strategy
    switch (plan.strategy) {
      case 'sequential':
        return this.executeSequential([primaryAgentId, ...backupAgentIds], task);
      case 'parallel':
        return this.executeParallel([primaryAgentId, ...backupAgentIds], task);
      case 'pipeline':
        return this.executePipeline([primaryAgentId, ...backupAgentIds], task);
      case 'fan-out-fan-in':
        return this.executeFanOutFanIn([primaryAgentId, ...backupAgentIds], task);
      case 'hybrid':
      default:
        return this.executeHybrid([primaryAgentId, ...backupAgentIds], task);
    }
  }

  private async spawnAgentForAssignment(
    assignment: AgentAssignment,
    task: TaskDefinition
  ): Promise<string> {
    const agentType = this.mapDomainToAgentType(assignment.domain);
    const prompt = this.buildPromptFromTask(task);

    const request: SpawnAgentRequest = {
      name: `Agent-${assignment.domain}-${Date.now()}`,
      type: agentType,
      mode: 'async',
      prompt,
      parentId: undefined,
      worktree: undefined,
      remote: undefined,
      tokenBudget: undefined,
      env: undefined,
      cwd: undefined,
      provider: undefined,
      model: undefined,
      timeoutMs: task.timeoutMs,
    };

    const agent = await this.agentManager.spawn(request);

    // Create swarm AgentState mapping
    const agentId: AgentId = {
      id: agent.config.id,
      swarmId: 'swarm',
      type: this.mapSpawnerTypeToAgentType(agentType),
      instance: 1,
    };

    const swarmAgent: AgentState = {
      id: agentId,
      name: agent.config.name,
      type: this.mapSpawnerTypeToAgentType(agentType),
      status: 'initializing',
      capabilities: this.getDefaultCapabilities(agentType),
      metrics: this.createInitialMetrics(),
      workload: 0,
      health: 1.0,
      lastHeartbeat: new Date(),
      connections: [],
    };

    this.agentToSwarmMapping.set(agent.config.id, swarmAgent);

    return agent.config.id;
  }

  private async spawnAgentForDomain(domain: AgentDomain, task: TaskDefinition): Promise<string> {
    const agentType = this.mapDomainToAgentType(domain);
    const prompt = this.buildPromptFromTask(task);

    const request: SpawnAgentRequest = {
      name: `Agent-${domain}-${Date.now()}`,
      type: agentType,
      mode: 'async',
      prompt,
      parentId: undefined,
      worktree: undefined,
      remote: undefined,
      tokenBudget: undefined,
      env: undefined,
      cwd: undefined,
      provider: undefined,
      model: undefined,
      timeoutMs: task.timeoutMs,
    };

    const agent = await this.agentManager.spawn(request);

    // Create swarm AgentState mapping
    const agentId: AgentId = {
      id: agent.config.id,
      swarmId: 'swarm',
      type: this.mapSpawnerTypeToAgentType(agentType),
      instance: 1,
    };

    const swarmAgent: AgentState = {
      id: agentId,
      name: agent.config.name,
      type: this.mapSpawnerTypeToAgentType(agentType),
      status: 'idle',
      capabilities: this.getDefaultCapabilities(agentType),
      metrics: this.createInitialMetrics(),
      workload: 0,
      health: 1.0,
      lastHeartbeat: new Date(),
      connections: [],
    };

    this.agentToSwarmMapping.set(agent.config.id, swarmAgent);
    task.assignedTo = agentId;

    return agent.config.id;
  }

  // ===========================================================================
  // Execution Strategies
  // ===========================================================================

  private async executeSequential(agentIds: string[], task: TaskDefinition): Promise<AgentResult[]> {
    const results: AgentResult[] = [];

    for (const agentId of agentIds) {
      const startTime = Date.now();
      const result = await this.executeAgent(agentId, task);
      results.push({
        agentId,
        success: result.success,
        output: result.output,
        error: result.error,
        durationMs: Date.now() - startTime,
      });

      if (!result.success) {
        break; // Stop on first failure in sequential mode
      }
    }

    return results;
  }

  private async executeParallel(agentIds: string[], task: TaskDefinition): Promise<AgentResult[]> {
    const startTimes = new Map<string, number>();

    const promises = agentIds.map(async (agentId) => {
      startTimes.set(agentId, Date.now());
      const result = await this.executeAgent(agentId, task);
      return {
        agentId,
        success: result.success,
        output: result.output,
        error: result.error,
        durationMs: Date.now() - (startTimes.get(agentId) ?? 0),
      };
    });

    return Promise.all(promises);
  }

  private async executePipeline(agentIds: string[], task: TaskDefinition): Promise<AgentResult[]> {
    const results: AgentResult[] = [];
    let previousOutput: unknown = task.input;

    for (const agentId of agentIds) {
      const startTime = Date.now();

      // Update task input with previous output
      const pipelineTask: TaskDefinition = {
        ...task,
        input: previousOutput,
      };

      const result = await this.executeAgent(agentId, pipelineTask);
      results.push({
        agentId,
        success: result.success,
        output: result.output,
        error: result.error,
        durationMs: Date.now() - startTime,
      });

      if (!result.success) {
        break;
      }

      previousOutput = result.output;
    }

    return results;
  }

  private async executeFanOutFanIn(
    agentIds: string[],
    task: TaskDefinition
  ): Promise<AgentResult[]> {
    // Fan out - execute all agents in parallel
    const fanOutResults = await this.executeParallel(agentIds, task);

    // Fan in - aggregate results (simplified)
    return fanOutResults;
  }

  private async executeHybrid(agentIds: string[], task: TaskDefinition): Promise<AgentResult[]> {
    // Hybrid strategy: Run primary agent first, then backups in parallel if needed
    const [primaryId, ...backupIds] = agentIds;

    if (!primaryId) {
      return [];
    }

    // Execute primary
    const primaryStart = Date.now();
    const primaryResult = await this.executeAgent(primaryId, task);

    const results: AgentResult[] = [
      {
        agentId: primaryId,
        success: primaryResult.success,
        output: primaryResult.output,
        error: primaryResult.error,
        durationMs: Date.now() - primaryStart,
      },
    ];

    // If primary failed, execute backups
    if (!primaryResult.success && backupIds.length > 0) {
      const backupResults = await this.executeParallel(backupIds, task);
      results.push(...backupResults);
    }

    return results;
  }

  private async executeAgent(
    agentId: string,
    task: TaskDefinition
  ): Promise<{ success: boolean; output?: unknown; error?: string }> {
    const swarmAgent = this.agentToSwarmMapping.get(agentId);
    if (!swarmAgent) {
      return { success: false, error: 'Agent not found in swarm mapping' };
    }

    // Update agent status
    swarmAgent.status = 'busy';
    swarmAgent.currentTask = task.id;

    // Wait for agent completion
    return new Promise((resolve) => {
      const checkInterval = setInterval(() => {
        const agent = this.agentManager.getAgent(agentId);
        if (!agent) {
          clearInterval(checkInterval);
          swarmAgent.status = 'error';
          resolve({ success: false, error: 'Agent not found' });
          return;
        }

        // Update swarm state from agent manager state
        this.syncAgentState(agentId, agent);

        if (agent.status === 'completed') {
          clearInterval(checkInterval);
          swarmAgent.status = 'idle';
          swarmAgent.currentTask = undefined;

          // Extract output from agent output
          const output = this.extractAgentOutput(agent);
          resolve({ success: true, output });
        } else if (agent.status === 'failed' || agent.status === 'killed') {
          clearInterval(checkInterval);
          swarmAgent.status = 'error';
          swarmAgent.currentTask = undefined;
          resolve({
            success: false,
            error: agent.error?.message || 'Agent failed',
          });
        }
      }, 100);
    });
  }

  // ===========================================================================
  // Result Compilation
  // ===========================================================================

  private compileResults(
    taskId: string,
    results: AgentResult[],
    startTime: number
  ): TaskResult {
    const successfulResults = results.filter((r) => r.success);
    const hasSuccess = successfulResults.length > 0;
    const primaryResult = results[0];

    // Aggregate outputs
    let output: unknown;
    if (results.length === 1) {
      output = primaryResult?.output;
    } else {
      output = results.map((r) => r.output);
    }

    // Calculate metrics
    const endTime = Date.now();
    const durationMs = endTime - startTime;
    const qualityScore = hasSuccess ? this.calculateQualityScore(results) : 0;

    return {
      taskId,
      success: hasSuccess,
      output,
      error: hasSuccess ? undefined : this.compileErrors(results),
      durationMs,
      agentId: primaryResult?.agentId || 'unknown',
      domain: 'core', // Simplified - could be derived from agent mapping
      metrics: {
        startTime: new Date(startTime),
        endTime: new Date(endTime),
        retries: 0,
        resourceUsage: {
          memoryMb: 0,
          cpuPercent: 0,
        },
        stepsCompleted: successfulResults.length,
        qualityScore,
      },
    };
  }

  private calculateQualityScore(results: AgentResult[]): number {
    if (results.length === 0) return 0;

    const successRate = results.filter((r) => r.success).length / results.length;
    const avgDuration = results.reduce((sum, r) => sum + r.durationMs, 0) / results.length;

    // Score based on success rate and efficiency
    const durationScore = Math.max(0, 1 - avgDuration / 60000); // Normalize to 1 min

    return Math.min(1, (successRate * 0.7 + durationScore * 0.3));
  }

  private compileErrors(results: AgentResult[]): string {
    const errors = results
      .filter((r) => !r.success && r.error)
      .map((r) => `[${r.agentId}]: ${r.error}`);
    return errors.join('; ');
  }

  // ===========================================================================
  // Agent Manager Event Listeners
  // ===========================================================================

  private setupAgentManagerListeners(): void {
    this.agentManager.on('agent:spawned', ({ agentId, config }) => {
      this.emit('agent.joined', { agentId, type: config.type });
    });

    this.agentManager.on('agent:completed', ({ agentId }) => {
      const swarmAgent = this.agentToSwarmMapping.get(agentId);
      if (swarmAgent) {
        swarmAgent.status = 'idle';
        swarmAgent.currentTask = undefined;
        swarmAgent.metrics.tasksCompleted++;
        swarmAgent.metrics.lastActivity = new Date();
      }
      this.emit('task.completed', { agentId });
    });

    this.agentManager.on('agent:failed', ({ agentId, error }) => {
      const swarmAgent = this.agentToSwarmMapping.get(agentId);
      if (swarmAgent) {
        swarmAgent.status = 'error';
        swarmAgent.health = Math.max(0, swarmAgent.health - 0.1);
        swarmAgent.metrics.tasksFailed++;
      }
      this.emit('agent.status_changed', { agentId, status: 'error', error });
    });

    this.agentManager.on('agent:killed', ({ agentId, reason }) => {
      this.agentToSwarmMapping.delete(agentId);
      this.emit('agent.left', { agentId, reason });
    });

    this.agentManager.on('agent:output', ({ agentId, output }) => {
      this.emit('agent.output', { agentId, output });
    });
  }

  // ===========================================================================
  // Health Monitoring
  // ===========================================================================

  private startHealthMonitoring(): void {
    this.healthCheckInterval = setInterval(async () => {
      await this.performHealthCheck();
    }, this.config.healthCheckIntervalMs);
  }

  private async performHealthCheck(): Promise<void> {
    const now = new Date();

    for (const [agentId, swarmAgent] of this.agentToSwarmMapping) {
      const agent = this.agentManager.getAgent(agentId);

      if (!agent) {
        // Agent was removed but still in swarm mapping
        swarmAgent.status = 'offline';
        swarmAgent.health = 0;
        continue;
      }

      // Sync state from agent manager
      this.syncAgentState(agentId, agent);

      // Update health based on status
      switch (agent.status) {
        case 'running':
          swarmAgent.health = Math.min(1, swarmAgent.health + 0.05);
          break;
        case 'completed':
          swarmAgent.health = 1.0;
          break;
        case 'failed':
        case 'killed':
          swarmAgent.health = Math.max(0, swarmAgent.health - 0.2);
          break;
      }

      // Update heartbeat
      swarmAgent.lastHeartbeat = now;
    }

    // Run QueenCoordinator health monitoring
    await this.queen.monitorSwarmHealth();
  }

  private syncAgentState(agentId: string, agent: SpawnerAgent): void {
    const swarmAgent = this.agentToSwarmMapping.get(agentId);
    if (!swarmAgent) return;

    // Map status
    swarmAgent.status = this.mapAgentStatus(agent.status);

    // Update workload
    swarmAgent.workload = agent.status === 'running' ? 1.0 : 0.0;

    // Update metrics from token usage
    if (agent.tokenUsage) {
      swarmAgent.metrics.memoryUsage = agent.tokenUsage.totalTokens / 1000;
    }
  }

  private mapAgentStatus(status: SpawnerAgentStatus): AgentStatus {
    const statusMap: Record<SpawnerAgentStatus, AgentStatus> = {
      pending: 'initializing',
      running: 'busy',
      paused: 'paused',
      completed: 'idle',
      failed: 'error',
      killed: 'offline',
    };
    return statusMap[status] ?? 'offline';
  }

  // ===========================================================================
  // Helper Methods
  // ===========================================================================

  private mapDomainToAgentType(domain: AgentDomain): SpawnerAgentType {
    const mapping: Record<AgentDomain, SpawnerAgentType> = {
      core: 'architect',
      support: 'tester',
      queen: 'architect',
      integration: 'coder',
      security: 'reviewer',
    };
    return mapping[domain] || 'custom';
  }

  private mapSpawnerTypeToAgentType(type: SpawnerAgentType): AgentType {
    const mapping: Record<SpawnerAgentType, AgentType> = {
      coder: 'coder',
      reviewer: 'reviewer',
      architect: 'architect',
      tester: 'tester',
      debugger: 'specialist',
      custom: 'worker',
    };
    return mapping[type] ?? 'worker';
  }

  private getAgentDomain(agent: AgentState): AgentDomain {
    const domainMap: Record<AgentType, AgentDomain> = {
      coordinator: 'queen',
      researcher: 'core',
      coder: 'integration',
      analyst: 'core',
      architect: 'core',
      tester: 'support',
      reviewer: 'security',
      optimizer: 'support',
      documenter: 'support',
      monitor: 'support',
      specialist: 'security',
      queen: 'queen',
      worker: 'core',
    };
    return domainMap[agent.type] || 'core';
  }

  private getDefaultCapabilities(type: SpawnerAgentType): AgentCapabilities {
    const baseCapabilities: AgentCapabilities = {
      codeGeneration: type === 'coder' || type === 'architect',
      codeReview: type === 'reviewer',
      testing: type === 'tester',
      documentation: type === 'architect',
      research: type === 'architect' || type === 'debugger',
      analysis: type === 'reviewer' || type === 'debugger',
      coordination: type === 'architect',
      languages: ['typescript', 'javascript'],
      frameworks: [],
      domains: [],
      tools: [],
      maxConcurrentTasks: 1,
      maxMemoryUsage: 512,
      maxExecutionTime: 300000,
      reliability: 0.9,
      speed: 0.8,
      quality: 0.85,
    };

    return baseCapabilities;
  }

  private createInitialMetrics(): AgentMetrics {
    return {
      tasksCompleted: 0,
      tasksFailed: 0,
      averageExecutionTime: 0,
      successRate: 1.0,
      cpuUsage: 0,
      memoryUsage: 0,
      messagesProcessed: 0,
      lastActivity: new Date(),
      responseTime: 0,
      health: 1.0,
    };
  }

  private getAgentTypesForDomain(domain: AgentDomain): AgentType[] {
    const typeMap: Record<AgentDomain, AgentType[]> = {
      queen: ['coordinator', 'queen'],
      security: ['reviewer', 'specialist'],
      core: ['researcher', 'analyst', 'architect', 'worker'],
      integration: ['coder'],
      support: ['tester', 'optimizer', 'documenter', 'monitor'],
    };
    return typeMap[domain];
  }

  private getCapabilitiesForDomain(domain: AgentDomain): string[] {
    const capabilityMap: Record<AgentDomain, string[]> = {
      queen: ['coordination', 'planning', 'oversight'],
      security: ['security', 'review', 'audit'],
      core: ['research', 'analysis', 'architecture'],
      integration: ['coding', 'implementation', 'integration'],
      support: ['testing', 'documentation', 'monitoring'],
    };
    return capabilityMap[domain];
  }

  private getPriorityForDomain(domain: AgentDomain): number {
    const priorityMap: Record<AgentDomain, number> = {
      queen: 10,
      security: 8,
      core: 7,
      integration: 6,
      support: 5,
    };
    return priorityMap[domain];
  }

  private buildPromptFromTask(task: TaskDefinition): string {
    return `${task.name}\n\n${task.description}\n\nInput: ${JSON.stringify(task.input || {})}`;
  }

  private extractAgentOutput(agent: SpawnerAgent): unknown {
    const resultOutput = agent.output.find((o: SpawnerAgentOutput) => o.type === 'result');
    if (resultOutput) {
      try {
        return JSON.parse(resultOutput.content);
      } catch {
        return resultOutput.content;
      }
    }

    const stdoutOutput = agent.output
      .filter((o: SpawnerAgentOutput) => o.type === 'stdout')
      .map((o: SpawnerAgentOutput) => o.content)
      .join('');

    try {
      return JSON.parse(stdoutOutput);
    } catch {
      return stdoutOutput;
    }
  }

  private getCompletedTaskCount(): number {
    // This would need to be tracked separately
    return 0;
  }

  private getFailedTaskCount(): number {
    // This would need to be tracked separately
    return 0;
  }

  private calculateAvgTaskDuration(): number {
    // This would need to be tracked separately
    return 0;
  }

  // ===========================================================================
  // Lifecycle Methods
  // ===========================================================================

  async initialize(): Promise<void> {
    await this.queen.initialize();
    this.emit('swarm.initialized', { config: this.config });
  }

  async shutdown(): Promise<void> {
    // Stop health monitoring
    if (this.healthCheckInterval) {
      clearInterval(this.healthCheckInterval);
    }

    // Shutdown queen coordinator
    await this.queen.shutdown();

    // Dispose agent manager
    await this.agentManager.dispose();

    this.emit('swarm.stopped', {});
    this.removeAllListeners();
  }

  // ===========================================================================
  // Public Query Methods
  // ===========================================================================

  getAgent(agentId: string): AgentState | undefined {
    return this.agentToSwarmMapping.get(agentId);
  }

  getAllAgents(): AgentState[] {
    return Array.from(this.agentToSwarmMapping.values());
  }

  getActiveTasks(): TaskDefinition[] {
    return Array.from(this.activeTasks.values());
  }

  getQueenCoordinator(): QueenCoordinator {
    return this.queen;
  }
}

// =============================================================================
// Factory Function
// =============================================================================

export function createSwarmAgentManager(
  agentManager: SpawnerAgentManager,
  config?: SwarmAgentManagerConfig
): SwarmAgentManager {
  return new SwarmAgentManager(agentManager, config);
}

export default SwarmAgentManager;
