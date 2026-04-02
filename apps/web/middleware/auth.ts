/**
 * Auth middleware - Protect routes that require authentication
 */

import type { Permission } from '@mroute/core'

export default defineNuxtRouteMiddleware(async (to) => {
  // Skip auth check for public routes
  const publicRoutes = [
    '/login',
    '/register',
    '/forgot-password',
    '/reset-password',
    '/auth/callback',
  ]

  if (publicRoutes.includes(to.path)) {
    return
  }

  // Skip API routes (handled by server)
  if (to.path.startsWith('/api/')) {
    return
  }

  // Get auth state
  const auth = useAuth()

  // Try to restore session if not authenticated
  if (!auth.isAuthenticated.value) {
    const restored = await auth.checkAuthStatus()

    if (!restored) {
      // Redirect to login with return URL
      return navigateTo({
        path: '/login',
        query: { redirect: to.fullPath },
      })
    }
  }

  // Check required permissions from route meta
  const requiredPermissions = to.meta.permissions as Permission[] | undefined
  if (requiredPermissions && requiredPermissions.length > 0) {
    const hasPermission = auth.hasAnyPermission(requiredPermissions)

    if (!hasPermission) {
      return navigateTo('/unauthorized')
    }
  }

  // Check admin routes
  if (to.path.startsWith('/admin') && !auth.hasPermission('admin')) {
    return navigateTo('/unauthorized')
  }
})
