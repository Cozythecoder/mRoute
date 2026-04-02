/**
 * POST /api/auth/apikeys/[id]/revoke
 * Revoke an API key
 */

import { requireAuth, revokeApiKey } from '../../utils/auth/index'

export default defineEventHandler(async (event) => {
  // Require authentication
  const auth = await requireAuth(event)

  const id = getRouterParam(event, 'id')
  if (!id) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Bad Request',
      message: 'API key ID required',
    })
  }

  const success = revokeApiKey(auth.user!.id, id)

  if (!success) {
    throw createError({
      statusCode: 404,
      statusMessage: 'Not Found',
      message: 'API key not found',
    })
  }

  return {
    success: true,
    message: 'API key revoked',
  }
})

import { getRouterParam, createError, defineEventHandler } from 'h3'
