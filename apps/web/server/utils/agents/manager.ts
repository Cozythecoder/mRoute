/**
 * Real Agent Manager - Orchestrates Multiple Agent Types
 *
 * Manages local, remote, Docker, and swarm agents with real process/container spawning.
 * Provides lifecycle management, task assignment, and monitoring.
 */

import { EventEmitter } from 'node:events';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import type {
  AgentConfig,
  AgentManagerEvents,
  AgentMessage,
  AgentRuntime,
  AgentStatus,
  AgentTask,
  AgentType,
  HealthStatus,
  ResourceUsage,
  SpawnRequest,
  SpawnResponse,
  AgentListItem,
  AgentDetail,
  TaskResult,
  TaskProgress,
  AgentRunner,
  AgentOutput,
  AgentLogEntry,
} from './types';
import { LocalAgentRunner } from './local';
import { DockerAgentRunner } from './docker';
import { SwarmAgentCoordinator } from './swarm';

export class RealAgentManager extends EventEmitter {
  private agents = new Map<string, AgentRuntime>();
  private runners = new Map<AgentType, AgentRunner>();
  private baseDir: string;

  // Task tracking
  private tasks = new Map<string, AgentTask>();
  private taskResults = new Map<string, TaskResult>();

  // Monitoring
  private healthCheckInterval?: NodeJS.Timeout;
  private resourceMonitorInterval?: NodeJS.Timeout;

  constructor(baseDir?: string) {
    super();
    this.baseDir = baseDir ?? join(tmpdir(), 'mroute-real-agents');

    // Initialize runners
    this.runners.set('local', new LocalAgentRunner(this.baseDir));
    this.runners.set('docker', new DockerAgentRunner(this.baseDir));

    // Swarm coordinator needs a runner factory
    const swarmCoordinator = new SwarmAgentCoordinator((type) => this.getRunner(type));
    this.runners.set('swarm', swarmCoordinator);

    // Set up event forwarding from runners
    this.setupRunnerEventForwarding();

    // Start monitoring
    this.startMonitoring();
  }

  // ============================================
  // Agent Spawning
  // ============================================

  /**
   * Spawn a new agent
   */
  async spawn(request: SpawnRequest): Promise<SpawnResponse> {
    const agentId = randomUUID();
    const name = request.name || `${request.role}-${agentId.slice(0, 8)}`;

    const config: AgentConfig = {
      id: agentId,
      name,
      type: request.type,
      role: request.role,
      priority: request.priority || 'normal',
      cwd: request.cwd || process.cwd(),
      env: request.env || {},
      timeoutMs: request.timeoutMs || 300000,
      autoRestart: request.autoRestart ?? true,
      maxRestarts: request.maxRestarts || 3,
      resources: request.resources,
      docker: request.docker,
      swarm: request.swarm,
      remote: request.remote,
      createdAt: new Date(),
      parentId: request.parentId,
    };

    const runner = this.getRunner(request.type);

    // Emit spawning event
    this.emit('agent:spawned', { agentId, type: request.type, config });

    try {
      const runtime = await runner.spawn(config);
      this.agents.set(agentId, runtime);

      // Set up event handlers for this agent
      this.setupAgentEventHandlers(agentId, runtime);

      // If this agent has a parent, add to parent's children
      if (request.parentId) {
        const parent = this.agents.get(request.parentId);
        if (parent) {
          parent.children.push(agentId);
        }
      }

      return {
        agentId,
        name,
        type: request.type,
        role: request.role,
        status: runtime.status,
        pid: runtime.process.pid,
        containerId: runtime.process.containerId,
        createdAt: runtime.spawnedAt.toISOString(),
      };
    } catch (error) {
      this.emit('agent:failed', {
        agentId,
        error: {
          code: 'SPAWN_ERROR',
          message: (error as Error).message,
        },
      });
      throw error;
    }
  }

