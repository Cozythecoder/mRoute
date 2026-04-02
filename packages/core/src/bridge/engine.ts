/**
 * Bridge engine - Core orchestration for Remote Control
 * Manages connection, polling, session spawning, and lifecycle
 */

import { BridgeStateManager } from './state-manager.js';
import { createBridgeApiClient, BridgeFatalError } from './api-client.js';
import type {
  BridgeConfig,
  BridgeApiClient,
  WorkResponse,
  WorkSecret,
  BridgeResult,
  BridgeStatus,
  BridgeSession,
  SpawnMode,
  SessionHandle,
  SessionSpawner,
} from './types.js';
import { BridgeApiClientDeps } from './api-client.js';
import { BRIDGE_WORKER_TYPE, DEFAULT_RECONNECT_INTERVAL_MS, DEFAULT_MAX_RECONNECT_ATTEMPTS } from './types.js';

/** Dependencies for the bridge engine */
export interface BridgeEngineDeps {
  /** Create API client */
  createApiClient: (deps: BridgeApiClientDeps) => BridgeApiClient;
  /** Create session spawner */
  createSessionSpawner: () => SessionSpawner;
  /** Get OAuth access token */
  getAccessToken: () => string | undefined;
  /** Handle OAuth 401 for token refresh */
  onAuth401?: (staleToken: string) => Promise<boolean>;
  /** Get trusted device token */
  getTrustedDeviceToken?: () => string | undefined;
  /** Debug logging callback */
  onDebug?: (msg: string) => void;
  /** Runner version */
  runnerVersion: string;
  /** Get current git branch */
  getGitBranch: () => Promise<string>;
  /** Get git repository URL */
  getGitRepoUrl: () => Promise<string | null>;
}

/** Bridge engine for managing Remote Control */
export class BridgeEngine {
  private config: BridgeConfig;
  private state: BridgeStateManager;
  private apiClient: BridgeApiClient;
  private sessionSpawner: SessionSpawner;
  private deps: BridgeEngineDeps;

  private pollAbortController?: AbortController;
  private isRunning = false;
  private reconnectAttempts = 0;
  private reconnectTimeout?: NodeJS.Timeout;
  private heartbeatIntervals = new Map<string, NodeJS.Timeout>();
  private activeSessions = new Map<string, SessionHandle>();

  constructor(config: BridgeConfig, deps: BridgeEngineDeps) {
    this.config = config;
    this.deps = deps;
    this.state = new BridgeStateManager(config);

    this.apiClient = deps.createApiClient({
      baseUrl: config.apiBaseUrl,
      getAccessToken: deps.getAccessToken,
      runnerVersion: deps.runnerVersion,
      onDebug: deps.onDebug,
      onAuth401: deps.onAuth401,
      getTrustedDeviceToken: deps.getTrustedDeviceToken,
    });

    this.sessionSpawner = deps.createSessionSpawner();
  }

  /**
   * Get the bridge state manager
   */
  getState(): BridgeStateManager {
    return this.state;
  }

  /**
   * Get current bridge status
   */
  getStatus(): BridgeStatus {
    return this.state.getStatus();
  }

  /**
   * Start the bridge
   */
  async start(): Promise<BridgeResult> {
    if (this.isRunning) {
      return { success: false, error: 'Bridge is already running' };
    }

    try {
      this.state.setState('connecting');
      this.isRunning = true;

      // Register environment
      this.deps.onDebug?.(`[bridge] Registering environment...`);
      const registration = await this.apiClient.registerBridgeEnvironment(this.config);

      // Update config with backend IDs
      this.config.reuseEnvironmentId = registration.environment_id;
      this.config.environmentId = registration.environment_id;

      this.state.updateStatus({
        environmentId: registration.environment_id,
      });

      this.state.setState('connected');
      this.reconnectAttempts = 0;

      this.deps.onDebug?.(`[bridge] Environment registered: ${registration.environment_id}`);

      // Start polling loop
      this.startPolling(registration.environment_id, registration.environment_secret);

      // Start session cleanup
      this.state.startCleanupInterval();

      return { success: true };
    } catch (err) {
      this.isRunning = false;
      this.state.setState('failed');

      const error = err instanceof Error ? err.message : String(err);
      this.state.updateStatus({ error });

      this.deps.onDebug?.(`[bridge] Failed to start: ${error}`);

      return { success: false, error };
    }
  }

