/**
 * GET /api/api-keys/:id/stats
 * Get usage statistics for a specific API key
 */

import { defineEventHandler, createError, getRouterParam } from 'h3';
import { getApiKeyManager } from '../../utils/api-keys';
import { requireAuth } from '../../utils/auth/index';

export default defineEventHandler(async (event) => {
  try {
    const keyId = getRouterParam(event, 'id');
    if (!keyId) {
      throw createError({
        statusCode: 400,
        statusMessage: 'Bad Request: Key ID is required',
      });
    }

    const auth = await requireAuth(event);
    const manager = getApiKeyManager();

    const stats = await manager.getKeyStats(auth.user!.id, keyId);
    if (!stats) {
      throw createError({
        statusCode: 404,
        statusMessage: 'Not Found: API key not found',
      });
    }

    return {
      success: true,
      stats: {
        totalRequests: stats.totalRequests,
        lastUsedAt: stats.lastUsedAt,
        requestsThisMinute: stats.requestsThisMinute,
        requestsThisHour: stats.requestsThisHour,
        requestsToday: stats.requestsToday,
        windowStartMinute: stats.windowStartMinute,
        windowStartHour: stats.windowStartHour,
        windowStartDay: stats.windowStartDay,
      },
    };
  } catch (error: unknown) {
    if (error && typeof error === 'object' && 'statusCode' in error) {
      throw error;
    }
    console.error('Error getting API key stats:', error);
    throw createError({
      statusCode: 500,
      statusMessage: 'Internal server error',
    });
  }
});

