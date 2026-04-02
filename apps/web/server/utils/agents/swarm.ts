/**
 * Swarm Agent Coordinator - Multi-Agent Coordination System
 *
 * Coordinates multiple agents working together on complex tasks.
 * Uses message passing for inter-agent communication.
 */

import { EventEmitter } from 'node:events';
import { randomUUID } from 'node:crypto';
import type {
  AgentConfig,
  AgentMessage,
  AgentRuntime,
  AgentStatus,
  AgentTask,
  AgentType,
  HealthStatus,
  ResourceUsage,
  TaskResult,
  TaskError,
  AgentRunner,
  SwarmConfig,
  TaskProgress,
  AgentLogEntry,
  AgentOutput,
} from './types';

interface SwarmMember {
  agentId: string;
  role: 'coordinator' | 'worker' | 'specialist';
  runtime?: AgentRuntime;
  status: AgentStatus;
  joinedAt: Date;
  lastSeen: Date;
  tasksCompleted: number;
  currentTask?: string;
}

interface SwarmState {
  swarmId: string;
  coordinatorUrl: string;
  members: Map<string, SwarmMember>;
  tasks: Map<string, AgentTask>;
  results: Map<string, TaskResult>;
  messages: Array<{ from: string; to: string; type: string; content: unknown; timestamp: Date }>;
  createdAt: Date;
  status: 'forming' | 'active' | 'dissolving' | 'dissolved';
}

export class SwarmAgentCoordinator extends EventEmitter implements AgentRunner {
  readonly type: AgentType = 'swarm';

  private swarms = new Map<string, SwarmState>();
  private runnerFactory: (type: AgentType) => AgentRunner;

  /**
   * @param runnerFactory Factory function to create runners for individual agents
   */
  constructor(runnerFactory: (type: AgentType) => AgentRunner) {
    super();
    this.runnerFactory = runnerFactory;
  }

  /**
   * Spawn a swarm agent (creates the coordinator)
   */
  async spawn(config: AgentConfig): Promise<AgentRuntime> {
    const swarmConfig = config.swarm;
    if (!swarmConfig) {
      throw new Error('Swarm configuration is required for swarm agent type');
    }

    const swarmId = swarmConfig.swarmId;

    // Create swarm state
    const swarm: SwarmState = {
      swarmId,
      coordinatorUrl: swarmConfig.coordinatorUrl || `ws://localhost:${swarmConfig.port || 8080}`,
      members: new Map(),
      tasks: new Map(),
      results: new Map(),
      messages: [],
      createdAt: new Date(),
      status: 'forming',
    };

    this.swarms.set(swarmId, swarm);

    // Create runtime for the coordinator
    const runtime: AgentRuntime = {
      config,
      status: 'spawning',
      process: {},
      resources: {
        cpuPercent: 0,
        memoryMB: 0,
        peakMemoryMB: 0,
        diskMB: 0,
        networkIO: { rx: 0, tx: 0 },
        lastUpdate: new Date(),
      },
      health: {
        healthy: true,
        lastCheck: new Date(),
        consecutiveFailures: 0,
      },
      logs: [],
      outputBuffer: [],
      messageHandlers: new Set(),
      progressHandlers: new Set(),
      restartCount: 0,
      spawnedAt: new Date(),
      completedTasks: [],
      pendingTasks: [],
      children: [],
    };

    // Initialize the swarm coordinator
    await this.initializeSwarm(swarm, runtime);

    return runtime;
  }

  /**
   * Add a worker agent to the swarm
   */
  async addWorker(
    swarmId: string,
    role: 'worker' | 'specialist',
    agentType: AgentType = 'local',
    config?: Partial<AgentConfig>
  ): Promise<string> {
    const swarm = this.swarms.get(swarmId);
    if (!swarm) {
      throw new Error(`Swarm ${swarmId} not found`);
    }

    const agentId = randomUUID();

    // Create agent config
    const agentConfig: AgentConfig = {
      id: agentId,
      name: `${swarmId}-${role}-${agentId.slice(0, 4)}`,
      type: agentType,
      role: config?.role || 'worker',
      priority: config?.priority || 'normal',
      cwd: config?.cwd || process.cwd(),
      env: {
        ...process.env,
        SWARM_ID: swarmId,
        SWARM_ROLE: role,
        COORDINATOR_URL: swarm.coordinatorUrl,
        ...(config?.env || {}),
      } as Record<string, string>,
      timeoutMs: config?.timeoutMs || 300000,
      autoRestart: config?.autoRestart ?? true,
      maxRestarts: config?.maxRestarts || 3,
      resources: config?.resources,
      docker: config?.docker,
      swarm: {
        swarmId,
        swarmRole: role,
        coordinatorUrl: swarm.coordinatorUrl,
      },
      createdAt: new Date(),
    };

    // Spawn the agent using appropriate runner
    const runner = this.runnerFactory(agentType);
    const runtime = await runner.spawn(agentConfig);

    // Add to swarm
    const member: SwarmMember = {
      agentId,
      role,
      runtime,
      status: 'spawning',
      joinedAt: new Date(),
      lastSeen: new Date(),
      tasksCompleted: 0,
    };

    swarm.members.set(agentId, member);

    // Set up event forwarding
    this.setupMemberEventForwarding(swarm, member, runner);

    // If we now have enough members, activate the swarm
    if (swarm.members.size >= 2 && swarm.status === 'forming') {
      swarm.status = 'active';
      this.emit('swarm:active', { swarmId, memberCount: swarm.members.size });
    }

    this.emit('swarm:member_joined', { swarmId, agentId, role });

    return agentId;
  }

