/**
 * POST /api/auth/password/reset-request
 * Request password reset email
 */

import { createPasswordResetToken, checkRateLimit } from '../../utils/auth/index'

export default defineEventHandler(async (event) => {
  // Rate limiting: 3 requests per hour per IP
  const clientIp = getClientIP(event)
  const rateLimit = checkRateLimit(`reset:${clientIp}`, 3, 60 * 60 * 1000)

  if (!rateLimit.allowed) {
    throw createError({
      statusCode: 429,
      statusMessage: 'Too Many Requests',
    })
  }

  const body = await readBody(event)
  const { email } = body

  if (!email) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Bad Request',
      message: 'Email required',
    })
  }

  // Create reset token (regardless of whether email exists - for security)
  const token = createPasswordResetToken(email)

  // In production, send email here
  // For now, return token in development mode
  if (process.env.NODE_ENV !== 'production' && token) {
    return {
      success: true,
      message: 'Password reset requested',
      devToken: token, // Only in development
    }
  }

  return {
    success: true,
    message: 'If an account exists with this email, a password reset link has been sent',
  }
})

function getClientIP(event: any): string {
  const headers = getRequestHeaders(event)
  return headers['x-forwarded-for']?.toString().split(',')[0]?.trim() ||
    headers['x-real-ip']?.toString() ||
    '127.0.0.1'
}

import { getRequestHeaders, createError, readBody, defineEventHandler } from 'h3'
