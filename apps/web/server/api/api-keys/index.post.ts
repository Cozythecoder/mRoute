/**
 * POST /api/api-keys
 * Create a new API key
 *
 * Authorization: Bearer <token>
 * Body: {
 *   name: string,
 *   scopes?: ('read' | 'write' | 'admin')[],
 *   expiresAt?: string | null,
 *   restrictions?: {
 *     allowedEndpoints?: string[],
 *     blockedEndpoints?: string[],
 *     allowedProviders?: string[]
 *   },
 *   description?: string
 * }
 */

import { defineEventHandler, createError, getHeader, readBody } from 'h3';
import { getApiKeyManager } from '../../utils/api-keys';
import { requireAuth, hasPermission } from '../../utils/auth/index';
import type { ApiKeyScope } from '../../utils/api-keys';

export default defineEventHandler(async (event) => {
  try {
    // Require authentication
    const auth = await requireAuth(event);

    // Parse request body
    const body = await readBody(event);

    // Validate required fields
    if (!body.name || typeof body.name !== 'string') {
      throw createError({
        statusCode: 400,
        statusMessage: 'Bad Request: name is required',
      });
    }

    // Validate scopes
    const validScopes: ApiKeyScope[] = ['read', 'write', 'admin'];
    const scopes: ApiKeyScope[] = body.scopes || ['read'];

    for (const scope of scopes) {
      if (!validScopes.includes(scope)) {
        throw createError({
          statusCode: 400,
          statusMessage: `Bad Request: Invalid scope '${scope}'`,
        });
      }
    }

    // Check if creating admin scope requires admin permission
    if (scopes.includes('admin') && !hasPermission(auth.user!, 'admin')) {
      throw createError({
        statusCode: 403,
        statusMessage: 'Forbidden: Admin scope requires admin permission',
      });
    }

    // Parse expiration date
    let expiresAt: Date | null = null;
    if (body.expiresAt) {
      expiresAt = new Date(body.expiresAt);
      if (isNaN(expiresAt.getTime())) {
        throw createError({
          statusCode: 400,
          statusMessage: 'Bad Request: Invalid expiresAt date format',
        });
      }
      if (expiresAt <= new Date()) {
        throw createError({
          statusCode: 400,
          statusMessage: 'Bad Request: expiresAt must be in the future',
        });
      }
    }

    // Get client info
    const forwarded = getHeader(event, 'x-forwarded-for');
    const ipAddress = forwarded ? forwarded.split(',')[0]?.trim() : event.node.req.socket.remoteAddress;
    const userAgent = getHeader(event, 'user-agent');

    // Create the API key using new manager
    const manager = getApiKeyManager();
    const newKey = await manager.createKey({
      name: body.name.trim(),
      userId: auth.user!.id,
      scopes,
      restrictions: body.restrictions || {},
      expiresAt,
      description: body.description,
      createdByIp: ipAddress,
      userAgent: userAgent || undefined,
    });

    // Return the new key - fullKey is ONLY returned here
    return {
      success: true,
      key: {
        id: newKey.id,
        name: newKey.name,
        fullKey: newKey.fullKey,
        prefix: newKey.keyPrefix,
        scopes: newKey.scopes,
        restrictions: newKey.restrictions,
        expiresAt: newKey.expiresAt,
        createdAt: newKey.createdAt,
      },
      warning: 'Store this key securely - it will not be shown again!',
    };
  } catch (error: unknown) {
    if (error && typeof error === 'object' && 'statusCode' in error) {
      throw error;
    }
    console.error('Error creating API key:', error);
    throw createError({
      statusCode: 500,
      statusMessage: 'Internal server error',
    });
  }
});
