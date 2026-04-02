import { startJobWorker, stopJobWorker } from './job-handlers';
import { getJobQueue } from './job-queue';

// Global worker state
let workerStarted = false;

export function initJobSystem(): void {
  if (workerStarted) {
    console.log('[JobSystem] Already initialized');
    return;
  }

  // Clear old jobs on startup (jobs older than 24 hours)
  const queue = getJobQueue();
  const cleared = queue.clearOldJobs(24 * 60 * 60 * 1000);
  if (cleared > 0) {
    console.log(`[JobSystem] Cleared ${cleared} old jobs`);
  }

  // Start the worker
  startJobWorker();
  workerStarted = true;

  // Handle graceful shutdown
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  console.log('[JobSystem] Initialized');
}

function shutdown(): void {
  console.log('[JobSystem] Shutting down...');
  stopJobWorker();
  workerStarted = false;
  process.exit(0);
}

export function getJobSystemStatus(): { running: boolean } {
  return { running: workerStarted };
}
