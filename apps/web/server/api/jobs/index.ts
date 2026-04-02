import { defineEventHandler, getQuery, readBody, createError, getMethod } from 'h3';
import { getJobQueue, JobStatus, JobType, JobPriority } from '../../utils/job-queue';

// GET /api/jobs - List all jobs
// POST /api/jobs - Submit a new job
export default defineEventHandler(async (event) => {
  const method = getMethod(event);

  switch (method) {
    case 'GET':
      return listJobs(event);
    case 'POST':
      return submitJob(event);
    default:
      throw createError({ statusCode: 405, statusMessage: 'Method not allowed' });
  }
});

async function listJobs(event: any) {
  const query = getQuery(event);
  const queue = getJobQueue();

  const jobs = queue.getJobs({
    status: query.status as JobStatus | undefined,
    type: query.type as JobType | undefined,
    limit: query.limit ? parseInt(query.limit as string) : 50,
    offset: query.offset ? parseInt(query.offset as string) : 0,
  });

  return {
    jobs: jobs.map(job => ({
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
    })),
    stats: queue.getStats(),
  };
}

async function submitJob(event: any) {
  const body = await readBody(event);
  const queue = getJobQueue();

  // Validate required fields
  if (!body.type || !body.data) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Missing required fields: type, data',
    });
  }

  // Validate job type
  const validTypes: JobType[] = ['workflow_run', 'agent_task', 'provider_sync', 'index_build'];
  if (!validTypes.includes(body.type)) {
    throw createError({
      statusCode: 400,
      statusMessage: `Invalid job type. Must be one of: ${validTypes.join(', ')}`,
    });
  }

  const job = await queue.submit(body.type as JobType, body.data, {
    priority: body.priority as JobPriority | undefined,
    maxRetries: body.maxRetries,
    timeout: body.timeout,
  });

  return {
    id: job.id,
    type: job.type,
    status: job.status,
    priority: job.priority,
    progress: job.progress,
    createdAt: job.createdAt,
  };
}