  /**
   * Send a message to the swarm (broadcasts to all members)
   */
  async sendMessage(runtime: AgentRuntime, message: AgentMessage): Promise<boolean> {
    const swarmId = runtime.config.swarm?.swarmId;
    if (!swarmId) {
      return false;
    }

    const swarm = this.swarms.get(swarmId);
    if (!swarm) {
      return false;
    }

    // Record message
    swarm.messages.push({
      from: 'coordinator',
      to: 'all',
      type: message.type,
      content: message.payload,
      timestamp: new Date(),
    });

    // Broadcast to all members
    const promises: Promise<boolean>[] = [];
    for (const member of swarm.members.values()) {
      if (member.runtime) {
        const runner = this.runnerFactory(member.runtime.config.type);
        promises.push(runner.sendMessage(member.runtime, message));
      }
    }

    const results = await Promise.all(promises);
    return results.every(r => r);
  }

  /**
   * Send a direct message to a specific agent in the swarm
   */
  async sendDirectMessage(swarmId: string, agentId: string, message: AgentMessage): Promise<boolean> {
    const swarm = this.swarms.get(swarmId);
    if (!swarm) {
      return false;
    }

    const member = swarm.members.get(agentId);
    if (!member || !member.runtime) {
      return false;
    }

    // Record message
    swarm.messages.push({
      from: 'coordinator',
      to: agentId,
      type: message.type,
      content: message.payload,
      timestamp: new Date(),
    });

    const runner = this.runnerFactory(member.runtime.config.type);
    return runner.sendMessage(member.runtime, message);
  }

  /**
   * Assign a task to the swarm (will be distributed to an available worker)
   */
  async assignTask(runtime: AgentRuntime, task: AgentTask): Promise<boolean> {
    const swarmId = runtime.config.swarm?.swarmId;
    if (!swarmId) {
      return false;
    }

    const swarm = this.swarms.get(swarmId);
    if (!swarm) {
      return false;
    }

    // Store the task
    swarm.tasks.set(task.id, task);

    // Find an available worker
    const availableWorker = this.findAvailableWorker(swarm);

    if (availableWorker) {
      // Assign directly
      return this.assignTaskToWorker(swarm, availableWorker, task);
    } else {
      // Queue for later
      runtime.pendingTasks.push(task);
      this.emit('swarm:task_queued', { swarmId, taskId: task.id });
      return true;
    }
  }

  /**
   * Assign a specific task to a specific worker
   */
  async assignTaskToWorker(swarm: SwarmState, member: SwarmMember, task: AgentTask): Promise<boolean> {
    if (!member.runtime) {
      return false;
    }

    member.currentTask = task.id;
    member.status = 'executing';

    const runner = this.runnerFactory(member.runtime.config.type);
    const success = await runner.assignTask(member.runtime, task);

    if (success) {
      this.emit('swarm:task_assigned', {
        swarmId: swarm.swarmId,
        taskId: task.id,
        agentId: member.agentId,
      });
    }

    return success;
  }

  /**
   * Kill the swarm (stops all members)
   */
  async kill(runtime: AgentRuntime, force = false): Promise<boolean> {
    const swarmId = runtime.config.swarm?.swarmId;
    if (!swarmId) {
      return false;
    }

    const swarm = this.swarms.get(swarmId);
    if (!swarm) {
      return false;
    }

    swarm.status = 'dissolving';

    // Stop all members
    const killPromises: Promise<boolean>[] = [];
    for (const member of swarm.members.values()) {
      if (member.runtime) {
        const runner = this.runnerFactory(member.runtime.config.type);
        killPromises.push(runner.kill(member.runtime, force));
      }
    }

    await Promise.all(killPromises);

    swarm.status = 'dissolved';
    this.swarms.delete(swarmId);

    runtime.status = 'killed';
    this.emit('swarm:dissolved', { swarmId });

    return true;
  }

