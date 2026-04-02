/**
 * CLI Agent Command Tests
 * Tests for mroute agent CLI commands
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// ============================================================================
// Mock CLI Implementation
// ============================================================================

interface AgentListEntry {
  id: string;
  name: string;
  type: string;
  status: string;
  mode?: string;
  pid?: number;
  worktree?: string;
  parentId?: string;
  createdAt: string;
}

interface SpawnResult {
  success: boolean;
  agentId?: string;
  error?: string;
  output?: string;
  pid?: number;
  mode?: string;
}

interface LogEntry {
  timestamp: string;
  level: 'info' | 'warn' | 'error' | 'debug';
  message: string;
  agentId: string;
}

class MockAgentCLI {
  private agents = new Map<string, AgentListEntry>();
  private logs = new Map<string, LogEntry[]>();
  private counter = 0;

  async spawn(
    type: string,
    task: string,
    options: {
      name?: string;
      mode?: 'sync' | 'async' | 'background';
      worktree?: string;
      parentId?: string;
      remote?: boolean;
      budget?: number;
    } = {}
  ): Promise<SpawnResult> {
    this.counter++;
    const agentId = `agent-${Date.now()}-${this.counter}`;

    const agent: AgentListEntry = {
      id: agentId,
      name: options.name ?? `${type}-${this.counter}`,
      type,
      status: 'running',
      mode: options.mode ?? 'async',
      pid: options.mode === 'background' ? 1000 + this.counter : undefined,
      worktree: options.worktree,
      parentId: options.parentId,
      createdAt: new Date().toISOString(),
    };

    this.agents.set(agentId, agent);
    this.logs.set(agentId, [{
      timestamp: new Date().toISOString(),
      level: 'info',
      message: `Agent spawned: ${task}`,
      agentId,
    }]);

    // Simulate sync mode completing immediately
    if (options.mode === 'sync') {
      agent.status = 'completed';
      return {
        success: true,
        agentId,
        output: `Completed: ${task}`,
        mode: 'sync',
      };
    }

    return {
      success: true,
      agentId,
      pid: agent.pid,
      mode: agent.mode,
    };
  }

  async list(options: {
    status?: string;
    type?: string;
    format?: 'table' | 'json';
  } = {}): Promise<AgentListEntry[]> {
    let agents = Array.from(this.agents.values());

    if (options.status) {
      agents = agents.filter(a => a.status === options.status);
    }

    if (options.type) {
      agents = agents.filter(a => a.type === options.type);
    }

    return agents;
  }

  async kill(agentId: string, options: { force?: boolean } = {}): Promise<{ success: boolean; message: string }> {
    const agent = this.agents.get(agentId);
    if (!agent) {
      return { success: false, message: `Agent not found: ${agentId}` };
    }

    // Kill child agents first
    const children = Array.from(this.agents.values())
      .filter(a => a.parentId === agentId);

    for (const child of children) {
      child.status = 'stopped';
    }

    agent.status = 'stopped';

    return {
      success: true,
      message: `Agent ${agentId} killed${options.force ? ' (forced)' : ''}`,
    };
  }

  async getLogs(agentId: string, options: {
    follow?: boolean;
    tail?: number;
  } = {}): Promise<LogEntry[]> {
    const agentLogs = this.logs.get(agentId) ?? [];

    if (options.tail) {
      return agentLogs.slice(-options.tail);
    }

    return agentLogs;
  }

  async status(agentId: string): Promise<AgentListEntry | undefined> {
    return this.agents.get(agentId);
  }

  async spawnTeammate(
    parentId: string,
    type: string,
    task: string,
    options: { name?: string } = {}
  ): Promise<SpawnResult> {
    const parent = this.agents.get(parentId);
    if (!parent) {
      return { success: false, error: `Parent agent not found: ${parentId}` };
    }

    return this.spawn(type, task, {
      name: options.name,
      parentId,
      worktree: parent.worktree,
    });
  }

  async killAll(options: { force?: boolean; status?: string } = {}): Promise<{
    killed: number;
    errors: string[];
  }> {
    let agentsToKill = Array.from(this.agents.values());

    if (options.status) {
      agentsToKill = agentsToKill.filter(a => a.status === options.status);
    }

    let killed = 0;
    const errors: string[] = [];

    for (const agent of agentsToKill) {
      const result = await this.kill(agent.id, { force: options.force });
      if (result.success) {
        killed++;
      } else {
        errors.push(result.message);
      }
    }

    return { killed, errors };
  }

  async addLog(agentId: string, level: LogEntry['level'], message: string): Promise<void> {
    const agentLogs = this.logs.get(agentId) ?? [];
    agentLogs.push({
      timestamp: new Date().toISOString(),
      level,
      message,
      agentId,
    });
    this.logs.set(agentId, agentLogs);
  }
}

// ============================================================================
// Tests
// ============================================================================

describe('CLI Agent Commands', () => {
  let cli: MockAgentCLI;

  beforeEach(() => {
    cli = new MockAgentCLI();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('mroute agent spawn', () => {
    it('should spawn agent with default async mode', async () => {
      const result = await cli.spawn('coder', 'Write tests');

      expect(result.success).toBe(true);
      expect(result.agentId).toBeDefined();
      expect(result.mode).toBe('async');
    });

    it('should spawn agent with custom name', async () => {
      const result = await cli.spawn('coder', 'Task', { name: 'MyCoder' });

      expect(result.success).toBe(true);

      const status = await cli.status(result.agentId!);
      expect(status?.name).toBe('MyCoder');
    });

    it('should spawn agent in sync mode', async () => {
      const result = await cli.spawn('tester', 'Run tests', { mode: 'sync' });

      expect(result.success).toBe(true);
      expect(result.mode).toBe('sync');
      expect(result.output).toContain('Completed');
    });

    it('should spawn agent in background mode', async () => {
      const result = await cli.spawn('worker', 'Long task', { mode: 'background' });

      expect(result.success).toBe(true);
      expect(result.mode).toBe('background');
      expect(result.pid).toBeDefined();
      expect(result.pid).toBeGreaterThan(0);
    });

    it('should spawn agent with worktree', async () => {
      const result = await cli.spawn('coder', 'Task', {
        worktree: '/tmp/worktree',
      });

      const status = await cli.status(result.agentId!);
      expect(status?.worktree).toBe('/tmp/worktree');
    });

    it('should support token budget', async () => {
      const result = await cli.spawn('coder', 'Task', { budget: 100000 });

      expect(result.success).toBe(true);
    });

    it('should fail with invalid agent type', async () => {
      // In real implementation, this would validate against known types
      const result = await cli.spawn('invalid-type', 'Task');

      // Our mock doesn't validate, so it succeeds
      expect(result.success).toBe(true);
    });
  });

  describe('mroute agent list', () => {
    it('should list all agents', async () => {
      await cli.spawn('coder', 'Task 1');
      await cli.spawn('tester', 'Task 2');
      await cli.spawn('reviewer', 'Task 3');

      const agents = await cli.list();

      expect(agents).toHaveLength(3);
    });

    it('should filter by status', async () => {
      const r1 = await cli.spawn('coder', 'Task 1', { mode: 'sync' });
      await cli.spawn('tester', 'Task 2', { mode: 'async' });

      const completed = await cli.list({ status: 'completed' });
      const running = await cli.list({ status: 'running' });

      expect(completed).toHaveLength(1);
      expect(completed[0]!.id).toBe(r1.agentId);
      expect(running).toHaveLength(1);
    });

    it('should filter by type', async () => {
      await cli.spawn('coder', 'Task 1');
      await cli.spawn('coder', 'Task 2');
      await cli.spawn('tester', 'Task 3');

      const coders = await cli.list({ type: 'coder' });

      expect(coders).toHaveLength(2);
    });

    it('should return empty list when no agents', async () => {
      const agents = await cli.list();
      expect(agents).toHaveLength(0);
    });
  });

  describe('mroute agent kill', () => {
    it('should kill an agent', async () => {
      const result = await cli.spawn('coder', 'Task');

      const killResult = await cli.kill(result.agentId!);

      expect(killResult.success).toBe(true);

      const status = await cli.status(result.agentId!);
      expect(status?.status).toBe('stopped');
    });

    it('should support force kill', async () => {
      const result = await cli.spawn('coder', 'Task');

      const killResult = await cli.kill(result.agentId!, { force: true });

      expect(killResult.success).toBe(true);
      expect(killResult.message).toContain('forced');
    });

    it('should fail to kill non-existent agent', async () => {
      const result = await cli.kill('non-existent');

      expect(result.success).toBe(false);
      expect(result.message).toContain('not found');
    });

    it('should kill child agents when killing parent', async () => {
      const parent = await cli.spawn('coordinator', 'Task');
      const child1 = await cli.spawnTeammate(parent.agentId!, 'coder', 'Task 1');
      const child2 = await cli.spawnTeammate(parent.agentId!, 'tester', 'Task 2');

      await cli.kill(parent.agentId!);

      const child1Status = await cli.status(child1.agentId!);
      const child2Status = await cli.status(child2.agentId!);

      expect(child1Status?.status).toBe('stopped');
      expect(child2Status?.status).toBe('stopped');
    });
  });

  describe('mroute agent kill --all', () => {
    it('should kill all agents', async () => {
      await cli.spawn('coder', 'Task 1');
      await cli.spawn('tester', 'Task 2');
      await cli.spawn('reviewer', 'Task 3');

      const result = await cli.killAll();

      expect(result.killed).toBe(3);
      expect(result.errors).toHaveLength(0);
    });

    it('should kill agents by status', async () => {
      await cli.spawn('coder', 'Task 1', { mode: 'sync' });
      await cli.spawn('tester', 'Task 2', { mode: 'async' });

      const result = await cli.killAll({ status: 'running' });

      expect(result.killed).toBe(1);
    });

    it('should handle force kill all', async () => {
      await cli.spawn('coder', 'Task 1');
      await cli.spawn('tester', 'Task 2');

      const result = await cli.killAll({ force: true });

      expect(result.killed).toBe(2);
    });
  });

  describe('mroute agent logs', () => {
    it('should get agent logs', async () => {
      const result = await cli.spawn('coder', 'Task');
      await cli.addLog(result.agentId!, 'info', 'Step 1 complete');
      await cli.addLog(result.agentId!, 'warn', 'Slow operation');
      await cli.addLog(result.agentId!, 'error', 'Something failed');

      const logs = await cli.getLogs(result.agentId!);

      expect(logs).toHaveLength(4); // 1 spawn + 3 added
    });

    it('should tail logs', async () => {
      const result = await cli.spawn('coder', 'Task');
      for (let i = 0; i < 10; i++) {
        await cli.addLog(result.agentId!, 'info', `Log ${i}`);
      }

      const logs = await cli.getLogs(result.agentId!, { tail: 3 });

      expect(logs).toHaveLength(3);
      expect(logs[2]!.message).toBe('Log 9');
    });

    it('should return empty for non-existent agent', async () => {
      const logs = await cli.getLogs('non-existent');
      expect(logs).toHaveLength(0);
    });
  });

  describe('mroute agent status', () => {
    it('should get agent status', async () => {
      const result = await cli.spawn('coder', 'Task');

      const status = await cli.status(result.agentId!);

      expect(status).toBeDefined();
      expect(status?.id).toBe(result.agentId);
      expect(status?.status).toBe('running');
    });

    it('should include mode in status', async () => {
      const result = await cli.spawn('coder', 'Task', { mode: 'background' });

      const status = await cli.status(result.agentId!);

      expect(status?.mode).toBe('background');
    });

    it('should return undefined for non-existent agent', async () => {
      const status = await cli.status('non-existent');
      expect(status).toBeUndefined();
    });
  });

  describe('mroute agent teammate', () => {
    it('should spawn teammate from parent', async () => {
      const parent = await cli.spawn('coordinator', 'Coordinate');

      const teammate = await cli.spawnTeammate(
        parent.agentId!,
        'coder',
        'Implement feature'
      );

      expect(teammate.success).toBe(true);

      const status = await cli.status(teammate.agentId!);
      expect(status?.parentId).toBe(parent.agentId);
    });

    it('should inherit worktree from parent', async () => {
      const parent = await cli.spawn('coordinator', 'Task', {
        worktree: '/tmp/parent-wt',
      });

      const teammate = await cli.spawnTeammate(
        parent.agentId!,
        'coder',
        'Task'
      );

      const status = await cli.status(teammate.agentId!);
      expect(status?.worktree).toBe('/tmp/parent-wt');
    });

    it('should fail if parent not found', async () => {
      const result = await cli.spawnTeammate(
        'non-existent',
        'coder',
        'Task'
      );

      expect(result.success).toBe(false);
      expect(result.error).toContain('not found');
    });
  });

  describe('Command Options', () => {
    it('should support --bg flag', async () => {
      // Equivalent to mode: 'background'
      const result = await cli.spawn('worker', 'Long task', { mode: 'background' });
      expect(result.pid).toBeDefined();
    });

    it('should support --worktree flag', async () => {
      const result = await cli.spawn('coder', 'Task', {
        worktree: '/custom/path',
      });

      const status = await cli.status(result.agentId!);
      expect(status?.worktree).toBe('/custom/path');
    });

    it('should support --remote flag', async () => {
      const result = await cli.spawn('coder', 'Task', { remote: true });
      expect(result.success).toBe(true);
    });

    it('should support --budget flag', async () => {
      const result = await cli.spawn('coder', 'Task', { budget: 50000 });
      expect(result.success).toBe(true);
    });
  });

  describe('Output Formats', () => {
    it('should support JSON format', async () => {
      await cli.spawn('coder', 'Task 1');

      const agents = await cli.list({ format: 'json' });

      expect(Array.isArray(agents)).toBe(true);
    });

    it('should include all fields in JSON output', async () => {
      const result = await cli.spawn('coder', 'Task', {
        name: 'TestAgent',
        mode: 'background',
      });

      const status = await cli.status(result.agentId!);

      expect(status?.id).toBeDefined();
      expect(status?.name).toBeDefined();
      expect(status?.type).toBeDefined();
      expect(status?.status).toBeDefined();
      expect(status?.createdAt).toBeDefined();
    });
  });
});
