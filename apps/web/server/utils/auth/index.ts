/**
 * Server-side authentication utilities
 * Real auth with bcrypt, JWT, and session management
 */

import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import { randomBytes, createHash } from 'node:crypto'
import { AuthManager, type AuthSession, type TokenPair, type User, type Organization, type Permission, type AuthStatus, type ApiKey, type DeviceToken, type Account, type AuthProvider } from '@mroute/core'

// ===== CONFIGURATION =====

const JWT_SECRET = process.env.JWT_SECRET || randomBytes(64).toString('hex')
const JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || randomBytes(64).toString('hex')
const ACCESS_TOKEN_EXPIRY = '15m' // 15 minutes
const REFRESH_TOKEN_EXPIRY = '7d' // 7 days
const SESSION_COOKIE_NAME = 'mroute_session'
const SALT_ROUNDS = 12

// CSRF Token length
const CSRF_TOKEN_LENGTH = 32

// Rate limiting storage (in production, use Redis)
interface RateLimitEntry {
  count: number
  resetTime: number
}
const rateLimitStore = new Map<string, RateLimitEntry>()

// ===== TYPES =====

export interface LocalUser {
  id: string
  email: string
  username: string
  passwordHash: string
  name: string
  avatar?: string
  roles: string[]
  permissions: Permission[]
  organization?: Organization
  createdAt: Date
  updatedAt: Date
  lastLoginAt?: Date
  failedLoginAttempts: number
  lockedUntil?: Date
  emailVerified: boolean
  mfaEnabled: boolean
  mfaSecret?: string
}

export interface OAuthProvider {
  id: string
  name: string
  clientId: string
  clientSecret: string
  authorizeUrl: string
  tokenUrl: string
  userInfoUrl: string
  scopes: string[]
  enabled: boolean
}

export interface LoginCredentials {
  username?: string
  email?: string
  password: string
}

export interface RegistrationData {
  username: string
  email: string
  password: string
  name: string
}

export interface PasswordResetRequest {
  email: string
  token?: string
  newPassword?: string
}

export interface SessionContext {
  sessionId: string
  userId: string
  accessToken: string
  refreshToken: string
  expiresAt: Date
  createdAt: Date
  ipAddress?: string
  userAgent?: string
  csrfToken?: string
}

// ===== AUTH MANAGER INSTANCE =====

// In-memory storage (replace with database in production)
const users = new Map<string, LocalUser>() // key: userId
const usersByEmail = new Map<string, string>() // key: email, value: userId
const usersByUsername = new Map<string, string>() // key: username, value: userId
const sessions = new Map<string, SessionContext>() // key: sessionId
const passwordResetTokens = new Map<string, { userId: string; expiresAt: Date }>() // key: token
const apiKeys = new Map<string, ApiKey>() // key: key string
const deviceTokens = new Map<string, DeviceToken>() // key: token string
const accounts = new Map<string, Account>() // key: accountId

// Initialize auth manager for OAuth/device/API key flows
export const authManager = new AuthManager({
  anthropicClientId: process.env.ANTHROPIC_CLIENT_ID,
  apiKeyEnabled: true,
  deviceTokenEnabled: true,
  sessionTimeoutMinutes: 24 * 60, // 24 hours
})

// ===== PASSWORD HASHING =====

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, SALT_ROUNDS)
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash)
}

// ===== JWT TOKENS =====

export function generateAccessToken(userId: string, email: string, roles: string[], permissions: Permission[]): string {
  return jwt.sign(
    {
      sub: userId,
      email,
      roles,
      permissions,
      type: 'access',
    },
    JWT_SECRET,
    { expiresIn: ACCESS_TOKEN_EXPIRY }
  )
}

export function generateRefreshToken(userId: string): string {
  return jwt.sign(
    {
      sub: userId,
      type: 'refresh',
      jti: generateToken(), // Unique token ID for revocation
    },
    JWT_REFRESH_SECRET,
    { expiresIn: REFRESH_TOKEN_EXPIRY }
  )
}

export function verifyAccessToken(token: string): { userId: string; email: string; roles: string[]; permissions: Permission[] } | null {
  try {
    const decoded = jwt.verify(token, JWT_SECRET) as jwt.JwtPayload
    if (decoded.type !== 'access') return null
    return {
      userId: decoded.sub as string,
      email: decoded.email as string,
      roles: decoded.roles as string[],
      permissions: decoded.permissions as Permission[],
    }
  } catch {
    return null
  }
}

