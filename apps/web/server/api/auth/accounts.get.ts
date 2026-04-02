/**
 * GET /api/auth/accounts
 * List user's connected accounts
 */

import { requireAuth, authManager } from '../../utils/auth/index'
import type { Account } from '@mroute/core'

// In-memory storage for local accounts (in production, use database)
const userAccounts = new Map<string, Account[]>()

export default defineEventHandler(async (event) => {
  // Require authentication
  const auth = await requireAuth(event)

  // Get OAuth accounts from authManager
  let oauthAccounts: Account[] = []
  try {
    if (auth.token) {
      oauthAccounts = await authManager.listAccounts(auth.token)
    }
  } catch {
    // Ignore errors from authManager
  }

  // Get local accounts
  const localAccounts = userAccounts.get(auth.user!.id) || []

  // Combine accounts
  const allAccounts = [...localAccounts, ...oauthAccounts]

  return {
    accounts: allAccounts,
  }
})
