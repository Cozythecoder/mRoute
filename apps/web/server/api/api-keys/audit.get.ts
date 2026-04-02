/**
 * GET /api/api-keys/audit
 * Get audit log for the authenticated user's API keys
 */

import { defineEventHandler, createError, getQuery } from 'h3';
import { getApiKeyManager } from '../../utils/api-keys';
import { requireAuth } from '../../utils/auth/index';

export default defineEventHandler(async (event) => {
  try {
    const auth = await requireAuth(event);
    const query = getQuery(event);
    let limit = parseInt(query.limit as string) || 100;
    limit = Math.min(Math.max(limit, 1), 1000);

    const manager = getApiKeyManager();
    const entries = await manager.getAuditLog(auth.user!.id, limit);

    return {
      success: true,
      entries,
      count: entries.length,
    };
  } catch (error: unknown) {
    if (error && typeof error === 'object' && 'statusCode' in error) {
      throw error;
    }
    console.error('Error getting audit log:', error);
    throw createError({
      statusCode: 500,
      statusMessage: 'Internal server error',
    });
  }
});

