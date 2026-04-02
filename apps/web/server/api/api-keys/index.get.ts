/**
 * GET /api/api-keys
 * List all API keys for the authenticated user
 *
 * Authorization: Bearer <token>
 */

import { defineEventHandler, createError } from 'h3';
import { getApiKeyManager } from '../../utils/api-keys';
import { requireAuth, hasPermission, type AuthContext } from '../../utils/auth/index';

export default defineEventHandler(async (event) => {
  try {
    // Require authentication
    const auth = await requireAuth(event);

    // Check permissions
    if (!hasPermission(auth.user!, 'admin') && !hasPermission(auth.user!, 'chat:read')) {
      throw createError({
        statusCode: 403,
        statusMessage: 'Forbidden: Insufficient permissions',
      });
    }

    // Get API key manager
    const manager = getApiKeyManager();

    // List all keys for this user
    const keys = await manager.listKeys(auth.user!.id);

    // Sanitize keys - never return the keyHash (internal use only)
    const sanitizedKeys = keys.map((key) => ({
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
      metadata: {
        description: key.metadata?.description,
      },
    }));

    return {
      success: true,
      keys: sanitizedKeys,
    };
  } catch (error: unknown) {
    // Re-throw H3 errors (already formatted)
    if (error && typeof error === 'object' && 'statusCode' in error) {
      throw error;
    }

    // Log and return generic error
    console.error('Error listing API keys:', error);
    throw createError({
      statusCode: 500,
      statusMessage: 'Internal server error',
    });
  }
});
