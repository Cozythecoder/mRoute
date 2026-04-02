/**
 * POST /api/auth/password/change
 * Change user password
 */

import { requireAuth, changePassword, checkRateLimit } from '../../utils/auth/index'

export default defineEventHandler(async (event) => {
  // Require authentication
  const auth = await requireAuth(event)

  // Rate limiting: 5 attempts per hour
  const rateLimit = checkRateLimit(`password:${auth.user!.id}`, 5, 60 * 60 * 1000)
  if (!rateLimit.allowed) {
    throw createError({
      statusCode: 429,
      statusMessage: 'Too Many Requests',
      message: 'Too many password change attempts. Please try again later.',
    })
  }

  const body = await readBody(event)
  const { currentPassword, newPassword } = body

  if (!currentPassword || !newPassword) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Bad Request',
      message: 'Current password and new password required',
    })
  }

  const result = await changePassword(auth.user!.id, currentPassword, newPassword)

  if (!result.success) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Bad Request',
      message: result.error || 'Failed to change password',
    })
  }

  return {
    success: true,
    message: 'Password changed successfully',
  }
})

import { createError, readBody, defineEventHandler } from 'h3'