  /**
   * Spawn a swarm with multiple agents
   */
  async spawnSwarm(
    name: string,
    task: string,
    options: {
      minWorkers?: number;
      maxWorkers?: number;
      workerType?: AgentType;
    } = {}
  ): Promise<{
    swarmId: string;
    coordinatorId: string;
    workerIds: string[];
  }> {
    const swarmId = `swarm-${randomUUID().slice(0, 8)}`;
    const minWorkers = options.minWorkers || 2;
    const workerType = options.workerType || 'local';

    // Spawn coordinator
    const coordinatorResponse = await this.spawn({
      name: `${name}-coordinator`,
      type: 'swarm',
      role: 'coordinator',
      prompt: task,
      swarm: {
        swarmId,
        swarmRole: 'coordinator',
        port: 8080,
      },
    });

    const workerIds: string[] = [];

    // Spawn initial workers
    for (let i = 0; i < minWorkers; i++) {
      const workerResponse = await this.spawn({
        name: `${name}-worker-${i + 1}`,
        type: workerType,
        role: 'worker',
        prompt: task,
        parentId: coordinatorResponse.agentId,
        swarm: {
          swarmId,
          swarmRole: 'worker',
          coordinatorUrl: `ws://localhost:8080`,
        },
      });

      workerIds.push(workerResponse.agentId);

      // Add to swarm if using swarm coordinator
      const swarmRunner = this.runners.get('swarm') as SwarmAgentCoordinator;
      if (swarmRunner) {
        await swarmRunner.addWorker(swarmId, 'worker', workerType, {
          parentId: coordinatorResponse.agentId,
        });
      }
    }

    return {
      swarmId,
      coordinatorId: coordinatorResponse.agentId,
      workerIds,
    };
  }

  /**
   * Add a worker to an existing swarm
   */
  async addSwarmWorker(
    swarmId: string,
    agentType: AgentType = 'local',
    role: 'worker' | 'specialist' = 'worker'
  ): Promise<string> {
    const swarmRunner = this.runners.get('swarm') as SwarmAgentCoordinator;
    if (!swarmRunner) {
      throw new Error('Swarm coordinator not available');
    }

    return swarmRunner.addWorker(swarmId, role, agentType);
  }

  // ============================================
  // Task Management
  // ============================================

  /**
   * Assign a task to an agent
   */
  async assignTask(agentId: string, task: Omit<AgentTask, 'id' | 'createdAt'>): Promise<boolean> {
    const runtime = this.agents.get(agentId);
    if (!runtime) {
      return false;
    }

    const fullTask: AgentTask = {
      ...task,
      id: randomUUID(),
      createdAt: new Date(),
    };

    this.tasks.set(fullTask.id, fullTask);

    const runner = this.getRunner(runtime.config.type);
    const success = await runner.assignTask(runtime, fullTask);

    if (success) {
      this.emit('task:assigned', { agentId, task: fullTask });
    }

    return success;
  }

  /**
   * Get task result
   */
  getTaskResult(taskId: string): TaskResult | undefined {
    return this.taskResults.get(taskId);
  }

  /**
   * List all tasks
   */
  listTasks(): Array<{
    id: string;
    type: string;
    description: string;
    status: 'pending' | 'executing' | 'completed' | 'failed';
    assignedTo?: string;
    createdAt: Date;
  }> {
    return Array.from(this.tasks.values()).map(task => {
      const result = this.taskResults.get(task.id);
      let status: 'pending' | 'executing' | 'completed' | 'failed' = 'pending';

      if (result) {
        status = result.success ? 'completed' : 'failed';
      } else {
        // Check if any agent is executing this task
        for (const runtime of this.agents.values()) {
          if (runtime.currentTask?.id === task.id) {
            status = 'executing';
            break;
          }
        }
      }

      return {
        id: task.id,
        type: task.type,
        description: task.description,
        status,
        assignedTo: runtime?.config.id,
        createdAt: task.createdAt,
      };
    });
  }