export function verifyRefreshToken(token: string): { userId: string; jti: string } | null {
  try {
    const decoded = jwt.verify(token, JWT_REFRESH_SECRET) as jwt.JwtPayload
    if (decoded.type !== 'refresh') return null
    return {
      userId: decoded.sub as string,
      jti: decoded.jti as string,
    }
  } catch {
    return null
  }
}

// ===== SESSION MANAGEMENT =====

export function createSession(
  userId: string,
  ipAddress?: string,
  userAgent?: string
): SessionContext {
  const sessionId = generateToken()
  const accessToken = generateAccessToken(userId, '', [], []) // Will be updated after user lookup
  const refreshToken = generateRefreshToken(userId)
  const csrfToken = generateCSRFToken()

  const session: SessionContext = {
    sessionId,
    userId,
    accessToken,
    refreshToken,
    expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // 7 days
    createdAt: new Date(),
    ipAddress,
    userAgent,
    csrfToken,
  }

  sessions.set(sessionId, session)
  return session
}

export async function validateSession(
  sessionId: string,
  accessToken: string
): Promise<{ valid: boolean; session?: SessionContext; user?: LocalUser }> {
  const session = sessions.get(sessionId)
  if (!session) {
    return { valid: false }
  }

  // Check if session is expired
  if (session.expiresAt < new Date()) {
    sessions.delete(sessionId)
    return { valid: false }
  }

  // Verify access token
  const tokenData = verifyAccessToken(accessToken)
  if (!tokenData || tokenData.userId !== session.userId) {
    return { valid: false }
  }

  // Get user
  const user = users.get(session.userId)
  if (!user) {
    return { valid: false }
  }

  // Check if user is locked
  if (user.lockedUntil && user.lockedUntil > new Date()) {
    return { valid: false }
  }

  return { valid: true, session, user }
}

export function refreshSession(sessionId: string, refreshToken: string): { success: boolean; newAccessToken?: string; newRefreshToken?: string } {
  const session = sessions.get(sessionId)
  if (!session || session.refreshToken !== refreshToken) {
    return { success: false }
  }

  // Verify refresh token
  const tokenData = verifyRefreshToken(refreshToken)
  if (!tokenData || tokenData.userId !== session.userId) {
    return { success: false }
  }

  const user = users.get(session.userId)
  if (!user) {
    return { success: false }
  }

  // Generate new tokens
  const newAccessToken = generateAccessToken(user.id, user.email, user.roles, user.permissions)
  const newRefreshToken = generateRefreshToken(user.id)

  // Update session
  session.accessToken = newAccessToken
  session.refreshToken = newRefreshToken
  session.expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)

  return { success: true, newAccessToken, newRefreshToken }
}

export function revokeSession(sessionId: string, allDevices = false, userId?: string): void {
  if (allDevices && userId) {
    // Revoke all sessions for user
    for (const [id, session] of sessions.entries()) {
      if (session.userId === userId) {
        sessions.delete(id)
      }
    }
  } else {
    sessions.delete(sessionId)
  }
}

// ===== CSRF PROTECTION =====

export function generateCSRFToken(): string {
  return randomBytes(CSRF_TOKEN_LENGTH).toString('hex')
}

export function validateCSRFToken(session: SessionContext, token: string): boolean {
  return session.csrfToken === token
}

// ===== USER MANAGEMENT =====

export async function createUser(data: RegistrationData): Promise<{ success: boolean; user?: LocalUser; error?: string }> {
  // Check if email already exists
  if (usersByEmail.has(data.email.toLowerCase())) {
    return { success: false, error: 'Email already registered' }
  }

  // Check if username already exists
  if (usersByUsername.has(data.username.toLowerCase())) {
    return { success: false, error: 'Username already taken' }
  }

  // Validate password strength
  if (!isPasswordStrong(data.password)) {
    return { success: false, error: 'Password must be at least 8 characters with uppercase, lowercase, and number' }
  }

  // Create user
  const userId = generateToken()
  const passwordHash = await hashPassword(data.password)

  const user: LocalUser = {
    id: userId,
    email: data.email.toLowerCase(),
    username: data.username.toLowerCase(),
    passwordHash,
    name: data.name,
    roles: ['user'],
    permissions: ['chat', 'models:read', 'providers:read'],
    createdAt: new Date(),
    updatedAt: new Date(),
    failedLoginAttempts: 0,
    emailVerified: false,
    mfaEnabled: false,
  }

  users.set(userId, user)
  usersByEmail.set(user.email, userId)
  usersByUsername.set(user.username, userId)

  return { success: true, user }
}

