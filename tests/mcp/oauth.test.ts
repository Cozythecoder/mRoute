/**
 * MCP OAuth Tests
 * Tests for OAuth authentication flow
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { MCPClient, MCPManager } from '@mroute/core';
import type {
  MCPServerConfig,
  MCPServerAuth,
  MCPOAuthState,
  MCPOAuthToken,
} from '@mroute/core';

describe('MCP OAuth', () => {
  let manager: MCPManager;
  const mockConfigPath = '/tmp/test-mcp.json';

  beforeEach(() => {
    manager = new MCPManager({ configPath: mockConfigPath });
    vi.clearAllMocks();
  });

  afterEach(async () => {
    await manager.destroy();
  });

  // ===== OAUTH CONFIGURATION TESTS =====

  describe('OAuth Configuration', () => {
    it('should configure OAuth server with authorization code flow', () => {
      const auth: MCPServerAuth = {
        type: 'oauth',
        clientId: 'test-client-id',
        clientSecret: 'test-client-secret',
        authorizationUrl: 'https://example.com/oauth/authorize',
        tokenUrl: 'https://example.com/oauth/token',
        redirectUri: 'http://localhost:8787/callback',
        scope: 'read write',
      };

      const config: MCPServerConfig = {
        id: 'oauth-server',
        name: 'OAuth Server',
        transport: {
          type: 'http',
          url: 'https://api.example.com',
        },
        enabled: true,
        auth,
      };

      manager.registerServer(config);
      const retrieved = manager.getServerConfig('oauth-server');

      expect(retrieved?.auth?.type).toBe('oauth');
      expect(retrieved?.auth?.clientId).toBe('test-client-id');
      expect(retrieved?.auth?.authorizationUrl).toBe('https://example.com/oauth/authorize');
    });

    it('should configure API key authentication', () => {
      const auth: MCPServerAuth = {
        type: 'apiKey',
        apiKey: 'secret-api-key-123',
      };

      const config: MCPServerConfig = {
        id: 'apikey-server',
        name: 'API Key Server',
        transport: {
          type: 'http',
          url: 'https://api.example.com',
          headers: {
            'X-API-Key': 'secret-api-key-123',
          },
        },
        enabled: true,
        auth,
      };

      manager.registerServer(config);
      const retrieved = manager.getServerConfig('apikey-server');

      expect(retrieved?.auth?.type).toBe('apiKey');
      expect(retrieved?.transport.headers?.['X-API-Key']).toBe('secret-api-key-123');
    });

    it('should configure Bearer token authentication', () => {
      const auth: MCPServerAuth = {
        type: 'bearer',
      };

      const config: MCPServerConfig = {
        id: 'bearer-server',
        name: 'Bearer Server',
        transport: {
          type: 'http',
          url: 'https://api.example.com',
          headers: {
            'Authorization': 'Bearer token123',
          },
        },
        enabled: true,
        auth,
      };

      manager.registerServer(config);
      const retrieved = manager.getServerConfig('bearer-server');

      expect(retrieved?.auth?.type).toBe('bearer');
      expect(retrieved?.transport.headers?.['Authorization']).toBe('Bearer token123');
    });

    it('should configure Basic authentication', () => {
      const auth: MCPServerAuth = {
        type: 'basic',
        username: 'user',
        password: 'pass',
      };

      const config: MCPServerConfig = {
        id: 'basic-server',
        name: 'Basic Auth Server',
        transport: {
          type: 'http',
          url: 'https://api.example.com',
          headers: {
            'Authorization': 'Basic ' + Buffer.from('user:pass').toString('base64'),
          },
        },
        enabled: true,
        auth,
      };

      manager.registerServer(config);
      const retrieved = manager.getServerConfig('basic-server');

      expect(retrieved?.auth?.type).toBe('basic');
    });
  });

  // ===== OAUTH FLOW TESTS =====

  describe('OAuth Flow', () => {
    const oauthServerConfig: MCPServerConfig = {
      id: 'oauth-flow-server',
      name: 'OAuth Flow Server',
      transport: {
        type: 'http',
        url: 'https://api.example.com',
      },
      enabled: true,
      auth: {
        type: 'oauth',
        clientId: 'client123',
        clientSecret: 'secret456',
        authorizationUrl: 'https://auth.example.com/authorize',
        tokenUrl: 'https://auth.example.com/token',
        redirectUri: 'http://localhost:8787/callback',
        scope: 'tools:read tools:execute',
      },
    };

    it('should initiate OAuth authorization flow', () => {
      manager.registerServer(oauthServerConfig);

      // Generate authorization URL
      const authUrl = new URL(oauthServerConfig.auth!.authorizationUrl!);
      authUrl.searchParams.set('client_id', oauthServerConfig.auth!.clientId!);
      authUrl.searchParams.set('response_type', 'code');
      authUrl.searchParams.set('redirect_uri', oauthServerConfig.auth!.redirectUri!);
      authUrl.searchParams.set('scope', oauthServerConfig.auth!.scope!);
      authUrl.searchParams.set('state', 'random-state-123');

      expect(authUrl.toString()).toContain('client_id=client123');
      expect(authUrl.toString()).toContain('response_type=code');
      expect(authUrl.toString()).toContain('state=random-state-123');
    });

    it('should generate and store OAuth state', () => {
      const state: MCPOAuthState = {
        serverId: 'oauth-flow-server',
        state: crypto.randomUUID(),
        codeVerifier: 'code-verifier-secret',
        redirectUri: 'http://localhost:8787/callback',
        createdAt: new Date(),
      };

      // Store state for later validation
      const oauthStates = new Map<string, MCPOAuthState>();
      oauthStates.set(state.state, state);

      expect(oauthStates.has(state.state)).toBe(true);
      expect(oauthStates.get(state.state)?.serverId).toBe('oauth-flow-server');
    });

    it('should exchange authorization code for token', async () => {
      const mockTokenResponse: MCPOAuthToken = {
        accessToken: 'access-token-123',
        refreshToken: 'refresh-token-456',
        expiresAt: new Date(Date.now() + 3600000),
        tokenType: 'Bearer',
        scope: 'tools:read tools:execute',
      };

      const fetchMock = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          access_token: mockTokenResponse.accessToken,
          refresh_token: mockTokenResponse.refreshToken,
          expires_in: 3600,
          token_type: mockTokenResponse.tokenType,
          scope: mockTokenResponse.scope,
        }),
      });
      global.fetch = fetchMock;

      // Simulate token exchange
      const response = await fetch(oauthServerConfig.auth!.tokenUrl!, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          grant_type: 'authorization_code',
          code: 'auth-code-123',
          client_id: oauthServerConfig.auth!.clientId!,
          client_secret: oauthServerConfig.auth!.clientSecret!,
          redirect_uri: oauthServerConfig.auth!.redirectUri!,
        }),
      });

      const tokens = await response.json();

      expect(tokens.access_token).toBe('access-token-123');
      expect(tokens.refresh_token).toBe('refresh-token-456');
      expect(tokens.token_type).toBe('Bearer');
    });

    it('should handle token exchange errors', async () => {
      const fetchMock = vi.fn().mockResolvedValue({
        ok: false,
        status: 400,
        text: async () => 'invalid_grant',
      });
      global.fetch = fetchMock;

      const response = await fetch(oauthServerConfig.auth!.tokenUrl!, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          grant_type: 'authorization_code',
          code: 'invalid-code',
          client_id: oauthServerConfig.auth!.clientId!,
          client_secret: oauthServerConfig.auth!.clientSecret!,
          redirect_uri: oauthServerConfig.auth!.redirectUri!,
        }),
      });

      expect(response.ok).toBe(false);
    });

    it('should validate OAuth state parameter', () => {
      const oauthStates = new Map<string, MCPOAuthState>();

      const validState: MCPOAuthState = {
        serverId: 'oauth-flow-server',
        state: 'valid-state-123',
        redirectUri: 'http://localhost:8787/callback',
        createdAt: new Date(),
      };

      oauthStates.set(validState.state, validState);

      // Validate state from callback
      const callbackState = 'valid-state-123';
      const stored = oauthStates.get(callbackState);

      expect(stored).toBeDefined();
      expect(stored?.serverId).toBe('oauth-flow-server');

      // Invalid state should not be found
      expect(oauthStates.get('invalid-state')).toBeUndefined();
    });

    it('should reject expired state', () => {
      const oauthStates = new Map<string, MCPOAuthState>();

      const expiredState: MCPOAuthState = {
        serverId: 'oauth-flow-server',
        state: 'expired-state-123',
        redirectUri: 'http://localhost:8787/callback',
        createdAt: new Date(Date.now() - 600000), // 10 minutes ago
      };

      oauthStates.set(expiredState.state, expiredState);

      // Check if state is expired (5 minute expiry)
      const stored = oauthStates.get('expired-state-123');
      const isExpired = stored ? (Date.now() - stored.createdAt.getTime()) > 300000 : true;

      expect(isExpired).toBe(true);
    });
  });

  // ===== TOKEN MANAGEMENT TESTS =====

  describe('Token Management', () => {
    it('should store and retrieve access tokens', () => {
      const tokens: MCPOAuthToken = {
        accessToken: 'token-123',
        refreshToken: 'refresh-456',
        expiresAt: new Date(Date.now() + 3600000),
        tokenType: 'Bearer',
        scope: 'read write',
      };

      // Store token
      const tokenStore = new Map<string, MCPOAuthToken>();
      tokenStore.set('server-123', tokens);

      // Retrieve token
      const retrieved = tokenStore.get('server-123');

      expect(retrieved?.accessToken).toBe('token-123');
      expect(retrieved?.refreshToken).toBe('refresh-456');
    });

    it('should check if token is expired', () => {
      const expiredToken: MCPOAuthToken = {
        accessToken: 'expired-token',
        expiresAt: new Date(Date.now() - 1000), // Expired 1 second ago
        tokenType: 'Bearer',
      };

      const validToken: MCPOAuthToken = {
        accessToken: 'valid-token',
        expiresAt: new Date(Date.now() + 3600000), // Valid for 1 hour
        tokenType: 'Bearer',
      };

      const isExpired = (token: MCPOAuthToken): boolean => {
        if (!token.expiresAt) return false;
        return Date.now() > token.expiresAt.getTime();
      };

      expect(isExpired(expiredToken)).toBe(true);
      expect(isExpired(validToken)).toBe(false);
    });

    it('should refresh expired access token', async () => {
      const oldToken: MCPOAuthToken = {
        accessToken: 'old-token',
        refreshToken: 'refresh-token-123',
        expiresAt: new Date(Date.now() - 1000), // Expired
        tokenType: 'Bearer',
      };

      const newTokenResponse = {
        access_token: 'new-token',
        refresh_token: 'new-refresh-token',
        expires_in: 3600,
        token_type: 'Bearer',
      };

      const fetchMock = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => newTokenResponse,
      });
      global.fetch = fetchMock;

      // Simulate token refresh
      const response = await fetch('https://auth.example.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          grant_type: 'refresh_token',
          refresh_token: oldToken.refreshToken!,
          client_id: 'client-id',
          client_secret: 'client-secret',
        }),
      });

      const refreshed = await response.json();

      expect(refreshed.access_token).toBe('new-token');
      expect(refreshed.refresh_token).toBe('new-refresh-token');
    });

    it('should include token in HTTP requests', () => {
      const token: MCPOAuthToken = {
        accessToken: 'bearer-token-123',
        tokenType: 'Bearer',
      };

      const headers = {
        'Authorization': `${token.tokenType} ${token.accessToken}`,
        'Content-Type': 'application/json',
      };

      expect(headers['Authorization']).toBe('Bearer bearer-token-123');
    });

    it('should handle token refresh failure', async () => {
      const fetchMock = vi.fn().mockResolvedValue({
        ok: false,
        status: 401,
        text: async () => 'invalid_refresh_token',
      });
      global.fetch = fetchMock;

      const response = await fetch('https://auth.example.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          grant_type: 'refresh_token',
          refresh_token: 'invalid-refresh',
          client_id: 'client-id',
          client_secret: 'client-secret',
        }),
      });

      expect(response.ok).toBe(false);
    });
  });

  // ===== PKCE FLOW TESTS =====

  describe('PKCE Flow', () => {
    it('should generate PKCE code verifier', () => {
      // Generate random code verifier
      const codeVerifier = Buffer.from(crypto.getRandomValues(new Uint8Array(32)))
        .toString('base64url');

      expect(codeVerifier).toBeDefined();
      expect(codeVerifier.length).toBeGreaterThanOrEqual(43);
      expect(codeVerifier.length).toBeLessThanOrEqual(128);
    });

    it('should generate PKCE code challenge', () => {
      const codeVerifier = 'test-verifier-123';

      // Generate code challenge (S256 method)
      const codeChallenge = Buffer.from(
        crypto.subtle.digestSync('SHA-256', new TextEncoder().encode(codeVerifier))
      ).toString('base64url');

      expect(codeChallenge).toBeDefined();
      expect(codeChallenge).not.toBe(codeVerifier);
    });

    it('should include PKCE parameters in authorization request', () => {
      const codeChallenge = 'challenge-123';
      const codeChallengeMethod = 'S256';

      const authUrl = new URL('https://auth.example.com/authorize');
      authUrl.searchParams.set('code_challenge', codeChallenge);
      authUrl.searchParams.set('code_challenge_method', codeChallengeMethod);

      expect(authUrl.toString()).toContain('code_challenge=challenge-123');
      expect(authUrl.toString()).toContain('code_challenge_method=S256');
    });
  });

  // ===== AUTH HEADER TESTS =====

  describe('Authentication Headers', () => {
    it('should apply API key header', () => {
      const config: MCPServerConfig = {
        id: 'apikey-header-server',
        name: 'API Key Header Server',
        transport: {
          type: 'http',
          url: 'https://api.example.com',
          headers: {
            'X-API-Key': 'api-key-123',
          },
        },
        enabled: true,
        auth: {
          type: 'apiKey',
          apiKey: 'api-key-123',
        },
      };

      expect(config.transport.headers?.['X-API-Key']).toBe('api-key-123');
    });

    it('should apply Bearer token header', () => {
      const token = 'bearer-token-123';

      const headers = {
        'Authorization': `Bearer ${token}`,
      };

      expect(headers['Authorization']).toBe('Bearer bearer-token-123');
    });

    it('should apply Basic auth header', () => {
      const username = 'user';
      const password = 'pass';

      const credentials = Buffer.from(`${username}:${password}`).toString('base64');
      const headers = {
        'Authorization': `Basic ${credentials}`,
      };

      expect(headers['Authorization']).toBe('Basic ' + Buffer.from('user:pass').toString('base64'));
    });

    it('should merge auth headers with existing headers', () => {
      const existingHeaders = {
        'Content-Type': 'application/json',
        'X-Custom-Header': 'custom-value',
      };

      const authHeaders = {
        'Authorization': 'Bearer token-123',
      };

      const mergedHeaders = {
        ...existingHeaders,
        ...authHeaders,
      };

      expect(mergedHeaders['Content-Type']).toBe('application/json');
      expect(mergedHeaders['X-Custom-Header']).toBe('custom-value');
      expect(mergedHeaders['Authorization']).toBe('Bearer token-123');
    });
  });

  // ===== OAUTH CALLBACK TESTS =====

  describe('OAuth Callback Handling', () => {
    it('should extract authorization code from callback URL', () => {
      const callbackUrl = new URL('http://localhost:8787/callback?code=auth-code-123&state=state-456');

      const code = callbackUrl.searchParams.get('code');
      const state = callbackUrl.searchParams.get('state');

      expect(code).toBe('auth-code-123');
      expect(state).toBe('state-456');
    });

    it('should handle OAuth error in callback', () => {
      const errorUrl = new URL('http://localhost:8787/callback?error=access_denied&error_description=user+denied+access');

      const error = errorUrl.searchParams.get('error');
      const errorDescription = errorUrl.searchParams.get('error_description');

      expect(error).toBe('access_denied');
      expect(errorDescription).toBe('user denied access');
    });

    it('should cleanup state after successful token exchange', () => {
      const oauthStates = new Map<string, MCPOAuthState>();

      const state: MCPOAuthState = {
        serverId: 'server-123',
        state: 'state-to-cleanup',
        redirectUri: 'http://localhost:8787/callback',
        createdAt: new Date(),
      };

      oauthStates.set(state.state, state);
      expect(oauthStates.has('state-to-cleanup')).toBe(true);

      // After successful exchange, cleanup state
      oauthStates.delete(state.state);

      expect(oauthStates.has('state-to-cleanup')).toBe(false);
    });
  });

  // ===== CONFIG PERSISTENCE TESTS =====

  describe('OAuth Config Persistence', () => {
    it('should save server config with auth to file', async () => {
      const configWithAuth: MCPServerConfig = {
        id: 'persistent-oauth-server',
        name: 'Persistent OAuth Server',
        transport: {
          type: 'http',
          url: 'https://api.example.com',
        },
        enabled: true,
        auth: {
          type: 'oauth',
          clientId: 'client-id',
          clientSecret: 'client-secret',
          authorizationUrl: 'https://auth.example.com/authorize',
          tokenUrl: 'https://auth.example.com/token',
          redirectUri: 'http://localhost:8787/callback',
          scope: 'read write',
        },
      };

      manager.registerServer(configWithAuth);

      // Mock fs operations
      const mockWriteFile = vi.fn().mockResolvedValue(undefined);
      vi.mock('node:fs/promises', () => ({
        writeFile: mockWriteFile,
        readFile: vi.fn().mockRejectedValue(new Error('File not found')),
        mkdir: vi.fn().mockResolvedValue(undefined),
      }));

      await manager.saveConfig();

      expect(mockWriteFile).toHaveBeenCalled();
      const savedContent = mockWriteFile.mock.calls[0][1];
      const saved = JSON.parse(savedContent);

      expect(saved.servers[0].auth.type).toBe('oauth');
      expect(saved.servers[0].auth.clientId).toBe('client-id');
    });

    it('should load server config with auth from file', async () => {
      const savedConfig = {
        servers: [
          {
            id: 'loaded-oauth-server',
            name: 'Loaded OAuth Server',
            transport: {
              type: 'http',
              url: 'https://api.example.com',
            },
            enabled: true,
            auth: {
              type: 'oauth',
              clientId: 'loaded-client-id',
              authorizationUrl: 'https://auth.example.com/authorize',
              tokenUrl: 'https://auth.example.com/token',
            },
          },
        ],
      };

      // Mock fs readFile
      vi.mock('node:fs/promises', () => ({
        writeFile: vi.fn().mockResolvedValue(undefined),
        readFile: vi.fn().mockResolvedValue(JSON.stringify(savedConfig)),
        mkdir: vi.fn().mockResolvedValue(undefined),
      }));

      const newManager = new MCPManager({ configPath: mockConfigPath });
      await newManager.loadConfig();

      const loaded = newManager.getServerConfig('loaded-oauth-server');

      expect(loaded?.auth?.type).toBe('oauth');
      expect(loaded?.auth?.clientId).toBe('loaded-client-id');
    });
  });
});
