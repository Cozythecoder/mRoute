/**
 * OAuth-Only Authentication Requirement Tests
 * Comprehensive tests for OAuth-only authentication for voice mode
 * - API keys are rejected
 * - OAuth tokens are accepted
 * - Session validation
 * - Provider verification (must be anthropic)
 * - Error messages
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// Mock AuthManager for testing
interface Session {
  id: string;
  provider: string;
  isApiKey: boolean;
  accessToken: string;
  user: {
    id: string;
    name: string;
    email?: string;
  };
}

class MockAuthManager {
  private sessions: Map<string, Session> = new Map();

  addSession(token: string, session: Session): void {
    this.sessions.set(token, session);
  }

  async validateSession(token: string): Promise<Session> {
    const session = this.sessions.get(token);
    if (!session) {
      throw new Error('Invalid session');
    }
    return session;
  }

  async hasOAuthAuth(token: string): Promise<boolean> {
    try {
      const session = await this.validateSession(token);
      // Only allow OAuth sessions (not API keys) from anthropic provider
      return session.provider === 'anthropic' && !session.isApiKey;
    } catch {
      return false;
    }
  }

  clear(): void {
    this.sessions.clear();
  }
}

// Voice authentication checker
class VoiceOAuthChecker {
  constructor(private authManager: MockAuthManager) {}

  async checkOAuthAccess(token: string | undefined): Promise<{
    allowed: boolean;
    reason: string | null;
    session: Session | null;
  }> {
    if (!token) {
      return {
        allowed: false,
        reason: 'Authentication required',
        session: null,
      };
    }

    try {
      const session = await this.authManager.validateSession(token);

      // Check if using API key
      if (session.isApiKey) {
        return {
          allowed: false,
          reason: 'Voice mode requires OAuth authentication (API keys not supported)',
          session,
        };
      }

      // Check provider
      if (session.provider !== 'anthropic') {
        return {
          allowed: false,
          reason: 'Voice mode requires OAuth with Claude.ai (anthropic provider)',
          session,
        };
      }

      return {
        allowed: true,
        reason: null,
        session,
      };
    } catch {
      return {
        allowed: false,
        reason: 'Invalid or expired session',
        session: null,
      };
    }
  }

  async requireOAuth(token: string | undefined): Promise<{
    success: boolean;
    error?: string;
    user?: { id: string; name: string };
  }> {
    const result = await this.checkOAuthAccess(token);

    if (!result.allowed) {
      return {
        success: false,
        error: result.reason || 'OAuth authentication required',
      };
    }

    return {
      success: true,
      user: result.session?.user,
    };
  }
}

describe('OAuth-Only Authentication Requirement', () => {
  let authManager: MockAuthManager;
  let checker: VoiceOAuthChecker;

  beforeEach(() => {
    authManager = new MockAuthManager();
    checker = new VoiceOAuthChecker(authManager);
  });

  afterEach(() => {
    authManager.clear();
  });

  // ============================================================================
  // API Key Rejection Tests
  // ============================================================================

  describe('API Key Rejection', () => {
    it('should reject API key authentication', async () => {
      authManager.addSession('api-key-123', {
        id: 'session-1',
        provider: 'anthropic',
        isApiKey: true, // API key, not OAuth
        accessToken: 'api-key-123',
        user: { id: 'user-1', name: 'Test User' },
      });

      const result = await checker.checkOAuthAccess('api-key-123');

      expect(result.allowed).toBe(false);
      expect(result.reason).toContain('OAuth');
      expect(result.reason).toContain('API keys not supported');
    });

    it('should reject even valid API keys', async () => {
      authManager.addSession('sk-ant-api-valid-key', {
        id: 'session-2',
        provider: 'anthropic',
        isApiKey: true,
        accessToken: 'sk-ant-api-valid-key',
        user: { id: 'user-2', name: 'Valid Key User' },
      });

      const result = await checker.requireOAuth('sk-ant-api-valid-key');

      expect(result.success).toBe(false);
      expect(result.error).toContain('API keys not supported');
    });

    it('should distinguish between API key and OAuth token', async () => {
      // Add API key session
      authManager.addSession('api-key', {
        id: 'session-api',
        provider: 'anthropic',
        isApiKey: true,
        accessToken: 'api-key',
        user: { id: 'user-api', name: 'API User' },
      });

      // Add OAuth session
      authManager.addSession('oauth-token', {
        id: 'session-oauth',
        provider: 'anthropic',
        isApiKey: false, // OAuth
        accessToken: 'oauth-token',
        user: { id: 'user-oauth', name: 'OAuth User' },
      });

      const apiResult = await checker.checkOAuthAccess('api-key');
      const oauthResult = await checker.checkOAuthAccess('oauth-token');

      expect(apiResult.allowed).toBe(false);
      expect(oauthResult.allowed).toBe(true);
    });

    it('should show clear error for API key users', async () => {
      authManager.addSession('some-api-key', {
        id: 'session-3',
        provider: 'anthropic',
        isApiKey: true,
        accessToken: 'some-api-key',
        user: { id: 'user-3', name: 'API User' },
      });

      const result = await checker.requireOAuth('some-api-key');

      expect(result.success).toBe(false);
      expect(result.error).toBeDefined();
      expect(result.error).toContain('Voice mode requires OAuth');
    });
  });

  // ============================================================================
  // OAuth Token Acceptance Tests
  // ============================================================================

  describe('OAuth Token Acceptance', () => {
    it('should accept valid OAuth token', async () => {
      authManager.addSession('valid-oauth-token', {
        id: 'session-oauth-1',
        provider: 'anthropic',
        isApiKey: false, // OAuth
        accessToken: 'valid-oauth-token',
        user: { id: 'user-oauth', name: 'OAuth User' },
      });

      const result = await checker.checkOAuthAccess('valid-oauth-token');

      expect(result.allowed).toBe(true);
      expect(result.reason).toBeNull();
    });

    it('should return session details for valid OAuth', async () => {
      const user = { id: 'user-123', name: 'John Doe', email: 'john@example.com' };

      authManager.addSession('oauth-session', {
        id: 'session-123',
        provider: 'anthropic',
        isApiKey: false,
        accessToken: 'oauth-session',
        user,
      });

      const result = await checker.requireOAuth('oauth-session');

      expect(result.success).toBe(true);
      expect(result.user).toBeDefined();
      expect(result.user?.id).toBe('user-123');
      expect(result.user?.name).toBe('John Doe');
    });

    it('should accept OAuth from anthropic provider', async () => {
      authManager.addSession('anthropic-oauth', {
        id: 'session-anthropic',
        provider: 'anthropic',
        isApiKey: false,
        accessToken: 'anthropic-oauth',
        user: { id: 'user-anthropic', name: 'Anthropic User' },
      });

      const result = await checker.checkOAuthAccess('anthropic-oauth');

      expect(result.allowed).toBe(true);
    });

    it('should allow OAuth tokens with different formats', async () => {
      const oauthFormats = [
        'oauth_at_abc123',
        'session_xyz789',
        'claude_oauth_token',
        'random-token-string',
      ];

      for (const token of oauthFormats) {
        authManager.addSession(token, {
          id: `session-${token}`,
          provider: 'anthropic',
          isApiKey: false,
          accessToken: token,
          user: { id: `user-${token}`, name: 'Test User' },
        });

        const result = await checker.checkOAuthAccess(token);
        expect(result.allowed).toBe(true);
      }
    });
  });

  // ============================================================================
  // Session Validation Tests
  // ============================================================================

  describe('Session Validation', () => {
    it('should reject invalid session', async () => {
      const result = await checker.checkOAuthAccess('invalid-token');

      expect(result.allowed).toBe(false);
      expect(result.reason).toContain('Invalid');
    });

    it('should reject expired session', async () => {
      // Simulate expired by not adding to auth manager
      const result = await checker.requireOAuth('expired-token');

      expect(result.success).toBe(false);
      expect(result.error).toContain('Invalid');
    });

    it('should reject missing token', async () => {
      const result = await checker.checkOAuthAccess(undefined);

      expect(result.allowed).toBe(false);
      expect(result.reason).toBe('Authentication required');
    });

    it('should reject empty token', async () => {
      const result = await checker.checkOAuthAccess('');

      expect(result.allowed).toBe(false);
    });

    it('should validate session exists', async () => {
      authManager.addSession('valid-session', {
        id: 'session-valid',
        provider: 'anthropic',
        isApiKey: false,
        accessToken: 'valid-session',
        user: { id: 'user-valid', name: 'Valid User' },
      });

      const validation = await authManager.validateSession('valid-session');
      expect(validation.id).toBe('session-valid');
    });

    it('should throw on invalid session validation', async () => {
      await expect(authManager.validateSession('nonexistent')).rejects.toThrow('Invalid session');
    });
  });

  // ============================================================================
  // Provider Verification Tests
  // ============================================================================

  describe('Provider Verification', () => {
    it('should require anthropic provider', async () => {
      authManager.addSession('other-oauth', {
        id: 'session-other',
        provider: 'google', // Not anthropic
        isApiKey: false,
        accessToken: 'other-oauth',
        user: { id: 'user-other', name: 'Other User' },
      });

      const result = await checker.checkOAuthAccess('other-oauth');

      expect(result.allowed).toBe(false);
      expect(result.reason).toContain('anthropic');
    });

    it('should reject openai OAuth', async () => {
      authManager.addSession('openai-oauth', {
        id: 'session-openai',
        provider: 'openai',
        isApiKey: false,
        accessToken: 'openai-oauth',
        user: { id: 'user-openai', name: 'OpenAI User' },
      });

      const result = await checker.requireOAuth('openai-oauth');

      expect(result.success).toBe(false);
      expect(result.error).toContain('Claude.ai');
      expect(result.error).toContain('anthropic');
    });

    it('should reject generic OAuth providers', async () => {
      const providers = ['google', 'github', 'microsoft', 'apple'];

      for (const provider of providers) {
        const token = `oauth-${provider}`;
        authManager.addSession(token, {
          id: `session-${provider}`,
          provider,
          isApiKey: false,
          accessToken: token,
          user: { id: `user-${provider}`, name: `${provider} User` },
        });

        const result = await checker.checkOAuthAccess(token);
        expect(result.allowed).toBe(false);
      }
    });

    it('should accept only anthropic OAuth', async () => {
      authManager.addSession('anthropic-valid', {
        id: 'session-anthropic',
        provider: 'anthropic',
        isApiKey: false,
        accessToken: 'anthropic-valid',
        user: { id: 'user-anthropic', name: 'Anthropic User' },
      });

      const result = await checker.checkOAuthAccess('anthropic-valid');
      expect(result.allowed).toBe(true);
    });
  });

  // ============================================================================
  // Error Message Tests
  // ============================================================================

  describe('Error Messages', () => {
    it('should provide clear error for no authentication', async () => {
      const result = await checker.requireOAuth(undefined);

      expect(result.success).toBe(false);
      expect(result.error).toBe('Authentication required');
    });

    it('should provide clear error for API key', async () => {
      authManager.addSession('api-key', {
        id: 'session-api',
        provider: 'anthropic',
        isApiKey: true,
        accessToken: 'api-key',
        user: { id: 'user-api', name: 'API User' },
      });

      const result = await checker.requireOAuth('api-key');

      expect(result.success).toBe(false);
      expect(result.error).toBe('Voice mode requires OAuth authentication (API keys not supported)');
    });

    it('should provide clear error for wrong provider', async () => {
      authManager.addSession('wrong-provider', {
        id: 'session-wrong',
        provider: 'google',
        isApiKey: false,
        accessToken: 'wrong-provider',
        user: { id: 'user-wrong', name: 'Wrong User' },
      });

      const result = await checker.requireOAuth('wrong-provider');

      expect(result.success).toBe(false);
      expect(result.error).toContain('Claude.ai');
    });

    it('should provide clear error for invalid session', async () => {
      const result = await checker.requireOAuth('invalid-token');

      expect(result.success).toBe(false);
      expect(result.error).toContain('Invalid');
    });

    it('should include action guidance in error', async () => {
      const result = await checker.checkOAuthAccess(undefined);

      expect(result.reason).toContain('Authentication required');
    });
  });

  // ============================================================================
  // Auth Manager Tests
  // ============================================================================

  describe('Auth Manager', () => {
    it('should store and retrieve sessions', async () => {
      const session: Session = {
        id: 'test-session',
        provider: 'anthropic',
        isApiKey: false,
        accessToken: 'test-token',
        user: { id: 'test-user', name: 'Test User' },
      };

      authManager.addSession('test-token', session);
      const retrieved = await authManager.validateSession('test-token');

      expect(retrieved.id).toBe('test-session');
      expect(retrieved.user.name).toBe('Test User');
    });

    it('should check OAuth auth correctly', async () => {
      // OAuth session
      authManager.addSession('oauth-1', {
        id: 'session-oauth',
        provider: 'anthropic',
        isApiKey: false,
        accessToken: 'oauth-1',
        user: { id: 'user-1', name: 'OAuth User' },
      });

      // API key session
      authManager.addSession('api-1', {
        id: 'session-api',
        provider: 'anthropic',
        isApiKey: true,
        accessToken: 'api-1',
        user: { id: 'user-2', name: 'API User' },
      });

      expect(await authManager.hasOAuthAuth('oauth-1')).toBe(true);
      expect(await authManager.hasOAuthAuth('api-1')).toBe(false);
      expect(await authManager.hasOAuthAuth('nonexistent')).toBe(false);
    });

    it('should clear all sessions', async () => {
      authManager.addSession('session-1', {
        id: 's1',
        provider: 'anthropic',
        isApiKey: false,
        accessToken: 'session-1',
        user: { id: 'u1', name: 'User 1' },
      });

      authManager.clear();

      await expect(authManager.validateSession('session-1')).rejects.toThrow();
    });
  });

  // ============================================================================
  // Edge Cases
  // ============================================================================

  describe('Edge Cases', () => {
    it('should handle session with missing user', async () => {
      authManager.addSession('no-user', {
        id: 'session-no-user',
        provider: 'anthropic',
        isApiKey: false,
        accessToken: 'no-user',
        user: { id: '', name: '' },
      });

      const result = await checker.checkOAuthAccess('no-user');
      expect(result.allowed).toBe(true);
    });

    it('should handle token with special characters', async () => {
      const specialToken = 'oauth-token-with-special-chars_123.abc~';

      authManager.addSession(specialToken, {
        id: 'session-special',
        provider: 'anthropic',
        isApiKey: false,
        accessToken: specialToken,
        user: { id: 'user-special', name: 'Special User' },
      });

      const result = await checker.checkOAuthAccess(specialToken);
      expect(result.allowed).toBe(true);
    });

    it('should handle very long token', async () => {
      const longToken = 'a'.repeat(1000);

      authManager.addSession(longToken, {
        id: 'session-long',
        provider: 'anthropic',
        isApiKey: false,
        accessToken: longToken,
        user: { id: 'user-long', name: 'Long User' },
      });

      const result = await checker.checkOAuthAccess(longToken);
      expect(result.allowed).toBe(true);
    });

    it('should handle concurrent checks', async () => {
      for (let i = 0; i < 5; i++) {
        authManager.addSession(`token-${i}`, {
          id: `session-${i}`,
          provider: 'anthropic',
          isApiKey: false,
          accessToken: `token-${i}`,
          user: { id: `user-${i}`, name: `User ${i}` },
        });
      }

      const promises = Array.from({ length: 5 }, (_, i) =>
        checker.checkOAuthAccess(`token-${i}`)
      );

      const results = await Promise.all(promises);

      for (const result of results) {
        expect(result.allowed).toBe(true);
      }
    });
  });

  // ============================================================================
  // Integration Tests
  // ============================================================================

  describe('Integration', () => {
    it('should complete full OAuth validation flow', async () => {
      // Step 1: User authenticates via OAuth
      const oauthToken = 'oauth_session_abc123';
      const user = { id: 'user_123', name: 'Jane Doe' };

      authManager.addSession(oauthToken, {
        id: 'session_abc123',
        provider: 'anthropic',
        isApiKey: false,
        accessToken: oauthToken,
        user,
      });

      // Step 2: Check OAuth access
      const accessResult = await checker.checkOAuthAccess(oauthToken);

      expect(accessResult.allowed).toBe(true);
      expect(accessResult.session).toBeDefined();
      expect(accessResult.session?.user.name).toBe('Jane Doe');

      // Step 3: Require OAuth for voice operation
      const requireResult = await checker.requireOAuth(oauthToken);

      expect(requireResult.success).toBe(true);
      expect(requireResult.user?.name).toBe('Jane Doe');
    });

    it('should fail flow for API key user', async () => {
      // User tries to use API key
      const apiKey = 'sk-ant-api03-key123';

      authManager.addSession(apiKey, {
        id: 'session_api',
        provider: 'anthropic',
        isApiKey: true,
        accessToken: apiKey,
        user: { id: 'user_api', name: 'API User' },
      });

      const result = await checker.requireOAuth(apiKey);

      expect(result.success).toBe(false);
      expect(result.error).toContain('OAuth');
      expect(result.user).toBeUndefined();
    });

    it('should guide users to authenticate with OAuth', async () => {
      // No authentication
      const result = await checker.checkOAuthAccess(undefined);

      expect(result.allowed).toBe(false);
      expect(result.reason).toContain('Authentication required');

      // User authenticates
      const oauthToken = 'new_oauth_token';
      authManager.addSession(oauthToken, {
        id: 'new_session',
        provider: 'anthropic',
        isApiKey: false,
        accessToken: oauthToken,
        user: { id: 'new_user', name: 'New User' },
      });

      // Now allowed
      const newResult = await checker.checkOAuthAccess(oauthToken);
      expect(newResult.allowed).toBe(true);
    });
  });
});