export async function authenticateUser(credentials: LoginCredentials): Promise<{ success: boolean; user?: LocalUser; error?: string }> {
  let user: LocalUser | undefined

  // Find user by email or username
  if (credentials.email) {
    const userId = usersByEmail.get(credentials.email.toLowerCase())
    if (userId) {
      user = users.get(userId)
    }
  } else if (credentials.username) {
    const userId = usersByUsername.get(credentials.username.toLowerCase())
    if (userId) {
      user = users.get(userId)
    }
  }

  if (!user) {
    return { success: false, error: 'Invalid credentials' }
  }

  // Check if account is locked
  if (user.lockedUntil && user.lockedUntil > new Date()) {
    return { success: false, error: 'Account temporarily locked. Please try again later.' }
  }

  // Verify password
  const validPassword = await verifyPassword(credentials.password, user.passwordHash)
  if (!validPassword) {
    // Increment failed attempts
    user.failedLoginAttempts++

    // Lock account after 5 failed attempts
    if (user.failedLoginAttempts >= 5) {
      user.lockedUntil = new Date(Date.now() + 30 * 60 * 1000) // 30 minutes
      return { success: false, error: 'Account locked for 30 minutes due to too many failed attempts' }
    }

    return { success: false, error: 'Invalid credentials' }
  }

  // Reset failed attempts on successful login
  user.failedLoginAttempts = 0
  user.lockedUntil = undefined
  user.lastLoginAt = new Date()

  return { success: true, user }
}

export function getUserById(userId: string): LocalUser | undefined {
  return users.get(userId)
}

export function updateUser(userId: string, updates: Partial<LocalUser>): boolean {
  const user = users.get(userId)
  if (!user) return false

  Object.assign(user, updates, { updatedAt: new Date() })
  return true
}

export async function changePassword(userId: string, currentPassword: string, newPassword: string): Promise<{ success: boolean; error?: string }> {
  const user = users.get(userId)
  if (!user) {
    return { success: false, error: 'User not found' }
  }

  // Verify current password
  const validPassword = await verifyPassword(currentPassword, user.passwordHash)
  if (!validPassword) {
    return { success: false, error: 'Current password is incorrect' }
  }

  // Validate new password strength
  if (!isPasswordStrong(newPassword)) {
    return { success: false, error: 'Password must be at least 8 characters with uppercase, lowercase, and number' }
  }

  // Hash and save new password
  user.passwordHash = await hashPassword(newPassword)
  user.updatedAt = new Date()

  return { success: true }
}

// ===== PASSWORD RESET =====

export function createPasswordResetToken(email: string): string | null {
  const userId = usersByEmail.get(email.toLowerCase())
  if (!userId) return null

  const token = generateToken()
  passwordResetTokens.set(token, {
    userId,
    expiresAt: new Date(Date.now() + 60 * 60 * 1000), // 1 hour
  })

  return token
}

export async function resetPassword(token: string, newPassword: string): Promise<{ success: boolean; error?: string }> {
  const resetData = passwordResetTokens.get(token)
  if (!resetData) {
    return { success: false, error: 'Invalid or expired token' }
  }

  if (resetData.expiresAt < new Date()) {
    passwordResetTokens.delete(token)
    return { success: false, error: 'Token has expired' }
  }

  if (!isPasswordStrong(newPassword)) {
    return { success: false, error: 'Password must be at least 8 characters with uppercase, lowercase, and number' }
  }

  const user = users.get(resetData.userId)
  if (!user) {
    return { success: false, error: 'User not found' }
  }

  user.passwordHash = await hashPassword(newPassword)
  user.updatedAt = new Date()

  passwordResetTokens.delete(token)

  // Revoke all sessions for security
  revokeSession('', true, user.id)

  return { success: true }
}

// ===== API KEY MANAGEMENT =====

export async function createApiKey(
  userId: string,
  name: string,
  permissions: Permission[]
): Promise<ApiKey> {
  const key = `mroute_${generateToken()}`
  const apiKey: ApiKey = {
    id: generateToken(),
    name,
    key,
    prefix: key.slice(0, 12),
    userId,
    permissions,
    createdAt: new Date(),
    expiresAt: undefined,
    lastUsedAt: undefined,
    revokedAt: undefined,
  }

  apiKeys.set(key, apiKey)
  return apiKey
}

export function listApiKeys(userId: string): ApiKey[] {
  return Array.from(apiKeys.values()).filter(
    k => k.userId === userId && !k.revokedAt
  )
}

