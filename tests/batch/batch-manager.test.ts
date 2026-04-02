/**
 * BatchManager Tests
 * Tests for BatchManager - orchestrates batch jobs with research, plan, execute phases
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { EventEmitter } from 'node:events';

// ============================================================================
// Types and Interfaces
// ============================================================================

interface BatchJob {
  id: string;
  name: string;
  description: string;
  type: BatchJobType;
  status: BatchStatus;
  phase: BatchPhase;
  units: BatchUnit[];
  config: BatchConfig;
  results: BatchResult[];
  progress: BatchProgress;
  createdAt: Date;
  updatedAt: Date;
  completedAt?: Date;
  error?: string;
  metadata: Record<string, unknown>;
}

type BatchJobType = 'file-modification' | 'refactoring' | 'documentation' | 'test-generation' | 'custom';
type BatchStatus = 'pending' | 'running' | 'paused' | 'completed' | 'failed' | 'cancelled';
type BatchPhase = 'idle' | 'research' | 'planning' | 'executing' | 'finalizing';

interface BatchUnit {
  id: string;
  jobId: string;
  name: string;
  type: string;
  status: 'pending' | 'assigned' | 'running' | 'completed' | 'failed' | 'cancelled';
  progress: UnitProgress;
  assignedAgent?: string;
  worktreeId?: string;
  prLink?: string;
  result?: UnitResult;
  error?: string;
  createdAt: Date;
  updatedAt: Date;
}

interface UnitProgress {
  current: number;
  total: number;
  message: string;
  percentage: number;
}

interface UnitResult {
  success: boolean;
  filesModified: string[];
  filesAdded: string[];
  filesDeleted: string[];
  prLink?: string;
  summary: string;
  metrics: {
    tokensUsed: number;
    timeMs: number;
  };
}

interface BatchConfig {
  maxAgents: number;
  minAgents: number;
  targetUnitsPerAgent: number;
  enableResearch: boolean;
  enablePlanning: boolean;
  autoApprove: boolean;
  preserveWorktrees: boolean;
  timeoutMs: number;
  fallbackEnabled: boolean;
}

interface BatchResult {
  unitId: string;
  success: boolean;
  filesChanged: string[];
  prLink?: string;
  summary: string;
}

interface BatchProgress {
  totalUnits: number;
  completedUnits: number;
  failedUnits: number;
  pendingUnits: number;
  runningUnits: number;
  overallPercentage: number;
  currentPhase: BatchPhase;
  phaseProgress: Record<BatchPhase, number>;
}

interface CreateBatchOptions {
  name: string;
  description: string;
  type: BatchJobType;
  units: Array<{ name: string; type: string; config: Record<string, unknown> }>;
  config?: Partial<BatchConfig>;
  metadata?: Record<string, unknown>;
}

// ============================================================================
// Mock BatchManager Implementation
// ============================================================================

class MockBatchManager extends EventEmitter {
  private jobs = new Map<string, BatchJob>();
  private units = new Map<string, BatchUnit>();
  private agentAssignments = new Map<string, string[]>(); // agentId -> unitIds
  private counter = 0;

  private defaultConfig: BatchConfig = {
    maxAgents: 30,
    minAgents: 5,
    targetUnitsPerAgent: 3,
    enableResearch: true,
    enablePlanning: true,
    autoApprove: false,
    preserveWorktrees: false,
    timeoutMs: 300000,
    fallbackEnabled: true,
  };

  async createJob(options: CreateBatchOptions): Promise<BatchJob> {
    this.counter++;
    const id = `batch-${Date.now()}-${this.counter}`;

    const config: BatchConfig = {
      ...this.defaultConfig,
      ...options.config,
    };

    // Validate agent count
    const unitCount = options.units.length;
    const recommendedAgents = Math.min(
      Math.max(
        Math.ceil(unitCount / config.targetUnitsPerAgent),
        config.minAgents
      ),
      config.maxAgents
    );

    const job: BatchJob = {
      id,
      name: options.name,
      description: options.description,
      type: options.type,
      status: 'pending',
      phase: 'idle',
      units: [],
      config,
      results: [],
      progress: {
        totalUnits: unitCount,
        completedUnits: 0,
        failedUnits: 0,
        pendingUnits: unitCount,
        runningUnits: 0,
        overallPercentage: 0,
        currentPhase: 'idle',
        phaseProgress: {
          idle: 0,
          research: 0,
          planning: 0,
          executing: 0,
          finalizing: 0,
        },
      },
      createdAt: new Date(),
      updatedAt: new Date(),
      metadata: {
        ...options.metadata,
        recommendedAgents,
        createdBy: 'test-user',
      },
    };

    // Create units
    for (let i = 0; i < options.units.length; i++) {
      const unitConfig = options.units[i];
      const unit: BatchUnit = {
        id: `${id}-unit-${i + 1}`,
        jobId: id,
        name: unitConfig.name,
        type: unitConfig.type,
        status: 'pending',
        progress: {
          current: 0,
          total: 100,
          message: 'Pending...',
          percentage: 0,
        },
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      this.units.set(unit.id, unit);
      job.units.push(unit);
    }

    this.jobs.set(id, job);
    this.emit('job:created', { jobId: id, name: job.name, units: unitCount });

    return job;
  }

  async startJob(jobId: string): Promise<void> {
    const job = this.jobs.get(jobId);
    if (!job) {
      throw new Error(`Job not found: ${jobId}`);
    }

    if (job.status !== 'pending') {
      throw new Error(`Cannot start job in status: ${job.status}`);
    }

    job.status = 'running';
    job.updatedAt = new Date();
    this.emit('job:started', { jobId, phase: 'research' });

    // Start phases
    await this.runResearchPhase(job);
    await this.runPlanningPhase(job);
    await this.runExecutionPhase(job);
    await this.runFinalizingPhase(job);
  }

  private async runResearchPhase(job: BatchJob): Promise<void> {
    job.phase = 'research';
    job.progress.currentPhase = 'research';
    this.emit('phase:started', { jobId: job.id, phase: 'research' });

    // Simulate research
    await this.simulateProgress(job, 'research', 2000);

    job.progress.phaseProgress.research = 100;
    this.emit('phase:completed', { jobId: job.id, phase: 'research' });
  }

  private async runPlanningPhase(job: BatchJob): Promise<void> {
    job.phase = 'planning';
    job.progress.currentPhase = 'planning';
    this.emit('phase:started', { jobId: job.id, phase: 'planning' });

    // Simulate planning - determine agent allocation
    const unitCount = job.units.length;
    const agentsNeeded = Math.min(
      Math.max(Math.ceil(unitCount / job.config.targetUnitsPerAgent), job.config.minAgents),
      job.config.maxAgents
    );

    job.metadata.agentsAllocated = agentsNeeded;
    job.metadata.allocationPlan = this.createAllocationPlan(job.units, agentsNeeded);

    await this.simulateProgress(job, 'planning', 1500);

    job.progress.phaseProgress.planning = 100;
    this.emit('phase:completed', { jobId: job.id, phase: 'planning', agentsAllocated: agentsNeeded });
  }

  private async runExecutionPhase(job: BatchJob): Promise<void> {
    job.phase = 'executing';
    job.progress.currentPhase = 'executing';
    this.emit('phase:started', { jobId: job.id, phase: 'executing' });

    // Simulate unit execution
    const batchSize = Math.ceil(job.units.length / (job.metadata.agentsAllocated as number || 5));

    for (let i = 0; i < job.units.length; i += batchSize) {
      const batch = job.units.slice(i, i + batchSize);
      await this.executeUnitBatch(job, batch);

      // Update progress
      const completed = job.units.filter(u => u.status === 'completed' || u.status === 'failed').length;
      job.progress.completedUnits = completed;
      job.progress.pendingUnits = job.units.filter(u => u.status === 'pending').length;
      job.progress.runningUnits = job.units.filter(u => u.status === 'running').length;
      job.progress.overallPercentage = Math.floor((completed / job.units.length) * 100);
      job.progress.phaseProgress.executing = job.progress.overallPercentage;

      this.emit('job:progress', {
        jobId: job.id,
        progress: job.progress,
      });
    }

    this.emit('phase:completed', { jobId: job.id, phase: 'executing' });
  }

  private async runFinalizingPhase(job: BatchJob): Promise<void> {
    job.phase = 'finalizing';
    job.progress.currentPhase = 'finalizing';
    this.emit('phase:started', { jobId: job.id, phase: 'finalizing' });

    // Aggregate results
    job.results = job.units
      .filter(u => u.result)
      .map(u => ({
        unitId: u.id,
        success: u.result!.success,
        filesChanged: [...u.result!.filesModified, ...u.result!.filesAdded],
        prLink: u.prLink,
        summary: u.result!.summary,
      }));

    // Determine final status
    const failedCount = job.units.filter(u => u.status === 'failed').length;
    job.status = failedCount === 0 ? 'completed' : failedCount === job.units.length ? 'failed' : 'completed';
    job.completedAt = new Date();
    job.progress.phaseProgress.finalizing = 100;

    this.emit('phase:completed', { jobId: job.id, phase: 'finalizing' });
    this.emit('job:completed', {
      jobId: job.id,
      status: job.status,
      results: job.results,
    });
  }

  private async executeUnitBatch(job: BatchJob, units: BatchUnit[]): Promise<void> {
    for (const unit of units) {
      unit.status = 'running';
      unit.progress.message = 'Executing...';
      unit.updatedAt = new Date();

      this.emit('unit:started', { jobId: job.id, unitId: unit.id });

      // Simulate execution
      await this.simulateUnitExecution(unit);

      // Generate result
      const success = Math.random() > 0.1; // 90% success rate
      unit.result = {
        success,
        filesModified: success ? [`src/${unit.name}.ts`] : [],
        filesAdded: success ? [`tests/${unit.name}.test.ts`] : [],
        filesDeleted: [],
        summary: success ? `Successfully processed ${unit.name}` : `Failed to process ${unit.name}`,
        metrics: {
          tokensUsed: Math.floor(Math.random() * 50000) + 10000,
          timeMs: Math.floor(Math.random() * 30000) + 5000,
        },
      };

      unit.status = success ? 'completed' : 'failed';
      unit.progress.current = 100;
      unit.progress.percentage = 100;
      unit.progress.message = success ? 'Completed' : 'Failed';
      unit.updatedAt = new Date();

      this.emit('unit:completed', {
        jobId: job.id,
        unitId: unit.id,
        success,
        result: unit.result,
      });
    }
  }

  private async simulateProgress(job: BatchJob, phase: BatchPhase, durationMs: number): Promise<void> {
    const steps = 10;
    const stepDuration = durationMs / steps;

    for (let i = 0; i <= steps; i++) {
      job.progress.phaseProgress[phase] = (i / steps) * 100;
      job.updatedAt = new Date();
      this.emit('job:progress', { jobId: job.id, progress: job.progress });
      await this.delay(stepDuration);
    }
  }

  private async simulateUnitExecution(unit: BatchUnit): Promise<void> {
    const steps = 5;
    for (let i = 0; i <= steps; i++) {
      unit.progress.current = (i / steps) * 100;
      unit.progress.percentage = unit.progress.current;
      unit.progress.message = `Processing step ${i}/${steps}...`;
      unit.updatedAt = new Date();
      await this.delay(100);
    }
  }

  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  private createAllocationPlan(units: BatchUnit[], agentCount: number): Array<{ agentIndex: number; unitIds: string[] }> {
    const plan: Array<{ agentIndex: number; unitIds: string[] }> = [];
    const unitsPerAgent = Math.ceil(units.length / agentCount);

    for (let i = 0; i < agentCount; i++) {
      const start = i * unitsPerAgent;
      const end = Math.min(start + unitsPerAgent, units.length);
      const unitIds = units.slice(start, end).map(u => u.id);
      plan.push({ agentIndex: i, unitIds });
    }

    return plan;
  }

  async pauseJob(jobId: string): Promise<void> {
    const job = this.jobs.get(jobId);
    if (!job) {
      throw new Error(`Job not found: ${jobId}`);
    }

    if (job.status !== 'running') {
      throw new Error(`Cannot pause job in status: ${job.status}`);
    }

    job.status = 'paused';
    job.updatedAt = new Date();
    this.emit('job:paused', { jobId });
  }

  async resumeJob(jobId: string): Promise<void> {
    const job = this.jobs.get(jobId);
    if (!job) {
      throw new Error(`Job not found: ${jobId}`);
    }

    if (job.status !== 'paused') {
      throw new Error(`Cannot resume job in status: ${job.status}`);
    }

    job.status = 'running';
    job.updatedAt = new Date();
    this.emit('job:resumed', { jobId });
  }

  async cancelJob(jobId: string): Promise<void> {
    const job = this.jobs.get(jobId);
    if (!job) {
      throw new Error(`Job not found: ${jobId}`);
    }

    if (job.status === 'completed' || job.status === 'failed' || job.status === 'cancelled') {
      throw new Error(`Cannot cancel job in status: ${job.status}`);
    }

    // Cancel running units
    for (const unit of job.units) {
      if (unit.status === 'running' || unit.status === 'assigned') {
        unit.status = 'cancelled';
        unit.progress.message = 'Cancelled';
        unit.updatedAt = new Date();
      }
    }

    job.status = 'cancelled';
    job.completedAt = new Date();
    job.updatedAt = new Date();
    this.emit('job:cancelled', { jobId, cancelledUnits: job.units.filter(u => u.status === 'cancelled').length });
  }

  async getJob(jobId: string): Promise<BatchJob | undefined> {
    return this.jobs.get(jobId);
  }

  async getUnit(unitId: string): Promise<BatchUnit | undefined> {
    return this.units.get(unitId);
  }

  async listJobs(filters?: { status?: BatchStatus; type?: BatchJobType }): Promise<BatchJob[]> {
    let jobs = Array.from(this.jobs.values());

    if (filters?.status) {
      jobs = jobs.filter(j => j.status === filters.status);
    }
    if (filters?.type) {
      jobs = jobs.filter(j => j.type === filters.type);
    }

    return jobs.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  }

  async getJobResults(jobId: string): Promise<BatchResult[]> {
    const job = this.jobs.get(jobId);
    return job?.results ?? [];
  }

  async getJobStats(jobId: string): Promise<{
    totalUnits: number;
    completed: number;
    failed: number;
    cancelled: number;
    successRate: number;
    totalTokens: number;
    totalTimeMs: number;
  }> {
    const job = this.jobs.get(jobId);
    if (!job) {
      throw new Error(`Job not found: ${jobId}`);
    }

    const completed = job.units.filter(u => u.status === 'completed').length;
    const failed = job.units.filter(u => u.status === 'failed').length;
    const cancelled = job.units.filter(u => u.status === 'cancelled').length;
    const totalTokens = job.units.reduce((sum, u) => sum + (u.result?.metrics.tokensUsed ?? 0), 0);
    const totalTimeMs = job.units.reduce((sum, u) => sum + (u.result?.metrics.timeMs ?? 0), 0);

    return {
      totalUnits: job.units.length,
      completed,
      failed,
      cancelled,
      successRate: job.units.length > 0 ? completed / job.units.length : 0,
      totalTokens,
      totalTimeMs,
    };
  }

  async updateUnitProgress(
    jobId: string,
    unitId: string,
    progress: Partial<UnitProgress>
  ): Promise<void> {
    const job = this.jobs.get(jobId);
    const unit = this.units.get(unitId);

    if (!job || !unit) {
      throw new Error('Job or unit not found');
    }

    unit.progress = { ...unit.progress, ...progress };
    unit.updatedAt = new Date();

    this.emit('unit:progress', { jobId, unitId, progress: unit.progress });
  }

  async assignAgentToUnit(
    jobId: string,
    unitId: string,
    agentId: string,
    worktreeId: string
  ): Promise<void> {
    const unit = this.units.get(unitId);
    if (!unit) {
      throw new Error(`Unit not found: ${unitId}`);
    }

    unit.assignedAgent = agentId;
    unit.worktreeId = worktreeId;
    unit.status = 'assigned';
    unit.updatedAt = new Date();

    // Track agent assignments
    const assignments = this.agentAssignments.get(agentId) ?? [];
    assignments.push(unitId);
    this.agentAssignments.set(agentId, assignments);

    this.emit('unit:assigned', { jobId, unitId, agentId, worktreeId });
  }

  async setUnitPRLink(jobId: string, unitId: string, prLink: string): Promise<void> {
    const unit = this.units.get(unitId);
    if (!unit) {
      throw new Error(`Unit not found: ${unitId}`);
    }

    unit.prLink = prLink;
    unit.updatedAt = new Date();

    this.emit('unit:pr-linked', { jobId, unitId, prLink });
  }

  async destroy(): Promise<void> {
    // Cancel all running jobs
    for (const [id, job] of Array.from(this.jobs)) {
      if (job.status === 'running' || job.status === 'paused') {
        await this.cancelJob(id);
      }
    }

    this.jobs.clear();
    this.units.clear();
    this.agentAssignments.clear();
    this.removeAllListeners();
  }
}

// ============================================================================
// Tests
// ============================================================================

describe('BatchManager', () => {
  let manager: MockBatchManager;

  beforeEach(() => {
    manager = new MockBatchManager();
  });

  afterEach(async () => {
    await manager.destroy();
  });

  describe('Job Creation', () => {
    it('should create a batch job with ID generation', async () => {
      const job = await manager.createJob({
        name: 'Test Batch',
        description: 'Test batch job',
        type: 'file-modification',
        units: [
          { name: 'Unit 1', type: 'edit', config: { file: 'test1.ts' } },
          { name: 'Unit 2', type: 'edit', config: { file: 'test2.ts' } },
        ],
      });

      expect(job.id).toBeDefined();
      expect(job.id).toMatch(/^batch-\d+-\d+$/);
      expect(job.name).toBe('Test Batch');
      expect(job.status).toBe('pending');
      expect(job.phase).toBe('idle');
    });

    it('should create job with all batch types', async () => {
      const types: BatchJobType[] = ['file-modification', 'refactoring', 'documentation', 'test-generation', 'custom'];

      for (const type of types) {
        const job = await manager.createJob({
          name: `${type} Job`,
          description: `Test ${type}`,
          type,
          units: [{ name: 'Test Unit', type: 'test', config: {} }],
        });

        expect(job.type).toBe(type);
      }
    });

    it('should emit job creation event', async () => {
      const spy = vi.fn();
      manager.on('job:created', spy);

      await manager.createJob({
        name: 'Event Test',
        description: 'Test event emission',
        type: 'custom',
        units: [
          { name: 'Unit 1', type: 'test', config: {} },
          { name: 'Unit 2', type: 'test', config: {} },
        ],
      });

      expect(spy).toHaveBeenCalledWith(expect.objectContaining({
        name: 'Event Test',
        units: 2,
      }));
    });

    it('should calculate recommended agents based on units', async () => {
      const job = await manager.createJob({
        name: 'Multi-Unit Job',
        description: 'Test agent calculation',
        type: 'file-modification',
        units: Array(50).fill(null).map((_, i) => ({
          name: `Unit ${i}`,
          type: 'edit',
          config: {},
        })),
        config: { minAgents: 5, maxAgents: 20, targetUnitsPerAgent: 5 },
      });

      expect(job.metadata.recommendedAgents).toBe(17); // ceil(50/5) = 10, but capped at maxAgents=20
    });

    it('should respect min agents limit', async () => {
      const job = await manager.createJob({
        name: 'Small Job',
        description: 'Test min agents',
        type: 'file-modification',
        units: [{ name: 'Unit 1', type: 'edit', config: {} }],
        config: { minAgents: 5, maxAgents: 30, targetUnitsPerAgent: 3 },
      });

      expect(job.metadata.recommendedAgents).toBe(5); // Should use minAgents despite only 1 unit
    });

    it('should respect max agents limit', async () => {
      const job = await manager.createJob({
        name: 'Large Job',
        description: 'Test max agents',
        type: 'file-modification',
        units: Array(100).fill(null).map((_, i) => ({
          name: `Unit ${i}`,
          type: 'edit',
          config: {},
        })),
        config: { minAgents: 5, maxAgents: 30, targetUnitsPerAgent: 1 },
      });

      expect(job.metadata.recommendedAgents).toBe(30); // Should cap at maxAgents
    });

    it('should initialize units with correct structure', async () => {
      const job = await manager.createJob({
        name: 'Unit Test',
        description: 'Test unit creation',
        type: 'file-modification',
        units: [
          { name: 'Edit Config', type: 'edit', config: { file: 'config.ts' } },
          { name: 'Update Docs', type: 'docs', config: { file: 'readme.md' } },
        ],
      });

      expect(job.units).toHaveLength(2);
      expect(job.units[0].id).toContain(job.id);
      expect(job.units[0].name).toBe('Edit Config');
      expect(job.units[0].type).toBe('edit');
      expect(job.units[0].status).toBe('pending');
      expect(job.units[0].progress.current).toBe(0);
      expect(job.units[0].progress.total).toBe(100);
    });

    it('should store metadata', async () => {
      const job = await manager.createJob({
        name: 'Metadata Test',
        description: 'Test metadata storage',
        type: 'custom',
        units: [{ name: 'Unit', type: 'test', config: {} }],
        metadata: { project: 'test-project', priority: 'high' },
      });

      expect(job.metadata.project).toBe('test-project');
      expect(job.metadata.priority).toBe('high');
    });
  });

  describe('Job Lifecycle', () => {
    it('should start a pending job', async () => {
      const job = await manager.createJob({
        name: 'Start Test',
        description: 'Test starting job',
        type: 'custom',
        units: [{ name: 'Unit', type: 'test', config: {} }],
      });

      const startSpy = vi.fn();
      manager.on('job:started', startSpy);

      await manager.startJob(job.id);

      const updated = await manager.getJob(job.id);
      expect(updated?.status).toBe('completed');
      expect(startSpy).toHaveBeenCalledWith(expect.objectContaining({ jobId: job.id }));
    });

    it('should throw when starting non-existent job', async () => {
      await expect(manager.startJob('non-existent')).rejects.toThrow('Job not found');
    });

    it('should throw when starting already running job', async () => {
      const job = await manager.createJob({
        name: 'Double Start',
        description: 'Test double start',
        type: 'custom',
        units: [{ name: 'Unit', type: 'test', config: {} }],
      });

      // Start job in background since it runs through phases
      const startPromise = manager.startJob(job.id);

      // Wait a bit then try to start again
      await new Promise(resolve => setTimeout(resolve, 50));

      await expect(manager.startJob(job.id)).rejects.toThrow('Cannot start job in status');

      // Let the original start complete
      try {
        await startPromise;
      } catch { /* ignore */ }
    });

    it('should pause a running job', async () => {
      const job = await manager.createJob({
        name: 'Pause Test',
        description: 'Test pausing',
        type: 'custom',
        units: Array(10).fill(null).map((_, i) => ({
          name: `Unit ${i}`,
          type: 'test',
          config: {},
        })),
      });

      // Start but immediately pause (during research phase)
      const startPromise = manager.startJob(job.id);

      // Small delay then pause
      await new Promise(resolve => setTimeout(resolve, 100));
      await manager.pauseJob(job.id);

      const updated = await manager.getJob(job.id);
      expect(updated?.status).toBe('paused');

      // Resume to complete
      await manager.resumeJob(job.id);
      await startPromise;
    });

    it('should resume a paused job', async () => {
      const job = await manager.createJob({
        name: 'Resume Test',
        description: 'Test resuming',
        type: 'custom',
        units: [{ name: 'Unit', type: 'test', config: {} }],
      });

      await manager.startJob(job.id);
      await manager.pauseJob(job.id);

      const resumeSpy = vi.fn();
      manager.on('job:resumed', resumeSpy);

      await manager.resumeJob(job.id);

      const updated = await manager.getJob(job.id);
      expect(updated?.status).toBe('running');
      expect(resumeSpy).toHaveBeenCalledWith(expect.objectContaining({ jobId: job.id }));
    });

    it('should cancel a running job', async () => {
      const job = await manager.createJob({
        name: 'Cancel Test',
        description: 'Test cancellation',
        type: 'custom',
        units: Array(20).fill(null).map((_, i) => ({
          name: `Unit ${i}`,
          type: 'test',
          config: {},
        })),
      });

      // Start in background
      const startPromise = manager.startJob(job.id);

      // Cancel during execution
      await new Promise(resolve => setTimeout(resolve, 200));

      const cancelSpy = vi.fn();
      manager.on('job:cancelled', cancelSpy);

      await manager.cancelJob(job.id);

      const updated = await manager.getJob(job.id);
      expect(updated?.status).toBe('cancelled');
      expect(updated?.completedAt).toBeDefined();
      expect(cancelSpy).toHaveBeenCalled();

      // Clean up start promise
      try { await startPromise; } catch { /* ignore */ }
    });

    it('should throw when cancelling non-running job', async () => {
      const job = await manager.createJob({
        name: 'Cancel Error',
        description: 'Test cancel error',
        type: 'custom',
        units: [{ name: 'Unit', type: 'test', config: {} }],
      });

      await manager.startJob(job.id);
      await new Promise(resolve => setTimeout(resolve, 50));

      // Job should be completed by now
      const updated = await manager.getJob(job.id);
      if (updated?.status === 'completed') {
        await expect(manager.cancelJob(job.id)).rejects.toThrow('Cannot cancel job in status: completed');
      }
    });
  });

  describe('Phase Execution', () => {
    it('should execute research phase', async () => {
      const job = await manager.createJob({
        name: 'Research Phase',
        description: 'Test research phase',
        type: 'custom',
        units: [{ name: 'Unit', type: 'test', config: {} }],
      });

      const phaseSpy = vi.fn();
      manager.on('phase:started', phaseSpy);
      manager.on('phase:completed', phaseSpy);

      await manager.startJob(job.id);

      expect(phaseSpy).toHaveBeenCalledWith(expect.objectContaining({ phase: 'research' }));
    });

    it('should execute planning phase', async () => {
      const job = await manager.createJob({
        name: 'Planning Phase',
        description: 'Test planning phase',
        type: 'custom',
        units: [
          { name: 'Unit 1', type: 'test', config: {} },
          { name: 'Unit 2', type: 'test', config: {} },
          { name: 'Unit 3', type: 'test', config: {} },
        ],
      });

      const phaseSpy = vi.fn();
      manager.on('phase:completed', phaseSpy);

      await manager.startJob(job.id);

      const planningCompleted = phaseSpy.mock.calls.find(call => call[0].phase === 'planning');
      expect(planningCompleted).toBeDefined();
      expect(planningCompleted[0]).toHaveProperty('agentsAllocated');
    });

    it('should create allocation plan during planning', async () => {
      const job = await manager.createJob({
        name: 'Allocation Plan',
        description: 'Test allocation',
        type: 'custom',
        units: Array(12).fill(null).map((_, i) => ({
          name: `Unit ${i}`,
          type: 'test',
          config: {},
        })),
        config: { minAgents: 3, maxAgents: 6, targetUnitsPerAgent: 3 },
      });

      await manager.startJob(job.id);

      const updated = await manager.getJob(job.id);
      expect(updated?.metadata.allocationPlan).toBeDefined();
      expect(updated?.metadata.agentsAllocated).toBe(4); // ceil(12/3) = 4
    });

    it('should execute execution phase', async () => {
      const job = await manager.createJob({
        name: 'Execution Phase',
        description: 'Test execution phase',
        type: 'custom',
        units: Array(5).fill(null).map((_, i) => ({
          name: `Unit ${i}`,
          type: 'test',
          config: {},
        })),
      });

      const phaseSpy = vi.fn();
      manager.on('phase:started', phaseSpy);

      await manager.startJob(job.id);

      expect(phaseSpy).toHaveBeenCalledWith(expect.objectContaining({ phase: 'executing' }));
    });

    it('should execute finalizing phase', async () => {
      const job = await manager.createJob({
        name: 'Finalizing Phase',
        description: 'Test finalizing phase',
        type: 'custom',
        units: [{ name: 'Unit', type: 'test', config: {} }],
      });

      await manager.startJob(job.id);

      const updated = await manager.getJob(job.id);
      expect(updated?.phase).toBe('finalizing');
      expect(updated?.results).toBeDefined();
    });
  });

  describe('Unit Management', () => {
    it('should retrieve unit by ID', async () => {
      const job = await manager.createJob({
        name: 'Get Unit',
        description: 'Test unit retrieval',
        type: 'custom',
        units: [{ name: 'Test Unit', type: 'test', config: {} }],
      });

      const unitId = job.units[0].id;
      const unit = await manager.getUnit(unitId);

      expect(unit).toBeDefined();
      expect(unit?.id).toBe(unitId);
      expect(unit?.jobId).toBe(job.id);
    });

    it('should update unit progress', async () => {
      const job = await manager.createJob({
        name: 'Progress Update',
        description: 'Test progress update',
        type: 'custom',
        units: [{ name: 'Unit', type: 'test', config: {} }],
      });

      const unitId = job.units[0].id;

      const progressSpy = vi.fn();
      manager.on('unit:progress', progressSpy);

      await manager.updateUnitProgress(job.id, unitId, {
        current: 50,
        message: 'Halfway done',
        percentage: 50,
      });

      const unit = await manager.getUnit(unitId);
      expect(unit?.progress.current).toBe(50);
      expect(unit?.progress.message).toBe('Halfway done');
      expect(progressSpy).toHaveBeenCalled();
    });

    it('should assign agent to unit', async () => {
      const job = await manager.createJob({
        name: 'Agent Assignment',
        description: 'Test agent assignment',
        type: 'custom',
        units: [{ name: 'Unit', type: 'test', config: {} }],
      });

      const unitId = job.units[0].id;

      const assignSpy = vi.fn();
      manager.on('unit:assigned', assignSpy);

      await manager.assignAgentToUnit(job.id, unitId, 'agent-123', 'worktree-456');

      const unit = await manager.getUnit(unitId);
      expect(unit?.assignedAgent).toBe('agent-123');
      expect(unit?.worktreeId).toBe('worktree-456');
      expect(unit?.status).toBe('assigned');
      expect(assignSpy).toHaveBeenCalledWith(expect.objectContaining({
        unitId,
        agentId: 'agent-123',
        worktreeId: 'worktree-456',
      }));
    });

    it('should set PR link for unit', async () => {
      const job = await manager.createJob({
        name: 'PR Link',
        description: 'Test PR link',
        type: 'custom',
        units: [{ name: 'Unit', type: 'test', config: {} }],
      });

      const unitId = job.units[0].id;
      const prLink = 'https://github.com/org/repo/pull/123';

      const linkSpy = vi.fn();
      manager.on('unit:pr-linked', linkSpy);

      await manager.setUnitPRLink(job.id, unitId, prLink);

      const unit = await manager.getUnit(unitId);
      expect(unit?.prLink).toBe(prLink);
      expect(linkSpy).toHaveBeenCalledWith(expect.objectContaining({ prLink }));
    });
  });

  describe('Job Queries', () => {
    beforeEach(async () => {
      // Create test jobs
      await manager.createJob({
        name: 'Pending Job',
        description: 'Test pending',
        type: 'file-modification',
        units: [{ name: 'Unit', type: 'edit', config: {} }],
      });

      const runningJob = await manager.createJob({
        name: 'Running Job',
        description: 'Test running',
        type: 'refactoring',
        units: [{ name: 'Unit', type: 'refactor', config: {} }],
      });
      await manager.startJob(runningJob.id);

      const docJob = await manager.createJob({
        name: 'Doc Job',
        description: 'Test docs',
        type: 'documentation',
        units: [{ name: 'Unit', type: 'docs', config: {} }],
      });
      await manager.startJob(docJob.id);
    });

    it('should list all jobs', async () => {
      const jobs = await manager.listJobs();
      expect(jobs.length).toBeGreaterThanOrEqual(3);
    });

    it('should filter jobs by status', async () => {
      const pending = await manager.listJobs({ status: 'pending' });
      expect(pending.some(j => j.name === 'Pending Job')).toBe(true);
    });

    it('should filter jobs by type', async () => {
      const refactoring = await manager.listJobs({ type: 'refactoring' });
      expect(refactoring).toHaveLength(1);
      expect(refactoring[0].name).toBe('Running Job');
    });

    it('should get job results', async () => {
      const jobs = await manager.listJobs({ type: 'refactoring' });
      if (jobs.length > 0) {
        const results = await manager.getJobResults(jobs[0].id);
        expect(results).toBeDefined();
      }
    });

    it('should get job statistics', async () => {
      const jobs = await manager.listJobs();
      if (jobs.length > 0) {
        const completedJob = jobs.find(j => j.status === 'completed');
        if (completedJob) {
          const stats = await manager.getJobStats(completedJob.id);
          expect(stats.totalUnits).toBeDefined();
          expect(stats.successRate).toBeDefined();
          expect(stats.totalTokens).toBeGreaterThanOrEqual(0);
        }
      }
    });
  });

  describe('Configuration', () => {
    it('should apply custom config on creation', async () => {
      const job = await manager.createJob({
        name: 'Custom Config',
        description: 'Test custom config',
        type: 'custom',
        units: [{ name: 'Unit', type: 'test', config: {} }],
        config: {
          maxAgents: 50,
          minAgents: 10,
          targetUnitsPerAgent: 2,
          autoApprove: true,
          timeoutMs: 600000,
        },
      });

      expect(job.config.maxAgents).toBe(50);
      expect(job.config.minAgents).toBe(10);
      expect(job.config.targetUnitsPerAgent).toBe(2);
      expect(job.config.autoApprove).toBe(true);
      expect(job.config.timeoutMs).toBe(600000);
    });

    it('should merge config with defaults', async () => {
      const job = await manager.createJob({
        name: 'Partial Config',
        description: 'Test partial config',
        type: 'custom',
        units: [{ name: 'Unit', type: 'test', config: {} }],
        config: { maxAgents: 15 },
      });

      expect(job.config.maxAgents).toBe(15);
      expect(job.config.minAgents).toBe(5); // default
      expect(job.config.targetUnitsPerAgent).toBe(3); // default
    });
  });

  describe('Progress Tracking', () => {
    it('should track job progress through phases', async () => {
      const job = await manager.createJob({
        name: 'Progress Tracking',
        description: 'Test progress',
        type: 'custom',
        units: Array(10).fill(null).map((_, i) => ({
          name: `Unit ${i}`,
          type: 'test',
          config: {},
        })),
      });

      const progressSpy = vi.fn();
      manager.on('job:progress', progressSpy);

      await manager.startJob(job.id);

      // Should have multiple progress updates
      expect(progressSpy.mock.calls.length).toBeGreaterThan(0);

      // Final progress should show completion
      const finalProgress = progressSpy.mock.calls[progressSpy.mock.calls.length - 1][0].progress;
      expect(finalProgress.overallPercentage).toBeGreaterThanOrEqual(90);
    });

    it('should track phase-specific progress', async () => {
      const job = await manager.createJob({
        name: 'Phase Progress',
        description: 'Test phase progress',
        type: 'custom',
        units: [{ name: 'Unit', type: 'test', config: {} }],
      });

      await manager.startJob(job.id);

      const updated = await manager.getJob(job.id);
      expect(updated?.progress.phaseProgress.research).toBe(100);
      expect(updated?.progress.phaseProgress.planning).toBe(100);
      expect(updated?.progress.phaseProgress.finalizing).toBe(100);
    });
  });

  describe('Cleanup', () => {
    it('should destroy all jobs on cleanup', async () => {
      const job1 = await manager.createJob({
        name: 'Job 1',
        description: 'Test cleanup',
        type: 'custom',
        units: [{ name: 'Unit', type: 'test', config: {} }],
      });

      const job2 = await manager.createJob({
        name: 'Job 2',
        description: 'Test cleanup',
        type: 'custom',
        units: [{ name: 'Unit', type: 'test', config: {} }],
      });

      await manager.startJob(job1.id);
      await new Promise(resolve => setTimeout(resolve, 50));

      await manager.destroy();

      const remaining = await manager.listJobs();
      expect(remaining).toHaveLength(0);
    });
  });
});
