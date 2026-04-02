/**
 * GET /api/auth/devices
 * List user's device tokens
 */

import { requireAuth, listDeviceTokens } from '../../utils/auth/index'

export default defineEventHandler(async (event) => {
  // Require authentication
  const auth = await requireAuth(event)

  const devices = listDeviceTokens(auth.user!.id)

  // Don't expose full tokens
  const sanitizedDevices = devices.map(d => ({
    id: d.id,
    name: d.name,
    deviceId: d.deviceId,
    createdAt: d.createdAt,
    expiresAt: d.expiresAt,
    lastUsedAt: d.lastUsedAt,
  }))

  return {
    devices: sanitizedDevices,
  }
})

import { defineEventHandler } from 'h3'
