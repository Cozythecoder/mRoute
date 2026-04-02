/**
 * Authentication types for mRoute
 * Supports multiple auth methods: OAuth, API keys, SSO, trusted device tokens
 */

// ===== AUTH PROVIDERS =====

export type AuthProvider = "anthropic" | "sso" | "api_key" | "device_token";

export interface AuthProviderConfig {
  provider: AuthProvider;
  name: string;
  icon?: string;
  enabled: boolean;
  oauth?: OAuthConfig;
  sso?: SSOConfig;
}

export interface OAuthConfig {
  authorizeUrl: string;
  tokenUrl: string;
  clientId: string;
  scopes: string[];
  pkce: boolean;
}

export interface SSOConfig {
  loginUrl: string;
  metadataUrl?: string;
  entityId?: string;
}

// ===== USER & SESSION =====

export interface User {
  id: string;
  email: string;
  name: string;
  avatar: string | undefined;
  organization: Organization | undefined;
  roles: string[];
  permissions: Permission[];
}

export interface Organization {
  id: string;
  name: string;
  plan: "free" | "pro" | "enterprise";
  policies?: OrganizationPolicy;
}

export interface OrganizationPolicy {
  requireSso?: boolean;
  allowedAuthMethods?: AuthProvider[];
  maxDevicesPerUser?: number;
  sessionTimeoutMinutes?: number;
  requireMfa?: boolean;
}

export type Permission =
  | "chat"
  | "models:read"
  | "providers:read"
  | "providers:write"
  | "admin"
  | "billing:read"
  | "billing:write"
  | "org:read"
  | "org:write";

export interface AuthSession {
  id: string;
  userId: string;
  user: User;
  accessToken: string;
  refreshToken: string;
  expiresAt: Date;
  createdAt: Date;
  provider: AuthProvider;
  deviceId: string | undefined;
  ipAddress: string | undefined;
  userAgent: string | undefined;
}

// ===== TOKENS =====

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  tokenType: "Bearer";
}

export interface TokenClaims {
  sub: string;
  email: string;
  org?: string;
  roles: string[];
  iat: number;
  exp: number;
  type: "access" | "refresh";
}

export interface DeviceToken {
  id: string;
  token: string;
  name: string;
  deviceId: string;
  userId: string;
  createdAt: Date;
  expiresAt: Date | undefined;
  lastUsedAt: Date | undefined;
}

export interface ApiKey {
  id: string;
  name: string;
  key: string;
  prefix: string;
  userId: string;
  permissions: Permission[];
  createdAt: Date;
  expiresAt: Date | undefined;
  lastUsedAt: Date | undefined;
  revokedAt: Date | undefined;
}

// ===== PKCE OAUTH =====

export interface PKCEChallenge {
  codeVerifier: string;
  codeChallenge: string;
  codeChallengeMethod: "S256";
  state: string;
  createdAt: Date;
}

export interface OAuthCallbackParams {
  code: string;
  state: string;
}

// ===== AUTH REQUESTS/RESPONSES =====

export interface LoginRequest {
  provider: AuthProvider;
  redirectUri: string;
}

export interface LoginResponse {
  authUrl: string;
  state: string;
  pkce?: {
    codeVerifier: string;
    codeChallenge: string;
  };
}

export interface TokenRefreshRequest {
  refreshToken: string;
}

export interface LogoutRequest {
  allDevices?: boolean;
}

export interface AuthStatus {
  authenticated: boolean;
  user: User | undefined;
  session: {
    id: string;
    expiresAt: Date;
    provider: AuthProvider;
  } | undefined;
  permissions: Permission[];
  organization: Organization | undefined;
}

// ===== ACCOUNT MANAGEMENT =====

export interface Account {
  id: string;
  userId: string;
  provider: AuthProvider;
  email: string;
  name: string;
  isPrimary: boolean;
  isActive: boolean;
  createdAt: Date;
  lastUsedAt: Date | undefined;
}

export interface SwitchAccountRequest {
  accountId: string;
}

// ===== KEYCHAIN/CREDENTIAL STORAGE =====

export interface StoredCredentials {
  accounts: StoredAccount[];
  currentAccountId?: string;
}

export interface StoredAccount {
  id: string;
  provider: AuthProvider;
  email: string;
  name: string;
  accessToken: string;
  refreshToken: string;
  expiresAt: string;
  isPrimary: boolean;
}
// ===== ERRORS =====

export class AuthError extends Error {
  constructor(
    message: string,
    public code: string,
    public statusCode: number = 401,
    public retryable: boolean = false
  ) {
    super(message);
    this.name = "AuthError";
  }
}

export class TokenExpiredError extends AuthError {
  constructor(message = "Token has expired") {
    super(message, "TOKEN_EXPIRED", 401, false);
    this.name = "TokenExpiredError";
  }
}

export class InvalidCredentialsError extends AuthError {
  constructor(message = "Invalid credentials") {
    super(message, "INVALID_CREDENTIALS", 401, false);
    this.name = "InvalidCredentialsError";
  }
}

export class SessionNotFoundError extends AuthError {
  constructor(message = "Session not found") {
    super(message, "SESSION_NOT_FOUND", 401, false);
    this.name = "SessionNotFoundError";
  }
}

export class OrganizationPolicyError extends AuthError {
  constructor(
    message: string,
    public policy: OrganizationPolicy
  ) {
    super(message, "ORG_POLICY_VIOLATION", 403, false);
    this.name = "OrganizationPolicyError";
  }
}

// ===== TYPE GUARDS =====

export function isAuthSession(obj: unknown): obj is AuthSession {
  return (
    typeof obj === "object" &&
    obj !== null &&
    "id" in obj &&
    "userId" in obj &&
    "accessToken" in obj &&
    "expiresAt" in obj
  );
}

export function isTokenPair(obj: unknown): obj is TokenPair {
  return (
    typeof obj === "object" &&
    obj !== null &&
    "accessToken" in obj &&
    "refreshToken" in obj &&
    "expiresIn" in obj
  );
}

export function isAuthError(obj: unknown): obj is AuthError {
  return obj instanceof AuthError;
}
