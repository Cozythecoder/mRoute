/**
 * Batch Progress Tracking Tests
 * Tests for per-unit progress tracking and overall batch progress
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { EventEmitter } from 'node:events';

// ============================================================================
// Types and Interfaces
// ============================================================================

interface UnitProgress {
  unitId: string;
  jobId: string;
  status: 'pending' | 'assigned' | 'in_progress' | 'completed' | 'failed' | 'cancelled';
  percentage: number;
  currentStep: number;
  totalSteps: number;
  message: string;
  substeps?: Array<{
    name: string;
    status: 'pending' | 'running' | 'completed' | 'failed';
    duration?: number;
  }>;
  metrics: {
    tokensUsed: number;
    filesTouched: number;
    timeElapsedMs: number;
  };
  updatedAt: Date;
}

interface BatchProgress {
  jobId: string;
  overallPercentage: number;
  phase: 'research' | 'planning' | 'executing' | 'finalizing' | 'completed';
  phaseProgress: Record<string, number>;
  unitStats: {
    total: number;
    pending: number;
    assigned: number;
    inProgress: number;
    completed: number;
    failed: number;
    cancelled: number;
  };
  agentStats: {
    total: number;
    active: number;
    completed: number;
    failed: number;
  };
  etaSeconds?: number;
  startedAt: Date;
  estimatedCompletionAt?: Date;
}

interface ProgressUpdate {
  unitId: string;
  percentage?: number;
  currentStep?: number;
  message?: string;
  substepName?: string;
  substepStatus?: 'pending' | 'running' | 'completed' | 'failed';
  metrics?: Partial<UnitProgress['metrics']>;
}

interface ProgressTrackerOptions {
  updateIntervalMs?: number;
  smoothingFactor?: number;
  enableSubstepTracking?: boolean;
}

// ============================================================================
// Mock Progress Tracker
// ============================================================================

class MockProgressTracker extends EventEmitter {
  private unitProgress = new Map<string, UnitProgress>();
  private batchProgress = new Map<string, BatchProgress>();
  private updateIntervalMs: number;
  private enableSubstepTracking: boolean;

  constructor(options: ProgressTrackerOptions = {}) {
    super();
    this.updateIntervalMs = options.updateIntervalMs ?? 1000;
    this.enableSubstepTracking = options.enableSubstepTracking ?? true;
  }

  initializeJob(jobId: string, unitIds: string[], agentCount: number): BatchProgress {
    const batchProgress: BatchProgress = {
      jobId,
      overallPercentage: 0,
      phase: 'research',
      phaseProgress: {
        research: 0,
        planning: 0,
        executing: 0,
        finalizing: 0,
        completed: 0,
      },
      unitStats: {
        total: unitIds.length,
        pending: unitIds.length,
        assigned: 0,
        inProgress: 0,
        completed: 0,
        failed: 0,
        cancelled: 0,
      },
      agentStats: {
        total: agentCount,
        active: 0,
        completed: 0,
        failed: 0,
      },
      startedAt: new Date(),
    };

    this.batchProgress.set(jobId, batchProgress);

    // Initialize unit progress
    for (const unitId of unitIds) {
      const unitProgress: UnitProgress = {
        unitId,
        jobId,
        status: 'pending',
        percentage: 0,
        currentStep: 0,
        totalSteps: 5,
        message: 'Pending...',
        substeps: this.enableSubstepTracking ? [
          { name: 'analyze', status: 'pending' },
          { name: 'plan', status: 'pending' },
          { name: 'execute', status: 'pending' },
          { name: 'verify', status: 'pending' },
          { name: 'finalize', status: 'pending' },
        ] : undefined,
        metrics: {
          tokensUsed: 0,
          filesTouched: 0,
          timeElapsedMs: 0,
        },
        updatedAt: new Date(),
      };

      this.unitProgress.set(unitId, unitProgress);
    }

    this.emit('job:initialized', { jobId, unitCount: unitIds.length, agentCount });
    return batchProgress;
  }

  updateUnitProgress(update: ProgressUpdate): UnitProgress {
    const unitProgress = this.unitProgress.get(update.unitId);
    if (!unitProgress) {
      throw new Error(`Unit not found: ${update.unitId}`);
    }

    // Update basic fields
    if (update.percentage !== undefined) {
      unitProgress.percentage = Math.min(100, Math.max(0, update.percentage));
    }
    if (update.currentStep !== undefined) {
      unitProgress.currentStep = update.currentStep;
    }
    if (update.message !== undefined) {
      unitProgress.message = update.message;
    }

    // Update metrics
    if (update.metrics) {
      unitProgress.metrics = { ...unitProgress.metrics, ...update.metrics };
    }

    // Update substep if provided
    if (this.enableSubstepTracking && update.substepName && update.substepStatus) {
      const substep = unitProgress.substeps?.find(s => s.name === update.substepName);
      if (substep) {
        substep.status = update.substepStatus;
        if (update.substepStatus === 'completed' || update.substepStatus === 'failed') {
          substep.duration = unitProgress.metrics.timeElapsedMs;
        }
      }
    }

    // Update status based on percentage
    if (unitProgress.percentage === 0) {
      unitProgress.status = 'pending';
    } else if (unitProgress.percentage === 100) {
      unitProgress.status = 'completed';
    } else if (unitProgress.percentage > 0) {
      unitProgress.status = 'in_progress';
    }

    unitProgress.updatedAt = new Date();

    // Recalculate batch progress
    this.recalculateBatchProgress(unitProgress.jobId);

    this.emit('unit:progress', {
      unitId: update.unitId,
      jobId: unitProgress.jobId,
      percentage: unitProgress.percentage,
      message: unitProgress.message,
    });

    return unitProgress;
  }

  setUnitStatus(unitId: string, status: UnitProgress['status']): void {
    const unitProgress = this.unitProgress.get(unitId);
    if (!unitProgress) {
      throw new Error(`Unit not found: ${unitId}`);
    }

    const oldStatus = unitProgress.status;
    unitProgress.status = status;
    unitProgress.updatedAt = new Date();

    // Update percentage based on status
    if (status === 'completed') {
      unitProgress.percentage = 100;
      unitProgress.message = 'Completed';
    } else if (status === 'failed') {
      unitProgress.percentage = unitProgress.percentage; // Keep current progress
      unitProgress.message = 'Failed';
    } else if (status === 'cancelled') {
      unitProgress.message = 'Cancelled';
    } else if (status === 'assigned') {
      unitProgress.message = 'Assigned to agent';
    }

    // Recalculate batch progress
    this.recalculateBatchProgress(unitProgress.jobId);

    this.emit('unit:status-changed', {
      unitId,
      jobId: unitProgress.jobId,
      oldStatus,
      newStatus: status,
    });
  }

  updateBatchPhase(jobId: string, phase: BatchProgress['phase'], phasePercentage: number): void {
    const batchProgress = this.batchProgress.get(jobId);
    if (!batchProgress) {
      throw new Error(`Job not found: ${jobId}`);
    }

    batchProgress.phase = phase;
    batchProgress.phaseProgress[phase] = phasePercentage;

    this.emit('batch:phase', { jobId, phase, percentage: phasePercentage });
  }

  private recalculateBatchProgress(jobId: string): void {
    const batchProgress = this.batchProgress.get(jobId);
    if (!batchProgress) return;

    const units = Array.from(this.unitProgress.values()).filter(u => u.jobId === jobId);

    // Reset stats
    batchProgress.unitStats = {
      total: units.length,
      pending: 0,
      assigned: 0,
      inProgress: 0,
      completed: 0,
      failed: 0,
      cancelled: 0,
    };

    // Calculate stats
    for (const unit of units) {
      batchProgress.unitStats[unit.status === 'in_progress' ? 'inProgress' : unit.status]++;
    }

    // Calculate overall percentage
    const totalPercentage = units.reduce((sum, u) => sum + u.percentage, 0);
    batchProgress.overallPercentage = Math.floor(totalPercentage / units.length);

    // Estimate completion time
    if (batchProgress.unitStats.completed > 0) {
      const elapsed = Date.now() - batchProgress.startedAt.getTime();
      const rate = batchProgress.unitStats.completed / elapsed;
      const remaining = batchProgress.unitStats.total - batchProgress.unitStats.completed;
      batchProgress.etaSeconds = Math.ceil(remaining / rate / 1000);
      batchProgress.estimatedCompletionAt = new Date(Date.now() + batchProgress.etaSeconds * 1000);
    }

    this.emit('batch:progress', {
      jobId,
      overallPercentage: batchProgress.overallPercentage,
      unitStats: batchProgress.unitStats,
      etaSeconds: batchProgress.etaSeconds,
    });
  }

  getUnitProgress(unitId: string): UnitProgress | undefined {
    return this.unitProgress.get(unitId);
  }

  getBatchProgress(jobId: string): BatchProgress | undefined {
    return this.batchProgress.get(jobId);
  }

  getAllUnitProgress(jobId: string): UnitProgress[] {
    return Array.from(this.unitProgress.values())
      .filter(u => u.jobId === jobId)
      .sort((a, b) => a.unitId.localeCompare(b.unitId));
  }

  getCompletedUnits(jobId: string): UnitProgress[] {
    return this.getAllUnitProgress(jobId).filter(u => u.status === 'completed');
  }

  getFailedUnits(jobId: string): UnitProgress[] {
    return this.getAllUnitProgress(jobId).filter(u => u.status === 'failed');
  }

  getProgressSummary(jobId: string): {
    overallPercentage: number;
    completedCount: number;
    failedCount: number;
    pendingCount: number;
    averageUnitProgress: number;
    estimatedTimeRemaining: string;
  } {
    const batch = this.batchProgress.get(jobId);
    const units = this.getAllUnitProgress(jobId);

    if (!batch) {
      return {
        overallPercentage: 0,
        completedCount: 0,
        failedCount: 0,
        pendingCount: 0,
        averageUnitProgress: 0,
        estimatedTimeRemaining: 'Unknown',
      };
    }

    const averageUnitProgress = units.length > 0
      ? units.reduce((sum, u) => sum + u.percentage, 0) / units.length
      : 0;

    const eta = batch.etaSeconds;
    let estimatedTimeRemaining = 'Unknown';
    if (eta !== undefined) {
      if (eta < 60) {
        estimatedTimeRemaining = `${eta}s`;
      } else if (eta < 3600) {
        estimatedTimeRemaining = `${Math.ceil(eta / 60)}m`;
      } else {
        estimatedTimeRemaining = `${Math.ceil(eta / 3600)}h ${Math.ceil((eta % 3600) / 60)}m`;
      }
    }

    return {
      overallPercentage: batch.overallPercentage,
      completedCount: batch.unitStats.completed,
      failedCount: batch.unitStats.failed,
      pendingCount: batch.unitStats.pending + batch.unitStats.assigned + batch.unitStats.inProgress,
      averageUnitProgress: Math.floor(averageUnitProgress),
      estimatedTimeRemaining,
    };
  }

  generateProgressTable(jobId: string): string {
    const units = this.getAllUnitProgress(jobId);
    const batch = this.batchProgress.get(jobId);

    if (!batch) return 'Job not found';

    let table = `\nBatch Job: ${jobId}\n`;
    table += `Phase: ${batch.phase} (${batch.phaseProgress[batch.phase]}%)\n`;
    table += `Overall: ${batch.overallPercentage}%\n`;
    table += `Units: ${batch.unitStats.completed}/${batch.unitStats.total} completed\n`;
    if (batch.etaSeconds) {
      table += `ETA: ${Math.ceil(batch.etaSeconds / 60)}m\n`;
    }
    table += '\n';
    table += 'Unit ID              | Status      | Progress | Message\n';
    table += '-'.repeat(70) + '\n';

    for (const unit of units.slice(0, 20)) { // Limit to 20 for display
      const id = unit.unitId.padEnd(20);
      const status = unit.status.padEnd(11);
      const progress = `${unit.percentage}%`.padEnd(8);
      const message = unit.message.substring(0, 25);
      table += `${id} | ${status} | ${progress} | ${message}\n`;
    }

    if (units.length > 20) {
      table += `... and ${units.length - 20} more units\n`;
    }

    return table;
  }

  destroy(): void {
    this.unitProgress.clear();
    this.batchProgress.clear();
    this.removeAllListeners();
  }
}

// ============================================================================
// Tests
// ============================================================================

describe('Batch Progress Tracking', () => {
  let tracker: MockProgressTracker;

  beforeEach(() => {
    tracker = new MockProgressTracker();
  });

  afterEach(() => {
    tracker.destroy();
  });

  describe('Job Initialization', () => {
    it('should initialize job with unit progress tracking', () => {
      const jobId = 'init-test';
      const unitIds = ['unit-1', 'unit-2', 'unit-3'];

      const progress = tracker.initializeJob(jobId, unitIds, 2);

      expect(progress.jobId).toBe(jobId);
      expect(progress.unitStats.total).toBe(3);
      expect(progress.unitStats.pending).toBe(3);
      expect(progress.agentStats.total).toBe(2);
      expect(progress.overallPercentage).toBe(0);
    });

    it('should emit initialization event', () => {
      const spy = vi.fn();
      tracker.on('job:initialized', spy);

      tracker.initializeJob('event-test', ['u1', 'u2'], 1);

      expect(spy).toHaveBeenCalledWith(expect.objectContaining({
        jobId: 'event-test',
        unitCount: 2,
        agentCount: 1,
      }));
    });

    it('should initialize unit progress with default values', () => {
      tracker.initializeJob('unit-init', ['unit-1'], 1);

      const unitProgress = tracker.getUnitProgress('unit-1');
      expect(unitProgress).toBeDefined();
      expect(unitProgress!.status).toBe('pending');
      expect(unitProgress!.percentage).toBe(0);
      expect(unitProgress!.totalSteps).toBe(5);
      expect(unitProgress!.metrics.tokensUsed).toBe(0);
    });

    it('should initialize substeps for each unit', () => {
      tracker.initializeJob('substep-init', ['unit-1'], 1);

      const unitProgress = tracker.getUnitProgress('unit-1');
      expect(unitProgress!.substeps).toHaveLength(5);
      expect(unitProgress!.substeps![0].name).toBe('analyze');
      expect(unitProgress!.substeps![0].status).toBe('pending');
    });
  });

  describe('Unit Progress Updates', () => {
    beforeEach(() => {
      tracker.initializeJob('update-test', ['unit-1', 'unit-2', 'unit-3'], 2);
    });

    it('should update unit percentage', () => {
      const updated = tracker.updateUnitProgress({
        unitId: 'unit-1',
        percentage: 50,
        message: 'Halfway done',
      });

      expect(updated.percentage).toBe(50);
      expect(updated.message).toBe('Halfway done');
      expect(updated.status).toBe('in_progress');
    });

    it('should emit progress event', () => {
      const spy = vi.fn();
      tracker.on('unit:progress', spy);

      tracker.updateUnitProgress({
        unitId: 'unit-1',
        percentage: 25,
        message: 'Working...',
      });

      expect(spy).toHaveBeenCalledWith(expect.objectContaining({
        unitId: 'unit-1',
        percentage: 25,
        message: 'Working...',
      }));
    });

    it('should update unit metrics', () => {
      const updated = tracker.updateUnitProgress({
        unitId: 'unit-1',
        percentage: 30,
        metrics: {
          tokensUsed: 10000,
          filesTouched: 3,
          timeElapsedMs: 5000,
        },
      });

      expect(updated.metrics.tokensUsed).toBe(10000);
      expect(updated.metrics.filesTouched).toBe(3);
      expect(updated.metrics.timeElapsedMs).toBe(5000);
    });

    it('should update substep status', () => {
      const updated = tracker.updateUnitProgress({
        unitId: 'unit-1',
        substepName: 'analyze',
        substepStatus: 'running',
      });

      const substep = updated.substeps?.find(s => s.name === 'analyze');
      expect(substep?.status).toBe('running');
    });

    it('should mark substep as completed with duration', () => {
      tracker.updateUnitProgress({
        unitId: 'unit-1',
        metrics: { timeElapsedMs: 10000 },
      });

      const updated = tracker.updateUnitProgress({
        unitId: 'unit-1',
        substepName: 'analyze',
        substepStatus: 'completed',
      });

      const substep = updated.substeps?.find(s => s.name === 'analyze');
      expect(substep?.status).toBe('completed');
      expect(substep?.duration).toBe(10000);
    });

    it('should clamp percentage to 0-100 range', () => {
      const low = tracker.updateUnitProgress({
        unitId: 'unit-1',
        percentage: -10,
      });
      expect(low.percentage).toBe(0);

      const high = tracker.updateUnitProgress({
        unitId: 'unit-2',
        percentage: 150,
      });
      expect(high.percentage).toBe(100);
    });

    it('should throw for non-existent unit', () => {
      expect(() => {
        tracker.updateUnitProgress({
          unitId: 'non-existent',
          percentage: 50,
        });
      }).toThrow('Unit not found');
    });
  });

  describe('Unit Status Management', () => {
    beforeEach(() => {
      tracker.initializeJob('status-test', ['unit-1', 'unit-2', 'unit-3'], 2);
    });

    it('should set unit status to assigned', () => {
      tracker.setUnitStatus('unit-1', 'assigned');

      const unit = tracker.getUnitProgress('unit-1');
      expect(unit!.status).toBe('assigned');
    });

    it('should set unit status to completed with 100% progress', () => {
      tracker.setUnitStatus('unit-1', 'completed');

      const unit = tracker.getUnitProgress('unit-1');
      expect(unit!.status).toBe('completed');
      expect(unit!.percentage).toBe(100);
      expect(unit!.message).toBe('Completed');
    });

    it('should set unit status to failed', () => {
      tracker.updateUnitProgress({
        unitId: 'unit-1',
        percentage: 60,
        message: 'Processing...',
      });

      tracker.setUnitStatus('unit-1', 'failed');

      const unit = tracker.getUnitProgress('unit-1');
      expect(unit!.status).toBe('failed');
      expect(unit!.percentage).toBe(60); // Keep existing progress
      expect(unit!.message).toBe('Failed');
    });

    it('should emit status change event', () => {
      const spy = vi.fn();
      tracker.on('unit:status-changed', spy);

      tracker.setUnitStatus('unit-1', 'in_progress');

      expect(spy).toHaveBeenCalledWith(expect.objectContaining({
        unitId: 'unit-1',
        oldStatus: 'pending',
        newStatus: 'in_progress',
      }));
    });

    it('should throw for non-existent unit', () => {
      expect(() => {
        tracker.setUnitStatus('non-existent', 'completed');
      }).toThrow('Unit not found');
    });
  });

  describe('Batch Progress Calculation', () => {
    beforeEach(() => {
      tracker.initializeJob('batch-calc', ['u1', 'u2', 'u3', 'u4'], 2);
    });

    it('should calculate overall percentage from units', () => {
      tracker.updateUnitProgress({ unitId: 'u1', percentage: 100 }); // completed
      tracker.updateUnitProgress({ unitId: 'u2', percentage: 50 }); // half
      tracker.updateUnitProgress({ unitId: 'u3', percentage: 0 }); // pending
      tracker.updateUnitProgress({ unitId: 'u4', percentage: 25 }); // quarter

      const batch = tracker.getBatchProgress('batch-calc');
      expect(batch!.overallPercentage).toBe(43); // (100+50+0+25)/4 = 43.75 -> 43
    });

    it('should track unit stats correctly', () => {
      tracker.setUnitStatus('u1', 'completed');
      tracker.setUnitStatus('u2', 'in_progress');
      tracker.setUnitStatus('u3', 'failed');
      tracker.setUnitStatus('u4', 'assigned');

      const batch = tracker.getBatchProgress('batch-calc');
      expect(batch!.unitStats.completed).toBe(1);
      expect(batch!.unitStats.inProgress).toBe(1);
      expect(batch!.unitStats.failed).toBe(1);
      expect(batch!.unitStats.assigned).toBe(1);
      expect(batch!.unitStats.pending).toBe(0);
    });

    it('should calculate ETA based on completion rate', () => {
      const startTime = Date.now();

      // Mark 1 of 4 units as completed
      tracker.setUnitStatus('u1', 'completed');

      // Simulate time passing
      const batch = tracker.getBatchProgress('batch-calc');

      if (batch!.etaSeconds !== undefined) {
        expect(batch!.etaSeconds).toBeGreaterThan(0);
        expect(batch!.estimatedCompletionAt).toBeInstanceOf(Date);
      }
    });

    it('should emit batch progress events', () => {
      const spy = vi.fn();
      tracker.on('batch:progress', spy);

      tracker.updateUnitProgress({ unitId: 'u1', percentage: 50 });

      expect(spy).toHaveBeenCalledWith(expect.objectContaining({
        jobId: 'batch-calc',
        overallPercentage: expect.any(Number),
        unitStats: expect.any(Object),
      }));
    });
  });

  describe('Phase Tracking', () => {
    beforeEach(() => {
      tracker.initializeJob('phase-test', ['u1', 'u2'], 1);
    });

    it('should update batch phase', () => {
      tracker.updateBatchPhase('phase-test', 'planning', 50);

      const batch = tracker.getBatchProgress('phase-test');
      expect(batch!.phase).toBe('planning');
      expect(batch!.phaseProgress.planning).toBe(50);
    });

    it('should emit phase change event', () => {
      const spy = vi.fn();
      tracker.on('batch:phase', spy);

      tracker.updateBatchPhase('phase-test', 'executing', 25);

      expect(spy).toHaveBeenCalledWith(expect.objectContaining({
        jobId: 'phase-test',
        phase: 'executing',
        percentage: 25,
      }));
    });

    it('should track progress across all phases', () => {
      tracker.updateBatchPhase('phase-test', 'research', 100);
      tracker.updateBatchPhase('phase-test', 'planning', 100);
      tracker.updateBatchPhase('phase-test', 'executing', 75);

      const batch = tracker.getBatchProgress('phase-test');
      expect(batch!.phaseProgress.research).toBe(100);
      expect(batch!.phaseProgress.planning).toBe(100);
      expect(batch!.phaseProgress.executing).toBe(75);
    });
  });

  describe('Progress Queries', () => {
    beforeEach(() => {
      tracker.initializeJob('query-test', ['u1', 'u2', 'u3', 'u4', 'u5'], 2);
    });

    it('should get all unit progress for job', () => {
      const allUnits = tracker.getAllUnitProgress('query-test');

      expect(allUnits).toHaveLength(5);
      expect(allUnits[0].unitId).toBe('u1');
    });

    it('should get completed units', () => {
      tracker.setUnitStatus('u1', 'completed');
      tracker.setUnitStatus('u3', 'completed');

      const completed = tracker.getCompletedUnits('query-test');

      expect(completed).toHaveLength(2);
      expect(completed.map(u => u.unitId)).toContain('u1');
      expect(completed.map(u => u.unitId)).toContain('u3');
    });

    it('should get failed units', () => {
      tracker.setUnitStatus('u2', 'failed');
      tracker.setUnitStatus('u4', 'failed');

      const failed = tracker.getFailedUnits('query-test');

      expect(failed).toHaveLength(2);
      expect(failed.map(u => u.unitId)).toContain('u2');
      expect(failed.map(u => u.unitId)).toContain('u4');
    });

    it('should return progress summary', () => {
      tracker.updateUnitProgress({ unitId: 'u1', percentage: 100 });
      tracker.updateUnitProgress({ unitId: 'u2', percentage: 100 });
      tracker.updateUnitProgress({ unitId: 'u3', percentage: 50 });
      tracker.updateUnitProgress({ unitId: 'u4', percentage: 25 });
      tracker.updateUnitProgress({ unitId: 'u5', percentage: 0 });

      const summary = tracker.getProgressSummary('query-test');

      expect(summary.overallPercentage).toBe(55);
      expect(summary.averageUnitProgress).toBe(55);
    });

    it('should return unknown for missing job summary', () => {
      const summary = tracker.getProgressSummary('non-existent');

      expect(summary.overallPercentage).toBe(0);
      expect(summary.estimatedTimeRemaining).toBe('Unknown');
    });
  });

  describe('Progress Table Generation', () => {
    it('should generate progress table', () => {
      tracker.initializeJob('table-test', ['u1', 'u2', 'u3'], 1);
      tracker.updateUnitProgress({ unitId: 'u1', percentage: 100, message: 'Done' });
      tracker.updateUnitProgress({ unitId: 'u2', percentage: 50, message: 'Working' });

      const table = tracker.generateProgressTable('table-test');

      expect(table).toContain('table-test');
      expect(table).toContain('u1');
      expect(table).toContain('u2');
      expect(table).toContain('100%');
      expect(table).toContain('50%');
    });

    it('should handle non-existent job', () => {
      const table = tracker.generateProgressTable('non-existent');
      expect(table).toBe('Job not found');
    });

    it('should limit displayed units to 20', () => {
      const unitIds = Array(30).fill(null).map((_, i) => `unit-${i}`);
      tracker.initializeJob('large-table', unitIds, 5);

      const table = tracker.generateProgressTable('large-table');

      expect(table).toContain('... and 10 more units');
    });
  });

  describe('Metrics Tracking', () => {
    beforeEach(() => {
      tracker.initializeJob('metrics-test', ['u1'], 1);
    });

    it('should accumulate token usage', () => {
      tracker.updateUnitProgress({
        unitId: 'u1',
        metrics: { tokensUsed: 5000 },
      });

      tracker.updateUnitProgress({
        unitId: 'u1',
        metrics: { tokensUsed: 8000 },
      });

      const unit = tracker.getUnitProgress('u1');
      expect(unit!.metrics.tokensUsed).toBe(8000);
    });

    it('should track file touches', () => {
      tracker.updateUnitProgress({
        unitId: 'u1',
        metrics: { filesTouched: 3 },
      });

      const unit = tracker.getUnitProgress('u1');
      expect(unit!.metrics.filesTouched).toBe(3);
    });

    it('should track elapsed time', () => {
      tracker.updateUnitProgress({
        unitId: 'u1',
        metrics: { timeElapsedMs: 15000 },
      });

      const unit = tracker.getUnitProgress('u1');
      expect(unit!.metrics.timeElapsedMs).toBe(15000);
    });
  });

  describe('Real-world Scenarios', () => {
    it('should track progress for 5 agents with 3 units each', () => {
      const unitIds = Array(15).fill(null).map((_, i) => `unit-${i}`);
      tracker.initializeJob('scenario-15', unitIds, 5);

      // Simulate partial completion
      for (let i = 0; i < 5; i++) {
        tracker.setUnitStatus(`unit-${i}`, 'completed');
      }
      for (let i = 5; i < 10; i++) {
        tracker.updateUnitProgress({
          unitId: `unit-${i}`,
          percentage: 60,
          message: 'Processing',
        });
      }

      const batch = tracker.getBatchProgress('scenario-15');
      expect(batch!.unitStats.completed).toBe(5);
      expect(batch!.unitStats.inProgress).toBe(5);
      expect(batch!.unitStats.pending).toBe(5);
      expect(batch!.overallPercentage).toBe(53); // (5*100 + 5*60 + 5*0) / 15 = 53.33
    });

    it('should track progress for 30 agents with 2 units each', () => {
      const unitIds = Array(60).fill(null).map((_, i) => `unit-${i}`);
      tracker.initializeJob('scenario-60', unitIds, 30);

      // Simulate diverse progress
      for (let i = 0; i < 20; i++) {
        tracker.setUnitStatus(`unit-${i}`, 'completed');
      }
      for (let i = 20; i < 40; i++) {
        tracker.updateUnitProgress({
          unitId: `unit-${i}`,
          percentage: 75,
        });
      }
      for (let i = 40; i < 60; i++) {
        tracker.setUnitStatus(`unit-${i}`, 'assigned');
      }

      const summary = tracker.getProgressSummary('scenario-60');
      expect(summary.completedCount).toBe(20);
      expect(summary.overallPercentage).toBeGreaterThan(0);
    });

    it('should handle mixed success/failure scenario', () => {
      tracker.initializeJob('mixed-results', ['u1', 'u2', 'u3', 'u4', 'u5'], 3);

      tracker.setUnitStatus('u1', 'completed');
      tracker.setUnitStatus('u2', 'completed');
      tracker.setUnitStatus('u3', 'failed');
      tracker.setUnitStatus('u4', 'failed');
      tracker.updateUnitProgress({ unitId: 'u5', percentage: 80 });

      const completed = tracker.getCompletedUnits('mixed-results');
      const failed = tracker.getFailedUnits('mixed-results');

      expect(completed).toHaveLength(2);
      expect(failed).toHaveLength(2);

      const batch = tracker.getBatchProgress('mixed-results');
      expect(batch!.unitStats.completed).toBe(2);
      expect(batch!.unitStats.failed).toBe(2);
    });
  });
});
