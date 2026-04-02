/**
 * POST /api/auth/logout
 * Logout user and invalidate session
 */

import { getAuthFromEvent, revokeSession, clearSessionCookie, authManager, checkRateLimit } from '../../utils/auth/index'

export default defineEventHandler(async (event) => {
  // Rate limiting: 10 requests per minute per IP
  const clientIp = getClientIP(event)
  const rateLimit = checkRateLimit(`logout:${clientIp}`, 10, 60 * 1000)

  if (!rateLimit.allowed) {
    throw createError({
      statusCode: 429,
      statusMessage: 'Too Many Requests',
    })
  }

  const auth = await getAuthFromEvent(event)
  const body = await readBody(event).catch(() => ({}))
  const allDevices = body.allDevices === true

  if (auth.session) {
    // Revoke session(s)
    revokeSession(auth.session.sessionId, allDevices, auth.user?.id)
  }

  // Also logout from authManager if OAuth session exists
  try {
    const sessionId = auth.session?.sessionId
    if (sessionId) {
      await authManager.logout(sessionId, allDevices)
    }
  } catch {
    // Ignore auth manager errors
  }

  // Clear cookie
  clearSessionCookie(event)

  return {
    success: true,
    message: allDevices ? 'Logged out from all devices' : 'Logged out successfully',
  }
})

function getClientIP(event: any): string {
  const headers = getRequestHeaders(event)
  return headers['x-forwarded-for']?.toString().split(',')[0]?.trim() ||
    headers['x-real-ip']?.toString() ||
    '127.0.0.1'
}

import { getRequestHeaders, createError, readBody, defineEventHandler } from 'h3'
