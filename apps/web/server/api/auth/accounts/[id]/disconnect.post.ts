/**
 * POST /api/auth/accounts/[id]/disconnect
 * Disconnect a connected account
 */

import { requireAuth, disconnectAccount, authManager } from '../../utils/auth/index'

export default defineEventHandler(async (event) => {
  // Require authentication
  const auth = await requireAuth(event)

  const id = getRouterParam(event, 'id')
  if (!id) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Bad Request',
      message: 'Account ID required',
    })
  }

  // Try authManager disconnect first (for OAuth accounts)
  try {
    if (auth.token) {
      await authManager.logout(auth.session?.sessionId || '', false)
    }
  } catch {
    // Fall through to local disconnect
  }

  // Local disconnect
  const success = disconnectAccount(auth.user!.id, id)

  if (!success) {
    throw createError({
      statusCode: 404,
      statusMessage: 'Not Found',
      message: 'Account not found',
    })
  }

  return {
    success: true,
    message: 'Account disconnected',
  }
})

import { getRouterParam, createError, defineEventHandler } from 'h3'
