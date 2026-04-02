/**
 * GET /api/auth/callback
 * OAuth callback handler
 */

import { authManager, createSession, userToAuthSession, setSessionCookie } from '../../utils/auth/index'

export default defineEventHandler(async (event) => {
  const query = getQuery(event)
  const { code, state, error: oauthError } = query

  if (oauthError) {
    throw createError({
      statusCode: 400,
      statusMessage: 'OAuth Error',
      message: String(oauthError),
    })
  }

  if (!code || !state) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Bad Request',
      message: 'Missing code or state parameter',
    })
  }

  const clientIp = getClientIP(event)
  const userAgent = getHeader(event, 'user-agent') || undefined

  try {
    // Complete OAuth flow via authManager
    const session = await authManager.handleOAuthCallback(
      'anthropic',
      { code: String(code), state: String(state) },
      `${getRequestURL(event).origin}/auth/callback`,
      clientIp,
      userAgent
    )

    // Create local session
    const localSession = createSession(session.userId, clientIp, userAgent)
    localSession.accessToken = session.accessToken
    localSession.refreshToken = session.refreshToken

    // Set cookie
    setSessionCookie(event, localSession)

    // Redirect back to app or return session
    const redirectTo = getCookie(event, 'auth_redirect') || '/'
    deleteCookie(event, 'auth_redirect')

    // If this is an API request, return JSON
    const acceptHeader = getHeader(event, 'accept') || ''
    if (acceptHeader.includes('application/json')) {
      return {
        success: true,
        session,
      }
    }

    // Otherwise redirect
    return sendRedirect(event, redirectTo)
  } catch (err) {
    throw createError({
      statusCode: 401,
      statusMessage: 'Authentication Failed',
      message: err instanceof Error ? err.message : 'OAuth callback failed',
    })
  }
})

function getClientIP(event: any): string {
  const headers = getRequestHeaders(event)
  return headers['x-forwarded-for']?.toString().split(',')[0]?.trim() ||
    headers['x-real-ip']?.toString() ||
    '127.0.0.1'
}

import { getQuery, getRequestURL, getHeader, getRequestHeaders, getCookie, deleteCookie, createError, sendRedirect, defineEventHandler } from 'h3'
