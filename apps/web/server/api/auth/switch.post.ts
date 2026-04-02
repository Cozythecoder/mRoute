/**
 * POST /api/auth/switch
 * Switch to a different account
 */

import { requireAuth, authManager, createSession, userToAuthSession, setSessionCookie } from '../../utils/auth/index'

export default defineEventHandler(async (event) => {
  // Require authentication
  const auth = await requireAuth(event)

  const body = await readBody(event)
  const { accountId } = body

  if (!accountId) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Bad Request',
      message: 'Account ID required',
    })
  }

  // Try authManager switch first (for OAuth accounts)
  try {
    const token = auth.token
    if (token) {
      const newSession = await authManager.switchAccount(token, accountId)
      return {
        success: true,
        session: newSession,
      }
    }
  } catch {
    // Fall through to local account switch
  }

  // Local account switch - create new session
  const clientIp = getClientIP(event)
  const userAgent = getHeader(event, 'user-agent') || undefined

  const session = createSession(auth.user!.id, clientIp, userAgent)

  // Update access token
  const { generateAccessToken } = await import('../../utils/auth/index');
  session.accessToken = generateAccessToken(
    auth.user!.id,
    auth.user!.email,
    auth.user!.roles,
    auth.user!.permissions
  )

  // Set cookie
  setSessionCookie(event, session)

  // Return session
  const newAuthSession = userToAuthSession(auth.user!, session, 'api_key')

  return {
    success: true,
    session: newAuthSession,
  }
})

function getClientIP(event: any): string {
  const headers = getRequestHeaders(event)
  return headers['x-forwarded-for']?.toString().split(',')[0]?.trim() ||
    headers['x-real-ip']?.toString() ||
    '127.0.0.1'
}

import { getHeader, getRequestHeaders, createError, readBody, defineEventHandler } from 'h3'
