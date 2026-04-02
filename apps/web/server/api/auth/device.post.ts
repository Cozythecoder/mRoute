/**
 * POST /api/auth/device
 * Create a new device token
 */

import { requireAuth, createDeviceToken, checkRateLimit } from '../../utils/auth/index'

export default defineEventHandler(async (event) => {
  // Require authentication
  const auth = await requireAuth(event)

  // Rate limiting: 10 devices per hour per user
  const rateLimit = checkRateLimit(`device-create:${auth.user!.id}`, 10, 60 * 60 * 1000)
  if (!rateLimit.allowed) {
    throw createError({
      statusCode: 429,
      statusMessage: 'Too Many Requests',
      message: 'Device creation limit reached',
    })
  }

  const body = await readBody(event)
  const { name, expiresInDays } = body

  if (!name) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Bad Request',
      message: 'Device name required',
    })
  }

  // Create device token
  const deviceToken = createDeviceToken(
    auth.user!.id,
    name,
    expiresInDays || 30
  )

  // Return the full token (only shown once)
  return {
    success: true,
    token: deviceToken.token,
    id: deviceToken.id,
    name: deviceToken.name,
    deviceId: deviceToken.deviceId,
    expiresAt: deviceToken.expiresAt,
  }
})

import { createError, readBody, defineEventHandler } from 'h3'
