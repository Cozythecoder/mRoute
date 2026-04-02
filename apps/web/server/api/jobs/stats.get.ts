import { defineEventHandler, getMethod, createError } from 'h3';
import { getJobQueue } from '../../utils/job-queue';

export default defineEventHandler(async (event) => {
  const method = getMethod(event);
  if (method !== 'GET') {
    throw createError({ statusCode: 405, statusMessage: 'Method not allowed' });
  }

  const queue = getJobQueue();

  return queue.getStats();
});
