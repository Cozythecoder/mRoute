import { getActivityStore } from '../../utils/activity';

const activityStore = getActivityStore();

export default defineEventHandler(async (event) => {
  try {
    const query = getQuery(event);

    // Support time range queries
    const timeRange: { hours?: number; days?: number } = {};
    if (query.hours) {
      timeRange.hours = parseInt(query.hours as string, 10);
    } else if (query.days) {
      timeRange.days = parseInt(query.days as string, 10);
    }

    const stats = activityStore.getStats(Object.keys(timeRange).length > 0 ? timeRange : undefined);

    return {
      stats,
      generatedAt: Date.now(),
    };

  } catch (error) {
    console.error('[Activity Stats API Error]', error);
    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'Failed to get activity statistics',
    });
  }
});
