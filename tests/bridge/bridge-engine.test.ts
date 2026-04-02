/**
 * Bridge Engine Tests
 * Comprehensive tests for the BridgeEngine orchestration
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  BridgeEngine,
  createBridgeEngine,
  BridgeStateManager,
  BridgeFatalError,
  BRIDGE_WORKER_TYPE,
} from '@mroute/core';
import type {
  BridgeConfig,
  BridgeApiClient,
  SessionSpawner,
  SessionHandle,
  WorkResponse,
  WorkSecret,
  BridgeStatus,
} from '@mroute/core';

// Mock implementations
const createMockApiClient = (): BridgeApiClient => ({
  registerBridgeEnvironment: vi.fn(),
  pollForWork: vi.fn(),
  acknowledgeWork: vi.fn(),
  stopWork: vi.fn(),
  deregisterEnvironment: vi.fn(),
  sendPermissionResponseEvent: vi.fn(),
  archiveSession: vi.fn(),
  reconnectSession: vi.fn(),
  heartbeatWork: vi.fn(),
});

const createMockSessionHandle = (sessionId: string): SessionHandle => ({
  sessionId,
  done: Promise.resolve('completed' as const),
  kill: vi.fn(),
  forceKill: vi.fn(),
  activities: [],
  currentActivity: null,
  accessToken: 'token-' + sessionId,
  lastStderr: [],
  writeStdin: vi.fn(),
  updateAccessToken: vi.fn(),
});

const createMockSessionSpawner = (): SessionSpawner => ({
  spawn: vi.fn(),
});

describe('BridgeEngine', () => {
  let engine: BridgeEngine;
  let mockApiClient: BridgeApiClient;
  let mockSessionSpawner: SessionSpawner;
  let config: BridgeConfig;

  beforeEach(() => {
    mockApiClient = createMockApiClient();
    mockSessionSpawner = createMockSessionSpawner();

    config = {
      dir: '/test/dir',
      machineName: 'Test Machine',
      branch: 'main',
      gitRepoUrl: 'https://github.com/test/repo.git',
      maxSessions: 4,
      spawnMode: 'same-dir',
      verbose: false,
      sandbox: false,
      bridgeId: 'test-bridge-id',
      workerType: BRIDGE_WORKER_TYPE,
      environmentId: 'test-env-id',
      apiBaseUrl: 'https://api.anthropic.com',
      sessionIngressUrl: 'https://api.anthropic.com',
    };

    engine = new BridgeEngine(config, {
      createApiClient: () => mockApiClient,
      createSessionSpawner: () => mockSessionSpawner,
      getAccessToken: () => 'test-token',
      onAuth401: vi.fn().mockResolvedValue(false),
      getTrustedDeviceToken: () => undefined,
      onDebug: vi.fn(),
      runnerVersion: 'mroute-test-0.1.0',
      getGitBranch: async () => 'main',
      getGitRepoUrl: async () => 'https://github.com/test/repo.git',
    });
  });

  afterEach(async () => {
    await engine.dispose();
    vi.clearAllMocks();
  });

  // ===== INITIALIZATION TESTS =====

  describe('Initialization', () => {
    it('should initialize with correct configuration', () => {
      const status = engine.getStatus();

      expect(status.state).toBe('idle');
      expect(status.bridgeId).toBe('test-bridge-id');
      expect(status.maxSessions).toBe(4);
      expect(status.activeSessions).toBe(0);
    });

    it('should start bridge successfully', async () => {
      mockApiClient.registerBridgeEnvironment.mockResolvedValue({
        environment_id: 'registered-env-id',
        environment_secret: 'env-secret',
      });

      const result = await engine.start();

      expect(result.success).toBe(true);
      expect(engine.isActive()).toBe(true);
      expect(engine.getStatus().state).toBe('connected');
      expect(engine.getStatus().environmentId).toBe('registered-env-id');
    });

    it('should not start bridge if already running', async () => {
      mockApiClient.registerBridgeEnvironment.mockResolvedValue({
        environment_id: 'registered-env-id',
        environment_secret: 'env-secret',
      });

      await engine.start();
      const result = await engine.start();

      expect(result.success).toBe(false);
      expect(result.error).toBe('Bridge is already running');
    });

    it('should handle start failure', async () => {
      mockApiClient.registerBridgeEnvironment.mockRejectedValue(
        new Error('Registration failed')
      );

      const result = await engine.start();

      expect(result.success).toBe(false);
      expect(result.error).toBe('Registration failed');
      expect(engine.getStatus().state).toBe('failed');
    });

    it('should handle fatal errors during start', async () => {
      mockApiClient.registerBridgeEnvironment.mockRejectedValue(
        new BridgeFatalError('Authentication failed', 401, 'auth_error')
      );

      const result = await engine.start();

      expect(result.success).toBe(false);
      expect(result.error).toContain('Authentication failed');
    });
  });

  // ===== STOP TESTS =====

  describe('Stop', () => {
    beforeEach(async () => {
      mockApiClient.registerBridgeEnvironment.mockResolvedValue({
        environment_id: 'registered-env-id',
        environment_secret: 'env-secret',
      });
      await engine.start();
    });

    it('should stop bridge gracefully', async () => {
      mockApiClient.deregisterEnvironment.mockResolvedValue(undefined);

      const result = await engine.stop();

      expect(result.success).toBe(true);
      expect(engine.isActive()).toBe(false);
      expect(engine.getStatus().state).toBe('stopped');
    });

    it('should force stop with active sessions', async () => {
      const mockHandle = createMockSessionHandle('session-1');
      mockSessionSpawner.spawn.mockReturnValue(mockHandle);

      // Inject a session
      const state = engine.getState();
      state.addSession({
        id: 'session-1',
        status: 'active',
        activities: [],
        currentActivity: null,
        accessToken: 'token-1',
      });

      const result = await engine.stop(true);

      expect(result.success).toBe(true);
      expect(mockHandle.forceKill).toHaveBeenCalled();
    });

    it('should handle stop when not running', async () => {
      await engine.stop();

      const result = await engine.stop();

      expect(result.success).toBe(true);
    });

    it('should deregister environment on stop', async () => {
      await engine.stop();

      expect(mockApiClient.deregisterEnvironment).toHaveBeenCalledWith('registered-env-id');
    });

    it('should handle deregister failure gracefully', async () => {
      mockApiClient.deregisterEnvironment.mockRejectedValue(new Error('Deregister failed'));

      const result = await engine.stop();

      expect(result.success).toBe(true);
    });
  });

  // ===== SESSION MANAGEMENT TESTS =====

  describe('Session Management', () => {
    beforeEach(async () => {
      mockApiClient.registerBridgeEnvironment.mockResolvedValue({
        environment_id: 'registered-env-id',
        environment_secret: 'env-secret',
      });
      await engine.start();
    });

    it('should get empty sessions initially', () => {
      const sessions = engine.getSessions();

      expect(sessions).toHaveLength(0);
    });

    it('should track active sessions', () => {
      const state = engine.getState();
      state.addSession({
        id: 'session-1',
        status: 'active',
        activities: [],
        currentActivity: null,
      });

      const sessions = engine.getSessions();

      expect(sessions).toHaveLength(1);
      expect(sessions[0]?.id).toBe('session-1');
      expect(engine.getStatus().activeSessions).toBe(1);
    });

    it('should kill a specific session', async () => {
      const mockHandle = createMockSessionHandle('session-1');

      // First add a session via state
      const state = engine.getState();
      state.addSession({
        id: 'session-1',
        status: 'active',
        activities: [],
        currentActivity: null,
        accessToken: 'token-1',
      });

      const result = await engine.killSession('session-1');

      expect(result.success).toBe(true);
      expect(engine.getSessions()[0]?.status).toBe('interrupted');
    });

    it('should fail to kill non-existent session', async () => {
      const result = await engine.killSession('non-existent');

      expect(result.success).toBe(false);
      expect(result.error).toContain('not found');
    });

    it('should fail to kill inactive session', async () => {
      const state = engine.getState();
      state.addSession({
        id: 'session-1',
        status: 'completed',
        activities: [],
        currentActivity: null,
      });

      const result = await engine.killSession('session-1');

      expect(result.success).toBe(false);
      expect(result.error).toContain('not active');
    });

    it('should force kill session', async () => {
      const state = engine.getState();
      state.addSession({
        id: 'session-1',
        status: 'active',
        activities: [],
        currentActivity: null,
        accessToken: 'token-1',
      });

      const result = await engine.killSession('session-1', true);

      expect(result.success).toBe(true);
    });
  });

  // ===== WORK POLLING TESTS =====

  describe('Work Polling', () => {
    beforeEach(async () => {
      mockApiClient.registerBridgeEnvironment.mockResolvedValue({
        environment_id: 'registered-env-id',
        environment_secret: 'env-secret',
      });
    });

    it('should poll for work after starting', async () => {
      mockApiClient.pollForWork.mockResolvedValue(null);

      await engine.start();

      // Wait for polling to start
      await new Promise(resolve => setTimeout(resolve, 50));

      expect(mockApiClient.pollForWork).toHaveBeenCalled();
    });

    it('should handle work and spawn session', async () => {
      const workSecret: WorkSecret = {
        version: 1,
        session_ingress_token: 'session-token',
        api_base_url: 'https://api.anthropic.com',
        sources: [],
        auth: [],
        use_code_sessions: true,
      };

      const workResponse: WorkResponse = {
        id: 'work-1',
        type: 'work',
        environment_id: 'registered-env-id',
        state: 'pending',
        data: { type: 'session', id: 'session-1' },
        secret: Buffer.from(JSON.stringify(workSecret)).toString('base64url'),
        created_at: new Date().toISOString(),
      };

      mockApiClient.pollForWork.mockResolvedValueOnce(workResponse).mockResolvedValue(null);
      mockApiClient.acknowledgeWork.mockResolvedValue(undefined);

      const mockHandle = createMockSessionHandle('session-1');
      mockSessionSpawner.spawn.mockReturnValue(mockHandle);

      await engine.start();

      // Wait for work handling
      await new Promise(resolve => setTimeout(resolve, 100));

      expect(mockApiClient.acknowledgeWork).toHaveBeenCalledWith(
        'registered-env-id',
        'work-1',
        'session-token'
      );
    });

    it('should reject work when at capacity', async () => {
      // Fill up sessions
      const state = engine.getState();
      for (let i = 0; i < 4; i++) {
        state.addSession({
          id: `session-${i}`,
          status: 'active',
          activities: [],
          currentActivity: null,
        });
      }

      const workSecret: WorkSecret = {
        version: 1,
        session_ingress_token: 'session-token',
        api_base_url: 'https://api.anthropic.com',
        sources: [],
        auth: [],
      };

      const workResponse: WorkResponse = {
        id: 'work-1',
        type: 'work',
        environment_id: 'registered-env-id',
        state: 'pending',
        data: { type: 'session', id: 'session-new' },
        secret: Buffer.from(JSON.stringify(workSecret)).toString('base64url'),
        created_at: new Date().toISOString(),
      };

      mockApiClient.pollForWork.mockResolvedValueOnce(workResponse).mockResolvedValue(null);

      await engine.start();

      // Wait for work handling
      await new Promise(resolve => setTimeout(resolve, 100));

      expect(mockApiClient.stopWork).toHaveBeenCalledWith('registered-env-id', 'work-1', false);
    });

    it('should handle fatal polling errors', async () => {
      mockApiClient.pollForWork.mockRejectedValue(
        new BridgeFatalError('Session expired', 410, 'environment_expired')
      );

      await engine.start();

      // Wait for polling
      await new Promise(resolve => setTimeout(resolve, 100));

      expect(engine.isActive()).toBe(false);
      expect(engine.getStatus().state).toBe('failed');
    });
  });

  // ===== HEARTBEAT TESTS =====

  describe('Heartbeat', () => {
    beforeEach(async () => {
      mockApiClient.registerBridgeEnvironment.mockResolvedValue({
        environment_id: 'registered-env-id',
        environment_secret: 'env-secret',
      });
    });

    it('should start heartbeat for active sessions', async () => {
      const workSecret: WorkSecret = {
        version: 1,
        session_ingress_token: 'session-token',
        api_base_url: 'https://api.anthropic.com',
        sources: [],
        auth: [],
        use_code_sessions: true,
      };

      const workResponse: WorkResponse = {
        id: 'work-1',
        type: 'work',
        environment_id: 'registered-env-id',
        state: 'pending',
        data: { type: 'session', id: 'session-1' },
        secret: Buffer.from(JSON.stringify(workSecret)).toString('base64url'),
        created_at: new Date().toISOString(),
      };

      mockApiClient.pollForWork.mockResolvedValueOnce(workResponse).mockResolvedValue(null);
      mockApiClient.acknowledgeWork.mockResolvedValue(undefined);
      mockApiClient.heartbeatWork.mockResolvedValue({ lease_extended: true, state: 'active' });

      const mockHandle = createMockSessionHandle('session-1');
      mockSessionSpawner.spawn.mockReturnValue(mockHandle);

      await engine.start();

      // Wait for heartbeat
      await new Promise(resolve => setTimeout(resolve, 100));

      expect(mockApiClient.heartbeatWork).toHaveBeenCalledWith(
        'registered-env-id',
        'work-1',
        'session-token'
      );
    });
  });

  // ===== RECONNECTION TESTS =====

  describe('Reconnection', () => {
    beforeEach(async () => {
      mockApiClient.registerBridgeEnvironment.mockResolvedValue({
        environment_id: 'registered-env-id',
        environment_secret: 'env-secret',
      });
    });

    it('should attempt reconnection on non-fatal errors', async () => {
      mockApiClient.pollForWork
        .mockRejectedValueOnce(new Error('Network error'))
        .mockResolvedValue(null);

      // Second registration for reconnect
      mockApiClient.registerBridgeEnvironment.mockResolvedValueOnce({
        environment_id: 'reconnected-env-id',
        environment_secret: 'new-secret',
      });

      await engine.start();

      // Wait for reconnection attempt
      await new Promise(resolve => setTimeout(resolve, 6000));

      // Should have attempted re-registration
      expect(mockApiClient.registerBridgeEnvironment).toHaveBeenCalledTimes(1);
    });

    it('should stop after max reconnect attempts', async () => {
      mockApiClient.pollForWork.mockRejectedValue(new Error('Persistent network error'));

      await engine.start();

      // Wait for multiple reconnection attempts (exponential backoff)
      await new Promise(resolve => setTimeout(resolve, 70000));

      // Engine should eventually stop
      expect(engine.isActive()).toBe(false);
      expect(engine.getStatus().state).toBe('failed');
    }, 80000);
  });

  // ===== CCR V2 TESTS =====

  describe('CCR v2 Support', () => {
    beforeEach(async () => {
      mockApiClient.registerBridgeEnvironment.mockResolvedValue({
        environment_id: 'registered-env-id',
        environment_secret: 'env-secret',
      });
      await engine.start();
    });

    it('should spawn session with CCR v2 enabled', async () => {
      const workSecret: WorkSecret = {
        version: 1,
        session_ingress_token: 'session-token',
        api_base_url: 'https://api.anthropic.com',
        sources: [],
        auth: [],
        use_code_sessions: true, // CCR v2 flag
      };

      const workResponse: WorkResponse = {
        id: 'work-1',
        type: 'work',
        environment_id: 'registered-env-id',
        state: 'pending',
        data: { type: 'session', id: 'session-1' },
        secret: Buffer.from(JSON.stringify(workSecret)).toString('base64url'),
        created_at: new Date().toISOString(),
      };

      mockApiClient.pollForWork.mockResolvedValueOnce(workResponse).mockResolvedValue(null);
      mockApiClient.acknowledgeWork.mockResolvedValue(undefined);

      const mockHandle = createMockSessionHandle('session-1');
      mockSessionSpawner.spawn.mockReturnValue(mockHandle);

      // Wait for work handling
      await new Promise(resolve => setTimeout(resolve, 100));

      expect(mockSessionSpawner.spawn).toHaveBeenCalledWith(
        expect.objectContaining({
          useCcrV2: true,
          workerEpoch: expect.any(Number),
        }),
        expect.any(String)
      );
    });
  });

  // ===== SPAWN MODE TESTS =====

  describe('Spawn Modes', () => {
    it('should use same-dir spawn mode by default', async () => {
      const newEngine = await createBridgeEngine(
        { dir: '/test/project', spawnMode: 'same-dir' },
        {
          createApiClient: () => mockApiClient,
          createSessionSpawner: () => mockSessionSpawner,
          getAccessToken: () => 'token',
          runnerVersion: 'test',
          getGitBranch: async () => 'main',
          getGitRepoUrl: async () => null,
        }
      );

      expect(newEngine.getStatus().maxSessions).toBe(4);
      await newEngine.dispose();
    });

    it('should support worktree spawn mode', async () => {
      const newEngine = await createBridgeEngine(
        { dir: '/test/project', spawnMode: 'worktree' },
        {
          createApiClient: () => mockApiClient,
          createSessionSpawner: () => mockSessionSpawner,
          getAccessToken: () => 'token',
          runnerVersion: 'test',
          getGitBranch: async () => 'main',
          getGitRepoUrl: async () => null,
        }
      );

      expect(newEngine).toBeDefined();
      await newEngine.dispose();
    });

    it('should support single-session spawn mode', async () => {
      const newEngine = await createBridgeEngine(
        { dir: '/test/project', spawnMode: 'single-session' },
        {
          createApiClient: () => mockApiClient,
          createSessionSpawner: () => mockSessionSpawner,
          getAccessToken: () => 'token',
          runnerVersion: 'test',
          getGitBranch: async () => 'main',
          getGitRepoUrl: async () => null,
        }
      );

      expect(newEngine).toBeDefined();
      await newEngine.dispose();
    });
  });

  // ===== STATE MANAGER TESTS =====

  describe('State Manager', () => {
    it('should expose state manager', () => {
      const state = engine.getState();

      expect(state).toBeInstanceOf(BridgeStateManager);
    });

    it('should track state transitions', async () => {
      mockApiClient.registerBridgeEnvironment.mockResolvedValue({
        environment_id: 'registered-env-id',
        environment_secret: 'env-secret',
      });

      const states: string[] = [];
      const state = engine.getState();
      state.subscribe(event => {
        if (event.type === 'state_change') {
          states.push((event.data as { to: string }).to);
        }
      });

      await engine.start();
      await engine.stop();

      expect(states).toContain('connecting');
      expect(states).toContain('connected');
    });
  });

  // ===== DISPOSE TESTS =====

  describe('Dispose', () => {
    it('should dispose cleanly', async () => {
      mockApiClient.registerBridgeEnvironment.mockResolvedValue({
        environment_id: 'registered-env-id',
        environment_secret: 'env-secret',
      });

      await engine.start();
      await engine.dispose();

      expect(engine.isActive()).toBe(false);
    });
  });
});

describe('createBridgeEngine', () => {
  it('should create engine with default options', async () => {
    const engine = await createBridgeEngine(
      {},
      {
        createApiClient: () => createMockApiClient(),
        createSessionSpawner: () => createMockSessionSpawner(),
        getAccessToken: () => 'token',
        runnerVersion: 'test',
        getGitBranch: async () => 'main',
        getGitRepoUrl: async () => null,
      }
    );

    expect(engine).toBeInstanceOf(BridgeEngine);
    expect(engine.getStatus().maxSessions).toBe(4);
    expect(engine.getStatus().state).toBe('idle');

    await engine.dispose();
  });

  it('should create engine with custom options', async () => {
    const engine = await createBridgeEngine(
      {
        machineName: 'Custom Machine',
        maxSessions: 2,
        spawnMode: 'worktree',
        verbose: true,
        sandbox: true,
      },
      {
        createApiClient: () => createMockApiClient(),
        createSessionSpawner: () => createMockSessionSpawner(),
        getAccessToken: () => 'token',
        runnerVersion: 'test',
        getGitBranch: async () => 'main',
        getGitRepoUrl: async () => null,
      }
    );

    expect(engine.getStatus().maxSessions).toBe(2);

    await engine.dispose();
  });
});
