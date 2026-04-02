/**
 * POST /api/auth/apikey
 * Create a new API key
 */

import { requireAuth, createApiKey, checkRateLimit, hasPermission } from '../../utils/auth/index'
import type { Permission } from '@mroute/core'

export default defineEventHandler(async (event) => {
  // Require authentication
  const auth = await requireAuth(event)

  // Check permission
  if (!hasPermission(auth.user!, 'admin') && !hasPermission(auth.user!, 'providers:write')) {
    throw createError({
      statusCode: 403,
      statusMessage: 'Forbidden',
      message: 'Permission denied',
    })
  }

  // Rate limiting: 10 API keys per hour per user
  const rateLimit = checkRateLimit(`apikey-create:${auth.user!.id}`, 10, 60 * 60 * 1000)
  if (!rateLimit.allowed) {
    throw createError({
      statusCode: 429,
      statusMessage: 'Too Many Requests',
      message: 'API key creation limit reached',
    })
  }

  const body = await readBody(event)
  const { name, permissions } = body

  if (!name) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Bad Request',
      message: 'API key name required',
    })
  }

  // Validate permissions
  const validPermissions: Permission[] = [
    'chat',
    'models:read',
    'providers:read',
    'providers:write',
    'admin',
    'billing:read',
  ]
  const requestedPermissions = (permissions || ['chat', 'models:read']).filter((p: string) =>
    validPermissions.includes(p as Permission)
  ) as Permission[]

  // Create API key
  const apiKey = await createApiKey(auth.user!.id, name, requestedPermissions)

  // Return the full key (only shown once)
  return {
    success: true,
    key: apiKey.key,
    id: apiKey.id,
    name: apiKey.name,
    prefix: apiKey.prefix,
    permissions: apiKey.permissions,
    createdAt: apiKey.createdAt,
  }
})

import { createError, readBody, defineEventHandler } from 'h3'