export function revokeApiKey(userId: string, keyId: string): boolean {
  for (const [key, apiKey] of apiKeys.entries()) {
    if (apiKey.id === keyId && apiKey.userId === userId) {
      apiKey.revokedAt = new Date()
      return true
    }
  }
  return false
}

export function validateApiKey(key: string): { valid: boolean; userId?: string; permissions?: Permission[] } {
  const apiKey = apiKeys.get(key)
  if (!apiKey || apiKey.revokedAt) {
    return { valid: false }
  }

  if (apiKey.expiresAt && apiKey.expiresAt < new Date()) {
    return { valid: false }
  }

  apiKey.lastUsedAt = new Date()
  return { valid: true, userId: apiKey.userId, permissions: apiKey.permissions }
}

// ===== DEVICE TOKEN MANAGEMENT =====

export function createDeviceToken(
  userId: string,
  deviceName: string,
  expiresInDays = 30
): DeviceToken {
  const token = generateToken()
  const deviceToken: DeviceToken = {
    id: generateToken(),
    token,
    name: deviceName,
    deviceId: generateToken(),
    userId,
    createdAt: new Date(),
    expiresAt: new Date(Date.now() + expiresInDays * 24 * 60 * 60 * 1000),
    lastUsedAt: undefined,
  }

  deviceTokens.set(token, deviceToken)
  return deviceToken
}

export function listDeviceTokens(userId: string): DeviceToken[] {
  return Array.from(deviceTokens.values()).filter(
    d => d.userId === userId
  )
}

export function revokeDeviceToken(userId: string, deviceId: string): boolean {
  for (const [token, device] of deviceTokens.entries()) {
    if (device.id === deviceId && device.userId === userId) {
      deviceTokens.delete(token)
      return true
    }
  }
  return false
}

export function validateDeviceToken(token: string): { valid: boolean; userId?: string; deviceId?: string } {
  const deviceToken = deviceTokens.get(token)
  if (!deviceToken) {
    return { valid: false }
  }

  if (deviceToken.expiresAt && deviceToken.expiresAt < new Date()) {
    deviceTokens.delete(token)
    return { valid: false }
  }

  deviceToken.lastUsedAt = new Date()
  return { valid: true, userId: deviceToken.userId, deviceId: deviceToken.deviceId }
}

// ===== ACCOUNT MANAGEMENT =====

export function getUserAccounts(userId: string): Account[] {
  return Array.from(accounts.values()).filter(
    a => a.userId === userId
  )
}

export function disconnectAccount(userId: string, accountId: string): boolean {
  const account = accounts.get(accountId)
  if (!account || account.userId !== userId) {
    return false
  }

  accounts.delete(accountId)
  return true
}

// ===== RATE LIMITING =====

export function checkRateLimit(
  identifier: string,
  maxRequests: number,
  windowMs: number
): { allowed: boolean; remaining: number; resetTime: number } {
  const now = Date.now()
  const entry = rateLimitStore.get(identifier)

  if (!entry || now > entry.resetTime) {
    // Create new entry
    rateLimitStore.set(identifier, {
      count: 1,
      resetTime: now + windowMs,
    })
    return { allowed: true, remaining: maxRequests - 1, resetTime: now + windowMs }
  }

  if (entry.count >= maxRequests) {
    return { allowed: false, remaining: 0, resetTime: entry.resetTime }
  }

  entry.count++
  return { allowed: true, remaining: maxRequests - entry.count, resetTime: entry.resetTime }
}

// ===== HELPER FUNCTIONS =====

function generateToken(): string {
  return randomBytes(32).toString('hex')
}

function isPasswordStrong(password: string): boolean {
  // At least 8 characters, 1 uppercase, 1 lowercase, 1 number
  const minLength = password.length >= 8
  const hasUppercase = /[A-Z]/.test(password)
  const hasLowercase = /[a-z]/.test(password)
  const hasNumber = /[0-9]/.test(password)

  return minLength && hasUppercase && hasLowercase && hasNumber
}

// ===== H3/NITRO HELPERS =====

import type { H3Event } from 'h3'

export interface AuthContext {
  user?: LocalUser
  session?: SessionContext
  token?: string
}

/**
 * Get auth context from request (cookies or Authorization header)
 */
