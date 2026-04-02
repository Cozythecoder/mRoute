/**
 * POST /api/auth/apikey/login
 * Login using API key
 */

import { validateApiKey, createSession, userToAuthSession, setSessionCookie, checkRateLimit } from '../../utils/auth/index'

export default defineEventHandler(async (event) => {
  // Rate limiting: 5 attempts per minute per IP
  const clientIp = getClientIP(event)
  const rateLimit = checkRateLimit(`apikey:${clientIp}`, 5, 60 * 1000)

  if (!rateLimit.allowed) {
    throw createError({
      statusCode: 429,
      statusMessage: 'Too Many Requests',
    })
  }

  const body = await readBody(event)
  const { apiKey } = body

  if (!apiKey) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Bad Request',
      message: 'API key required',
    })
  }

  // Validate API key
  const validation = validateApiKey(apiKey)

  if (!validation.valid || !validation.userId) {
    throw createError({
      statusCode: 401,
      statusMessage: 'Unauthorized',
      message: 'Invalid API key',
    })
  }

  // Get user
  const { getUserById } = await import('../../utils/auth/index');
  const user = getUserById(validation.userId)

  if (!user) {
    throw createError({
      statusCode: 401,
      statusMessage: 'Unauthorized',
      message: 'User not found',
    })
  }

  // Create session
  const userAgent = getHeader(event, 'user-agent') || undefined
  const session = createSession(user.id, clientIp, userAgent)

  // Update access token
  const { generateAccessToken } = await import('../../utils/auth/index');
  session.accessToken = generateAccessToken(user.id, user.email, user.roles, validation.permissions || user.permissions)

  // Set cookie
  setSessionCookie(event, session)

  // Return session
  const authSession = userToAuthSession(user, session, 'api_key')

  return {
    success: true,
    session: authSession,
  }
})

import { getHeader, createError, readBody, defineEventHandler } from 'h3'
