/**
 * AuthManager - Core authentication management
 * Handles OAuth flows, token management, and session handling
 */

import { randomBytes, createHash } from "node:crypto";
import {
  type AuthProvider,
  type AuthSession,
  type TokenPair,
  type PKCEChallenge,
  type User,
  type Organization,
  type Permission,
  type AuthStatus,
  type LoginRequest,
  type LoginResponse,
  type OAuthCallbackParams,
  type TokenRefreshRequest,
  type Account,
  type DeviceToken,
  type ApiKey,
  AuthError,
  TokenExpiredError,
  InvalidCredentialsError,
  SessionNotFoundError,
  OrganizationPolicyError,
} from "./auth-types.js";

// Token refresh threshold: 5 minutes before expiry
const TOKEN_REFRESH_THRESHOLD_MS = 5 * 60 * 1000;

export interface AuthManagerConfig {
  // Anthropic OAuth
  anthropicClientId?: string;
  anthropicAuthorizeUrl?: string;
  anthropicTokenUrl?: string;

  // SSO
  ssoEnabled?: boolean;
  ssoLoginUrl?: string;

  // API Keys
  apiKeyEnabled?: boolean;

  // Device Tokens
  deviceTokenEnabled?: boolean;
  deviceTokenExpiryDays?: number;

  // Session settings
  sessionTimeoutMinutes?: number;
  maxDevicesPerUser?: number;
}

export class AuthManager {
  private config: AuthManagerConfig;
  private sessions: Map<string, AuthSession> = new Map();
  private accounts: Map<string, Account> = new Map();
  private deviceTokens: Map<string, DeviceToken> = new Map();
  private apiKeys: Map<string, ApiKey> = new Map();
  private pkceChallenges: Map<string, PKCEChallenge> = new Map();
  private currentSessionId: string | undefined;

  // In-memory storage for development - would use database in production
  private users: Map<string, User> = new Map();

  constructor(config: AuthManagerConfig = {}) {
    this.config = {
      anthropicAuthorizeUrl: "https://claude.ai/oauth/authorize",
      anthropicTokenUrl: "https://claude.ai/oauth/token",
      sessionTimeoutMinutes: 60 * 24, // 24 hours
      deviceTokenExpiryDays: 30,
      maxDevicesPerUser: 5,
      ...config,
    };
  }

  // ===== LOGIN / OAUTH =====

  /**
   * Initiate OAuth login flow
   */
  async initiateLogin(request: LoginRequest): Promise<LoginResponse> {
    const state = this.generateState();
    const redirectUri = request.redirectUri;

    switch (request.provider) {
      case "anthropic": {
        if (!this.config.anthropicClientId) {
          throw new AuthError(
            "Anthropic OAuth not configured",
            "OAUTH_NOT_CONFIGURED",
            500
          );
        }

        // Generate PKCE challenge
        const pkce = this.generatePKCE();
        this.pkceChallenges.set(state, pkce);

        // Build auth URL
        const params = new URLSearchParams({
          response_type: "code",
          client_id: this.config.anthropicClientId,
          redirect_uri: redirectUri,
          state,
          code_challenge: pkce.codeChallenge,
          code_challenge_method: "S256",
          scope: "user:read user:email",
        });

        const authUrl = `${this.config.anthropicAuthorizeUrl}?${params.toString()}`;

        return {
          authUrl,
          state,
          pkce: {
            codeVerifier: pkce.codeVerifier,
            codeChallenge: pkce.codeChallenge,
          },
        };
      }

      case "sso": {
        if (!this.config.ssoEnabled || !this.config.ssoLoginUrl) {
          throw new AuthError("SSO not configured", "SSO_NOT_CONFIGURED", 500);
        }

        const params = new URLSearchParams({
          state,
          redirect_uri: redirectUri,
        });

        return {
          authUrl: `${this.config.ssoLoginUrl}?${params.toString()}`,
          state,
        };
      }

      case "api_key":
        throw new AuthError(
          "API key login does not require OAuth flow",
          "INVALID_LOGIN_METHOD",
          400
        );

      default:
        throw new AuthError(
          `Unknown auth provider: ${request.provider}`,
          "UNKNOWN_PROVIDER",
          400
        );
    }
  }