  // ============================================
  // Message Handling
  // ============================================

  /**
   * Send a message to an agent
   */
  async sendMessage(agentId: string, message: Omit<AgentMessage, 'timestamp'>): Promise<boolean> {
    const runtime = this.agents.get(agentId);
    if (!runtime) {
      return false;
    }

    const fullMessage: AgentMessage = {
      ...message,
      timestamp: new Date(),
    };

    const runner = this.getRunner(runtime.config.type);
    return runner.sendMessage(runtime, fullMessage);
  }

  /**
   * Subscribe to agent output
   */
  subscribeToOutput(
    agentId: string,
    callback: (output: AgentOutput) => void
  ): (() => void) {
    const runtime = this.agents.get(agentId);
    if (!runtime) {
      return () => {};
    }

    runtime.outputBuffer.forEach(callback);
    runtime.messageHandlers.add(callback as (message: AgentMessage) => void);

    return () => {
      runtime.messageHandlers.delete(callback as (message: AgentMessage) => void);
    };
  }

  /**
   * Subscribe to task progress
   */
  subscribeToProgress(
    agentId: string,
    callback: (progress: TaskProgress) => void
  ): (() => void) {
    const runtime = this.agents.get(agentId);
    if (!runtime) {
      return () => {};
    }

    runtime.progressHandlers.add(callback);

    return () => {
      runtime.progressHandlers.delete(callback);
    };
  }

  // ============================================
  // Agent Lifecycle
  // ============================================

  /**
   * Kill an agent
   */
  async kill(agentId: string, force = false, reason?: string): Promise<boolean> {
    const runtime = this.agents.get(agentId);
    if (!runtime) {
      return false;
    }

    const runner = this.getRunner(runtime.config.type);
    const success = await runner.kill(runtime, force);

    if (success) {
      runtime.status = 'killed';
      this.emit('agent:killed', { agentId, reason });

      // Kill children if any
      for (const childId of runtime.children) {
        await this.kill(childId, force, `Parent ${agentId} killed`);
      }
    }

    return success;
  }

  /**
   * Get agent by ID
   */
  getAgent(agentId: string): AgentRuntime | undefined {
    return this.agents.get(agentId);
  }

  /**
   * List all agents
   */
  listAgents(): AgentListItem[] {
    return Array.from(this.agents.values()).map(runtime => ({
      id: runtime.config.id,
      name: runtime.config.name,
      type: runtime.config.type,
      role: runtime.config.role,
      status: runtime.status,
      pid: runtime.process.pid,
      containerId: runtime.process.containerId,
      currentTaskId: runtime.currentTask?.id,
      pendingTasks: runtime.pendingTasks.length,
      completedTasks: runtime.completedTasks.length,
      resourceUsage: runtime.resources,
      health: runtime.health,
      spawnedAt: runtime.spawnedAt.toISOString(),
      startedAt: runtime.startedAt?.toISOString(),
      lastActivityAt: runtime.lastActivityAt?.toISOString(),
      parentId: runtime.config.parentId,
      children: runtime.children,
      restartCount: runtime.restartCount,
    }));
  }

  /**
   * Get agent details
   */
  getAgentDetail(agentId: string): AgentDetail | undefined {
    const runtime = this.agents.get(agentId);
    if (!runtime) {
      return undefined;
    }

    return {
      id: runtime.config.id,
      name: runtime.config.name,
      type: runtime.config.type,
      role: runtime.config.role,
      status: runtime.status,
      pid: runtime.process.pid,
      containerId: runtime.process.containerId,
      currentTaskId: runtime.currentTask?.id,
      pendingTasks: runtime.pendingTasks.length,
      completedTasks: runtime.completedTasks.length,
      resourceUsage: runtime.resources,
      health: runtime.health,
      spawnedAt: runtime.spawnedAt.toISOString(),
      startedAt: runtime.startedAt?.toISOString(),
      lastActivityAt: runtime.lastActivityAt?.toISOString(),
      parentId: runtime.config.parentId,
      children: runtime.children,
      restartCount: runtime.restartCount,
      config: runtime.config,
      currentTask: runtime.currentTask,
      pendingTaskList: runtime.pendingTasks,
      completedTaskResults: runtime.completedTasks,
      logs: runtime.logs,
      process: runtime.process,
    };
  }

