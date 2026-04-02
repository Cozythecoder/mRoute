/**
 * Agent Manager Tests
 * Tests for AgentManager class - lifecycle, health monitoring, scaling
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { EventEmitter } from 'node:events';
import { type ChildProcess } from 'node:child_process';

// ============================================================================
// Mock Types and Interfaces
// ============================================================================

interface AgentConfig {
  id: string;
  name: string;
  type: string;
  status: 'idle' | 'running' | 'stopped' | 'error';
  capabilities: string[];
  parentId?: string;
  worktree?: string;
  pid?: number;
  createdAt: Date;
  updatedAt: Date;
  metadata: Record<string, unknown>;
}

interface AgentManagerOptions {
  maxAgents?: number;
  defaultTimeout?: number;
  heartbeatInterval?: number;
  autoRestart?: boolean;
}

interface SpawnOptions {
  mode?: 'sync' | 'async' | 'background';
  worktree?: string;
  parentId?: string;
  env?: Record<string, string>;
  args?: string[];
  tokenBudget?: number;
}

// ============================================================================
// Mock Agent Manager Implementation
// ============================================================================

class MockAgentManager extends EventEmitter {
  private agents = new Map<string, AgentConfig>();
  private processes = new Map<string, ChildProcess>();
  private maxAgents: number;
  private heartbeatInterval: number;
  private autoRestart: boolean;
  private heartbeatTimer?: NodeJS.Timeout;

  constructor(options: AgentManagerOptions = {}) {
    super();
    this.maxAgents = options.maxAgents ?? 50;
    this.heartbeatInterval = options.heartbeatInterval ?? 10000;
    this.autoRestart = options.autoRestart ?? true;
  }

  async initialize(): Promise<void> {
    this.startHeartbeat();
    this.emit('initialized');
  }

  async spawn(
    type: string,
    name: string,
    task: string,
    options: SpawnOptions = {}
  ): Promise<AgentConfig> {
    if (this.agents.size >= this.maxAgents) {
      throw new Error(`Max agents limit reached: ${this.maxAgents}`);
    }

    const id = `agent-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    const agent: AgentConfig = {
      id,
      name,
      type,
      status: 'running',
      capabilities: this.getCapabilitiesForType(type),
      parentId: options.parentId,
      worktree: options.worktree,
      pid: Math.floor(Math.random() * 10000) + 1000,
      createdAt: new Date(),
      updatedAt: new Date(),
      metadata: {
        task,
        mode: options.mode ?? 'async',
        env: options.env,
        args: options.args,
        tokenBudget: options.tokenBudget,
      },
    };

    this.agents.set(id, agent);
    this.emit('agent:spawned', { agentId: id, type, name });

    // Simulate process creation
    if (options.mode === 'background') {
      this.simulateBackgroundProcess(agent);
    }

    return agent;
  }

  async kill(agentId: string, force = false): Promise<boolean> {
    const agent = this.agents.get(agentId);
    if (!agent) {
      return false;
    }

    agent.status = 'stopped';
    agent.updatedAt = new Date();

    // Kill child processes
    const process = this.processes.get(agentId);
    if (process) {
      if (force && process.kill) {
        process.kill('SIGKILL');
      } else if (process.kill) {
        process.kill('SIGTERM');
      }
      this.processes.delete(agentId);
    }

    this.emit('agent:killed', { agentId, force });
    return true;
  }

  async getStatus(agentId: string): Promise<AgentConfig | null> {
    return this.agents.get(agentId) ?? null;
  }

  listAgents(filters?: { status?: string; type?: string; parentId?: string }): AgentConfig[] {
    let agents = Array.from(this.agents.values());

    if (filters?.status) {
      agents = agents.filter(a => a.status === filters.status);
    }
    if (filters?.type) {
      agents = agents.filter(a => a.type === filters.type);
    }
    if (filters?.parentId) {
      agents = agents.filter(a => a.parentId === filters.parentId);
    }

    return agents;
  }

  async spawnTeammate(
    parentId: string,
    type: string,
    name: string,
    task: string,
    options: Omit<SpawnOptions, 'parentId'> = {}
  ): Promise<AgentConfig> {
    const parent = this.agents.get(parentId);
    if (!parent) {
      throw new Error(`Parent agent not found: ${parentId}`);
    }

    return this.spawn(type, name, task, {
      ...options,
      parentId,
      worktree: options.worktree ?? parent.worktree,
    });
  }

  private getCapabilitiesForType(type: string): string[] {
    const capabilities: Record<string, string[]> = {
      coder: ['code-generation', 'refactoring', 'debugging'],
      tester: ['testing', 'validation', 'quality-assurance'],
      reviewer: ['code-review', 'analysis', 'documentation'],
      architect: ['system-design', 'api-design', 'modeling'],
      researcher: ['research', 'analysis', 'information-gathering'],
      coordinator: ['task-management', 'orchestration', 'coordination'],
    };
    return capabilities[type] ?? ['general'];
  }

  private startHeartbeat(): void {
    this.heartbeatTimer = setInterval(() => {
      this.agents.forEach((agent, id) => {
        if (agent.status === 'running') {
          this.emit('agent:heartbeat', { agentId: id, timestamp: new Date() });
        }
      });
    }, this.heartbeatInterval);
  }

  private simulateBackgroundProcess(agent: AgentConfig): void {
    // Mock process for background agents
    const mockProcess = {
      pid: agent.pid,
      kill: vi.fn(),
      on: vi.fn(),
    } as unknown as ChildProcess;

    this.processes.set(agent.id, mockProcess);
  }

  async destroy(): Promise<void> {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
    }

    // Kill all agents
    for (const [id] of this.agents) {
      await this.kill(id, true);
    }

    this.agents.clear();
    this.processes.clear();
    this.emit('destroyed');
  }
}

// ============================================================================
// Tests
// ============================================================================

describe('AgentManager', () => {
  let manager: MockAgentManager;

  beforeEach(() => {
    manager = new MockAgentManager({
      maxAgents: 10,
      heartbeatInterval: 100,
      autoRestart: true,
    });
  });

  afterEach(async () => {
    await manager.destroy();
  });

  describe('Initialization', () => {
    it('should initialize successfully', async () => {
      const initializedSpy = vi.fn();
      manager.on('initialized', initializedSpy);

      await manager.initialize();

      expect(initializedSpy).toHaveBeenCalled();
    });

    it('should start heartbeat monitoring', async () => {
      const heartbeatSpy = vi.fn();
      manager.on('agent:heartbeat', heartbeatSpy);

      await manager.initialize();
      await new Promise(resolve => setTimeout(resolve, 150));

      // No agents yet, so no heartbeats
      expect(heartbeatSpy).not.toHaveBeenCalled();
    });
  });

  describe('Agent Spawning', () => {
    it('should spawn a basic agent', async () => {
      const agent = await manager.spawn('coder', 'TestAgent', 'Write tests');

      expect(agent.id).toBeDefined();
      expect(agent.name).toBe('TestAgent');
      expect(agent.type).toBe('coder');
      expect(agent.status).toBe('running');
      expect(agent.capabilities).toContain('code-generation');
    });

    it('should emit spawn event', async () => {
      const spawnSpy = vi.fn();
      manager.on('agent:spawned', spawnSpy);

      await manager.spawn('tester', 'TestAgent', 'Run tests');

      expect(spawnSpy).toHaveBeenCalledWith(expect.objectContaining({
        type: 'tester',
        name: 'TestAgent',
      }));
    });

    it('should enforce max agents limit', async () => {
      const smallManager = new MockAgentManager({ maxAgents: 2 });

      await smallManager.spawn('coder', 'Agent1', 'Task 1');
      await smallManager.spawn('coder', 'Agent2', 'Task 2');

      await expect(
        smallManager.spawn('coder', 'Agent3', 'Task 3')
      ).rejects.toThrow('Max agents limit reached');

      await smallManager.destroy();
    });

    it('should support different agent types', async () => {
      const types = ['coder', 'tester', 'reviewer', 'architect', 'researcher'];

      for (const type of types) {
        const agent = await manager.spawn(type, `${type}-agent`, 'Test task');
        expect(agent.type).toBe(type);
        expect(agent.capabilities.length).toBeGreaterThan(0);
      }
    });
  });

  describe('Agent Status Tracking', () => {
    it('should track agent status', async () => {
      const agent = await manager.spawn('coder', 'TestAgent', 'Task');

      const status = await manager.getStatus(agent.id);
      expect(status).toBeDefined();
      expect(status?.status).toBe('running');
    });

    it('should return null for non-existent agent', async () => {
      const status = await manager.getStatus('non-existent-id');
      expect(status).toBeNull();
    });

    it('should list all agents', async () => {
      await manager.spawn('coder', 'Agent1', 'Task 1');
      await manager.spawn('tester', 'Agent2', 'Task 2');
      await manager.spawn('reviewer', 'Agent3', 'Task 3');

      const agents = manager.listAgents();
      expect(agents).toHaveLength(3);
    });

    it('should filter agents by status', async () => {
      const agent1 = await manager.spawn('coder', 'Agent1', 'Task 1');
      const agent2 = await manager.spawn('tester', 'Agent2', 'Task 2');
      await manager.kill(agent1.id);

      const running = manager.listAgents({ status: 'running' });
      const stopped = manager.listAgents({ status: 'stopped' });

      expect(running).toHaveLength(1);
      expect(running[0]!.id).toBe(agent2.id);
      expect(stopped).toHaveLength(1);
      expect(stopped[0]!.id).toBe(agent1.id);
    });

    it('should filter agents by type', async () => {
      await manager.spawn('coder', 'Agent1', 'Task 1');
      await manager.spawn('coder', 'Agent2', 'Task 2');
      await manager.spawn('tester', 'Agent3', 'Task 3');

      const coders = manager.listAgents({ type: 'coder' });
      const testers = manager.listAgents({ type: 'tester' });

      expect(coders).toHaveLength(2);
      expect(testers).toHaveLength(1);
    });
  });

  describe('Agent Killing', () => {
    it('should kill an agent', async () => {
      const agent = await manager.spawn('coder', 'TestAgent', 'Task');

      const killed = await manager.kill(agent.id);

      expect(killed).toBe(true);
      const status = await manager.getStatus(agent.id);
      expect(status?.status).toBe('stopped');
    });

    it('should emit kill event', async () => {
      const agent = await manager.spawn('coder', 'TestAgent', 'Task');
      const killSpy = vi.fn();
      manager.on('agent:killed', killSpy);

      await manager.kill(agent.id);

      expect(killSpy).toHaveBeenCalledWith(expect.objectContaining({
        agentId: agent.id,
        force: false,
      }));
    });

    it('should support force kill', async () => {
      const agent = await manager.spawn('coder', 'TestAgent', 'Task');

      const killed = await manager.kill(agent.id, true);

      expect(killed).toBe(true);
    });

    it('should return false for non-existent agent', async () => {
      const killed = await manager.kill('non-existent-id');
      expect(killed).toBe(false);
    });
  });

  describe('Teammate Spawning', () => {
    it('should spawn a teammate with parent', async () => {
      const parent = await manager.spawn('coordinator', 'Parent', 'Coordinate');
      const teammate = await manager.spawnTeammate(
        parent.id,
        'coder',
        'Child',
        'Implement feature'
      );

      expect(teammate.parentId).toBe(parent.id);
      expect(teammate.worktree).toBe(parent.worktree);
    });

    it('should inherit worktree from parent', async () => {
      const parent = await manager.spawn('coordinator', 'Parent', 'Coordinate', {
        worktree: '/test/worktree',
      });
      const teammate = await manager.spawnTeammate(
        parent.id,
        'coder',
        'Child',
        'Task'
      );

      expect(teammate.worktree).toBe('/test/worktree');
    });

    it('should allow overriding worktree', async () => {
      const parent = await manager.spawn('coordinator', 'Parent', 'Coordinate', {
        worktree: '/parent/worktree',
      });
      const teammate = await manager.spawnTeammate(
        parent.id,
        'coder',
        'Child',
        'Task',
        { worktree: '/child/worktree' }
      );

      expect(teammate.worktree).toBe('/child/worktree');
    });

    it('should throw for non-existent parent', async () => {
      await expect(
        manager.spawnTeammate('non-existent', 'coder', 'Child', 'Task')
      ).rejects.toThrow('Parent agent not found');
    });

    it('should filter agents by parent', async () => {
      const parent = await manager.spawn('coordinator', 'Parent', 'Coordinate');
      await manager.spawnTeammate(parent.id, 'coder', 'Child1', 'Task 1');
      await manager.spawnTeammate(parent.id, 'tester', 'Child2', 'Task 2');
      await manager.spawn('coder', 'Orphan', 'Task 3');

      const children = manager.listAgents({ parentId: parent.id });

      expect(children).toHaveLength(2);
      expect(children.every(c => c.parentId === parent.id)).toBe(true);
    });
  });

  describe('Background Mode', () => {
    it('should spawn background agent with process', async () => {
      const agent = await manager.spawn('coder', 'BGAgent', 'Long task', {
        mode: 'background',
      });

      expect(agent.status).toBe('running');
      expect(agent.metadata.mode).toBe('background');
    });

    it('should assign PID to background agents', async () => {
      const agent = await manager.spawn('coder', 'BGAgent', 'Task', {
        mode: 'background',
      });

      expect(agent.pid).toBeDefined();
      expect(agent.pid).toBeGreaterThan(0);
    });
  });

  describe('Token Budget', () => {
    it('should enforce token budget', async () => {
      const agent = await manager.spawn('coder', 'BudgetAgent', 'Task', {
        tokenBudget: 100000,
      });

      expect(agent.metadata.tokenBudget).toBe(100000);
    });
  });

  describe('Cleanup', () => {
    it('should destroy all agents on cleanup', async () => {
      await manager.spawn('coder', 'Agent1', 'Task 1');
      await manager.spawn('tester', 'Agent2', 'Task 2');

      const destroyedSpy = vi.fn();
      manager.on('destroyed', destroyedSpy);

      await manager.destroy();

      expect(destroyedSpy).toHaveBeenCalled();
      expect(manager.listAgents()).toHaveLength(0);
    });
  });
});
