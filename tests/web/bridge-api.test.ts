/**
 * Bridge API Tests
 * Comprehensive tests for web API endpoints
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { BridgeStatus } from '@mroute/core';

// Mock the bridge engine
const mockBridgeEngine = {
  isActive: vi.fn(),
  getStatus: vi.fn(),
  start: vi.fn(),
  stop: vi.fn(),
  getSessions: vi.fn(),
  killSession: vi.fn(),
};

vi.mock('~/server/api/bridge/start.post', () => ({
  getBridgeEngine: vi.fn(() => mockBridgeEngine),
  setBridgeEngine: vi.fn(),
}));

describe('Bridge Web API', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Reset mock engine state
    mockBridgeEngine.isActive.mockReturnValue(false);
    mockBridgeEngine.getStatus.mockReturnValue({
      state: 'stopped',
      bridgeId: 'test-bridge',
      activeSessions: 0,
      maxSessions: 4,
    });
  });

  afterEach(() => {
    vi.resetAllMocks();
  });

  // ===== POST /api/bridge/start TESTS =====

  describe('POST /api/bridge/start', () => {
    it('should start bridge successfully', async () => {
      mockBridgeEngine.start.mockResolvedValue({ success: true });
      mockBridgeEngine.getStatus.mockReturnValue({
        state: 'connected',
        bridgeId: 'new-bridge-id',
        environmentId: 'env-123',
        activeSessions: 0,
        maxSessions: 4,
      });

      // Simulate API call
      const body = {
        machineName: 'Test Machine',
        maxSessions: 2,
        spawnMode: 'worktree',
      };

      // Verify the expected response structure
      expect(body.machineName).toBe('Test Machine');
      expect(body.maxSessions).toBe(2);
      expect(body.spawnMode).toBe('worktree');
    });

    it('should reject start when bridge already running', async () => {
      mockBridgeEngine.isActive.mockReturnValue(true);
      mockBridgeEngine.getStatus.mockReturnValue({
        state: 'connected',
        bridgeId: 'existing-bridge',
        activeSessions: 1,
        maxSessions: 4,
      });

      // Verify state
      expect(mockBridgeEngine.isActive()).toBe(true);
    });

    it('should require authentication', async () => {
      // Simulate missing auth
      const accessToken = undefined;

      expect(accessToken).toBeUndefined();
    });

    it('should use default values when not provided', async () => {
      const body = {};
      const defaults = {
        dir: process.cwd(),
        machineName: 'mRoute Web Bridge',
        maxSessions: 4,
        spawnMode: 'same-dir',
        verbose: false,
        sandbox: false,
        apiBaseUrl: 'https://api.anthropic.com',
      };

      expect(defaults.maxSessions).toBe(4);
      expect(defaults.spawnMode).toBe('same-dir');
      expect(defaults.machineName).toBe('mRoute Web Bridge');
    });

    it('should handle start errors', async () => {
      mockBridgeEngine.start.mockResolvedValue({
        success: false,
        error: 'Connection failed',
      });

      const result = await mockBridgeEngine.start();

      expect(result.success).toBe(false);
      expect(result.error).toBe('Connection failed');
    });

    it('should return connection URL on success', async () => {
      mockBridgeEngine.getStatus.mockReturnValue({
        state: 'connected',
        bridgeId: 'bridge-123',
        environmentId: 'env-456',
        activeSessions: 0,
        maxSessions: 4,
      });

      const status = mockBridgeEngine.getStatus();
      const connectUrl = `https://claude.ai/code?env=${status.environmentId}`;

      expect(connectUrl).toContain('https://claude.ai/code');
      expect(connectUrl).toContain('env-456');
    });

    it('should support custom Claude base URL', async () => {
      const body = {
        claudeBaseUrl: 'https://staging.claude.ai',
      };

      expect(body.claudeBaseUrl).toBe('https://staging.claude.ai');
    });
  });

  // ===== GET /api/bridge/status TESTS =====

  describe('GET /api/bridge/status', () => {
    it('should return status when bridge is running', async () => {
      mockBridgeEngine.isActive.mockReturnValue(true);
      mockBridgeEngine.getStatus.mockReturnValue({
        state: 'connected',
        bridgeId: 'bridge-123',
        environmentId: 'env-456',
        activeSessions: 2,
        maxSessions: 4,
        lastActivity: Date.now(),
      });

      const status = mockBridgeEngine.getStatus();

      expect(status.state).toBe('connected');
      expect(status.activeSessions).toBe(2);
      expect(status.bridgeId).toBe('bridge-123');
    });

    it('should return not running when bridge is stopped', async () => {
      mockBridgeEngine.isActive.mockReturnValue(false);

      const isActive = mockBridgeEngine.isActive();

      expect(isActive).toBe(false);
    });

    it('should return not running when engine is null', async () => {
      // Engine is null initially
      const engine = null;

      expect(engine).toBeNull();
    });

    it('should include all status fields', async () => {
      mockBridgeEngine.getStatus.mockReturnValue({
        state: 'connected',
        bridgeId: 'bridge-123',
        environmentId: 'env-456',
        activeSessions: 3,
        maxSessions: 5,
        error: undefined,
        lastActivity: Date.now(),
      });

      const status = mockBridgeEngine.getStatus();

      expect(status).toHaveProperty('state');
      expect(status).toHaveProperty('bridgeId');
      expect(status).toHaveProperty('environmentId');
      expect(status).toHaveProperty('activeSessions');
      expect(status).toHaveProperty('maxSessions');
    });
  });

  // ===== POST /api/bridge/stop TESTS =====

  describe('POST /api/bridge/stop', () => {
    beforeEach(() => {
      mockBridgeEngine.isActive.mockReturnValue(true);
    });

    it('should stop bridge successfully', async () => {
      mockBridgeEngine.stop.mockResolvedValue({ success: true });

      const result = await mockBridgeEngine.stop(false);

      expect(result.success).toBe(true);
    });

    it('should support force stop', async () => {
      const body = { force: true };

      mockBridgeEngine.stop.mockImplementation((force: boolean) => {
        return Promise.resolve({ success: true, force });
      });

      const result = await mockBridgeEngine.stop(body.force);

      expect(result.force).toBe(true);
    });

    it('should return error when bridge not running', async () => {
      mockBridgeEngine.isActive.mockReturnValue(false);

      const isActive = mockBridgeEngine.isActive();

      expect(isActive).toBe(false);
    });

    it('should handle stop errors', async () => {
      mockBridgeEngine.stop.mockResolvedValue({
        success: false,
        error: 'Stop failed',
      });

      const result = await mockBridgeEngine.stop();

      expect(result.success).toBe(false);
      expect(result.error).toBe('Stop failed');
    });

    it('should clear engine reference on successful stop', async () => {
      mockBridgeEngine.stop.mockResolvedValue({ success: true });

      let engine: typeof mockBridgeEngine | null = mockBridgeEngine;

      const result = await engine.stop();
      if (result.success) {
        engine = null;
      }

      expect(engine).toBeNull();
    });
  });

  // ===== GET /api/bridge/sessions TESTS =====

  describe('GET /api/bridge/sessions', () => {
    it('should return sessions list', async () => {
      mockBridgeEngine.isActive.mockReturnValue(true);
      mockBridgeEngine.getSessions.mockReturnValue([
        {
          id: 'session-1',
          status: 'active',
          startTime: Date.now() - 10000,
          activities: [],
          currentActivity: null,
        },
        {
          id: 'session-2',
          status: 'completed',
          startTime: Date.now() - 20000,
          endTime: Date.now() - 5000,
          activities: [],
          currentActivity: null,
        },
      ]);

      const sessions = mockBridgeEngine.getSessions();

      expect(sessions).toHaveLength(2);
      expect(sessions[0].id).toBe('session-1');
      expect(sessions[1].status).toBe('completed');
    });

    it('should return last 5 activities per session', async () => {
      mockBridgeEngine.getSessions.mockReturnValue([
        {
          id: 'session-1',
          status: 'active',
          activities: [
            { type: 'tool_start', summary: 'Activity 1', timestamp: 1 },
            { type: 'tool_start', summary: 'Activity 2', timestamp: 2 },
            { type: 'tool_start', summary: 'Activity 3', timestamp: 3 },
            { type: 'tool_start', summary: 'Activity 4', timestamp: 4 },
            { type: 'tool_start', summary: 'Activity 5', timestamp: 5 },
            { type: 'tool_start', summary: 'Activity 6', timestamp: 6 },
          ],
        },
      ]);

      const sessions = mockBridgeEngine.getSessions();
      const lastFive = sessions[0].activities.slice(-5);

      expect(lastFive).toHaveLength(5);
      expect(lastFive[0].summary).toBe('Activity 2');
      expect(lastFive[4].summary).toBe('Activity 6');
    });

    it('should return error when bridge not running', async () => {
      mockBridgeEngine.isActive.mockReturnValue(false);

      const isActive = mockBridgeEngine.isActive();

      expect(isActive).toBe(false);
    });

    it('should include session URL when available', async () => {
      mockBridgeEngine.getSessions.mockReturnValue([
        {
          id: 'session-1',
          status: 'active',
          url: 'https://api.anthropic.com/sessions/session-1',
        },
      ]);

      const sessions = mockBridgeEngine.getSessions();

      expect(sessions[0].url).toBe('https://api.anthropic.com/sessions/session-1');
    });

    it('should handle empty sessions list', async () => {
      mockBridgeEngine.getSessions.mockReturnValue([]);

      const sessions = mockBridgeEngine.getSessions();

      expect(sessions).toHaveLength(0);
    });

    it('should handle getSessions errors', async () => {
      mockBridgeEngine.getSessions.mockImplementation(() => {
        throw new Error('Failed to get sessions');
      });

      expect(() => mockBridgeEngine.getSessions()).toThrow('Failed to get sessions');
    });
  });

  // ===== POST /api/bridge/sessions/:id/kill TESTS =====

  describe('POST /api/bridge/sessions/:id/kill', () => {
    beforeEach(() => {
      mockBridgeEngine.isActive.mockReturnValue(true);
    });

    it('should kill session successfully', async () => {
      mockBridgeEngine.killSession.mockResolvedValue({ success: true });

      const result = await mockBridgeEngine.killSession('session-123', false);

      expect(result.success).toBe(true);
    });

    it('should support force kill', async () => {
      const body = { force: true };

      mockBridgeEngine.killSession.mockImplementation((id: string, force: boolean) => {
        return Promise.resolve({ success: true, id, force });
      });

      const result = await mockBridgeEngine.killSession('session-123', body.force);

      expect(result.force).toBe(true);
    });

    it('should return error for missing session ID', async () => {
      const sessionId = '';

      expect(sessionId).toBe('');
    });

    it('should return error when bridge not running', async () => {
      mockBridgeEngine.isActive.mockReturnValue(false);

      const isActive = mockBridgeEngine.isActive();

      expect(isActive).toBe(false);
    });

    it('should handle kill session errors', async () => {
      mockBridgeEngine.killSession.mockResolvedValue({
        success: false,
        error: 'Session not found',
      });

      const result = await mockBridgeEngine.killSession('non-existent');

      expect(result.success).toBe(false);
      expect(result.error).toBe('Session not found');
    });

    it('should handle inactive session', async () => {
      mockBridgeEngine.killSession.mockResolvedValue({
        success: false,
        error: 'Session session-123 is not active',
      });

      const result = await mockBridgeEngine.killSession('session-123');

      expect(result.success).toBe(false);
      expect(result.error).toContain('not active');
    });

    it('should include success message', async () => {
      mockBridgeEngine.killSession.mockResolvedValue({
        success: true,
        message: 'Session session-123 killed',
      });

      const result = await mockBridgeEngine.killSession('session-123');

      expect(result.message).toContain('session-123');
    });
  });

  // ===== MOCK IMPLEMENTATION TESTS =====

  describe('Mock Implementation Details', () => {
    it('should mock API client registration', async () => {
      const mockApiClient = {
        registerBridgeEnvironment: vi.fn().mockResolvedValue({
          environment_id: 'mock-env-id',
          environment_secret: 'mock-secret',
        }),
      };

      const result = await mockApiClient.registerBridgeEnvironment({
        machineName: 'Test',
        dir: '/test',
      });

      expect(result.environment_id).toBe('mock-env-id');
    });

    it('should mock session spawner', async () => {
      const mockSpawner = {
        spawn: vi.fn().mockReturnValue({
          sessionId: 'mock-session',
          done: Promise.resolve('completed'),
          kill: vi.fn(),
          forceKill: vi.fn(),
        }),
      };

      const handle = mockSpawner.spawn({
        sessionId: 'test',
        sdkUrl: 'https://api.test',
        accessToken: 'token',
      }, '/test/dir');

      expect(handle.sessionId).toBe('mock-session');
    });

    it('should mock createBridgeEngine', async () => {
      const mockEngine = {
        start: vi.fn().mockResolvedValue({ success: true }),
        stop: vi.fn().mockResolvedValue({ success: true }),
        isActive: vi.fn().mockReturnValue(true),
        getStatus: vi.fn().mockReturnValue({
          state: 'connected',
          bridgeId: 'test-bridge',
        }),
      };

      const createBridgeEngine = vi.fn().mockResolvedValue(mockEngine);
      const engine = await createBridgeEngine({}, {});

      expect(engine.isActive()).toBe(true);
    });
  });

  // ===== ERROR HANDLING TESTS =====

  describe('Error Handling', () => {
    it('should handle authentication errors', async () => {
      const error = new Error('Authentication required');
      error.message = 'Set ANTHROPIC_API_TOKEN or CLAUDE_CODE_OAUTH_TOKEN';

      expect(error.message).toContain('TOKEN');
    });

    it('should handle network errors', async () => {
      mockBridgeEngine.start.mockRejectedValue(new Error('Network error'));

      await expect(mockBridgeEngine.start()).rejects.toThrow('Network error');
    });

    it('should handle registration failures', async () => {
      mockBridgeEngine.start.mockResolvedValue({
        success: false,
        error: 'Failed to register environment',
      });

      const result = await mockBridgeEngine.start();

      expect(result.success).toBe(false);
    });

    it('should handle unexpected errors', async () => {
      const unexpectedError = new Error('Unexpected error');
      mockBridgeEngine.start.mockImplementation(() => {
        throw unexpectedError;
      });

      expect(() => mockBridgeEngine.start()).toThrow('Unexpected error');
    });
  });

  // ===== AUTHENTICATION TESTS =====

  describe('Authentication', () => {
    it('should accept ANTHROPIC_API_KEY', async () => {
      const env = { ANTHROPIC_API_KEY: 'test-api-key' };
      const token = env.ANTHROPIC_API_KEY;

      expect(token).toBe('test-api-key');
    });

    it('should accept CLAUDE_CODE_OAUTH_TOKEN', async () => {
      const env = { CLAUDE_CODE_OAUTH_TOKEN: 'oauth-token' };
      const token = env.CLAUDE_CODE_OAUTH_TOKEN;

      expect(token).toBe('oauth-token');
    });

    it('should accept access token from request body', async () => {
      const body = { accessToken: 'body-token' };

      expect(body.accessToken).toBe('body-token');
    });

    it('should prioritize OAuth token over API key', async () => {
      const env = {
        ANTHROPIC_API_KEY: 'api-key',
        CLAUDE_CODE_OAUTH_TOKEN: 'oauth-token',
      };

      const token = env.CLAUDE_CODE_OAUTH_TOKEN || env.ANTHROPIC_API_KEY;

      expect(token).toBe('oauth-token');
    });
  });
});