  /**
   * Get agent output
   */
  getAgentOutput(agentId: string, since?: number): AgentOutput[] {
    const runtime = this.agents.get(agentId);
    if (!runtime) {
      return [];
    }

    if (since !== undefined) {
      return runtime.outputBuffer.filter(o => o.sequence > since);
    }

    return [...runtime.outputBuffer];
  }

  /**
   * Get agent logs
   */
  getAgentLogs(agentId: string, level?: AgentLogEntry['level']): AgentLogEntry[] {
    const runtime = this.agents.get(agentId);
    if (!runtime) {
      return [];
    }

    if (level) {
      return runtime.logs.filter(l => l.level === level);
    }

    return [...runtime.logs];
  }

  // ============================================
  // Health & Monitoring
  // ============================================

  /**
   * Check health of all agents
   */
  async checkHealth(): Promise<Record<string, HealthStatus>> {
    const results: Record<string, HealthStatus> = {};

    for (const [agentId, runtime] of this.agents) {
      const runner = this.getRunner(runtime.config.type);
      results[agentId] = await runner.checkHealth(runtime);
    }

    return results;
  }

  /**
   * Get resource usage for all agents
   */
  async getResourceUsage(): Promise<Record<string, ResourceUsage>> {
    const results: Record<string, ResourceUsage> = {};

    for (const [agentId, runtime] of this.agents) {
      const runner = this.getRunner(runtime.config.type);
      results[agentId] = await runner.getResourceUsage(runtime);
    }

    return results;
  }

  // ============================================
  // Cleanup
  // ============================================

  /**
   * Kill all agents and clean up
   */
  async dispose(): Promise<void> {
    // Stop monitoring
    if (this.healthCheckInterval) {
      clearInterval(this.healthCheckInterval);
    }
    if (this.resourceMonitorInterval) {
      clearInterval(this.resourceMonitorInterval);
    }

    // Kill all agents
    const killPromises: Promise<boolean>[] = [];
    for (const [agentId, runtime] of this.agents) {
      if (runtime.status === 'running' || runtime.status === 'executing' || runtime.status === 'ready') {
        const runner = this.getRunner(runtime.config.type);
        killPromises.push(
          runner.kill(runtime, true).then(() => true).catch(() => false)
        );
      }
    }

    await Promise.all(killPromises);
    this.agents.clear();
    this.removeAllListeners();
  }

  // ============================================
  // Private Methods
  // ============================================

  private getRunner(type: AgentType): AgentRunner {
    const runner = this.runners.get(type);
    if (!runner) {
      throw new Error(`No runner available for agent type: ${type}`);
    }
    return runner;
  }

