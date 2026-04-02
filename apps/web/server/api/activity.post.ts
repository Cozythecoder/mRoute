/**
 * POST /api/activity - Log a new activity
 */

import { getDashboardStorage, type ActivityEntry } from '~/server/utils/storage';
import { readBody } from 'h3';

export default defineEventHandler(async (event) => {
  const method = getMethod(event);

  if (method !== 'POST') {
    throw createError({ statusCode: 405, statusMessage: 'Method not allowed' });
  }

  try {
    const body = await readBody(event);

    // Validate required fields
    if (!body.type || !body.title) {
      throw createError({ statusCode: 400, statusMessage: 'Type and title are required' });
    }

    if (!['chat', 'workflow', 'provider', 'system', 'tool', 'error'].includes(body.type)) {
      throw createError({ statusCode: 400, statusMessage: 'Invalid activity type' });
    }

    if (!body.status || !['success', 'error', 'pending', 'cancelled'].includes(body.status)) {
      throw createError({ statusCode: 400, statusMessage: 'Invalid status' });
    }

    const storage = await getDashboardStorage();

    const activity = await storage.logActivity({
      type: body.type,
      title: body.title,
      description: body.description,
      provider: body.provider,
      model: body.model,
      duration: body.duration,
      tokens: body.tokens,
      cost: body.cost,
      status: body.status,
      metadata: body.metadata,
    });

    return {
      activity,
      success: true,
      timestamp: new Date().toISOString(),
    };
  } catch (error) {
    if (error && typeof error === 'object' && 'statusCode' in error) {
      throw error;
    }
    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'Failed to log activity',
    });
  }
});
