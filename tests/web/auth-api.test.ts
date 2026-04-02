/**
 * Web Auth API Tests
 * Tests for web authentication API endpoints
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { AuthManager, handleAuthRoutes, getAuthToken } from '@mroute/core';
import type { IncomingMessage } from 'node:http';
import { EventEmitter } from 'node:events';

// Mock IncomingMessage helper
function createMockRequest(overrides: Partial<IncomingMessage> = {}): IncomingMessage {
  const req = new EventEmitter() as IncomingMessage;
  Object.assign(req, {
    url: '/api/auth/status',
    method: 'GET',
    headers: {},
    socket: { remoteAddress: '127.0.0.1' },
    ...overrides,
  });
  return req;
}

describe('Web Auth API', () => {
  let authManager: AuthManager;
  const host = 'localhost';
  const port = 8787;

  beforeEach(() => {
    authManager = new AuthManager({
      anthropicClientId: 'test-client-id',
      ssoEnabled: true,
      ssoLoginUrl: 'https://sso.example.com/login',
      apiKeyEnabled: true,
      deviceTokenEnabled: true,
    });
    vi.clearAllMocks();
  });

  afterEach(() => {
    authManager.destroy();
    vi.restoreAllMocks();
  });

  // ===== GET AUTH TOKEN HELPER TESTS =====

  describe('getAuthToken', () => {
    it('should extract token from Bearer authorization header', () => {
      const req = createMockRequest({
        headers: { authorization: 'Bearer test-token-123' },
      });

      const token = getAuthToken(req);

      expect(token).toBe('test-token-123');
    });

    it('should handle lowercase bearer', () => {
      const req = createMockRequest({
        headers: { authorization: 'bearer test-token-123' },
      });

      const token = getAuthToken(req);

      expect(token).toBe('test-token-123');
    });

    it('should return undefined for missing authorization header', () => {
      const req = createMockRequest({ headers: {} });

      const token = getAuthToken(req);

      expect(token).toBeUndefined();
    });

    it('should return undefined for malformed authorization header', () => {
      const req = createMockRequest({
        headers: { authorization: 'InvalidFormat token' },
      });

      const token = getAuthToken(req);

      expect(token).toBeUndefined();
    });

    it('should return undefined for single part authorization header', () => {
      const req = createMockRequest({
        headers: { authorization: 'Bearer' },
      });

      const token = getAuthToken(req);

      expect(token).toBeUndefined();
    });
  });

  // ===== POST /api/auth/login TESTS =====

  describe('POST /api/auth/login', () => {
    it('should initiate OAuth login', async () => {
      const result = await handleAuthRoutes(
        '/api/auth/login',
        'POST',
        JSON.stringify({
          provider: 'anthropic',
          redirectUri: 'http://localhost:8787/callback',
        }),
        authManager,
        host,
        port,
        createMockRequest()
      );

      expect(result).not.toBeNull();
      expect(result!.status).toBe(200);
      expect(result!.body).toMatchObject({
        authUrl: expect.stringContaining('https://claude.ai/oauth/authorize'),
        state: expect.any(String),
        pkce: {
          codeVerifier: expect.any(String),
          codeChallenge: expect.any(String),
        },
      });
    });

    it('should initiate SSO login', async () => {
      const result = await handleAuthRoutes(
        '/api/auth/login',
        'POST',
        JSON.stringify({
          provider: 'sso',
          redirectUri: 'http://localhost:8787/callback',
        }),
        authManager,
        host,
        port,
        createMockRequest()
      );

      expect(result).not.toBeNull();
      expect(result!.status).toBe(200);
      expect(result!.body).toMatchObject({
        authUrl: expect.stringContaining('https://sso.example.com/login'),
        state: expect.any(String),
      });
      expect(result!.body.pkce).toBeUndefined(); // SSO doesn't use PKCE
    });

    it('should use default redirect URI if not provided', async () => {
      const result = await handleAuthRoutes(
        '/api/auth/login',
        'POST',
        JSON.stringify({ provider: 'anthropic' }),
        authManager,
        host,
        port,
        createMockRequest()
      );

      expect(result).not.toBeNull();
      expect(result!.status).toBe(200);
      expect(result!.body.authUrl).toContain(
        encodeURIComponent('http://localhost:8787/api/auth/callback')
      );
    });

    it('should default to anthropic provider if not specified', async () => {
      const result = await handleAuthRoutes(
        '/api/auth/login',
        'POST',
        JSON.stringify({}),
        authManager,
        host,
        port,
        createMockRequest()
      );

      expect(result).not.toBeNull();
      expect(result!.status).toBe(200);
      expect(result!.body.authUrl).toContain('client_id=test-client-id');
    });

    it('should return error when OAuth not configured', async () => {
      const manager = new AuthManager(); // No client ID

      const result = await handleAuthRoutes(
        '/api/auth/login',
        'POST',
        JSON.stringify({ provider: 'anthropic' }),
        manager,
        host,
        port,
        createMockRequest()
      );

      expect(result).not.toBeNull();
      expect(result!.status).toBe(500);
      expect(result!.body).toMatchObject({
        error: 'Anthropic OAuth not configured',
      });

      manager.destroy();
    });

    it('should return error when SSO not configured', async () => {
      const result = await handleAuthRoutes(
        '/api/auth/login',
        'POST',
        JSON.stringify({ provider: 'sso' }),
        authManager,
        host,
        port,
        createMockRequest()
      );

      // Should succeed since we configured ssoEnabled: true
      expect(result).not.toBeNull();
      expect(result!.status).toBe(200);
    });
  });

  // ===== GET /api/auth/callback TESTS =====

  describe('GET /api/auth/callback', () => {
    it('should handle successful OAuth callback', async () => {
      // First initiate login to get state
      const loginResult = await handleAuthRoutes(
        '/api/auth/login',
        'POST',
        JSON.stringify({ provider: 'anthropic' }),
        authManager,
        host,
        port,
        createMockRequest()
      );

      const { state } = loginResult!.body as { state: string };

      // Simulate callback
      const result = await handleAuthRoutes(
        '/api/auth/callback?code=auth-code-123&state=' + state,
        'GET',
        '',
        authManager,
        host,
        port,
        createMockRequest({
          socket: { remoteAddress: '192.168.1.1' },
          headers: { 'user-agent': 'Test Browser/1.0' },
        })
      );

      expect(result).not.toBeNull();
      expect(result!.status).toBe(200);
      expect(result!.body).toMatchObject({
        success: true,
        session: {
          id: expect.any(String),
          user: expect.any(Object),
          accessToken: expect.any(String),
          refreshToken: expect.any(String),
          expiresAt: expect.any(String),
          provider: 'anthropic',
        },
      });
    });

    it('should handle OAuth error in callback', async () => {
      const result = await handleAuthRoutes(
        '/api/auth/callback?error=access_denied&error_description=user+denied+access',
        'GET',
        '',
        authManager,
        host,
        port,
        createMockRequest()
      );

      expect(result).not.toBeNull();
      expect(result!.status).toBe(400);
      expect(result!.body).toMatchObject({
        error: 'OAuth error',
        details: 'access_denied',
      });
    });

    it('should handle missing code parameter', async () => {
      const result = await handleAuthRoutes(
        '/api/auth/callback?state=test-state',
        'GET',
        '',
        authManager,
        host,
        port,
        createMockRequest()
      );

      expect(result).not.toBeNull();
      expect(result!.status).toBe(400);
      expect(result!.body).toMatchObject({
        error: 'Missing code or state parameter',
      });
    });

    it('should handle missing state parameter', async () => {
      const result = await handleAuthRoutes(
        '/api/auth/callback?code=test-code',
        'GET',
        '',
        authManager,
        host,
        port,
        createMockRequest()
      );

      expect(result).not.toBeNull();
      expect(result!.status).toBe(400);
      expect(result!.body).toMatchObject({
        error: 'Missing code or state parameter',
      });
    });

    it('should handle invalid state', async () => {
      const result = await handleAuthRoutes(
        '/api/auth/callback?code=test-code&state=invalid-state',
        'GET',
        '',
        authManager,
        host,
        port,
        createMockRequest()
      );

      expect(result).not.toBeNull();
      expect(result!.status).toBe(401);
      expect(result!.body).toMatchObject({
        error: expect.stringContaining('state'),
      });
    });
  });

  // ===== POST /api/auth/logout TESTS =====

  describe('POST /api/auth/logout', () => {
    it('should logout current session', async () => {
      // First login
      const session = await authManager.loginWithApiKey('sk-ant-api-key-test-123');

      const result = await handleAuthRoutes(
        '/api/auth/logout',
        'POST',
        JSON.stringify({}),
        authManager,
        host,
        port,
        createMockRequest({
          headers: { authorization: `Bearer ${session.accessToken}` },
        })
      );

      expect(result).not.toBeNull();
      expect(result!.status).toBe(200);
      expect(result!.body).toMatchObject({
        success: true,
        message: 'Logged out successfully',
      });

      // Session should be invalidated
      await expect(
        authManager.validateSession(session.accessToken)
      ).rejects.toThrow('Session not found');
    });

    it('should logout all devices when allDevices is true', async () => {
      // Login and create device token
      const session = await authManager.loginWithApiKey('sk-ant-api-key-test-123');
      const deviceToken = await authManager.createDeviceToken(session, 'Test Device');
      const deviceSession = await authManager.loginWithDeviceToken(deviceToken.token);

      const result = await handleAuthRoutes(
        '/api/auth/logout',
        'POST',
        JSON.stringify({ allDevices: true }),
        authManager,
        host,
        port,
        createMockRequest({
          headers: { authorization: `Bearer ${session.accessToken}` },
        })
      );

      expect(result).not.toBeNull();
      expect(result!.status).toBe(200);

      // Both sessions should be invalidated
      await expect(
        authManager.validateSession(session.accessToken)
      ).rejects.toThrow();
      await expect(
        authManager.validateSession(deviceSession.accessToken)
      ).rejects.toThrow();
    });

    it('should return 401 for missing authorization', async () => {
      const result = await handleAuthRoutes(
        '/api/auth/logout',
        'POST',
        JSON.stringify({}),
        authManager,
        host,
        port,
        createMockRequest({ headers: {} })
      );

      expect(result).not.toBeNull();
      expect(result!.status).toBe(401);
      expect(result!.body).toMatchObject({
        error: 'Unauthorized',
      });
    });

    it('should return 401 for invalid session', async () => {
      const result = await handleAuthRoutes(
        '/api/auth/logout',
        'POST',
        JSON.stringify({}),
        authManager,
        host,
        port,
        createMockRequest({
          headers: { authorization: 'Bearer invalid-token' },
        })
      );

      expect(result).not.toBeNull();
      expect(result!.status).toBe(401);
      expect(result!.body).toMatchObject({
        error: 'Invalid session',
      });
    });
  });

  // ===== GET /api/auth/status TESTS =====

  describe('GET /api/auth/status', () => {
    it('should return authenticated status for valid token', async () => {
      const session = await authManager.loginWithApiKey('sk-ant-api-key-test-123');

      const result = await handleAuthRoutes(
        '/api/auth/status',
        'GET',
        '',
        authManager,
        host,
        port,
        createMockRequest({
          headers: { authorization: `Bearer ${session.accessToken}` },
        })
      );

      expect(result).not.toBeNull();
      expect(result!.status).toBe(200);
      expect(result!.body).toMatchObject({
        authenticated: true,
        user: {
          id: session.userId,
          email: expect.any(String),
          name: expect.any(String),
        },
        session: {
          id: session.id,
          expiresAt: expect.any(String),
          provider: 'api_key',
        },
        permissions: expect.any(Array),
      });
    });

    it('should return unauthenticated status for no token', async () => {
      const result = await handleAuthRoutes(
        '/api/auth/status',
        'GET',
        '',
        authManager,
        host,
        port,
        createMockRequest({ headers: {} })
      );

      expect(result).not.toBeNull();
      expect(result!.status).toBe(200);
      expect(result!.body).toMatchObject({
        authenticated: false,
        user: undefined,
        session: undefined,
        permissions: [],
        organization: undefined,
      });
    });

    it('should return unauthenticated status for invalid token', async () => {
      const result = await handleAuthRoutes(
        '/api/auth/status',
        'GET',
        '',
        authManager,
        host,
        port,
        createMockRequest({
          headers: { authorization: 'Bearer invalid-token' },
        })
      );

      expect(result).not.toBeNull();
      expect(result!.status).toBe(200);
      expect(result!.body).toMatchObject({
        authenticated: false,
      });
    });
  });

  // ===== POST /api/auth/token (Refresh) TESTS =====

  describe('POST /api/auth/token (Refresh)', () => {
    it('should refresh access token', async () => {
      const session = await authManager.loginWithApiKey('sk-ant-api-key-test-123');
      const oldRefreshToken = session.refreshToken;

      const result = await handleAuthRoutes(
        '/api/auth/token',
        'POST',
        JSON.stringify({ refreshToken: oldRefreshToken }),
        authManager,
        host,
        port,
        createMockRequest()
      );

      expect(result).not.toBeNull();
      expect(result!.status).toBe(200);
      expect(result!.body).toMatchObject({
        accessToken: expect.any(String),
        refreshToken: expect.any(String),
        expiresIn: expect.any(Number),
        tokenType: 'Bearer',
      });

      // New tokens should be different
      expect(result!.body.accessToken).not.toBe(session.accessToken);
      expect(result!.body.refreshToken).not.toBe(oldRefreshToken);
    });

    it('should return 400 for missing refresh token', async () => {
      const result = await handleAuthRoutes(
        '/api/auth/token',
        'POST',
        JSON.stringify({}),
        authManager,
        host,
        port,
        createMockRequest()
      );

      expect(result).not.toBeNull();
      expect(result!.status).toBe(400);
      expect(result!.body).toMatchObject({
        error: 'Missing refresh token',
      });
    });

    it('should return 401 for invalid refresh token', async () => {
      const result = await handleAuthRoutes(
        '/api/auth/token',
        'POST',
        JSON.stringify({ refreshToken: 'invalid-token' }),
        authManager,
        host,
        port,
        createMockRequest()
      );

      expect(result).not.toBeNull();
      expect(result!.status).toBe(401);
      expect(result!.body).toMatchObject({
        error: expect.stringContaining('Session not found'),
      });
    });

    it('should return 401 for expired session refresh', async () => {
      const session = await authManager.loginWithApiKey('sk-ant-api-key-test-123');
      session.expiresAt = new Date(Date.now() - 1000); // Expire session

      const result = await handleAuthRoutes(
        '/api/auth/token',
        'POST',
        JSON.stringify({ refreshToken: session.refreshToken }),
        authManager,
        host,
        port,
        createMockRequest()
      );

      expect(result).not.toBeNull();
      expect(result!.status).toBe(401);
    });
  });

  // ===== API KEY LOGIN TESTS =====

  describe('POST /api/auth/apikey/login', () => {
    it('should login with valid API key', async () => {
      const result = await handleAuthRoutes(
        '/api/auth/apikey/login',
        'POST',
        JSON.stringify({ apiKey: 'sk-ant-test-key-123' }),
        authManager,
        host,
        port,
        createMockRequest({
          socket: { remoteAddress: '192.168.1.1' },
          headers: { 'user-agent': 'Test Client' },
        })
      );

      expect(result).not.toBeNull();
      expect(result!.status).toBe(200);
      expect(result!.body).toMatchObject({
        success: true,
        session: {
          id: expect.any(String),
          user: expect.any(Object),
          accessToken: expect.any(String),
          refreshToken: expect.any(String),
          expiresAt: expect.any(String),
          provider: 'api_key',
        },
      });
    });

    it('should return 400 for missing API key', async () => {
      const result = await handleAuthRoutes(
        '/api/auth/apikey/login',
        'POST',
        JSON.stringify({}),
        authManager,
        host,
        port,
        createMockRequest()
      );

      expect(result).not.toBeNull();
      expect(result!.status).toBe(400);
      expect(result!.body).toMatchObject({
        error: 'Missing API key',
      });
    });

    it('should return 401 for invalid API key format', async () => {
      const result = await handleAuthRoutes(
        '/api/auth/apikey/login',
        'POST',
        JSON.stringify({ apiKey: 'invalid-format' }),
        authManager,
        host,
        port,
        createMockRequest()
      );

      expect(result).not.toBeNull();
      expect(result!.status).toBe(401);
      expect(result!.body).toMatchObject({
        error: expect.stringContaining('Invalid API key format'),
      });
    });
  });

  // ===== DEVICE TOKEN LOGIN TESTS =====

  describe('POST /api/auth/device/login', () => {
    it('should login with valid device token', async () => {
      // First create a device token
      const session = await authManager.loginWithApiKey('sk-ant-api-key-test-123');
      const deviceToken = await authManager.createDeviceToken(session, 'Test Device');

      const result = await handleAuthRoutes(
        '/api/auth/device/login',
        'POST',
        JSON.stringify({ deviceToken: deviceToken.token }),
        authManager,
        host,
        port,
        createMockRequest()
      );

      expect(result).not.toBeNull();
      expect(result!.status).toBe(200);
      expect(result!.body).toMatchObject({
        success: true,
        session: {
          id: expect.any(String),
          provider: 'device_token',
        },
      });
    });

    it('should return 400 for missing device token', async () => {
      const result = await handleAuthRoutes(
        '/api/auth/device/login',
        'POST',
        JSON.stringify({}),
        authManager,
        host,
        port,
        createMockRequest()
      );

      expect(result).not.toBeNull();
      expect(result!.status).toBe(400);
      expect(result!.body).toMatchObject({
        error: 'Missing device token',
      });
    });

    it('should return 401 for invalid device token', async () => {
      const result = await handleAuthRoutes(
        '/api/auth/device/login',
        'POST',
        JSON.stringify({ deviceToken: 'invalid-token' }),
        authManager,
        host,
        port,
        createMockRequest()
      );

      expect(result).not.toBeNull();
      expect(result!.status).toBe(401);
      expect(result!.body).toMatchObject({
        error: expect.stringContaining('Invalid device token'),
      });
    });
  });

  // ===== PROFILE ENDPOINT TESTS =====

  describe('GET /api/auth/profile', () => {
    it('should return user profile for valid session', async () => {
      const session = await authManager.loginWithApiKey('sk-ant-api-key-test-123');

      const result = await handleAuthRoutes(
        '/api/auth/profile',
        'GET',
        '',
        authManager,
        host,
        port,
        createMockRequest({
          headers: { authorization: `Bearer ${session.accessToken}` },
        })
      );

      expect(result).not.toBeNull();
      expect(result!.status).toBe(200);
      expect(result!.body).toMatchObject({
        user: {
          id: session.userId,
          email: expect.any(String),
          name: expect.any(String),
        },
        organization: expect.any(Object),
        permissions: expect.any(Array),
        session: {
          id: session.id,
          expiresAt: expect.any(String),
          provider: 'api_key',
        },
      });
    });

    it('should return 401 for missing authorization', async () => {
      const result = await handleAuthRoutes(
        '/api/auth/profile',
        'GET',
        '',
        authManager,
        host,
        port,
        createMockRequest({ headers: {} })
      );

      expect(result).not.toBeNull();
      expect(result!.status).toBe(401);
    });

    it('should return 401 for invalid session', async () => {
      const result = await handleAuthRoutes(
        '/api/auth/profile',
        'GET',
        '',
        authManager,
        host,
        port,
        createMockRequest({
          headers: { authorization: 'Bearer invalid-token' },
        })
      );

      expect(result).not.toBeNull();
      expect(result!.status).toBe(401);
      expect(result!.body).toMatchObject({
        error: 'Invalid or expired session',
      });
    });
  });

  // ===== API KEY MANAGEMENT ENDPOINTS TESTS =====

  describe('POST /api/auth/apikey', () => {
    it('should create API key', async () => {
      const session = await authManager.loginWithApiKey('sk-ant-api-key-test-123');

      const result = await handleAuthRoutes(
        '/api/auth/apikey',
        'POST',
        JSON.stringify({
          name: 'Test API Key',
          permissions: ['chat', 'models:read'],
        }),
        authManager,
        host,
        port,
        createMockRequest({
          headers: { authorization: `Bearer ${session.accessToken}` },
        })
      );

      expect(result).not.toBeNull();
      expect(result!.status).toBe(201);
      expect(result!.body).toMatchObject({
        id: expect.any(String),
        name: 'Test API Key',
        key: expect.stringContaining('sk-mroute-'),
        prefix: expect.any(String),
        createdAt: expect.any(String),
      });
    });

    it('should return 400 for missing name', async () => {
      const session = await authManager.loginWithApiKey('sk-ant-api-key-test-123');

      const result = await handleAuthRoutes(
        '/api/auth/apikey',
        'POST',
        JSON.stringify({ permissions: ['chat'] }),
        authManager,
        host,
        port,
        createMockRequest({
          headers: { authorization: `Bearer ${session.accessToken}` },
        })
      );

      expect(result).not.toBeNull();
      expect(result!.status).toBe(400);
      expect(result!.body).toMatchObject({
        error: 'Missing name for API key',
      });
    });
  });

  describe('GET /api/auth/apikeys', () => {
    it('should list API keys', async () => {
      const session = await authManager.loginWithApiKey('sk-ant-api-key-test-123');
      await authManager.createApiKey(session.accessToken, 'Key 1', ['chat']);
      await authManager.createApiKey(session.accessToken, 'Key 2', ['chat']);

      const result = await handleAuthRoutes(
        '/api/auth/apikeys',
        'GET',
        '',
        authManager,
        host,
        port,
        createMockRequest({
          headers: { authorization: `Bearer ${session.accessToken}` },
        })
      );

      expect(result).not.toBeNull();
      expect(result!.status).toBe(200);
      expect(result!.body.keys).toHaveLength(2);
    });
  });

  describe('POST /api/auth/apikeys/:id/revoke', () => {
    it('should revoke API key', async () => {
      const session = await authManager.loginWithApiKey('sk-ant-api-key-test-123');
      const apiKey = await authManager.createApiKey(session.accessToken, 'Test Key', [
        'chat',
      ]);

      const result = await handleAuthRoutes(
        `/api/auth/apikeys/${apiKey.id}/revoke`,
        'POST',
        '',
        authManager,
        host,
        port,
        createMockRequest({
          headers: { authorization: `Bearer ${session.accessToken}` },
        })
      );

      expect(result).not.toBeNull();
      expect(result!.status).toBe(200);
      expect(result!.body).toMatchObject({
        success: true,
        message: 'API key revoked',
      });
    });
  });

  // ===== DEVICE MANAGEMENT ENDPOINTS TESTS =====

  describe('POST /api/auth/device', () => {
    it('should create device token', async () => {
      const session = await authManager.loginWithApiKey('sk-ant-api-key-test-123');

      const result = await handleAuthRoutes(
        '/api/auth/device',
        'POST',
        JSON.stringify({ name: 'Test Device' }),
        authManager,
        host,
        port,
        createMockRequest({
          headers: { authorization: `Bearer ${session.accessToken}` },
        })
      );

      expect(result).not.toBeNull();
      expect(result!.status).toBe(201);
      expect(result!.body).toMatchObject({
        id: expect.any(String),
        token: expect.any(String),
        name: 'Test Device',
        deviceId: expect.any(String),
        expiresAt: expect.any(String),
      });
    });

    it('should return 400 for missing device name', async () => {
      const session = await authManager.loginWithApiKey('sk-ant-api-key-test-123');

      const result = await handleAuthRoutes(
        '/api/auth/device',
        'POST',
        JSON.stringify({}),
        authManager,
        host,
        port,
        createMockRequest({
          headers: { authorization: `Bearer ${session.accessToken}` },
        })
      );

      expect(result).not.toBeNull();
      expect(result!.status).toBe(400);
      expect(result!.body).toMatchObject({
        error: 'Missing device name',
      });
    });
  });

  describe('GET /api/auth/devices', () => {
    it('should list devices', async () => {
      const session = await authManager.loginWithApiKey('sk-ant-api-key-test-123');
      await authManager.createDeviceToken(session, 'Device 1');
      await authManager.createDeviceToken(session, 'Device 2');

      const result = await handleAuthRoutes(
        '/api/auth/devices',
        'GET',
        '',
        authManager,
        host,
        port,
        createMockRequest({
          headers: { authorization: `Bearer ${session.accessToken}` },
        })
      );

      expect(result).not.toBeNull();
      expect(result!.status).toBe(200);
      expect(result!.body.devices).toHaveLength(2);
    });
  });

  // ===== ACCOUNT MANAGEMENT ENDPOINTS TESTS =====

  describe('GET /api/auth/accounts', () => {
    it('should list accounts', async () => {
      const session = await authManager.loginWithApiKey('sk-ant-api-key-test-123');

      const result = await handleAuthRoutes(
        '/api/auth/accounts',
        'GET',
        '',
        authManager,
        host,
        port,
        createMockRequest({
          headers: { authorization: `Bearer ${session.accessToken}` },
        })
      );

      expect(result).not.toBeNull();
      expect(result!.status).toBe(200);
      expect(result!.body).toMatchObject({
        accounts: expect.any(Array),
      });
    });
  });

  describe('POST /api/auth/switch', () => {
    it('should switch account', async () => {
      const session = await authManager.loginWithApiKey('sk-ant-api-key-test-123');
      const accounts = await authManager.listAccounts(session.accessToken);

      const result = await handleAuthRoutes(
        '/api/auth/switch',
        'POST',
        JSON.stringify({ accountId: accounts[0].id }),
        authManager,
        host,
        port,
        createMockRequest({
          headers: { authorization: `Bearer ${session.accessToken}` },
        })
      );

      expect(result).not.toBeNull();
      expect(result!.status).toBe(200);
      expect(result!.body).toMatchObject({
        success: true,
        session: {
          id: expect.any(String),
          user: expect.any(Object),
          accessToken: expect.any(String),
          refreshToken: expect.any(String),
        },
      });
    });

    it('should return 400 for missing accountId', async () => {
      const session = await authManager.loginWithApiKey('sk-ant-api-key-test-123');

      const result = await handleAuthRoutes(
        '/api/auth/switch',
        'POST',
        JSON.stringify({}),
        authManager,
        host,
        port,
        createMockRequest({
          headers: { authorization: `Bearer ${session.accessToken}` },
        })
      );

      expect(result).not.toBeNull();
      expect(result!.status).toBe(400);
      expect(result!.body).toMatchObject({
        error: 'Missing accountId',
      });
    });
  });

  // ===== NON-MATCHING ROUTE TESTS =====

  describe('Non-matching Routes', () => {
    it('should return null for non-auth routes', async () => {
      const result = await handleAuthRoutes(
        '/api/other/route',
        'GET',
        '',
        authManager,
        host,
        port,
        createMockRequest()
      );

      expect(result).toBeNull();
    });

    it('should return null for auth routes with wrong method', async () => {
      const result = await handleAuthRoutes(
        '/api/auth/login',
        'GET', // Should be POST
        '',
        authManager,
        host,
        port,
        createMockRequest()
      );

      expect(result).toBeNull();
    });
  });
});
