/**
 * POST /api/storage/activities - Create an activity
 */

import { getActivityStorage, type Activity } from '../../utils/db';

export default defineEventHandler(async (event) => {
  const method = getMethod(event);

  if (method !== 'POST') {
    throw createError({ statusCode: 405, statusMessage: 'Method not allowed' });
  }

  try {
    const body = await readBody(event);

    if (!body.type) {
      throw createError({
        statusCode: 400,
        statusMessage: 'Activity type is required',
      });
    }

    const activityStorage = getActivityStorage();

    const activity: Activity = activityStorage.create({
      type: body.type,
      user: body.user,
      status: body.status ?? 'pending',
      metadata: body.metadata,
      related_id: body.related_id,
      timestamp: Date.now(),
    });

    return {
      success: true,
      activity,
    };
  } catch (error) {
    if (error && typeof error === 'object' && 'statusCode' in error) {
      throw error;
    }
    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'Failed to create activity',
    });
  }
});