  /**
   * Handle OAuth callback
   */
  async handleOAuthCallback(
    provider: AuthProvider,
    params: OAuthCallbackParams,
    redirectUri: string,
    ipAddress?: string,
    userAgent?: string
  ): Promise<AuthSession> {
    // Verify state and PKCE
    const pkce = this.pkceChallenges.get(params.state);
    if (!pkce) {
      throw new InvalidCredentialsError("Invalid or expired state parameter");
    }
    this.pkceChallenges.delete(params.state);

    // Exchange code for tokens
    const tokenPair = await this.exchangeCodeForTokens(
      provider,
      params.code,
      pkce.codeVerifier,
      redirectUri
    );

    // Fetch user info
    const user = await this.fetchUserInfo(provider, tokenPair.accessToken);

    // Check organization policies
    if (user.organization?.policies) {
      this.validateOrganizationPolicy(user, provider);
    }

    // Create session
    const session = await this.createSession(
      user,
      tokenPair,
      provider,
      ipAddress,
      userAgent
    );

    // Create account entry
    const account: Account = {
      id: this.generateId(),
      userId: user.id,
      provider,
      email: user.email,
      name: user.name,
      isPrimary: !this.getAccountsByUserId(user.id).length,
      isActive: true,
      createdAt: new Date(),
      lastUsedAt: new Date(),
    };
    this.accounts.set(account.id, account);

    return session;
  }

  /**
   * Login with API key (console auth)
   */
  async loginWithApiKey(
    apiKey: string,
    ipAddress?: string,
    userAgent?: string
  ): Promise<AuthSession> {
    // Validate API key format (sk-ant-...)
    if (!apiKey.startsWith("sk-ant-")) {
      throw new InvalidCredentialsError("Invalid API key format");
    }

    // In production, this would validate against Anthropic's API
    // For development, we create a mock session
    const user = await this.fetchUserInfoFromApiKey(apiKey);

    const tokenPair: TokenPair = {
      accessToken: apiKey,
      refreshToken: this.generateToken(),
      expiresIn: 60 * 60 * 24 * 30, // 30 days
      tokenType: "Bearer",
    };

    return this.createSession(user, tokenPair, "api_key", ipAddress, userAgent);
  }

  /**
   * Create device token for trusted device
   */
  async createDeviceToken(
    session: AuthSession,
    deviceName: string
  ): Promise<DeviceToken> {
    // Check device limit
    const userDevices = Array.from(this.deviceTokens.values()).filter(
      (d) => d.userId === session.userId
    );

    const maxDevices =
      session.user.organization?.policies?.maxDevicesPerUser ||
      this.config.maxDevicesPerUser ||
      5;

    if (userDevices.length >= maxDevices) {
      throw new AuthError(
        `Maximum ${maxDevices} devices allowed. Please revoke an existing device.`,
        "DEVICE_LIMIT_EXCEEDED",
        403
      );
    }

    const expiresAt = this.config.deviceTokenExpiryDays
      ? new Date(
          Date.now() + this.config.deviceTokenExpiryDays * 24 * 60 * 60 * 1000
        )
      : undefined;

    const deviceToken: DeviceToken = {
      id: this.generateId(),
      token: this.generateToken(),
      name: deviceName,
      deviceId: this.generateId(),
      userId: session.userId,
      createdAt: new Date(),
      expiresAt,
      lastUsedAt: undefined,
    };

    this.deviceTokens.set(deviceToken.token, deviceToken);

    return deviceToken;
  }

  /**
   * Login with device token
   */
  async loginWithDeviceToken(
    token: string,
    ipAddress?: string,
    userAgent?: string
  ): Promise<AuthSession> {
    const deviceToken = this.deviceTokens.get(token);

    if (!deviceToken) {
      throw new InvalidCredentialsError("Invalid device token");
    }

    if (deviceToken.expiresAt && deviceToken.expiresAt < new Date()) {
      this.deviceTokens.delete(token);
      throw new TokenExpiredError("Device token has expired");
    }

    // Update last used
    deviceToken.lastUsedAt = new Date();

    // Get or create user
    let user = this.users.get(deviceToken.userId);
    if (!user) {
      const newUser: User = {
        id: deviceToken.userId,
        email: `user-${deviceToken.userId}@local`,
        name: `User ${deviceToken.userId}`,
        avatar: undefined,
        organization: undefined,
        roles: ["user"],
        permissions: ["chat", "models:read", "providers:read"],
      };
      this.users.set(newUser.id, newUser);
      user = newUser;
    }

    const tokenPair: TokenPair = {
      accessToken: this.generateToken(),
      refreshToken: this.generateToken(),
      expiresIn: 60 * 60 * 24, // 24 hours
      tokenType: "Bearer",
    };

    return this.createSession(
      user,
      tokenPair,
      "device_token",
      ipAddress,
      userAgent,
      deviceToken.deviceId
    );
  }

