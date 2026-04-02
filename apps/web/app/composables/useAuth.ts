/**
 * Auth composable - Manage authentication state and operations
 */

import type { AuthStatus, AuthSession, User, Permission } from '@mroute/core'

// Auth state
const authStatus = useState<AuthStatus>('auth:status', () => ({
  authenticated: false,
  user: undefined,
  session: undefined,
  permissions: [],
  organization: undefined,
}))

// Token refresh timer
let refreshTimer: NodeJS.Timeout | null = null

/**
 * Main auth composable
 */
export function useAuth() {
  const router = useRouter()

  /**
   * Check auth status from server
   */
  async function checkAuthStatus(): Promise<boolean> {
    try {
      const status = await $fetch<AuthStatus>('/api/auth/status', {
        credentials: 'include',
      })

      authStatus.value = status

      if (status.authenticated) {
        startTokenRefreshTimer()
      }

      return status.authenticated
    } catch {
      authStatus.value = {
        authenticated: false,
        user: undefined,
        session: undefined,
        permissions: [],
        organization: undefined,
      }
      return false
    }
  }

  /**
   * Login with credentials
   */
  async function login(username: string, password: string): Promise<{ success: boolean; error?: string }> {
    try {
      const isEmail = username.includes('@')
      const response = await $fetch<{ success: boolean; session: AuthSession }>('/api/auth/login', {
        method: 'POST',
        body: {
          ...(isEmail ? { email: username } : { username }),
          password,
        },
      })

      if (response.success) {
        saveSession(response.session)
        authStatus.value = {
          authenticated: true,
          user: response.session.user,
          session: {
            id: response.session.id,
            expiresAt: response.session.expiresAt,
            provider: response.session.provider,
          },
          permissions: response.session.user.permissions,
          organization: response.session.user.organization,
        }
        startTokenRefreshTimer()
        return { success: true }
      }

      return { success: false, error: 'Login failed' }
    } catch (err: any) {
      return { success: false, error: err?.message || 'Invalid credentials' }
    }
  }

  /**
   * Login with API key
   */
  async function loginWithApiKey(apiKey: string): Promise<{ success: boolean; error?: string }> {
    try {
      const response = await $fetch<{ success: boolean; session: AuthSession }>('/api/auth/apikey/login', {
        method: 'POST',
        body: { apiKey },
      })

      if (response.success) {
        saveSession(response.session)
        authStatus.value = {
          authenticated: true,
          user: response.session.user,
          session: {
            id: response.session.id,
            expiresAt: response.session.expiresAt,
            provider: response.session.provider,
          },
          permissions: response.session.user.permissions,
          organization: response.session.user.organization,
        }
        startTokenRefreshTimer()
        return { success: true }
      }

      return { success: false, error: 'Login failed' }
    } catch (err: any) {
      return { success: false, error: err?.message || 'Invalid API key' }
    }
  }

  /**
   * Register new account
   */
  async function register(data: {
    username: string
    email: string
    name: string
    password: string
  }): Promise<{ success: boolean; error?: string }> {
    try {
      const response = await $fetch<{ success: boolean; session: AuthSession }>('/api/auth/register', {
        method: 'POST',
        body: data,
      })

      if (response.success) {
        saveSession(response.session)
        authStatus.value = {
          authenticated: true,
          user: response.session.user,
          session: {
            id: response.session.id,
            expiresAt: response.session.expiresAt,
            provider: response.session.provider,
          },
          permissions: response.session.user.permissions,
          organization: response.session.user.organization,
        }
        startTokenRefreshTimer()
        return { success: true }
      }

      return { success: false, error: 'Registration failed' }
    } catch (err: any) {
      return { success: false, error: err?.message || 'Registration failed' }
    }
  }

  /**
   * Logout
   */
  async function logout(allDevices = false): Promise<void> {
    try {
      await $fetch('/api/auth/logout', {
        method: 'POST',
        body: { allDevices },
      })
    } catch {
      // Ignore errors
    }

    // Clear local storage
    clearSession()

    // Reset state
    authStatus.value = {
      authenticated: false,
      user: undefined,
      session: undefined,
      permissions: [],
      organization: undefined,
    }

    // Stop refresh timer
    stopTokenRefreshTimer()

    // Redirect to login
    router.push('/login')
  }

  /**
   * Refresh token
   */
  async function refreshToken(): Promise<boolean> {
    const sessionStr = localStorage.getItem('mroute_session')
    if (!sessionStr) return false

    try {
      const session = JSON.parse(sessionStr)
      const response = await $fetch<{
        success: boolean
        accessToken: string
        refreshToken: string
        expiresIn: number
      }>('/api/auth/token', {
        method: 'POST',
        body: {
          sessionId: session.id,
          refreshToken: session.refreshToken,
        },
      })

      if (response.success) {
        // Update stored session
        session.accessToken = response.accessToken
        session.refreshToken = response.refreshToken
        session.expiresAt = new Date(Date.now() + response.expiresIn * 1000).toISOString()
        localStorage.setItem('mroute_session', JSON.stringify(session))
        return true
      }
    } catch {
      // Refresh failed
    }

    return false
  }

  /**
   * Start token refresh timer
   */
  function startTokenRefreshTimer(): void {
    stopTokenRefreshTimer()

    // Check every minute
    refreshTimer = setInterval(async () => {
      const sessionStr = localStorage.getItem('mroute_session')
      if (!sessionStr) return

      const session = JSON.parse(sessionStr)
      const expiresAt = new Date(session.expiresAt)
      const timeUntilExpiry = expiresAt.getTime() - Date.now()

      // Refresh if expiring within 5 minutes
      if (timeUntilExpiry <= 5 * 60 * 1000) {
        const refreshed = await refreshToken()
        if (!refreshed) {
          // Refresh failed, logout
          await logout()
        }
      }
    }, 60 * 1000)
  }

  /**
   * Stop token refresh timer
   */
  function stopTokenRefreshTimer(): void {
    if (refreshTimer) {
      clearInterval(refreshTimer)
      refreshTimer = null
    }
  }

  /**
   * Save session to localStorage
   */
  function saveSession(session: AuthSession): void {
    localStorage.setItem('mroute_session', JSON.stringify({
      id: session.id,
      accessToken: session.accessToken,
      refreshToken: session.refreshToken,
      expiresAt: session.expiresAt,
      provider: session.provider,
    }))
    localStorage.setItem('mroute_user', JSON.stringify(session.user))
  }

  /**
   * Clear session from localStorage
   */
  function clearSession(): void {
    localStorage.removeItem('mroute_session')
    localStorage.removeItem('mroute_user')
  }

  /**
   * Check if user has permission
   */
  function hasPermission(permission: Permission): boolean {
    if (!authStatus.value.authenticated) return false
    return authStatus.value.permissions.includes(permission) ||
           authStatus.value.permissions.includes('admin')
  }

  /**
   * Check if user has any of the permissions
   */
  function hasAnyPermission(permissions: Permission[]): boolean {
    if (!authStatus.value.authenticated) return false
    if (authStatus.value.permissions.includes('admin')) return true
    return permissions.some(p => authStatus.value.permissions.includes(p))
  }

  /**
   * Get user initials for avatar
   */
  const userInitials = computed(() => {
    const name = authStatus.value.user?.name
    if (!name) return '?'
    return name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2)
  })

  /**
   * Is authenticated
   */
  const isAuthenticated = computed(() => authStatus.value.authenticated)

  return {
    // State
    authStatus: readonly(authStatus),
    isAuthenticated,
    userInitials,

    // Methods
    checkAuthStatus,
    login,
    loginWithApiKey,
    register,
    logout,
    refreshToken,
    hasPermission,
    hasAnyPermission,
    saveSession,
    clearSession,
  }
}

/**
 * Simple composable to access auth status
 */
export function useAuthStatus() {
  return authStatus
}