  /**
   * Stop the bridge
   */
  async stop(force = false): Promise<BridgeResult> {
    this.deps.onDebug?.(`[bridge] Stopping...`);
    this.isRunning = false;

    // Stop reconnect attempts
    if (this.reconnectTimeout) {
      clearTimeout(this.reconnectTimeout);
      this.reconnectTimeout = undefined;
    }

    // Stop polling
    this.pollAbortController?.abort();
    this.pollAbortController = undefined;

    // Stop all heartbeats
    for (const [workId, interval] of this.heartbeatIntervals) {
      clearInterval(interval);
      this.deps.onDebug?.(`[bridge] Stopped heartbeat for work ${workId}`);
    }
    this.heartbeatIntervals.clear();

    // Kill active sessions if forced
    if (force) {
      for (const [sessionId, handle] of this.activeSessions) {
        this.deps.onDebug?.(`[bridge] Force killing session ${sessionId}`);
        handle.forceKill();
      }
    }

    // Wait for sessions to complete
    const sessionPromises = Array.from(this.activeSessions.values()).map(
      (handle) => handle.done.catch(() => {})
    );
    await Promise.all(sessionPromises);
    this.activeSessions.clear();

    // Deregister environment
    const envId = this.state.getStatus().environmentId;
    if (envId) {
      try {
        await this.apiClient.deregisterEnvironment(envId);
        this.deps.onDebug?.(`[bridge] Environment deregistered`);
      } catch (err) {
        this.deps.onDebug?.(`[bridge] Failed to deregister: ${err}`);
      }
    }

    // Stop cleanup interval
    this.state.stopCleanupInterval();

    this.state.setState('stopped');
    this.state.updateStatus({
      activeSessions: 0,
      error: undefined,
    });

    return { success: true };
  }

  /**
   * Kill a specific session
   */
  async killSession(sessionId: string, force = false): Promise<BridgeResult> {
    const session = this.state.getSession(sessionId);
    if (!session) {
      return { success: false, error: `Session ${sessionId} not found` };
    }

    if (session.status !== 'active') {
      return { success: false, error: `Session ${sessionId} is not active` };
    }

    const handle = this.activeSessions.get(sessionId);
    if (handle) {
      if (force) {
        handle.forceKill();
      } else {
        handle.kill();
      }

      // Stop heartbeat
      const heartbeat = this.heartbeatIntervals.get(sessionId);
      if (heartbeat) {
        clearInterval(heartbeat);
        this.heartbeatIntervals.delete(sessionId);
      }

      this.activeSessions.delete(sessionId);
    }

    this.state.killSession(sessionId);
    return { success: true };
  }

  /**
   * Get all sessions
   */
  getSessions(): BridgeSession[] {
    return this.state.getSessions();
  }

  /**
   * Check if bridge is running
   */
  isActive(): boolean {
    return this.isRunning;
  }

  /**
   * Start the polling loop
   */
  private startPolling(environmentId: string, environmentSecret: string): void {
    this.pollAbortController = new AbortController();

    const poll = async () => {
      while (this.isRunning) {
        try {
          this.deps.onDebug?.(`[bridge] Polling for work...`);
          const work = await this.apiClient.pollForWork(
            environmentId,
            environmentSecret,
            this.pollAbortController?.signal
          );

          if (!this.isRunning) break;

          if (work) {
            await this.handleWork(work, environmentId);
          }
        } catch (err) {
          if (err instanceof BridgeFatalError) {
            this.deps.onDebug?.(`[bridge] Fatal error during poll: ${err.message}`);
            this.state.updateStatus({ error: err.message });
            this.state.setState('failed');
            this.isRunning = false;
            break;
          }

          // Non-fatal error, schedule reconnect
          this.deps.onDebug?.(`[bridge] Poll error: ${err}`);
          await this.handleReconnect();
        }
      }
    };

    poll();
  }