export async function getAuthFromEvent(event: H3Event): Promise<AuthContext> {
  // Try to get from Authorization header first
  const authHeader = getHeader(event, 'Authorization')
  if (authHeader?.startsWith('Bearer ')) {
    const token = authHeader.slice(7)
    const tokenData = verifyAccessToken(token)
    if (tokenData) {
      const user = getUserById(tokenData.userId)
      if (user) {
        return { user, token }
      }
    }
  }

  // Try API key
  if (authHeader?.startsWith('ApiKey ')) {
    const key = authHeader.slice(7)
    const validation = validateApiKey(key)
    if (validation.valid && validation.userId) {
      const user = getUserById(validation.userId)
      if (user) {
        // Update permissions from API key
        user.permissions = validation.permissions || user.permissions
        return { user, token: key }
      }
    }
  }

  // Try cookies
  const sessionCookie = getCookie(event, SESSION_COOKIE_NAME)
  if (sessionCookie) {
    try {
      const cookieData = JSON.parse(sessionCookie) as { sessionId: string; accessToken: string }
      const validation = await validateSession(cookieData.sessionId, cookieData.accessToken)
      if (validation.valid && validation.user && validation.session) {
        return { user: validation.user, session: validation.session, token: cookieData.accessToken }
      }
    } catch {
      // Invalid cookie format
    }
  }

  return {}
}

/**
 * Require authentication - throws if not authenticated
 */
export async function requireAuth(event: H3Event): Promise<AuthContext> {
  const auth = await getAuthFromEvent(event)
  if (!auth.user) {
    throw createError({
      statusCode: 401,
      statusMessage: 'Unauthorized',
      message: 'Authentication required',
    })
  }
  return auth
}

/**
 * Set session cookie
 */
export function setSessionCookie(event: H3Event, session: SessionContext): void {
  const cookieValue = JSON.stringify({
    sessionId: session.sessionId,
    accessToken: session.accessToken,
  })

  setCookie(event, SESSION_COOKIE_NAME, cookieValue, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    maxAge: 7 * 24 * 60 * 60, // 7 days
    path: '/',
  })
}

/**
 * Clear session cookie
 */
export function clearSessionCookie(event: H3Event): void {
  deleteCookie(event, SESSION_COOKIE_NAME)
}

/**
 * Check if user has required permission
 */
export function hasPermission(user: LocalUser, permission: Permission): boolean {
  return user.permissions.includes(permission) || user.permissions.includes('admin')
}

/**
 * Check if user has any of the required permissions
 */
export function hasAnyPermission(user: LocalUser, permissions: Permission[]): boolean {
  if (user.permissions.includes('admin')) return true
  return permissions.some(p => user.permissions.includes(p))
}

/**
 * Require specific permission
 */
export async function requirePermission(event: H3Event, permission: Permission): Promise<AuthContext> {
  const auth = await requireAuth(event)
  if (!hasPermission(auth.user!, permission)) {
    throw createError({
      statusCode: 403,
      statusMessage: 'Forbidden',
      message: `Permission '${permission}' required`,
    })
  }
  return auth
}

/**
 * Convert LocalUser to AuthSession for response
 */
export function userToAuthSession(
  user: LocalUser,
  session: SessionContext,
  provider: AuthProvider = 'api_key'
): AuthSession {
  return {
    id: session.sessionId,
    userId: user.id,
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      avatar: user.avatar,
      organization: user.organization,
      roles: user.roles,
      permissions: user.permissions,
    },
    accessToken: session.accessToken,
    refreshToken: session.refreshToken,
    expiresAt: session.expiresAt,
    createdAt: session.createdAt,
    provider,
    deviceId: undefined,
    ipAddress: session.ipAddress,
    userAgent: session.userAgent,
  }
}

/**
 * Convert LocalUser to AuthStatus for response
 */
export function userToAuthStatus(user: LocalUser, session?: SessionContext): AuthStatus {
  return {
    authenticated: true,
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      avatar: user.avatar,
      organization: user.organization,
      roles: user.roles,
      permissions: user.permissions,
    },
    session: session ? {
      id: session.sessionId,
      expiresAt: session.expiresAt,
      provider: 'api_key',
    } : undefined,
    permissions: user.permissions,
    organization: user.organization,
  }
}

// ===== IMPORTS FOR H3 =====

import { getHeader, getCookie, setCookie, deleteCookie, createError } from 'h3'

// Initialize demo user for testing (remove in production)
if (process.env.NODE_ENV !== 'production') {
  // Create a demo user
  createUser({
    username: 'demo',
    email: 'demo@mroute.local',
    password: 'Demo123!',
    name: 'Demo User',
  }).catch(() => {
    // User may already exist
  })
}
