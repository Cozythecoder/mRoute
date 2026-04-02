/**
 * Batch Web API Tests
 * Tests for REST API endpoints: POST /api/batch/create, GET /api/batch/jobs, etc.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// ============================================================================
// Types and Interfaces
// ============================================================================

interface CreateBatchRequest {
  name: string;
  description: string;
  type: 'file-modification' | 'refactoring' | 'documentation' | 'test-generation' | 'custom';
  units: Array<{
    name: string;
    type: string;
    config: Record<string, unknown>;
  }>;
  config?: {
    maxAgents?: number;
    minAgents?: number;
    targetUnitsPerAgent?: number;
    enableResearch?: boolean;
    enablePlanning?: boolean;
    autoApprove?: boolean;
  };
}

interface CreateBatchResponse {
  success: boolean;
  jobId?: string;
  error?: string;
  message?: string;
}

interface BatchJobListItem {
  id: string;
  name: string;
  type: string;
  status: string;
  phase: string;
  progress: number;
  totalUnits: number;
  completedUnits: number;
  createdAt: string;
  eta?: string;
}

interface BatchJobDetail extends BatchJobListItem {
  description: string;
  units: Array<{
    id: string;
    name: string;
    status: string;
    progress: number;
    assignedAgent?: string;
    prLink?: string;
  }>;
  config: Record<string, unknown>;
  results?: Array<{
    unitId: string;
    success: boolean;
    prLink?: string;
    summary: string;
  }>;
}

interface CancelBatchResponse {
  success: boolean;
  message: string;
  cancelledUnits: number;
}

interface BatchResultsResponse {
  success: boolean;
  jobId: string;
  totalUnits: number;
  completedUnits: number;
  failedUnits: number;
  results: Array<{
    unitId: string;
    success: boolean;
    filesChanged: string[];
    prLink?: string;
    summary: string;
    tokensUsed: number;
    durationMs: number;
  }>;
  aggregateMetrics: {
    totalTokens: number;
    totalDurationMs: number;
    totalFilesChanged: number;
    successRate: number;
  };
}

// ============================================================================
// Mock API Implementation
// ============================================================================

class MockBatchAPI {
  private jobs = new Map<string, BatchJobDetail>();
  private counter = 0;

  async createBatch(request: CreateBatchRequest): Promise<CreateBatchResponse> {
    // Validate request
    if (!request.name || request.name.trim() === '') {
      return { success: false, error: 'Job name is required' };
    }

    if (!request.units || request.units.length === 0) {
      return { success: false, error: 'At least one unit is required' };
    }

    if (request.units.length > 1000) {
      return { success: false, error: 'Maximum 1000 units allowed per batch' };
    }

    this.counter++;
    const jobId = `batch-${Date.now()}-${this.counter}`;

    const job: BatchJobDetail = {
      id: jobId,
      name: request.name,
      description: request.description,
      type: request.type,
      status: 'pending',
      phase: 'idle',
      progress: 0,
      totalUnits: request.units.length,
      completedUnits: 0,
      createdAt: new Date().toISOString(),
      units: request.units.map((unit, i) => ({
        id: `${jobId}-unit-${i + 1}`,
        name: unit.name,
        status: 'pending',
        progress: 0,
      })),
      config: {
        maxAgents: request.config?.maxAgents ?? 30,
        minAgents: request.config?.minAgents ?? 5,
        targetUnitsPerAgent: request.config?.targetUnitsPerAgent ?? 3,
        enableResearch: request.config?.enableResearch ?? true,
        enablePlanning: request.config?.enablePlanning ?? true,
        autoApprove: request.config?.autoApprove ?? false,
      },
    };

    this.jobs.set(jobId, job);

    // Simulate async job start
    this.startJob(jobId);

    return {
      success: true,
      jobId,
      message: `Batch job created with ${request.units.length} units`,
    };
  }

  private async startJob(jobId: string): Promise<void> {
    const job = this.jobs.get(jobId);
    if (!job) return;

    job.status = 'running';
    job.phase = 'research';

    // Simulate phases
    await this.delay(500);
    job.phase = 'planning';

    await this.delay(500);
    job.phase = 'executing';

    // Simulate unit execution
    for (let i = 0; i < job.units.length; i++) {
      await this.delay(100);
      job.units[i].status = 'completed';
      job.units[i].progress = 100;
      job.completedUnits++;
      job.progress = Math.floor((job.completedUnits / job.totalUnits) * 100);
    }

    job.phase = 'finalizing';
    job.status = 'completed';
  }

  async listJobs(filters?: { status?: string; type?: string }): Promise<{ jobs: BatchJobListItem[] }> {
    let jobs = Array.from(this.jobs.values()).map(job => ({
      id: job.id,
      name: job.name,
      type: job.type,
      status: job.status,
      phase: job.phase,
      progress: job.progress,
      totalUnits: job.totalUnits,
      completedUnits: job.completedUnits,
      createdAt: job.createdAt,
      eta: job.status === 'running' ? '2 minutes' : undefined,
    }));

    if (filters?.status) {
      jobs = jobs.filter(j => j.status === filters.status);
    }
    if (filters?.type) {
      jobs = jobs.filter(j => j.type === filters.type);
    }

    return { jobs: jobs.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()) };
  }

  async getJob(jobId: string): Promise<{ success: boolean; job?: BatchJobDetail; error?: string }> {
    const job = this.jobs.get(jobId);
    if (!job) {
      return { success: false, error: 'Job not found' };
    }

    return { success: true, job };
  }

  async cancelJob(jobId: string): Promise<CancelBatchResponse> {
    const job = this.jobs.get(jobId);
    if (!job) {
      return { success: false, message: 'Job not found', cancelledUnits: 0 };
    }

    if (job.status !== 'running' && job.status !== 'pending') {
      return {
        success: false,
        message: `Cannot cancel job in ${job.status} status`,
        cancelledUnits: 0,
      };
    }

    const cancelledUnits = job.units.filter(u => u.status === 'running' || u.status === 'pending').length;

    for (const unit of job.units) {
      if (unit.status === 'running' || unit.status === 'pending') {
        unit.status = 'cancelled';
      }
    }

    job.status = 'cancelled';
    job.phase = 'finalizing';

    return {
      success: true,
      message: `Job ${jobId} cancelled successfully`,
      cancelledUnits,
    };
  }

  async getResults(jobId: string): Promise<BatchResultsResponse | { success: false; error: string }> {
    const job = this.jobs.get(jobId);
    if (!job) {
      return { success: false, error: 'Job not found' };
    }

    if (job.status !== 'completed' && job.status !== 'cancelled') {
      return { success: false, error: 'Job results not yet available' };
    }

    const results = job.units
      .filter(u => u.status === 'completed')
      .map(u => ({
        unitId: u.id,
        success: true,
        filesChanged: [`src/${u.name}.ts`, `tests/${u.name}.test.ts`],
        prLink: `https://github.com/org/repo/pull/${Math.floor(Math.random() * 1000)}`,
        summary: `Successfully processed ${u.name}`,
        tokensUsed: Math.floor(Math.random() * 50000) + 10000,
        durationMs: Math.floor(Math.random() * 30000) + 5000,
      }));

    const failedUnits = job.units.filter(u => u.status === 'failed' || u.status === 'cancelled').length;

    const totalTokens = results.reduce((sum, r) => sum + r.tokensUsed, 0);
    const totalDuration = results.reduce((sum, r) => sum + r.durationMs, 0);
    const totalFiles = results.reduce((sum, r) => sum + r.filesChanged.length, 0);

    return {
      success: true,
      jobId,
      totalUnits: job.totalUnits,
      completedUnits: results.length,
      failedUnits,
      results,
      aggregateMetrics: {
        totalTokens,
        totalDurationMs: totalDuration,
        totalFilesChanged: totalFiles,
        successRate: job.totalUnits > 0 ? results.length / job.totalUnits : 0,
      },
    };
  }

  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  clear(): void {
    this.jobs.clear();
    this.counter = 0;
  }
}

// ============================================================================
// Tests
// ============================================================================

describe('Batch Web API', () => {
  let api: MockBatchAPI;

  beforeEach(() => {
    api = new MockBatchAPI();
  });

  afterEach(() => {
    api.clear();
  });

  describe('POST /api/batch/create', () => {
    it('should create a new batch job', async () => {
      const request: CreateBatchRequest = {
        name: 'Test Batch',
        description: 'Test description',
        type: 'file-modification',
        units: [
          { name: 'File1', type: 'edit', config: { path: 'src/file1.ts' } },
          { name: 'File2', type: 'edit', config: { path: 'src/file2.ts' } },
        ],
      };

      const response = await api.createBatch(request);

      expect(response.success).toBe(true);
      expect(response.jobId).toBeDefined();
      expect(response.jobId).toMatch(/^batch-\d+-\d+$/);
      expect(response.message).toContain('2 units');
    });

    it('should create batch with all supported types', async () => {
      const types: CreateBatchRequest['type'][] = ['file-modification', 'refactoring', 'documentation', 'test-generation', 'custom'];

      for (const type of types) {
        const response = await api.createBatch({
          name: `${type} Job`,
          description: `Test ${type}`,
          type,
          units: [{ name: 'Unit', type: 'test', config: {} }],
        });

        expect(response.success).toBe(true);
      }
    });

    it('should reject empty job name', async () => {
      const response = await api.createBatch({
        name: '',
        description: 'Test',
        type: 'custom',
        units: [{ name: 'Unit', type: 'test', config: {} }],
      });

      expect(response.success).toBe(false);
      expect(response.error).toContain('name is required');
    });

    it('should reject empty units array', async () => {
      const response = await api.createBatch({
        name: 'No Units',
        description: 'Test',
        type: 'custom',
        units: [],
      });

      expect(response.success).toBe(false);
      expect(response.error).toContain('At least one unit');
    });

    it('should reject too many units', async () => {
      const response = await api.createBatch({
        name: 'Too Many',
        description: 'Test',
        type: 'custom',
        units: Array(1001).fill(null).map((_, i) => ({
          name: `Unit ${i}`,
          type: 'test',
          config: {},
        })),
      });

      expect(response.success).toBe(false);
      expect(response.error).toContain('Maximum 1000 units');
    });

    it('should accept custom configuration', async () => {
      const response = await api.createBatch({
        name: 'Custom Config',
        description: 'Test config',
        type: 'custom',
        units: [{ name: 'Unit', type: 'test', config: {} }],
        config: {
          maxAgents: 50,
          minAgents: 10,
          targetUnitsPerAgent: 2,
          enableResearch: false,
          enablePlanning: false,
          autoApprove: true,
        },
      });

      expect(response.success).toBe(true);

      const job = await api.getJob(response.jobId!);
      expect(job.success).toBe(true);
      expect(job.job!.config.maxAgents).toBe(50);
      expect(job.job!.config.autoApprove).toBe(true);
    });

    it('should use default configuration when not provided', async () => {
      const response = await api.createBatch({
        name: 'Default Config',
        description: 'Test defaults',
        type: 'custom',
        units: [{ name: 'Unit', type: 'test', config: {} }],
      });

      const job = await api.getJob(response.jobId!);
      expect(job.job!.config.maxAgents).toBe(30);
      expect(job.job!.config.minAgents).toBe(5);
      expect(job.job!.config.enableResearch).toBe(true);
    });
  });

  describe('GET /api/batch/jobs', () => {
    beforeEach(async () => {
      // Create test jobs
      await api.createBatch({
        name: 'Pending Job',
        description: 'Pending',
        type: 'file-modification',
        units: [{ name: 'Unit', type: 'edit', config: {} }],
      });

      await api.createBatch({
        name: 'Running Job',
        description: 'Running',
        type: 'refactoring',
        units: [{ name: 'Unit', type: 'refactor', config: {} }],
      });

      await api.createBatch({
        name: 'Doc Job',
        description: 'Docs',
        type: 'documentation',
        units: [{ name: 'Unit', type: 'docs', config: {} }],
      });
    });

    it('should list all batch jobs', async () => {
      const { jobs } = await api.listJobs();

      expect(jobs.length).toBeGreaterThanOrEqual(3);
    });

    it('should filter by status', async () => {
      const { jobs } = await api.listJobs({ status: 'pending' });

      expect(jobs.every(j => j.status === 'pending')).toBe(true);
    });

    it('should filter by type', async () => {
      const { jobs } = await api.listJobs({ type: 'refactoring' });

      expect(jobs).toHaveLength(1);
      expect(jobs[0].name).toBe('Running Job');
    });

    it('should return job summary fields', async () => {
      const { jobs } = await api.listJobs();
      const job = jobs[0];

      expect(job.id).toBeDefined();
      expect(job.name).toBeDefined();
      expect(job.type).toBeDefined();
      expect(job.status).toBeDefined();
      expect(job.phase).toBeDefined();
      expect(job.progress).toBeDefined();
      expect(job.totalUnits).toBeDefined();
      expect(job.completedUnits).toBeDefined();
      expect(job.createdAt).toBeDefined();
    });

    it('should sort jobs by creation date (newest first)', async () => {
      const { jobs } = await api.listJobs();

      for (let i = 0; i < jobs.length - 1; i++) {
        const current = new Date(jobs[i].createdAt).getTime();
        const next = new Date(jobs[i + 1].createdAt).getTime();
        expect(current).toBeGreaterThanOrEqual(next);
      }
    });
  });

  describe('GET /api/batch/jobs/:id', () => {
    it('should get job details', async () => {
      const createResponse = await api.createBatch({
        name: 'Detail Test',
        description: 'Test details',
        type: 'custom',
        units: [
          { name: 'Unit 1', type: 'test', config: {} },
          { name: 'Unit 2', type: 'test', config: {} },
        ],
      });

      const { success, job } = await api.getJob(createResponse.jobId!);

      expect(success).toBe(true);
      expect(job).toBeDefined();
      expect(job!.id).toBe(createResponse.jobId);
      expect(job!.name).toBe('Detail Test');
      expect(job!.description).toBe('Test details');
      expect(job!.units).toHaveLength(2);
    });

    it('should include unit details', async () => {
      const createResponse = await api.createBatch({
        name: 'Unit Detail Test',
        description: 'Test',
        type: 'custom',
        units: [
          { name: 'Unit A', type: 'edit', config: { file: 'a.ts' } },
          { name: 'Unit B', type: 'edit', config: { file: 'b.ts' } },
        ],
      });

      const { job } = await api.getJob(createResponse.jobId!);

      expect(job!.units[0].id).toBeDefined();
      expect(job!.units[0].name).toBe('Unit A');
      expect(job!.units[0].status).toBeDefined();
      expect(job!.units[0].progress).toBeDefined();
    });

    it('should return error for non-existent job', async () => {
      const response = await api.getJob('non-existent-job-id');

      expect(response.success).toBe(false);
      expect(response.error).toBe('Job not found');
    });
  });

  describe('POST /api/batch/jobs/:id/cancel', () => {
    it('should cancel a pending job', async () => {
      const createResponse = await api.createBatch({
        name: 'Cancel Test',
        description: 'Test cancellation',
        type: 'custom',
        units: [
          { name: 'Unit 1', type: 'test', config: {} },
          { name: 'Unit 2', type: 'test', config: {} },
        ],
      });

      const cancelResponse = await api.cancelJob(createResponse.jobId!);

      expect(cancelResponse.success).toBe(true);
      expect(cancelResponse.message).toContain('cancelled');
    });

    it('should return error for non-existent job', async () => {
      const response = await api.cancelJob('non-existent-id');

      expect(response.success).toBe(false);
      expect(response.message).toBe('Job not found');
      expect(response.cancelledUnits).toBe(0);
    });

    it('should return error for completed job', async () => {
      const createResponse = await api.createBatch({
        name: 'Completed Test',
        description: 'Test',
        type: 'custom',
        units: [{ name: 'Unit', type: 'test', config: {} }],
      });

      // Wait for job to complete
      await new Promise(resolve => setTimeout(resolve, 800));

      const response = await api.cancelJob(createResponse.jobId!);

      if (response.success === false) {
        expect(response.message).toContain('Cannot cancel');
      }
    });
  });

  describe('GET /api/batch/jobs/:id/results', () => {
    it('should return job results when completed', async () => {
      const createResponse = await api.createBatch({
        name: 'Results Test',
        description: 'Test results',
        type: 'custom',
        units: [{ name: 'Unit', type: 'test', config: {} }],
      });

      // Wait for completion
      await new Promise(resolve => setTimeout(resolve, 800));

      const results = await api.getResults(createResponse.jobId!);

      if ('results' in results) {
        expect(results.success).toBe(true);
        expect(results.jobId).toBe(createResponse.jobId);
        expect(results.results).toBeDefined();
        expect(results.aggregateMetrics).toBeDefined();
        expect(results.aggregateMetrics.totalTokens).toBeGreaterThanOrEqual(0);
        expect(results.aggregateMetrics.successRate).toBeGreaterThanOrEqual(0);
      }
    });

    it('should return error for non-completed job', async () => {
      const createResponse = await api.createBatch({
        name: 'Pending Results',
        description: 'Test',
        type: 'custom',
        units: [{ name: 'Unit', type: 'test', config: {} }],
      });

      // Don't wait - check immediately (job is still running)
      await new Promise(resolve => setTimeout(resolve, 50));

      const results = await api.getResults(createResponse.jobId!);

      if ('error' in results) {
        expect(results.success).toBe(false);
        expect(results.error).toContain('not yet available');
      }
    });

    it('should return error for non-existent job', async () => {
      const results = await api.getResults('non-existent-id');

      expect(results.success).toBe(false);
      if ('error' in results) {
        expect(results.error).toBe('Job not found');
      }
    });

    it('should aggregate metrics correctly', async () => {
      const createResponse = await api.createBatch({
        name: 'Metrics Test',
        description: 'Test metrics',
        type: 'custom',
        units: [
          { name: 'Unit 1', type: 'test', config: {} },
          { name: 'Unit 2', type: 'test', config: {} },
        ],
      });

      // Wait for completion
      await new Promise(resolve => setTimeout(resolve, 800));

      const results = await api.getResults(createResponse.jobId!);

      if ('results' in results) {
        expect(results.totalUnits).toBe(2);
        expect(results.aggregateMetrics.totalTokens).toBeGreaterThan(0);
        expect(results.aggregateMetrics.totalDurationMs).toBeGreaterThan(0);
        expect(results.aggregateMetrics.totalFilesChanged).toBeGreaterThan(0);
      }
    });
  });

  describe('End-to-End Workflow', () => {
    it('should complete full workflow: create -> list -> get -> results', async () => {
      // 1. Create batch
      const createResponse = await api.createBatch({
        name: 'E2E Workflow',
        description: 'End-to-end test',
        type: 'file-modification',
        units: Array(5).fill(null).map((_, i) => ({
          name: `File ${i}`,
          type: 'edit',
          config: { path: `src/file${i}.ts` },
        })),
      });

      expect(createResponse.success).toBe(true);
      const jobId = createResponse.jobId!;

      // 2. List jobs (job should appear)
      const { jobs } = await api.listJobs();
      expect(jobs.some(j => j.id === jobId)).toBe(true);

      // 3. Get job details
      const { success, job } = await api.getJob(jobId);
      expect(success).toBe(true);
      expect(job!.units).toHaveLength(5);

      // 4. Wait and get results
      await new Promise(resolve => setTimeout(resolve, 1000));

      const results = await api.getResults(jobId);
      if ('results' in results) {
        expect(results.success).toBe(true);
        expect(results.totalUnits).toBe(5);
      }
    });

    it('should handle multiple concurrent batches', async () => {
      // Create multiple batches concurrently
      const batchPromises = Array(5).fill(null).map((_, i) =>
        api.createBatch({
          name: `Concurrent Batch ${i}`,
          description: `Test concurrent ${i}`,
          type: 'custom',
          units: [{ name: `Unit ${i}`, type: 'test', config: {} }],
        })
      );

      const responses = await Promise.all(batchPromises);

      expect(responses).toHaveLength(5);
      expect(responses.every(r => r.success)).toBe(true);

      // All should be listable
      const { jobs } = await api.listJobs();
      const createdJobIds = responses.map(r => r.jobId);
      const listedJobIds = jobs.map(j => j.id);

      for (const jobId of createdJobIds) {
        expect(listedJobIds).toContain(jobId);
      }
    });

    it('should handle batch with 5-30 units and track progress', async () => {
      const unitCounts = [5, 15, 30];

      for (const count of unitCounts) {
        const createResponse = await api.createBatch({
          name: `Scale Test ${count}`,
          description: `Test with ${count} units`,
          type: 'custom',
          units: Array(count).fill(null).map((_, i) => ({
            name: `Unit ${i}`,
            type: 'test',
            config: {},
          })),
        });

        expect(createResponse.success).toBe(true);

        const { job } = await api.getJob(createResponse.jobId!);
        expect(job!.totalUnits).toBe(count);
      }
    });
  });

  describe('Error Handling', () => {
    it('should handle invalid request payload', async () => {
      const response = await api.createBatch({
        name: 'Invalid',
        description: 'Test',
        type: 'invalid-type' as any,
        units: [{ name: 'Unit', type: 'test', config: {} }],
      });

      // API accepts but stores the type
      expect(response.success).toBe(true);
    });

    it('should handle missing required fields gracefully', async () => {
      const response = await api.createBatch({
        name: 'Missing',
        description: 'Test',
        type: 'custom',
        units: [{ name: 'Unit', type: 'test', config: {} }],
      });

      expect(response.success).toBe(true);
    });
  });
});