  // ===== TOKEN MANAGEMENT =====

  /**
   * Refresh access token
   */
  async refreshToken(request: TokenRefreshRequest): Promise<TokenPair> {
    // Find session by refresh token
    let session: AuthSession | undefined;
    for (const s of this.sessions.values()) {
      if (s.refreshToken === request.refreshToken) {
        session = s;
        break;
      }
    }

    if (!session) {
      throw new SessionNotFoundError();
    }

    // Check if session is expired
    if (session.expiresAt < new Date()) {
      this.sessions.delete(session.id);
      throw new TokenExpiredError();
    }

    // In production, this would call the OAuth provider's token endpoint
    // For now, generate new tokens
    const tokenPair: TokenPair = {
      accessToken: this.generateToken(),
      refreshToken: this.generateToken(),
      expiresIn: 60 * 60, // 1 hour
      tokenType: "Bearer",
    };

    // Update session
    session.accessToken = tokenPair.accessToken;
    session.refreshToken = tokenPair.refreshToken;
    session.expiresAt = new Date(Date.now() + tokenPair.expiresIn * 1000);

    return tokenPair;
  }

  /**
   * Check if token needs refresh (within 5 minutes of expiry)
   */
  shouldRefreshToken(session: AuthSession): boolean {
    const timeUntilExpiry = session.expiresAt.getTime() - Date.now();
    return timeUntilExpiry <= TOKEN_REFRESH_THRESHOLD_MS;
  }

  /**
   * Auto-refresh token if needed
   */
  async autoRefreshIfNeeded(session: AuthSession): Promise<AuthSession> {
    if (this.shouldRefreshToken(session)) {
      try {
        const newTokens = await this.refreshToken({
          refreshToken: session.refreshToken,
        });
        session.accessToken = newTokens.accessToken;
        session.refreshToken = newTokens.refreshToken;
        session.expiresAt = new Date(Date.now() + newTokens.expiresIn * 1000);
      } catch (error) {
        // If refresh fails, session will expire naturally
        console.error("Token auto-refresh failed:", error);
      }
    }
    return session;
  }

  // ===== SESSION MANAGEMENT =====

  /**
   * Validate and get session from access token
   */
  async validateSession(token: string): Promise<AuthSession> {
    let session: AuthSession | undefined;

    for (const s of this.sessions.values()) {
      if (s.accessToken === token) {
        session = s;
        break;
      }
    }

    if (!session) {
      throw new SessionNotFoundError();
    }

    if (session.expiresAt < new Date()) {
      this.sessions.delete(session.id);
      throw new TokenExpiredError();
    }

    // Auto-refresh if needed
    return this.autoRefreshIfNeeded(session);
  }

  /**
   * Get current session
   */
  getCurrentSession(): AuthSession | undefined {
    if (!this.currentSessionId) return undefined;
    return this.sessions.get(this.currentSessionId);
  }

  /**
   * Set current session
   */
  setCurrentSession(sessionId: string): void {
    if (!this.sessions.has(sessionId)) {
      throw new SessionNotFoundError();
    }
    this.currentSessionId = sessionId;
  }

  /**
   * Get auth status for current session
   */
  async getStatus(token?: string): Promise<AuthStatus> {
    if (!token) {
      return {
        authenticated: false,
        user: undefined,
        session: undefined,
        permissions: [],
        organization: undefined,
      };
    }

    try {
      const session = await this.validateSession(token);
      return {
        authenticated: true,
        user: session.user,
        session: {
          id: session.id,
          expiresAt: session.expiresAt,
          provider: session.provider,
        },
        permissions: session.user.permissions,
        organization: session.user.organization,
      };
    } catch {
      return {
        authenticated: false,
        user: undefined,
        session: undefined,
        permissions: [],
        organization: undefined,
      };
    }
  }

  /**
   * Logout - invalidate session
   */
  async logout(sessionId: string, allDevices = false): Promise<void> {
    const session = this.sessions.get(sessionId);
    if (!session) {
      throw new SessionNotFoundError();
    }

    if (allDevices) {
      // Remove all sessions for this user
      for (const [id, s] of this.sessions.entries()) {
        if (s.userId === session.userId) {
          this.sessions.delete(id);
        }
      }
      // Remove device tokens
      for (const [token, dt] of this.deviceTokens.entries()) {
        if (dt.userId === session.userId) {
          this.deviceTokens.delete(token);
        }
      }
    } else {
      this.sessions.delete(sessionId);
    }

    if (this.currentSessionId === sessionId) {
      this.currentSessionId = undefined;
    }
  }

