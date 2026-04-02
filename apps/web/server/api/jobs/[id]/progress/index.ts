import { defineEventHandler, createError, getRouterParam } from 'h3';
import { getJobQueue } from '../../utils/job-queue';

// GET /api/jobs/:id/progress - SSE stream of job progress
export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id');
  if (!id) {
    throw createError({ statusCode: 400, statusMessage: 'Job ID is required' });
  }

  const queue = getJobQueue();
  const job = queue.getJob(id);

  if (!job) {
    throw createError({ statusCode: 404, statusMessage: 'Job not found' });
  }

  // Set up SSE headers
  setHeader(event, 'Content-Type', 'text/event-stream');
  setHeader(event, 'Cache-Control', 'no-cache');
  setHeader(event, 'Connection', 'keep-alive');

  const stream = event.node.res;

  return new Promise<void>((resolve) => {
    // Send initial progress
    stream.write(`data: ${JSON.stringify({ progress: job.progress, status: job.status })}\n\n`);

    // If already finished, end immediately
    if (job.status === 'completed' || job.status === 'failed' || job.status === 'cancelled') {
      stream.write(`data: ${JSON.stringify({ progress: job.progress, status: job.status, result: job.result, error: job.error })}\n\n`);
      resolve();
      return;
    }

    // Set up listeners for this job
    const onProgress = (updatedJob: typeof job) => {
      if (updatedJob.id === id) {
        stream.write(`data: ${JSON.stringify({ progress: updatedJob.progress, status: updatedJob.status })}\n\n`);

        if (updatedJob.status === 'completed' || updatedJob.status === 'failed' || updatedJob.status === 'cancelled') {
          cleanup();
          resolve();
        }
      }
    };

    const onComplete = (updatedJob: typeof job) => {
      if (updatedJob.id === id) {
        stream.write(`data: ${JSON.stringify({ progress: 100, status: updatedJob.status, result: updatedJob.result })}\n\n`);
        cleanup();
        resolve();
      }
    };

    const onFail = (updatedJob: typeof job) => {
      if (updatedJob.id === id) {
        stream.write(`data: ${JSON.stringify({ progress: updatedJob.progress, status: updatedJob.status, error: updatedJob.error })}\n\n`);
        cleanup();
        resolve();
      }
    };

    const onCancel = (updatedJob: typeof job) => {
      if (updatedJob.id === id) {
        stream.write(`data: ${JSON.stringify({ progress: updatedJob.progress, status: 'cancelled' })}\n\n`);
        cleanup();
        resolve();
      }
    };

    const cleanup = () => {
      queue.off('job:progress', onProgress);
      queue.off('job:completed', onComplete);
      queue.off('job:failed', onFail);
      queue.off('job:cancelled', onCancel);
    };

    // Handle client disconnect
    event.node.req.on('close', () => {
      cleanup();
      resolve();
    });

    // Subscribe to events
    queue.on('job:progress', onProgress);
    queue.on('job:completed', onComplete);
    queue.on('job:failed', onFail);
    queue.on('job:cancelled', onCancel);
  });
});
