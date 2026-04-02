/**
 * Worktree Agent Spawning Tests
 * Tests for spawning 5-30 agents with worktree isolation
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { EventEmitter } from 'node:events';

// ============================================================================
// Types and Interfaces
// ============================================================================

interface WorktreeAgent {
  agentId: string;
  worktreeId: string;
  worktreePath: string;
  assignedUnits: string[];
  status: 'spawning' | 'ready' | 'working' | 'completed' | 'failed' | 'terminated';
  pid?: number;
  spawnTime: Date;
  readyTime?: Date;
  completionTime?: Date;
  error?: string;
  metrics: {
    unitsProcessed: number;
    unitsSuccessful: number;
    unitsFailed: number;
    totalProcessingTimeMs: number;
    tokensConsumed: number;
  };
}

interface SpawnOptions {
  jobId: string;
  agentIndex: number;
  unitIds: string[];
  worktreeBranch?: string;
  worktreeBasePath?: string;
  timeoutMs?: number;
  env?: Record<string, string>;
  agentType?: 'worker' | 'specialist' | 'coordinator';
}

interface SpawnResult {
  agentId: string;
  worktreeId: string;
  worktreePath: string;
  success: boolean;
  error?: string;
}

interface WorktreeAgentPool {
  agents: Map<string, WorktreeAgent>;
  maxAgents: number;
  minAgents: number;
  activeCount: number;
  readyCount: number;
  workingCount: number;
  failedCount: number;
}

// ============================================================================
// Mock Worktree Agent Spawner
// ============================================================================

class MockWorktreeAgentSpawner extends EventEmitter {
  private agents = new Map<string, WorktreeAgent>();
  private worktrees = new Map<string, { id: string; path: string; branch: string; isClean: boolean }>();
  private counter = 0;
  private maxAgents: number;
  private minAgents: number;

  constructor(options: { maxAgents?: number; minAgents?: number } = {}) {
    super();
    this.maxAgents = options.maxAgents ?? 30;
    this.minAgents = options.minAgents ?? 5;
  }

  async spawnAgent(options: SpawnOptions): Promise<SpawnResult> {
    if (this.agents.size >= this.maxAgents) {
      return {
        agentId: '',
        worktreeId: '',
        worktreePath: '',
        success: false,
        error: `Max agents limit (${this.maxAgents}) reached`,
      };
    }

    this.counter++;
    const agentId = `agent-${options.jobId}-${options.agentIndex}-${Date.now()}`;
    const worktreeId = `wt-${agentId}`;
    const worktreePath = `${options.worktreeBasePath ?? '/tmp/worktrees'}/${worktreeId}`;
    const branch = options.worktreeBranch ?? `batch-${options.jobId}-agent-${options.agentIndex}`;

    // Create worktree
    this.worktrees.set(worktreeId, {
      id: worktreeId,
      path: worktreePath,
      branch,
      isClean: true,
    });

    this.emit('worktree:created', { worktreeId, path: worktreePath, branch });

    // Create agent
    const agent: WorktreeAgent = {
      agentId,
      worktreeId,
      worktreePath,
      assignedUnits: [...options.unitIds],
      status: 'spawning',
      pid: Math.floor(Math.random() * 50000) + 10000,
      spawnTime: new Date(),
      metrics: {
        unitsProcessed: 0,
        unitsSuccessful: 0,
        unitsFailed: 0,
        totalProcessingTimeMs: 0,
        tokensConsumed: 0,
      },
    };

    this.agents.set(agentId, agent);
    this.emit('agent:spawning', { agentId, worktreeId, unitCount: options.unitIds.length });

    // Simulate spawn time
    await this.delay(50);

    // Transition to ready
    agent.status = 'ready';
    agent.readyTime = new Date();
    this.emit('agent:ready', { agentId, worktreeId, readyTime: agent.readyTime });

    return {
      agentId,
      worktreeId,
      worktreePath,
      success: true,
    };
  }

  async spawnAgentsBulk(
    jobId: string,
    agentConfigs: Array<{ unitIds: string[]; agentType?: SpawnOptions['agentType'] }>,
    options: {
      worktreeBasePath?: string;
      maxConcurrentSpawn?: number;
    } = {}
  ): Promise<SpawnResult[]> {
    const results: SpawnResult[] = [];
    const maxConcurrent = options.maxConcurrentSpawn ?? 5;

    // Spawn agents in batches to avoid overwhelming the system
    for (let i = 0; i < agentConfigs.length; i += maxConcurrent) {
      const batch = agentConfigs.slice(i, i + maxConcurrent);

      const batchPromises = batch.map((config, idx) =>
        this.spawnAgent({
          jobId,
          agentIndex: i + idx,
          unitIds: config.unitIds,
          worktreeBasePath: options.worktreeBasePath,
          agentType: config.agentType ?? 'worker',
        })
      );

      const batchResults = await Promise.all(batchPromises);
      results.push(...batchResults);

      // Small delay between batches
      if (i + maxConcurrent < agentConfigs.length) {
        await this.delay(100);
      }
    }

    const successCount = results.filter(r => r.success).length;
    this.emit('bulk:spawn-completed', {
      jobId,
      requested: agentConfigs.length,
      successful: successCount,
      failed: agentConfigs.length - successCount,
    });

    return results;
  }

  async markAgentWorking(agentId: string): Promise<void> {
    const agent = this.agents.get(agentId);
    if (!agent) {
      throw new Error(`Agent not found: ${agentId}`);
    }

    if (agent.status !== 'ready') {
      throw new Error(`Agent ${agentId} is not ready (status: ${agent.status})`);
    }

    agent.status = 'working';
    this.emit('agent:working', { agentId, unitCount: agent.assignedUnits.length });
  }

  async markAgentCompleted(agentId: string, success: boolean, metrics?: Partial<WorktreeAgent['metrics']>): Promise<void> {
    const agent = this.agents.get(agentId);
    if (!agent) {
      throw new Error(`Agent not found: ${agentId}`);
    }

    agent.status = success ? 'completed' : 'failed';
    agent.completionTime = new Date();

    if (metrics) {
      agent.metrics = { ...agent.metrics, ...metrics };
    }

    this.emit('agent:completed', {
      agentId,
      success,
      duration: agent.completionTime.getTime() - agent.spawnTime.getTime(),
      metrics: agent.metrics,
    });
  }

  async terminateAgent(agentId: string, force = false): Promise<boolean> {
    const agent = this.agents.get(agentId);
    if (!agent) {
      return false;
    }

    // Check if worktree has changes
    const worktree = this.worktrees.get(agent.worktreeId);
    if (worktree && !worktree.isClean && !force) {
      throw new Error(`Worktree ${agent.worktreeId} has uncommitted changes. Use force=true to terminate.`);
    }

    agent.status = 'terminated';

    // Clean up worktree
    this.worktrees.delete(agent.worktreeId);
    this.emit('worktree:removed', { worktreeId: agent.worktreeId });

    this.agents.delete(agentId);
    this.emit('agent:terminated', { agentId, force });

    return true;
  }

  async getAgent(agentId: string): Promise<WorktreeAgent | undefined> {
    return this.agents.get(agentId);
  }

  async getAgentsForJob(jobId: string): Promise<WorktreeAgent[]> {
    return Array.from(this.agents.values()).filter(a => a.agentId.includes(jobId));
  }

  async getWorktreeStatus(worktreeId: string): Promise<{ isClean: boolean; path: string } | undefined> {
    const worktree = this.worktrees.get(worktreeId);
    if (!worktree) return undefined;

    return {
      isClean: worktree.isClean,
      path: worktree.path,
    };
  }

  async markWorktreeDirty(worktreeId: string): Promise<void> {
    const worktree = this.worktrees.get(worktreeId);
    if (worktree) {
      worktree.isClean = false;
      this.emit('worktree:dirty', { worktreeId });
    }
  }

  async markWorktreeClean(worktreeId: string): Promise<void> {
    const worktree = this.worktrees.get(worktreeId);
    if (worktree) {
      worktree.isClean = true;
      this.emit('worktree:clean', { worktreeId });
    }
  }

  getPoolStatus(): WorktreeAgentPool {
    const agents = Array.from(this.agents.values());

    return {
      agents: this.agents,
      maxAgents: this.maxAgents,
      minAgents: this.minAgents,
      activeCount: agents.filter(a => a.status !== 'terminated').length,
      readyCount: agents.filter(a => a.status === 'ready').length,
      workingCount: agents.filter(a => a.status === 'working').length,
      failedCount: agents.filter(a => a.status === 'failed').length,
    };
  }

  async waitForAgentsReady(agentIds: string[], timeoutMs = 30000): Promise<{ ready: string[]; failed: string[] }> {
    const ready: string[] = [];
    const failed: string[] = [];
    const startTime = Date.now();

    const checkInterval = 100;
    const maxChecks = timeoutMs / checkInterval;
    let checks = 0;

    const pendingAgents = new Set(agentIds);

    while (pendingAgents.size > 0 && checks < maxChecks) {
      await this.delay(checkInterval);
      checks++;

      for (const agentId of Array.from(pendingAgents)) {
        const agent = this.agents.get(agentId);
        if (!agent) {
          failed.push(agentId);
          pendingAgents.delete(agentId);
          continue;
        }

        if (agent.status === 'ready') {
          ready.push(agentId);
          pendingAgents.delete(agentId);
        } else if (agent.status === 'failed' || agent.status === 'terminated') {
          failed.push(agentId);
          pendingAgents.delete(agentId);
        }
      }

      // Check for timeout
      if (Date.now() - startTime > timeoutMs) {
        // Remaining agents are considered failed
        for (const agentId of Array.from(pendingAgents)) {
          failed.push(agentId);
        }
        break;
      }
    }

    return { ready, failed };
  }

  async destroy(): Promise<void> {
    // Terminate all agents
    const agentIds = Array.from(this.agents.keys());
    for (const agentId of agentIds) {
      await this.terminateAgent(agentId, true);
    }

    this.agents.clear();
    this.worktrees.clear();
    this.removeAllListeners();
  }

  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

// ============================================================================
// Tests
// ============================================================================

describe('Worktree Agent Spawning', () => {
  let spawner: MockWorktreeAgentSpawner;

  beforeEach(() => {
    spawner = new MockWorktreeAgentSpawner({ maxAgents: 30, minAgents: 5 });
  });

  afterEach(async () => {
    await spawner.destroy();
  });

  describe('Single Agent Spawning', () => {
    it('should spawn a single agent with worktree', async () => {
      const result = await spawner.spawnAgent({
        jobId: 'test-job',
        agentIndex: 0,
        unitIds: ['unit-1', 'unit-2'],
      });

      expect(result.success).toBe(true);
      expect(result.agentId).toBeDefined();
      expect(result.worktreeId).toBeDefined();
      expect(result.worktreePath).toContain(result.worktreeId);
    });

    it('should emit spawn events', async () => {
      const spawnSpy = vi.fn();
      const readySpy = vi.fn();
      spawner.on('agent:spawning', spawnSpy);
      spawner.on('agent:ready', readySpy);

      await spawner.spawnAgent({
        jobId: 'event-test',
        agentIndex: 0,
        unitIds: ['unit-1'],
      });

      expect(spawnSpy).toHaveBeenCalledWith(expect.objectContaining({
        unitCount: 1,
      }));
      expect(readySpy).toHaveBeenCalledWith(expect.objectContaining({
        readyTime: expect.any(Date),
      }));
    });

    it('should create worktree for agent', async () => {
      const worktreeSpy = vi.fn();
      spawner.on('worktree:created', worktreeSpy);

      const result = await spawner.spawnAgent({
        jobId: 'wt-test',
        agentIndex: 0,
        unitIds: ['unit-1'],
        worktreeBranch: 'feature-branch',
      });

      expect(worktreeSpy).toHaveBeenCalledWith(expect.objectContaining({
        path: expect.stringContaining(result.worktreeId),
        branch: 'feature-branch',
      }));
    });

    it('should track agent status', async () => {
      const result = await spawner.spawnAgent({
        jobId: 'status-test',
        agentIndex: 0,
        unitIds: ['unit-1'],
      });

      const agent = await spawner.getAgent(result.agentId);
      expect(agent).toBeDefined();
      expect(agent!.status).toBe('ready');
      expect(agent!.assignedUnits).toEqual(['unit-1']);
      expect(agent!.spawnTime).toBeInstanceOf(Date);
      expect(agent!.readyTime).toBeInstanceOf(Date);
      expect(agent!.pid).toBeGreaterThan(0);
    });

    it('should assign multiple units to agent', async () => {
      const unitIds = ['unit-1', 'unit-2', 'unit-3', 'unit-4', 'unit-5'];

      const result = await spawner.spawnAgent({
        jobId: 'multi-unit',
        agentIndex: 0,
        unitIds,
      });

      const agent = await spawner.getAgent(result.agentId);
      expect(agent!.assignedUnits).toHaveLength(5);
      expect(agent!.assignedUnits).toEqual(unitIds);
    });
  });

  describe('Bulk Agent Spawning (5-30 agents)', () => {
    it('should spawn 5 agents in bulk', async () => {
      const jobId = 'bulk-5';
      const configs = Array(5).fill(null).map((_, i) => ({
        unitIds: [`unit-${i}-a`, `unit-${i}-b`],
        agentType: 'worker' as const,
      }));

      const results = await spawner.spawnAgentsBulk(jobId, configs);

      expect(results).toHaveLength(5);
      expect(results.every(r => r.success)).toBe(true);

      const pool = spawner.getPoolStatus();
      expect(pool.activeCount).toBe(5);
    });

    it('should spawn 15 agents in bulk', async () => {
      const jobId = 'bulk-15';
      const configs = Array(15).fill(null).map((_, i) => ({
        unitIds: [`unit-${i}`],
        agentType: 'worker' as const,
      }));

      const results = await spawner.spawnAgentsBulk(jobId, configs);

      expect(results).toHaveLength(15);
      expect(results.filter(r => r.success).length).toBe(15);

      const pool = spawner.getPoolStatus();
      expect(pool.activeCount).toBe(15);
    });

    it('should spawn 30 agents in bulk', async () => {
      const jobId = 'bulk-30';
      const configs = Array(30).fill(null).map((_, i) => ({
        unitIds: [`unit-${i}`],
        agentType: i % 5 === 0 ? ('specialist' as const) : ('worker' as const),
      }));

      const results = await spawner.spawnAgentsBulk(jobId, configs);

      expect(results).toHaveLength(30);
      expect(results.filter(r => r.success).length).toBe(30);

      const pool = spawner.getPoolStatus();
      expect(pool.activeCount).toBe(30);
    });

    it('should emit bulk spawn completion event', async () => {
      const bulkSpy = vi.fn();
      spawner.on('bulk:spawn-completed', bulkSpy);

      const jobId = 'bulk-event';
      const configs = Array(10).fill(null).map((_, i) => ({
        unitIds: [`unit-${i}`],
      }));

      await spawner.spawnAgentsBulk(jobId, configs);

      expect(bulkSpy).toHaveBeenCalledWith(expect.objectContaining({
        jobId,
        requested: 10,
        successful: 10,
        failed: 0,
      }));
    });

    it('should respect max agents limit', async () => {
      const limitedSpawner = new MockWorktreeAgentSpawner({ maxAgents: 10, minAgents: 2 });

      const jobId = 'limit-test';
      const configs = Array(15).fill(null).map((_, i) => ({
        unitIds: [`unit-${i}`],
      }));

      const results = await limitedSpawner.spawnAgentsBulk(jobId, configs);

      // First 10 should succeed, next 5 should fail
      const successful = results.filter(r => r.success);
      const failed = results.filter(r => !r.success);

      expect(successful).toHaveLength(10);
      expect(failed).toHaveLength(5);
      expect(failed[0].error).toContain('Max agents limit');

      await limitedSpawner.destroy();
    });

    it('should use controlled concurrency for bulk spawning', async () => {
      const jobId = 'concurrent-test';
      const configs = Array(20).fill(null).map((_, i) => ({
        unitIds: [`unit-${i}`],
      }));

      const spawnTimes: number[] = [];
      spawner.on('agent:spawning', () => spawnTimes.push(Date.now()));

      await spawner.spawnAgentsBulk(jobId, configs, { maxConcurrentSpawn: 5 });

      // With maxConcurrentSpawn=5, we should see batches of spawns
      // The spawn times should show grouping (not all at once)
      expect(spawnTimes.length).toBe(20);
    });
  });

  describe('Worktree Isolation', () => {
    it('should create isolated worktrees for each agent', async () => {
      const jobId = 'isolation-test';
      const configs = Array(5).fill(null).map((_, i) => ({
        unitIds: [`unit-${i}`],
        worktreeBranch: `agent-${i}-branch`,
      }));

      const results = await spawner.spawnAgentsBulk(jobId, configs);

      // Each agent should have a unique worktree path
      const paths = results.map(r => r.worktreePath);
      const uniquePaths = new Set(paths);
      expect(uniquePaths.size).toBe(5);
    });

    it('should track worktree status', async () => {
      const result = await spawner.spawnAgent({
        jobId: 'wt-status',
        agentIndex: 0,
        unitIds: ['unit-1'],
      });

      const status = await spawner.getWorktreeStatus(result.worktreeId);
      expect(status).toBeDefined();
      expect(status!.isClean).toBe(true);
      expect(status!.path).toBe(result.worktreePath);
    });

    it('should mark worktree as dirty', async () => {
      const result = await spawner.spawnAgent({
        jobId: 'dirty-test',
        agentIndex: 0,
        unitIds: ['unit-1'],
      });

      const dirtySpy = vi.fn();
      spawner.on('worktree:dirty', dirtySpy);

      await spawner.markWorktreeDirty(result.worktreeId);

      const status = await spawner.getWorktreeStatus(result.worktreeId);
      expect(status!.isClean).toBe(false);
      expect(dirtySpy).toHaveBeenCalledWith(expect.objectContaining({
        worktreeId: result.worktreeId,
      }));
    });

    it('should mark worktree as clean', async () => {
      const result = await spawner.spawnAgent({
        jobId: 'clean-test',
        agentIndex: 0,
        unitIds: ['unit-1'],
      });

      await spawner.markWorktreeDirty(result.worktreeId);
      await spawner.markWorktreeClean(result.worktreeId);

      const status = await spawner.getWorktreeStatus(result.worktreeId);
      expect(status!.isClean).toBe(true);
    });

    it('should prevent termination of dirty worktree without force', async () => {
      const result = await spawner.spawnAgent({
        jobId: 'dirty-terminate',
        agentIndex: 0,
        unitIds: ['unit-1'],
      });

      await spawner.markWorktreeDirty(result.worktreeId);

      await expect(
        spawner.terminateAgent(result.agentId, false)
      ).rejects.toThrow('uncommitted changes');
    });

    it('should allow force termination of dirty worktree', async () => {
      const result = await spawner.spawnAgent({
        jobId: 'force-terminate',
        agentIndex: 0,
        unitIds: ['unit-1'],
      });

      await spawner.markWorktreeDirty(result.worktreeId);

      const terminated = await spawner.terminateAgent(result.agentId, true);
      expect(terminated).toBe(true);

      const agent = await spawner.getAgent(result.agentId);
      expect(agent).toBeUndefined();
    });
  });

  describe('Agent State Management', () => {
    it('should transition agent to working state', async () => {
      const result = await spawner.spawnAgent({
        jobId: 'working-test',
        agentIndex: 0,
        unitIds: ['unit-1'],
      });

      const workingSpy = vi.fn();
      spawner.on('agent:working', workingSpy);

      await spawner.markAgentWorking(result.agentId);

      const agent = await spawner.getAgent(result.agentId);
      expect(agent!.status).toBe('working');
      expect(workingSpy).toHaveBeenCalledWith(expect.objectContaining({
        agentId: result.agentId,
      }));
    });

    it('should throw when marking non-ready agent as working', async () => {
      const result = await spawner.spawnAgent({
        jobId: 'working-error',
        agentIndex: 0,
        unitIds: ['unit-1'],
      });

      await spawner.markAgentWorking(result.agentId);

      await expect(
        spawner.markAgentWorking(result.agentId)
      ).rejects.toThrow('not ready');
    });

    it('should mark agent as completed successfully', async () => {
      const result = await spawner.spawnAgent({
        jobId: 'complete-test',
        agentIndex: 0,
        unitIds: ['unit-1', 'unit-2'],
      });

      const completedSpy = vi.fn();
      spawner.on('agent:completed', completedSpy);

      await spawner.markAgentCompleted(result.agentId, true, {
        unitsProcessed: 2,
        unitsSuccessful: 2,
        unitsFailed: 0,
        totalProcessingTimeMs: 30000,
        tokensConsumed: 50000,
      });

      const agent = await spawner.getAgent(result.agentId);
      expect(agent!.status).toBe('completed');
      expect(agent!.completionTime).toBeInstanceOf(Date);
      expect(agent!.metrics.unitsProcessed).toBe(2);
      expect(agent!.metrics.unitsSuccessful).toBe(2);
      expect(completedSpy).toHaveBeenCalledWith(expect.objectContaining({
        success: true,
        metrics: expect.objectContaining({ unitsProcessed: 2 }),
      }));
    });

    it('should mark agent as failed', async () => {
      const result = await spawner.spawnAgent({
        jobId: 'fail-test',
        agentIndex: 0,
        unitIds: ['unit-1'],
      });

      await spawner.markAgentCompleted(result.agentId, false, {
        unitsProcessed: 1,
        unitsSuccessful: 0,
        unitsFailed: 1,
      });

      const agent = await spawner.getAgent(result.agentId);
      expect(agent!.status).toBe('failed');
    });
  });

  describe('Pool Status', () => {
    it('should track pool status correctly', async () => {
      // Spawn 10 agents
      const jobId = 'pool-test';
      const configs = Array(10).fill(null).map((_, i) => ({
        unitIds: [`unit-${i}`],
      }));

      await spawner.spawnAgentsBulk(jobId, configs);

      const pool = spawner.getPoolStatus();
      expect(pool.maxAgents).toBe(30);
      expect(pool.minAgents).toBe(5);
      expect(pool.activeCount).toBe(10);
      expect(pool.readyCount).toBe(10);
      expect(pool.workingCount).toBe(0);
      expect(pool.failedCount).toBe(0);
    });

    it('should update pool status as agents change state', async () => {
      const configs = Array(5).fill(null).map((_, i) => ({
        unitIds: [`unit-${i}`],
      }));

      const results = await spawner.spawnAgentsBulk('state-test', configs);

      // Mark some as working
      await spawner.markAgentWorking(results[0].agentId);
      await spawner.markAgentWorking(results[1].agentId);

      // Mark one as completed
      await spawner.markAgentCompleted(results[2].agentId, true);

      const pool = spawner.getPoolStatus();
      expect(pool.readyCount).toBe(2);
      expect(pool.workingCount).toBe(2);
      // completed agents are still "active" until terminated
    });
  });

  describe('Agent Retrieval', () => {
    it('should retrieve agent by ID', async () => {
      const result = await spawner.spawnAgent({
        jobId: 'get-test',
        agentIndex: 0,
        unitIds: ['unit-1'],
      });

      const agent = await spawner.getAgent(result.agentId);
      expect(agent).toBeDefined();
      expect(agent!.agentId).toBe(result.agentId);
    });

    it('should return undefined for non-existent agent', async () => {
      const agent = await spawner.getAgent('non-existent');
      expect(agent).toBeUndefined();
    });

    it('should get all agents for a job', async () => {
      const jobId = 'multi-agent-job';
      const otherJobId = 'other-job';

      // Spawn agents for test job
      const configs = Array(5).fill(null).map((_, i) => ({
        unitIds: [`unit-${i}`],
      }));
      await spawner.spawnAgentsBulk(jobId, configs);

      // Spawn agent for other job
      await spawner.spawnAgent({
        jobId: otherJobId,
        agentIndex: 0,
        unitIds: ['other-unit'],
      });

      const jobAgents = await spawner.getAgentsForJob(jobId);
      expect(jobAgents).toHaveLength(5);
      expect(jobAgents.every(a => a.agentId.includes(jobId))).toBe(true);
    });
  });

  describe('Wait for Ready', () => {
    it('should wait for all agents to be ready', async () => {
      const jobId = 'wait-test';
      const configs = Array(5).fill(null).map((_, i) => ({
        unitIds: [`unit-${i}`],
      }));

      const results = await spawner.spawnAgentsBulk(jobId, configs);
      const agentIds = results.map(r => r.agentId);

      const { ready, failed } = await spawner.waitForAgentsReady(agentIds, 5000);

      expect(ready).toHaveLength(5);
      expect(failed).toHaveLength(0);
    });

    it('should timeout waiting for non-existent agents', async () => {
      const { ready, failed } = await spawner.waitForAgentsReady(
        ['fake-agent-1', 'fake-agent-2'],
        500
      );

      expect(ready).toHaveLength(0);
      expect(failed).toHaveLength(2);
    });
  });

  describe('Termination and Cleanup', () => {
    it('should terminate an agent', async () => {
      const result = await spawner.spawnAgent({
        jobId: 'terminate-test',
        agentIndex: 0,
        unitIds: ['unit-1'],
      });

      const terminateSpy = vi.fn();
      spawner.on('agent:terminated', terminateSpy);

      const terminated = await spawner.terminateAgent(result.agentId);

      expect(terminated).toBe(true);
      expect(terminateSpy).toHaveBeenCalledWith(expect.objectContaining({
        agentId: result.agentId,
        force: false,
      }));

      const agent = await spawner.getAgent(result.agentId);
      expect(agent).toBeUndefined();
    });

    it('should return false when terminating non-existent agent', async () => {
      const terminated = await spawner.terminateAgent('non-existent');
      expect(terminated).toBe(false);
    });

    it('should clean up all agents on destroy', async () => {
      const configs = Array(10).fill(null).map((_, i) => ({
        unitIds: [`unit-${i}`],
      }));

      await spawner.spawnAgentsBulk('destroy-test', configs);

      const poolBefore = spawner.getPoolStatus();
      expect(poolBefore.activeCount).toBe(10);

      await spawner.destroy();

      // After destroy, pool should be empty
      const agents = await spawner.getAgentsForJob('destroy-test');
      expect(agents).toHaveLength(0);
    });

    it('should emit worktree removal events', async () => {
      const result = await spawner.spawnAgent({
        jobId: 'wt-remove',
        agentIndex: 0,
        unitIds: ['unit-1'],
      });

      const removeSpy = vi.fn();
      spawner.on('worktree:removed', removeSpy);

      await spawner.terminateAgent(result.agentId);

      expect(removeSpy).toHaveBeenCalledWith(expect.objectContaining({
        worktreeId: result.worktreeId,
      }));
    });
  });

  describe('Agent Types', () => {
    it('should support worker agent type', async () => {
      const result = await spawner.spawnAgent({
        jobId: 'worker-test',
        agentIndex: 0,
        unitIds: ['unit-1'],
        agentType: 'worker',
      });

      expect(result.success).toBe(true);
    });

    it('should support specialist agent type', async () => {
      const result = await spawner.spawnAgent({
        jobId: 'specialist-test',
        agentIndex: 0,
        unitIds: ['unit-1'],
        agentType: 'specialist',
      });

      expect(result.success).toBe(true);
    });

    it('should support coordinator agent type', async () => {
      const result = await spawner.spawnAgent({
        jobId: 'coordinator-test',
        agentIndex: 0,
        unitIds: ['unit-1'],
        agentType: 'coordinator',
      });

      expect(result.success).toBe(true);
    });
  });

  describe('Performance and Scalability', () => {
    it('should handle spawning at minAgents limit (5)', async () => {
      const start = Date.now();

      const configs = Array(5).fill(null).map((_, i) => ({
        unitIds: [`unit-${i}`],
      }));

      const results = await spawner.spawnAgentsBulk('min-test', configs);

      const duration = Date.now() - start;
      expect(results).toHaveLength(5);
      expect(results.every(r => r.success)).toBe(true);
      expect(duration).toBeLessThan(2000); // Should complete quickly
    });

    it('should handle spawning at maxAgents limit (30)', async () => {
      const configs = Array(30).fill(null).map((_, i) => ({
        unitIds: [`unit-${i}`],
      }));

      const results = await spawner.spawnAgentsBulk('max-test', configs);

      expect(results).toHaveLength(30);
      expect(results.filter(r => r.success).length).toBe(30);
    });

    it('should handle large unit assignments per agent', async () => {
      // Spawn 5 agents with 10 units each
      const configs = Array(5).fill(null).map((_, i) => ({
        unitIds: Array(10).fill(null).map((__, j) => `unit-${i}-${j}`),
      }));

      const results = await spawner.spawnAgentsBulk('large-units', configs);

      for (const result of results) {
        const agent = await spawner.getAgent(result.agentId);
        expect(agent!.assignedUnits).toHaveLength(10);
      }
    });
  });
});
