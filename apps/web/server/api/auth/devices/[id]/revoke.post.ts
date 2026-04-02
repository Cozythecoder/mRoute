/**
 * POST /api/auth/devices/[id]/revoke
 * Revoke a device token
 */

import { requireAuth, revokeDeviceToken } from '../../utils/auth/index'

export default defineEventHandler(async (event) => {
  // Require authentication
  const auth = await requireAuth(event)

  const id = getRouterParam(event, 'id')
  if (!id) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Bad Request',
      message: 'Device ID required',
    })
  }

  const success = revokeDeviceToken(auth.user!.id, id)

  if (!success) {
    throw createError({
      statusCode: 404,
      statusMessage: 'Not Found',
      message: 'Device not found',
    })
  }

  return {
    success: true,
    message: 'Device removed',
  }
})

import { getRouterParam, createError, defineEventHandler } from 'h3'