  /**
   * Handle incoming work from polling
   */
  private async handleWork(work: WorkResponse, environmentId: string): Promise<void> {
    this.deps.onDebug?.(`[bridge] Received work: ${work.id} type=${work.data.type}`);

    if (work.data.type === 'session') {
      // Decode work secret
      let secret: WorkSecret;
      try {
        const secretJson = Buffer.from(work.secret, 'base64url').toString('utf-8');
        secret = JSON.parse(secretJson) as WorkSecret;
      } catch (err) {
        this.deps.onDebug?.(`[bridge] Failed to decode work secret: ${err}`);
        return;
      }

      // Check capacity
      if (!this.state.canAcceptSessions()) {
        this.deps.onDebug?.(`[bridge] At capacity, rejecting session`);
        await this.apiClient.stopWork(environmentId, work.id, false);
        return;
      }

      // Acknowledge work
      try {
        await this.apiClient.acknowledgeWork(
          environmentId,
          work.id,
          secret.session_ingress_token
        );
      } catch (err) {
        this.deps.onDebug?.(`[bridge] Failed to acknowledge work: ${err}`);
        return;
      }

      // Spawn session
      await this.spawnSession(work, secret, environmentId);
    }
  }

  /**
   * Spawn a new session
   */
  private async spawnSession(
    work: WorkResponse,
    secret: WorkSecret,
    environmentId: string
  ): Promise<void> {
    const sessionId = work.data.id;

    this.deps.onDebug?.(`[bridge] Spawning session ${sessionId}`);

    // Determine directory based on spawn mode
    let sessionDir = this.config.dir;
    if (this.config.spawnMode === 'worktree') {
      // Create worktree (simplified - real implementation would use git worktree)
      sessionDir = `${this.config.dir}/.worktrees/${sessionId}`;
    }

    // Create session record
    this.state.addSession({
      id: sessionId,
      status: 'active',
      activities: [],
      currentActivity: null,
      accessToken: secret.session_ingress_token,
      url: `${this.config.apiBaseUrl}/sessions/${sessionId}`,
    });

    // Spawn the session process
    const handle = this.sessionSpawner.spawn(
      {
        sessionId,
        sdkUrl: secret.api_base_url,
        accessToken: secret.session_ingress_token,
        useCcrV2: secret.use_code_sessions,
        workerEpoch: secret.use_code_sessions ? Date.now() : undefined,
        onFirstUserMessage: (text) => {
          this.deps.onDebug?.(`[bridge] Session ${sessionId} first message: ${text.slice(0, 50)}`);
        },
      },
      sessionDir
    );

    this.activeSessions.set(sessionId, handle);

    // Start heartbeat
    this.startHeartbeat(environmentId, work.id, secret.session_ingress_token);

    // Monitor session completion
    handle.done
      .then(async (status) => {
        this.deps.onDebug?.(`[bridge] Session ${sessionId} completed: ${status}`);
        this.state.completeSession(sessionId, status);
        this.activeSessions.delete(sessionId);

        // Stop heartbeat
        const heartbeat = this.heartbeatIntervals.get(work.id);
        if (heartbeat) {
          clearInterval(heartbeat);
          this.heartbeatIntervals.delete(work.id);
        }

        // Archive session
        try {
          await this.apiClient.archiveSession(sessionId);
        } catch (err) {
          this.deps.onDebug?.(`[bridge] Failed to archive session: ${err}`);
        }
      })
      .catch((err) => {
        this.deps.onDebug?.(`[bridge] Session ${sessionId} error: ${err}`);
        this.state.completeSession(sessionId, 'failed');
        this.activeSessions.delete(sessionId);
      });
  }

