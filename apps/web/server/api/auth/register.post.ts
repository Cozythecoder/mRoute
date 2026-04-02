/**
 * POST /api/auth/register
 * User registration with username/password
 */

import {
  createUser,
  createSession,
  userToAuthSession,
  setSessionCookie,
  checkRateLimit,
} from '../../utils/auth/index'

export default defineEventHandler(async (event) => {
  // Rate limiting: 3 registrations per hour per IP
  const clientIp = getClientIP(event)
  const rateLimit = checkRateLimit(`register:${clientIp}`, 3, 60 * 60 * 1000)

  if (!rateLimit.allowed) {
    throw createError({
      statusCode: 429,
      statusMessage: 'Too Many Requests',
      message: 'Registration limit exceeded. Please try again later.',
    })
  }

  const body = await readBody(event)
  const { username, email, password, name } = body

  // Validation
  if (!username || !email || !password || !name) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Bad Request',
      message: 'Username, email, password, and name are required',
    })
  }

  // Email format validation
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
  if (!emailRegex.test(email)) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Bad Request',
      message: 'Invalid email format',
    })
  }

  // Username validation (alphanumeric, underscore, hyphen, 3-30 chars)
  const usernameRegex = /^[a-zA-Z0-9_-]{3,30}$/
  if (!usernameRegex.test(username)) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Bad Request',
      message: 'Username must be 3-30 characters and contain only letters, numbers, underscores, and hyphens',
    })
  }

  // Create user
  const result = await createUser({ username, email, password, name })

  if (!result.success || !result.user) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Bad Request',
      message: result.error || 'Failed to create user',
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
    message: 'Registration successful',
    session: authSession,
  }
})

function getClientIP(event: any): string {
  const headers = getRequestHeaders(event)
  return headers['x-forwarded-for']?.toString().split(',')[0]?.trim() ||
    headers['x-real-ip']?.toString() ||
    '127.0.0.1'
}

import { getHeader, getRequestHeaders, createError, readBody, defineEventHandler } from 'h3'
