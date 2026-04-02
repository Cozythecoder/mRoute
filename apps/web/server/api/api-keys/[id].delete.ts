/**
 * DELETE /api/api-keys/:id
 * Revoke an API key
 */

import { defineEventHandler, createError, getRouterParam, getHeader } from 'h3';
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

    const forwarded = getHeader(event, 'x-forwarded-for');
    const ipAddress = forwarded ? forwarded.split(',')[0]?.trim() : event.node.req.socket.remoteAddress;
    const userAgent = getHeader(event, 'user-agent');

    const revoked = await manager.revokeKey(auth.user!.id, keyId, ipAddress, userAgent || undefined);

    if (!revoked) {
      throw createError({
        statusCode: 404,
        statusMessage: 'Not Found: API key not found or already revoked',
      });
    }

    return {
      success: true,
      message: 'API key revoked successfully',
    };
  } catch (error: unknown) {
    if (error && typeof error === 'object' && 'statusCode' in error) {
      throw error;
    }
    console.error('Error revoking API key:', error);
    throw createError({
      statusCode: 500,
      statusMessage: 'Internal server error',
    });
  }
});
