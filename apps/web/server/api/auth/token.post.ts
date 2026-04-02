/**
 * POST /api/auth/token
 * Refresh access token using refresh token
 */

import { checkRateLimit, refreshSession } from '../../utils/auth/index'

export default defineEventHandler(async (event) => {
  // Rate limiting: 10 requests per minute per IP
  const clientIp = getClientIP(event)
  const rateLimit = checkRateLimit(`token:${clientIp}`, 10, 60 * 1000)

  if (!rateLimit.allowed) {
    throw createError({
      statusCode: 429,
      statusMessage: 'Too Many Requests',
    })
  }

  const body = await readBody(event)
  const { sessionId, refreshToken } = body

  if (!sessionId || !refreshToken) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Bad Request',
      message: 'Session ID and refresh token required',
    })
  }

  const result = refreshSession(sessionId, refreshToken)

  if (!result.success) {
    throw createError({
      statusCode: 401,
      statusMessage: 'Unauthorized',
      message: 'Invalid session or refresh token',
    })
  }

  return {
    success: true,
    accessToken: result.newAccessToken,
    refreshToken: result.newRefreshToken,
    expiresIn: 900, // 15 minutes
  }
})

function getClientIP(event: any): string {
  const headers = getRequestHeaders(event)
  return headers['x-forwarded-for']?.toString().split(',')[0]?.trim() ||
    headers['x-real-ip']?.toString() ||
    '127.0.0.1'
}

import { getRequestHeaders, createError, readBody, defineEventHandler } from 'h3'
