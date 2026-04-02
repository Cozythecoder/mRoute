/**
 * GET /api/auth/apikeys
 * List user's API keys
 */

import { requireAuth, listApiKeys } from '../../utils/auth/index'

export default defineEventHandler(async (event) => {
  // Require authentication
  const auth = await requireAuth(event)

  const keys = listApiKeys(auth.user!.id)

  // Don't expose full keys
  const sanitizedKeys = keys.map(k => ({
    id: k.id,
    name: k.name,
    prefix: k.prefix,
    permissions: k.permissions,
    createdAt: k.createdAt,
    lastUsedAt: k.lastUsedAt,
  }))

  return {
    keys: sanitizedKeys,
  }
})

import { defineEventHandler } from 'h3'