  /**
   * Remove a specific member from the swarm
   */
  async removeMember(swarmId: string, agentId: string, force = false): Promise<boolean> {
    const swarm = this.swarms.get(swarmId);
    if (!swarm) {
      return false;
    }

    const member = swarm.members.get(agentId);
    if (!member) {
      return false;
    }

    if (member.runtime) {
      const runner = this.runnerFactory(member.runtime.config.type);
      await runner.kill(member.runtime, force);
    }

    swarm.members.delete(agentId);
    this.emit('swarm:member_left', { swarmId, agentId });

    return true;
  }

  /**
   * Get resource usage for the entire swarm
   */
  async getResourceUsage(runtime: AgentRuntime): Promise<ResourceUsage> {
    const swarmId = runtime.config.swarm?.swarmId;
    if (!swarmId) {
      return runtime.resources;
    }

    const swarm = this.swarms.get(swarmId);
    if (!swarm) {
      return runtime.resources;
    }

    // Aggregate resource usage from all members
    const totalUsage: ResourceUsage = {
      cpuPercent: 0,
      memoryMB: 0,
      peakMemoryMB: 0,
      diskMB: 0,
      networkIO: { rx: 0, tx: 0 },
      lastUpdate: new Date(),
    };

    for (const member of swarm.members.values()) {
      if (member.runtime) {
        const runner = this.runnerFactory(member.runtime.config.type);
        const usage = await runner.getResourceUsage(member.runtime);

        totalUsage.cpuPercent += usage.cpuPercent;
        totalUsage.memoryMB += usage.memoryMB;
        totalUsage.peakMemoryMB += usage.peakMemoryMB;
        totalUsage.diskMB += usage.diskMB;
        totalUsage.networkIO.rx += usage.networkIO.rx;
        totalUsage.networkIO.tx += usage.networkIO.tx;
      }
    }

    runtime.resources = totalUsage;
    return totalUsage;
  }

  /**
   * Check health of all swarm members
   */
  async checkHealth(runtime: AgentRuntime): Promise<HealthStatus> {
    const swarmId = runtime.config.swarm?.swarmId;
    if (!swarmId) {
      return runtime.health;
    }

    const swarm = this.swarms.get(swarmId);
    if (!swarm) {
      return {
        healthy: false,
        lastCheck: new Date(),
        consecutiveFailures: runtime.health.consecutiveFailures + 1,
        message: 'Swarm not found',
      };
    }

    let healthyMembers = 0;
    let totalMembers = 0;

    for (const member of swarm.members.values()) {
      totalMembers++;
      if (member.runtime) {
        const runner = this.runnerFactory(member.runtime.config.type);
        const health = await runner.checkHealth(member.runtime);
        if (health.healthy) {
          healthyMembers++;
        }
      }
    }

    const healthy = healthyMembers > 0 || totalMembers === 0;

    runtime.health = {
      healthy,
      lastCheck: new Date(),
      consecutiveFailures: healthy ? 0 : runtime.health.consecutiveFailures + 1,
      message: `${healthyMembers}/${totalMembers} members healthy`,
    };

    return runtime.health;
  }

  /**
   * Get swarm information
   */
  getSwarmInfo(swarmId: string): {
    swarmId: string;
    status: string;
    memberCount: number;
    activeTasks: number;
    completedTasks: number;
    messages: number;
    createdAt: Date;
  } | undefined {
    const swarm = this.swarms.get(swarmId);
    if (!swarm) {
      return undefined;
    }

    const activeTasks = Array.from(swarm.tasks.values()).filter(t => !swarm.results.has(t.id)).length;

    return {
      swarmId: swarm.swarmId,
      status: swarm.status,
      memberCount: swarm.members.size,
      activeTasks,
      completedTasks: swarm.results.size,
      messages: swarm.messages.length,
      createdAt: swarm.createdAt,
    };
  }

  /**
   * List all active swarms
   */
  listSwarms(): Array<{
    swarmId: string;
    status: string;
    memberCount: number;
    createdAt: Date;
  }> {
    return Array.from(this.swarms.values()).map(swarm => ({
      swarmId: swarm.swarmId,
      status: swarm.status,
      memberCount: swarm.members.size,
      createdAt: swarm.createdAt,
    }));
  }

