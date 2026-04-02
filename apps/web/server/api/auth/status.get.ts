/**
 * GET /api/auth/status
 * Check current authentication status
 */

import { getAuthFromEvent, userToAuthStatus } from '../../utils/auth/index'

export default defineEventHandler(async (event) => {
  const auth = await getAuthFromEvent(event)

  if (!auth.user) {
    return {
      authenticated: false,
      user: undefined,
      session: undefined,
      permissions: [],
      organization: undefined,
    }
  }

  return userToAuthStatus(auth.user, auth.session)
})

import { defineEventHandler } from 'h3'