  private setupRunnerEventForwarding(): void {
    for (const [type, runner] of this.runners) {
      if (type === 'swarm') {
        // Swarm has special events
        const swarmRunner = runner as SwarmAgentCoordinator;

        swarmRunner.on('swarm:member_joined', (data) => {
          this.emit('swarm:member_joined', data);
        });

        swarmRunner.on('swarm:task_completed', (data) => {
          this.emit('swarm:task_completed', data);
        });

        continue;
      }

      // Forward all agent events from runners
      runner.on('agent:ready', (data) => {
        const runtime = this.agents.get(data.agentId);
        if (runtime) {
          runtime.status = 'ready';
          this.emit('agent:ready', data);
        }
      });

      runner.on('agent:executing', (data) => {
        const runtime = this.agents.get(data.agentId);
        if (runtime) {
          runtime.status = 'executing';
          this.emit('agent:executing', data);
        }
      });

      runner.on('agent:completed', (data) => {
        const runtime = this.agents.get(data.agentId);
        if (runtime) {
          runtime.status = 'completed';
          this.emit('agent:completed', data);
        }
      });

      runner.on('agent:failed', (data) => {
        const runtime = this.agents.get(data.agentId);
        if (runtime) {
          runtime.status = 'failed';
          this.emit('agent:failed', data);
        }
      });

      runner.on('agent:crashed', (data) => {
        const runtime = this.agents.get(data.agentId);
        if (runtime) {
          runtime.status = 'crashed';
          this.emit('agent:crashed', data);

          // Handle auto-restart
          if (runtime.config.autoRestart && runtime.restartCount < runtime.config.maxRestarts) {
            this.handleAutoRestart(data.agentId);
          }
        }
      });

      runner.on('task:completed', (data) => {
        this.taskResults.set(data.result.taskId, data.result);
        this.emit('task:completed', data);
      });

      runner.on('task:failed', (data) => {
        this.emit('task:failed', data);
      });

      runner.on('agent:output', (data) => {
        this.emit('agent:output', data);
      });

      runner.on('agent:log', (data) => {
        this.emit('agent:log', data);
      });

      runner.on('agent:resourceUsage', (data) => {
        this.emit('agent:resourceUsage', data);
      });
    }
  }

  private setupAgentEventHandlers(agentId: string, runtime: AgentRuntime): void {
    // This sets up any per-agent event handlers that aren't handled by the runner
  }

  private async handleAutoRestart(agentId: string): Promise<void> {
    const runtime = this.agents.get(agentId);
    if (!runtime) return;

    runtime.restartCount++;

    this.emit('agent:restarting', {
      agentId,
      attempt: runtime.restartCount,
      maxAttempts: runtime.config.maxRestarts,
    });

    // Kill the old instance if still running
    const runner = this.getRunner(runtime.config.type);
    await runner.kill(runtime, true);

    // Re-spawn with same config
    try {
      const newRuntime = await runner.spawn(runtime.config);
      this.agents.set(agentId, newRuntime);

      // Restore pending tasks
      newRuntime.pendingTasks = [...runtime.pendingTasks];

      this.emit('agent:spawned', {
        agentId,
        type: runtime.config.type,
        config: runtime.config,
      });
    } catch (error) {
      this.emit('agent:failed', {
        agentId,
        error: {
          code: 'RESTART_ERROR',
          message: (error as Error).message,
        },
      });
    }
  }

  private startMonitoring(): void {
    // Health check every 30 seconds
    this.healthCheckInterval = setInterval(async () => {
      for (const [agentId, runtime] of this.agents) {
        if (runtime.status === 'killed' || runtime.status === 'completed') {
          continue;
        }

        try {
          const runner = this.getRunner(runtime.config.type);
          const health = await runner.checkHealth(runtime);

          if (!health.healthy && health.consecutiveFailures >= 3) {
            // Agent is unhealthy
            this.emit('agent:failed', {
              agentId,
              error: {
                code: 'HEALTH_CHECK_FAILED',
                message: health.message || 'Agent is unresponsive',
              },
            });

            // Auto-restart if configured
            if (runtime.config.autoRestart && runtime.restartCount < runtime.config.maxRestarts) {
              this.handleAutoRestart(agentId);
            }
          }
        } catch (error) {
          // Ignore health check errors
        }
      }
    }, 30000);

    // Resource monitoring every 10 seconds
    this.resourceMonitorInterval = setInterval(async () => {
      for (const [agentId, runtime] of this.agents) {
        if (runtime.status === 'killed' || runtime.status === 'completed') {
          continue;
        }

        try {
          const runner = this.getRunner(runtime.config.type);
          await runner.getResourceUsage(runtime);
        } catch {
          // Ignore monitoring errors
        }
      }
    }, 10000);
  }
}

// Export types
export * from './types';
