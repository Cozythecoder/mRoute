/**
 * GET /api/api-keys/:id
 * Get details of a specific API key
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

    const key = await manager.getKey(auth.user!.id, keyId);
    if (!key) {
      throw createError({
        statusCode: 404,
        statusMessage: 'Not Found: API key not found',
      });
    }

    return {
      success: true,
      key: {
        id: key.id,
        name: key.name,
        prefix: key.keyPrefix,
        scopes: key.scopes,
        restrictions: key.restrictions,
        rateLimit: key.rateLimit,
        expiresAt: key.expiresAt,
        createdAt: key.createdAt,
        revokedAt: key.revokedAt,
        lastUsedAt: key.usage.lastUsedAt,
        totalRequests: key.usage.totalRequests,
        requestsThisMinute: key.usage.requestsThisMinute,
        requestsThisHour: key.usage.requestsThisHour,
        requestsToday: key.usage.requestsToday,
        metadata: {
          description: key.metadata?.description,
          createdByIp: key.metadata?.createdByIp,
        },
      },
    };
  } catch (error: unknown) {
    if (error && typeof error === 'object' && 'statusCode' in error) {
      throw error;
    }
    console.error('Error getting API key:', error);
    throw createError({
      statusCode: 500,
      statusMessage: 'Internal server error',
    });
  }
});
