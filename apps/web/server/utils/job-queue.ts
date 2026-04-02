import { EventEmitter } from 'events';

export type JobType = 'workflow_run' | 'agent_task' | 'provider_sync' | 'index_build';
export type JobStatus = 'queued' | 'running' | 'completed' | 'failed' | 'cancelled';
export type JobPriority = 'low' | 'normal' | 'high' | 'critical';

export interface Job {
  id: string;
  type: JobType;
  status: JobStatus;
  priority: JobPriority;
  data: Record<string, unknown>;
  progress: number;
  result?: unknown;
  error?: string;
  createdAt: Date;
  startedAt?: Date;
  completedAt?: Date;
  retryCount: number;
  maxRetries: number;
  timeout: number;
}

export interface JobOptions {
  priority?: JobPriority;
  maxRetries?: number;
  timeout?: number;
}

const PRIORITY_WEIGHTS: Record<JobPriority, number> = {
  critical: 100,
  high: 75,
  normal: 50,
  low: 25,
};

class JobQueue extends EventEmitter {
  private jobs: Map<string, Job> = new Map();
  private queue: string[] = [];
  private runningJobs: Set<string> = new Set();
  private maxConcurrency: number;
  private jobCounter = 0;

  constructor(maxConcurrency = 4) {
    super();
    this.maxConcurrency = maxConcurrency;
  }

  async submit(
    type: JobType,
    data: Record<string, unknown>,
    options: JobOptions = {}
  ): Promise<Job> {
    const id = `job_${Date.now()}_${++this.jobCounter}`;
    const job: Job = {
      id,
      type,
      status: 'queued',
      priority: options.priority || 'normal',
      data,
      progress: 0,
      retryCount: 0,
      maxRetries: options.maxRetries ?? 3,
      timeout: options.timeout ?? 300000, // 5 min default
      createdAt: new Date(),
    };

    this.jobs.set(id, job);
    this.insertIntoQueue(id, job.priority);

    this.emit('job:submitted', job);
    this.processQueue();

    return job;
  }

  private insertIntoQueue(jobId: string, priority: JobPriority) {
    const weight = PRIORITY_WEIGHTS[priority];
    let inserted = false;

    for (let i = 0; i < this.queue.length; i++) {
      const existingJob = this.jobs.get(this.queue[i]);
      if (existingJob && PRIORITY_WEIGHTS[existingJob.priority] < weight) {
        this.queue.splice(i, 0, jobId);
        inserted = true;
        break;
      }
    }

    if (!inserted) {
      this.queue.push(jobId);
    }
  }

  private processQueue() {
    if (this.runningJobs.size >= this.maxConcurrency) return;
    if (this.queue.length === 0) return;

    const jobId = this.queue.shift();
    if (!jobId) return;

    const job = this.jobs.get(jobId);
    if (!job || job.status !== 'queued') {
      this.processQueue();
      return;
    }

    this.runningJobs.add(jobId);
    job.status = 'running';
    job.startedAt = new Date();

    this.emit('job:started', job);
  }

  getNextJob(): Job | null {
    for (const [id, job] of this.jobs) {
      if (job.status === 'running' && !this.runningJobs.has(id)) {
        return job;
      }
    }
    return null;
  }

  updateProgress(jobId: string, progress: number): void {
    const job = this.jobs.get(jobId);
    if (job && job.status === 'running') {
      job.progress = Math.min(100, Math.max(0, progress));
      this.emit('job:progress', job);
    }
  }

  completeJob(jobId: string, result?: unknown): void {
    const job = this.jobs.get(jobId);
    if (!job) return;

    job.status = 'completed';
    job.progress = 100;
    job.result = result;
    job.completedAt = new Date();

    this.runningJobs.delete(jobId);
    this.emit('job:completed', job);
    this.processQueue();
  }

  failJob(jobId: string, error: string): void {
    const job = this.jobs.get(jobId);
    if (!job) return;

    if (job.retryCount < job.maxRetries) {
      job.retryCount++;
      job.status = 'queued';
      job.startedAt = undefined;
      this.runningJobs.delete(jobId);
      this.insertIntoQueue(jobId, job.priority);
      this.emit('job:retry', job);
      this.processQueue();
    } else {
      job.status = 'failed';
      job.error = error;
      job.completedAt = new Date();
      this.runningJobs.delete(jobId);
      this.emit('job:failed', job);
      this.processQueue();
    }
  }

  cancelJob(jobId: string): boolean {
    const job = this.jobs.get(jobId);
    if (!job) return false;

    if (job.status === 'queued') {
      const index = this.queue.indexOf(jobId);
      if (index > -1) {
        this.queue.splice(index, 1);
      }
      job.status = 'cancelled';
      job.completedAt = new Date();
      this.emit('job:cancelled', job);
      return true;
    }

    if (job.status === 'running') {
      this.runningJobs.delete(jobId);
      job.status = 'cancelled';
      job.completedAt = new Date();
      this.emit('job:cancelled', job);
      return true;
    }

    return false;
  }

  getJob(jobId: string): Job | undefined {
    return this.jobs.get(jobId);
  }

  getJobs(
    options: {
      status?: JobStatus;
      type?: JobType;
      limit?: number;
      offset?: number;
    } = {}
  ): Job[] {
    let jobs = Array.from(this.jobs.values());

    if (options.status) {
      jobs = jobs.filter((j) => j.status === options.status);
    }

    if (options.type) {
      jobs = jobs.filter((j) => j.type === options.type);
    }

    // Sort by createdAt desc
    jobs.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());

    const offset = options.offset ?? 0;
    const limit = options.limit ?? 50;

    return jobs.slice(offset, offset + limit);
  }

  getStats(): {
    total: number;
    queued: number;
    running: number;
    completed: number;
    failed: number;
    cancelled: number;
  } {
    const jobs = Array.from(this.jobs.values());
    return {
      total: jobs.length,
      queued: jobs.filter((j) => j.status === 'queued').length,
      running: jobs.filter((j) => j.status === 'running').length,
      completed: jobs.filter((j) => j.status === 'completed').length,
      failed: jobs.filter((j) => j.status === 'failed').length,
      cancelled: jobs.filter((j) => j.status === 'cancelled').length,
    };
  }

  clearOldJobs(maxAge: number): number {
    const cutoff = Date.now() - maxAge;
    let cleared = 0;

    for (const [id, job] of this.jobs) {
      if (job.completedAt && job.completedAt.getTime() < cutoff) {
        this.jobs.delete(id);
        cleared++;
      }
    }

    return cleared;
  }

  setConcurrency(max: number): void {
    this.maxConcurrency = max;
    this.processQueue();
  }
}

// Singleton instance
let queue: JobQueue | null = null;

export function getJobQueue(): JobQueue {
  if (!queue) {
    queue = new JobQueue();
  }
  return queue;
}

export function createJobQueue(maxConcurrency?: number): JobQueue {
  return new JobQueue(maxConcurrency);
}