  // ===== ACCOUNT MANAGEMENT =====

  /**
   * List all accounts for a user
   */
  getAccountsByUserId(userId: string): Account[] {
    return Array.from(this.accounts.values()).filter((a) => a.userId === userId);
  }

  /**
   * List all accounts for current session's user
   */
  async listAccounts(sessionToken: string): Promise<Account[]> {
    const session = await this.validateSession(sessionToken);
    return this.getAccountsByUserId(session.userId);
  }

  /**
   * Switch to a different account
   */
  async switchAccount(
    currentSessionToken: string,
    accountId: string
  ): Promise<AuthSession> {
    const currentSession = await this.validateSession(currentSessionToken);
    const account = this.accounts.get(accountId);

    if (!account || account.userId !== currentSession.userId) {
      throw new AuthError("Account not found", "ACCOUNT_NOT_FOUND", 404);
    }

    // Create new session for the account
    const tokenPair: TokenPair = {
      accessToken: this.generateToken(),
      refreshToken: this.generateToken(),
      expiresIn: 60 * 60,
      tokenType: "Bearer",
    };

    // Get user (should exist)
    const user = this.users.get(account.userId);
    if (!user) {
      throw new AuthError("User not found", "USER_NOT_FOUND", 404);
    }

    // Create new session
    const newSession = await this.createSession(
      user,
      tokenPair,
      account.provider
    );

    // Invalidate old session
    this.sessions.delete(currentSession.id);

    return newSession;
  }

  // ===== API KEY MANAGEMENT =====

  /**
   * Create API key
   */
  async createApiKey(
    sessionToken: string,
    name: string,
    permissions: Permission[]
  ): Promise<ApiKey> {
    const session = await this.validateSession(sessionToken);

    const key = `sk-mroute-${this.generateToken()}`;
    const apiKey: ApiKey = {
      id: this.generateId(),
      name,
      key,
      prefix: key.slice(0, 12),
      userId: session.userId,
      permissions,
      createdAt: new Date(),
      expiresAt: undefined,
      lastUsedAt: undefined,
      revokedAt: undefined,
    };

    this.apiKeys.set(key, apiKey);

    return apiKey;
  }

  /**
   * List API keys for user
   */
  async listApiKeys(sessionToken: string): Promise<ApiKey[]> {
    const session = await this.validateSession(sessionToken);
    return Array.from(this.apiKeys.values()).filter(
      (k) => k.userId === session.userId && !k.revokedAt
    );
  }

  /**
   * Revoke API key
   */
  async revokeApiKey(sessionToken: string, keyId: string): Promise<void> {
    const session = await this.validateSession(sessionToken);

    for (const [key, apiKey] of this.apiKeys.entries()) {
      if (apiKey.id === keyId && apiKey.userId === session.userId) {
        apiKey.revokedAt = new Date();
        return;
      }
    }

    throw new AuthError("API key not found", "API_KEY_NOT_FOUND", 404);
  }

  // ===== DEVICE MANAGEMENT =====

  /**
   * List devices for user
   */
  async listDevices(sessionToken: string): Promise<DeviceToken[]> {
    const session = await this.validateSession(sessionToken);
    return Array.from(this.deviceTokens.values()).filter(
      (d) => d.userId === session.userId
    );
  }

  /**
   * Revoke device
   */
  async revokeDevice(sessionToken: string, deviceId: string): Promise<void> {
    const session = await this.validateSession(sessionToken);

    for (const [token, device] of this.deviceTokens.entries()) {
      if (device.id === deviceId && device.userId === session.userId) {
        this.deviceTokens.delete(token);

        // Also invalidate any sessions from this device
        for (const [id, s] of this.sessions.entries()) {
          if (s.deviceId === deviceId && s.userId === session.userId) {
            this.sessions.delete(id);
          }
        }
        return;
      }
    }

    throw new AuthError("Device not found", "DEVICE_NOT_FOUND", 404);
  }

  // ===== HELPER METHODS =====

  private generateState(): string {
    return randomBytes(32).toString("hex");
  }

  private generateToken(): string {
    return randomBytes(32).toString("base64url");
  }

  private generateId(): string {
    return randomBytes(16).toString("hex");
  }

