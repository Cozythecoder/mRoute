/**
 * POST /api/auth/login
 * Initiate OAuth login or handle direct login
 */

import { authManager, checkRateLimit } from '../../utils/auth/index'

export default defineEventHandler(async (event) => {
  // Rate limiting: 5 requests per minute per IP
  const clientIp = getClientIP(event)
  const rateLimit = checkRateLimit(`login:${clientIp}`, 5, 60 * 1000)

  if (!rateLimit.allowed) {
    throw createError({
      statusCode: 429,
      statusMessage: 'Too Many Requests',
      message: 'Please try again later',
    })
  }

  const body = await readBody(event)
  const { provider, redirectUri, email, username, password } = body

  // Handle direct username/password login
  if (email || username) {
    const { authenticateUser, createSession, userToAuthSession, setSessionCookie } = await import('../../utils/auth/index');

    const result = await authenticateUser({ email, username, password })

    if (!result.success || !result.user) {
      throw createError({
        statusCode: 401,
        statusMessage: 'Unauthorized',
        message: result.error || 'Invalid credentials',
      })
    }

    // Create session
    const userAgent = getHeader(event, 'user-agent') || undefined
    const session = createSession(result.user.id, clientIp, userAgent)

    // Update access token with user info
    const { generateAccessToken } = await import('../../utils/auth/index');
    session.accessToken = generateAccessToken(
      result.user.id,
      result.user.email,
      result.user.roles,
      result.user.permissions
    )

    // Set cookie
    setSessionCookie(event, session)

    // Return session
    const authSession = userToAuthSession(result.user, session, 'api_key')
    return {
      success: true,
      session: authSession,
    }
  }

  // Handle OAuth login
  if (provider === 'anthropic' || provider === 'sso') {
    try {
      const response = await authManager.initiateLogin({
        provider,
        redirectUri,
      })

      return response
    } catch (err) {
      throw createError({
        statusCode: 500,
        statusMessage: 'OAuth Error',
        message: err instanceof Error ? err.message : 'Failed to initiate OAuth',
      })
    }
  }

  throw createError({
    statusCode: 400,
    statusMessage: 'Bad Request',
    message: 'Invalid login method',
  })
})

function getClientIP(event: any): string {
  const headers = getRequestHeaders(event)
  return headers['x-forwarded-for']?.toString().split(',')[0]?.trim() ||
    headers['x-real-ip']?.toString() ||
    '127.0.0.1'
}

import { getHeader, getRequestHeaders, createError, readBody, defineEventHandler } from 'h3'