  /**
   * Get swarm members
   */
  getSwarmMembers(swarmId: string): Array<{
    agentId: string;
    role: string;
    status: AgentStatus;
    tasksCompleted: number;
    currentTask?: string;
  }> | undefined {
    const swarm = this.swarms.get(swarmId);
    if (!swarm) {
      return undefined;
    }

    return Array.from(swarm.members.values()).map(member => ({
      agentId: member.agentId,
      role: member.role,
      status: member.status,
      tasksCompleted: member.tasksCompleted,
      currentTask: member.currentTask,
    }));
  }

  // ============================================
  // Private Methods
  // ============================================

  private async initializeSwarm(swarm: SwarmState, runtime: AgentRuntime): Promise<void> {
    runtime.status = 'initializing';
    this.emit('swarm:forming', { swarmId: swarm.swarmId });

    // Start with just the coordinator as a member
    // Workers are added separately via addWorker()

    runtime.status = 'ready';
    this.emit('swarm:ready', { swarmId: swarm.swarmId });
  }

  private setupMemberEventForwarding(swarm: SwarmState, member: SwarmMember, runner: AgentRunner): void {
    if (!member.runtime) return;

    // Forward events from member to swarm coordinator
    runner.on('agent:ready', () => {
      member.status = 'ready';
      this.emit('swarm:member_ready', { swarmId: swarm.swarmId, agentId: member.agentId });

      // Check if there are pending tasks
      if (member.runtime && member.runtime.pendingTasks.length > 0) {
        const task = member.runtime.pendingTasks.shift()!;
        this.assignTaskToWorker(swarm, member, task);
      }
    });

    runner.on('agent:executing', () => {
      member.status = 'executing';
    });

    runner.on('task:completed', ({ result }) => {
      member.tasksCompleted++;
      member.currentTask = undefined;
      member.status = 'completed';
      swarm.results.set(result.taskId, result);

      this.emit('swarm:task_completed', {
        swarmId: swarm.swarmId,
        taskId: result.taskId,
        agentId: member.agentId,
        result,
      });

      // Check for more pending tasks
      if (member.runtime && member.runtime.pendingTasks.length > 0) {
        const task = member.runtime.pendingTasks.shift()!;
        this.assignTaskToWorker(swarm, member, task);
      }
    });

    runner.on('task:failed', ({ error }) => {
      member.currentTask = undefined;
      member.status = 'failed';

      this.emit('swarm:task_failed', {
        swarmId: swarm.swarmId,
        agentId: member.agentId,
        error,
      });
    });

    runner.on('agent:crashed', ({ exitCode }) => {
      member.status = 'crashed';
      this.emit('swarm:member_crashed', {
        swarmId: swarm.swarmId,
        agentId: member.agentId,
        exitCode,
      });

      // Handle auto-restart
      if (member.runtime?.config.autoRestart && member.runtime.restartCount < member.runtime.config.maxRestarts) {
        this.emit('swarm:member_restarting', {
          swarmId: swarm.swarmId,
          agentId: member.agentId,
          attempt: member.runtime.restartCount + 1,
        });
      }
    });

    runner.on('agent:output', ({ output }) => {
      this.emit('swarm:member_output', {
        swarmId: swarm.swarmId,
        agentId: member.agentId,
        output,
      });
    });

    runner.on('agent:log', ({ entry }) => {
      this.emit('swarm:member_log', {
        swarmId: swarm.swarmId,
        agentId: member.agentId,
        entry,
      });
    });
  }

  private findAvailableWorker(swarm: SwarmState): SwarmMember | undefined {
    // Find a ready worker
    for (const member of swarm.members.values()) {
      if (member.role !== 'coordinator' && member.status === 'ready' && !member.currentTask) {
        return member;
      }
    }
    return undefined;
  }

  private addOutput(runtime: AgentRuntime, type: AgentOutput['type'], content: string): void {
    const output: AgentOutput = {
      type,
      content,
      timestamp: new Date(),
      sequence: runtime.outputBuffer.length,
    };

    runtime.outputBuffer.push(output);

    if (runtime.outputBuffer.length > 1000) {
      runtime.outputBuffer = runtime.outputBuffer.slice(-1000);
    }
  }

  private addLog(runtime: AgentRuntime, level: AgentLogEntry['level'], message: string, source: AgentLogEntry['source']): void {
    const entry: AgentLogEntry = {
      level,
      message,
      source,
      timestamp: new Date(),
      sequence: runtime.logs.length,
    };

    runtime.logs.push(entry);

    if (runtime.logs.length > 5000) {
      runtime.logs = runtime.logs.slice(-5000);
    }
  }
}
