/**
 * GET /api/storage/activities - Get all activities
 */

import { getActivityStorage } from '../../utils/db';

export default defineEventHandler(async (event) => {
  const method = getMethod(event);

  if (method !== 'GET') {
    throw createError({ statusCode: 405, statusMessage: 'Method not allowed' });
  }

  try {
    const activityStorage = getActivityStorage();

    // Support query parameters
    const query = getQuery(event);
    const type = query.type as string | undefined;
    const status = query.status as string | undefined;
    const limit = query.limit ? parseInt(query.limit as string, 10) : 50;
    const offset = query.offset ? parseInt(query.offset as string, 10) : 0;

    const where: Record<string, unknown> = {};
    if (type) where.type = type;
    if (status) where.status = status;

    const activities = activityStorage.list({
      where: Object.keys(where).length > 0 ? where : undefined,
      limit,
      offset,
      orderBy: { column: 'timestamp', direction: 'DESC' },
    });

    return {
      success: true,
      activities,
      count: activities.length,
      total: activityStorage.count(),
    };
  } catch (error) {
    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'Failed to get activities',
    });
  }
});