  private generatePKCE(): PKCEChallenge {
    const codeVerifier = this.generateToken();
    const codeChallenge = createHash("sha256")
      .update(codeVerifier)
      .digest("base64url");

    return {
      codeVerifier,
      codeChallenge,
      codeChallengeMethod: "S256",
      state: this.generateState(),
      createdAt: new Date(),
    };
  }

  private async exchangeCodeForTokens(
    provider: AuthProvider,
    code: string,
    codeVerifier: string,
    redirectUri: string
  ): Promise<TokenPair> {
    if (provider === "anthropic") {
      // In production, make actual HTTP request to token endpoint
      // For development, return mock tokens
      return {
        accessToken: this.generateToken(),
        refreshToken: this.generateToken(),
        expiresIn: 3600,
        tokenType: "Bearer",
      };
    }

    throw new AuthError(
      `Token exchange not implemented for ${provider}`,
      "NOT_IMPLEMENTED",
      501
    );
  }

  private async fetchUserInfo(
    provider: AuthProvider,
    accessToken: string
  ): Promise<User> {
    // In production, call the provider's userinfo endpoint
    // For development, create mock user
    const id = this.generateId();
    const user: User = {
      id,
      email: `user-${id.slice(0, 8)}@example.com`,
      name: `User ${id.slice(0, 8)}`,
      avatar: undefined,
      organization: undefined,
      roles: ["user"],
      permissions: [
        "chat",
        "models:read",
        "providers:read",
        "providers:write",
      ],
    };

    this.users.set(id, user);
    return user;
  }

  private async fetchUserInfoFromApiKey(apiKey: string): Promise<User> {
    // In production, validate against Anthropic API
    // For development, create mock user
    const id = this.generateId();
    const user: User = {
      id,
      email: `api-user-${id.slice(0, 8)}@anthropic.com`,
      name: `API User ${id.slice(0, 8)}`,
      avatar: undefined,
      organization: undefined,
      roles: ["user"],
      permissions: [
        "chat",
        "models:read",
        "providers:read",
        "providers:write",
        "admin",
      ],
    };

    this.users.set(id, user);
    return user;
  }

  private async createSession(
    user: User,
    tokens: TokenPair,
    provider: AuthProvider,
    ipAddress?: string,
    userAgent?: string,
    deviceId?: string
  ): Promise<AuthSession> {
    const session: AuthSession = {
      id: this.generateId(),
      userId: user.id,
      user,
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      expiresAt: new Date(Date.now() + tokens.expiresIn * 1000),
      createdAt: new Date(),
      provider,
      deviceId,
      ipAddress,
      userAgent,
    };

    this.sessions.set(session.id, session);
    this.currentSessionId = session.id;

    return session;
  }

  private validateOrganizationPolicy(user: User, provider: AuthProvider): void {
    const policy = user.organization?.policies;
    if (!policy) return;

    // Check allowed auth methods
    if (policy.allowedAuthMethods && !policy.allowedAuthMethods.includes(provider)) {
      throw new OrganizationPolicyError(
        `Authentication via ${provider} is not allowed by your organization policy`,
        policy
      );
    }

    // Check SSO requirement
    if (policy.requireSso && provider !== "sso") {
      throw new OrganizationPolicyError(
        "Your organization requires SSO authentication",
        policy
      );
    }
  }

  /**
   * Clean up expired sessions and tokens
   */
  cleanup(): void {
    const now = new Date();

    // Clean expired sessions
    for (const [id, session] of this.sessions.entries()) {
      if (session.expiresAt < now) {
        this.sessions.delete(id);
      }
    }

    // Clean expired device tokens
    for (const [token, deviceToken] of this.deviceTokens.entries()) {
      if (deviceToken.expiresAt && deviceToken.expiresAt < now) {
        this.deviceTokens.delete(token);
      }
    }

    // Clean expired PKCE challenges (older than 10 minutes)
    const pkceExpiry = new Date(now.getTime() - 10 * 60 * 1000);
    for (const [state, challenge] of this.pkceChallenges.entries()) {
      if (challenge.createdAt < pkceExpiry) {
        this.pkceChallenges.delete(state);
      }
    }
  }

  /**
   * Shutdown and cleanup
   */
  destroy(): void {
    this.sessions.clear();
    this.accounts.clear();
    this.deviceTokens.clear();
    this.apiKeys.clear();
    this.pkceChallenges.clear();
    this.users.clear();
    this.currentSessionId = undefined;
  }
}
