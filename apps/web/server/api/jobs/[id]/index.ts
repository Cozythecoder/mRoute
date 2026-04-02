import { defineEventHandler, createError, getRouterParam, getMethod } from 'h3';
import { getJobQueue } from '../../utils/job-queue';
import { getJobWorker } from '../../utils/job-worker';

// GET /api/jobs/:id - Get job details
// DELETE /api/jobs/:id - Cancel job
export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id');
  if (!id) {
    throw createError({ statusCode: 400, statusMessage: 'Job ID is required' });
  }

  const method = getMethod(event);
  const queue = getJobQueue();

  switch (method) {
    case 'GET':
      return getJob(id, queue);
    case 'DELETE':
      return cancelJob(id, queue);
    default:
      throw createError({ statusCode: 405, statusMessage: 'Method not allowed' });
  }
});

function getJob(id: string, queue: ReturnType<typeof getJobQueue>) {
  const job = queue.getJob(id);

  if (!job) {
    throw createError({ statusCode: 404, statusMessage: 'Job not found' });
  }

  return {
    id: job.id,
    type: job.type,
    status: job.status,
    priority: job.priority,
    progress: job.progress,
    data: job.data,
    result: job.result,
    error: job.error,
    createdAt: job.createdAt,
    startedAt: job.startedAt,
    completedAt: job.completedAt,
    retryCount: job.retryCount,
    maxRetries: job.maxRetries,
  };
}

function cancelJob(id: string, queue: ReturnType<typeof getJobQueue>) {
  const job = queue.getJob(id);

  if (!job) {
    throw createError({ statusCode: 404, statusMessage: 'Job not found' });
  }

  // Try to cancel via worker if running
  const worker = getJobWorker();
  if (job.status === 'running') {
    worker.cancelJob(id);
  }

  const cancelled = queue.cancelJob(id);

  if (!cancelled) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Job cannot be cancelled (may already be completed or failed)',
    });
  }

  return {
    id,
    status: 'cancelled',
    cancelled: true,
  };
}