  /**
   * Start heartbeat for a work item
   */
  private startHeartbeat(environmentId: string, workId: string, sessionToken: string): void {
    const interval = setInterval(async () => {
      try {
        const result = await this.apiClient.heartbeatWork(
          environmentId,
          workId,
          sessionToken
        );

        if (!result.lease_extended) {
          this.deps.onDebug?.(`[bridge] Heartbeat lease not extended for ${workId}`);
        }
      } catch (err) {
        this.deps.onDebug?.(`[bridge] Heartbeat failed for ${workId}: ${err}`);
      }
    }, 30000); // 30 second heartbeat

    this.heartbeatIntervals.set(workId, interval);
  }

  /**
   * Handle reconnection after error
   */
  private async handleReconnect(): Promise<void> {
    if (!this.isRunning) return;

    this.state.setState('reconnecting');
    this.reconnectAttempts++;

    const maxAttempts = DEFAULT_MAX_RECONNECT_ATTEMPTS;
    if (this.reconnectAttempts > maxAttempts) {
      this.deps.onDebug?.(`[bridge] Max reconnect attempts reached`);
      this.state.setState('failed');
      this.state.updateStatus({ error: 'Max reconnect attempts reached' });
      this.isRunning = false;
      return;
    }

    const delay = Math.min(
      DEFAULT_RECONNECT_INTERVAL_MS * Math.pow(2, this.reconnectAttempts - 1),
      60000 // Max 1 minute delay
    );

    this.deps.onDebug?.(`[bridge] Reconnecting in ${delay}ms (attempt ${this.reconnectAttempts})`);

    return new Promise((resolve) => {
      this.reconnectTimeout = setTimeout(async () => {
        try {
          // Re-register to get new credentials
          const registration = await this.apiClient.registerBridgeEnvironment(this.config);
          this.config.reuseEnvironmentId = registration.environment_id;
          this.state.updateStatus({ environmentId: registration.environment_id });

          this.state.setState('connected');
          this.reconnectAttempts = 0;

          // Restart polling with new credentials
          this.startPolling(registration.environment_id, registration.environment_secret);

          resolve();
        } catch (err) {
          this.deps.onDebug?.(`[bridge] Reconnect failed: ${err}`);
          resolve();
        }
      }, delay);
    });
  }

  /**
   * Dispose of the bridge engine
   */
  async dispose(): Promise<void> {
    await this.stop(true);
    this.state.dispose();
  }
}

/**
 * Create a bridge engine with default configuration
 */
export async function createBridgeEngine(
  options: {
    dir?: string;
    machineName?: string;
    apiBaseUrl?: string;
    sessionIngressUrl?: string;
    maxSessions?: number;
    spawnMode?: SpawnMode;
    verbose?: boolean;
    sandbox?: boolean;
  },
  deps: BridgeEngineDeps
): Promise<BridgeEngine> {
  const bridgeId = crypto.randomUUID();
  const environmentId = crypto.randomUUID();

  const branch = await deps.getGitBranch().catch(() => 'main');
  const gitRepoUrl = await deps.getGitRepoUrl().catch(() => null);

  const config: BridgeConfig = {
    dir: options.dir || process.cwd(),
    machineName: options.machineName || 'mRoute Bridge',
    branch,
    gitRepoUrl,
    maxSessions: options.maxSessions ?? 4,
    spawnMode: options.spawnMode ?? 'same-dir',
    verbose: options.verbose ?? false,
    sandbox: options.sandbox ?? false,
    bridgeId,
    workerType: BRIDGE_WORKER_TYPE,
    environmentId,
    apiBaseUrl: options.apiBaseUrl ?? 'https://api.anthropic.com',
    sessionIngressUrl: options.sessionIngressUrl ?? 'https://api.anthropic.com',
  };

  return new BridgeEngine(config, deps);
}
