import type { Job, JobType } from './job-queue';
import { getJobQueue } from './job-queue';
import { EventEmitter } from 'events';

interface WorkerConfig {
  maxConcurrency: number;
  pollInterval: number;
}

type JobHandler = (job: Job, updateProgress: (pct: number) => void) => Promise<unknown>;

class JobWorker extends EventEmitter {
  private handlers: Map<JobType, JobHandler> = new Map();
  private activeJobs: Map<string, AbortController> = new Map();
  private config: WorkerConfig;
  private running = false;
  private pollTimer: NodeJS.Timeout | null = null;

  constructor(config: Partial<WorkerConfig> = {}) {
    super();
    this.config = {
      maxConcurrency: config.maxConcurrency ?? 4,
      pollInterval: config.pollInterval ?? 1000,
    };
  }

  registerHandler(type: JobType, handler: JobHandler): void {
    this.handlers.set(type, handler);
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.poll();
    this.emit('worker:started');
  }

  stop(): void {
    this.running = false;
    if (this.pollTimer) {
      clearTimeout(this.pollTimer);
      this.pollTimer = null;
    }

    // Cancel all active jobs
    for (const [jobId, controller] of this.activeJobs) {
      controller.abort();
      this.activeJobs.delete(jobId);
      this.emit('job:cancelled', { jobId });
    }

    this.emit('worker:stopped');
  }

  private poll(): void {
    if (!this.running) return;

    this.processJobs();

    this.pollTimer = setTimeout(() => {
      this.poll();
    }, this.config.pollInterval);
  }

  private async processJobs(): Promise<void> {
    const queue = getJobQueue();

    // Get running jobs that need processing
    const jobs = queue.getJobs({ status: 'running' });
    const availableSlots = this.config.maxConcurrency - this.activeJobs.size;

    if (availableSlots <= 0) return;

    // Find jobs not yet being processed
    const pendingJobs = jobs.filter((j) => !this.activeJobs.has(j.id)).slice(0, availableSlots);

    for (const job of pendingJobs) {
      this.executeJob(job);
    }
  }

  private async executeJob(job: Job): Promise<void> {
    const handler = this.handlers.get(job.type);
    if (!handler) {
      getJobQueue().failJob(job.id, `No handler registered for job type: ${job.type}`);
      return;
    }

    const controller = new AbortController();
    this.activeJobs.set(job.id, controller);

    const updateProgress = (pct: number) => {
      if (!controller.signal.aborted) {
        getJobQueue().updateProgress(job.id, pct);
      }
    };

    // Set up timeout
    const timeoutId = setTimeout(() => {
      controller.abort();
    }, job.timeout);

    this.emit('job:executing', { jobId: job.id, type: job.type });

    try {
      const result = await handler(job, updateProgress);

      if (!controller.signal.aborted) {
        clearTimeout(timeoutId);
        getJobQueue().completeJob(job.id, result);
        this.emit('job:finished', { jobId: job.id, success: true });
      }
    } catch (error) {
      clearTimeout(timeoutId);
      const errorMessage = error instanceof Error ? error.message : String(error);

      if (!controller.signal.aborted) {
        getJobQueue().failJob(job.id, errorMessage);
        this.emit('job:finished', { jobId: job.id, success: false, error: errorMessage });
      }
    } finally {
      this.activeJobs.delete(job.id);
    }
  }

  cancelJob(jobId: string): boolean {
    const controller = this.activeJobs.get(jobId);
    if (controller) {
      controller.abort();
      this.activeJobs.delete(jobId);
      return true;
    }
    return false;
  }

  getActiveJobs(): string[] {
    return Array.from(this.activeJobs.keys());
  }

  isRunning(): boolean {
    return this.running;
  }
}

// Singleton instance
let worker: JobWorker | null = null;

export function getJobWorker(): JobWorker {
  if (!worker) {
    worker = new JobWorker();
  }
  return worker;
}

export function createJobWorker(config?: Partial<WorkerConfig>): JobWorker {
  return new JobWorker(config);
}

export { JobWorker };
export type { JobHandler };
