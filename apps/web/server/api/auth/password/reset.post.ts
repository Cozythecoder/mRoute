/**
 * POST /api/auth/password/reset
 * Reset password using token
 */

import { resetPassword, checkRateLimit } from '../../utils/auth/index'

export default defineEventHandler(async (event) => {
  // Rate limiting: 5 attempts per hour per IP
  const clientIp = getClientIP(event)
  const rateLimit = checkRateLimit(`reset-confirm:${clientIp}`, 5, 60 * 60 * 1000)

  if (!rateLimit.allowed) {
    throw createError({
      statusCode: 429,
      statusMessage: 'Too Many Requests',
    })
  }

  const body = await readBody(event)
  const { token, newPassword } = body

  if (!token || !newPassword) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Bad Request',
      message: 'Token and new password required',
    })
  }

  const result = await resetPassword(token, newPassword)

  if (!result.success) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Bad Request',
      message: result.error || 'Failed to reset password',
    })
  }

  return {
    success: true,
    message: 'Password reset successful. Please sign in with your new password.',
  }
})

function getClientIP(event: any): string {
  const headers = getRequestHeaders(event)
  return headers['x-forwarded-for']?.toString().split(',')[0]?.trim() ||
    headers['x-real-ip']?.toString() ||
    '127.0.0.1'
}

import { getRequestHeaders, createError, readBody, defineEventHandler } from 'h3'
