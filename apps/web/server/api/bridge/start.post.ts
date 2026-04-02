/**
 * POST /api/bridge/start - Start the bridge
 */
import { BridgeEngine, createBridgeEngine, BRIDGE_WORKER_TYPE } from '@mroute/core/bridge';
import type { BridgeConfig, BridgeResult } from '@mroute/core/bridge';

// Store bridge engine in memory (in production, this would use a proper store)
let bridgeEngine: BridgeEngine | null = null;

// Get bridge engine instance (shared across requests)
export function getBridgeEngine(): BridgeEngine | null {
  return bridgeEngine;
}

// Set bridge engine instance
export function setBridgeEngine(engine: BridgeEngine | null): void {
  bridgeEngine = engine;
}

export default defineEventHandler(async (event) => {
  const body = await readBody(event);

  // Check if bridge already running
  if (bridgeEngine?.isActive()) {
    return {
      success: false,
      error: 'Bridge is already running',
      status: bridgeEngine.getStatus(),
    };
  }

  try {
    // Load auth token from environment or session
    const accessToken = process.env.CLAUDE_CODE_OAUTH_TOKEN ||
                       process.env.ANTHROPIC_API_KEY ||
                       body.accessToken;

    if (!accessToken) {
      return {
        success: false,
        error: 'Authentication required. Set ANTHROPIC_API_TOKEN or CLAUDE_CODE_OAUTH_TOKEN.',
      };
    }

    // Create bridge engine
    const config: Partial<BridgeConfig> = {
      dir: body.dir || process.cwd(),
      machineName: body.machineName || 'mRoute Web Bridge',
      maxSessions: body.maxSessions ?? 4,
      spawnMode: body.spawnMode ?? 'same-dir',
      verbose: body.verbose ?? false,
      sandbox: body.sandbox ?? false,
      apiBaseUrl: body.apiBaseUrl ?? 'https://api.anthropic.com',
      sessionIngressUrl: body.sessionIngressUrl ?? 'https://api.anthropic.com',
      bridgeId: crypto.randomUUID(),
      workerType: BRIDGE_WORKER_TYPE,
      environmentId: crypto.randomUUID(),
    };

    const engine = await createBridgeEngine(
      {
        dir: config.dir,
        machineName: config.machineName,
        apiBaseUrl: config.apiBaseUrl,
        sessionIngressUrl: config.sessionIngressUrl,
        maxSessions: config.maxSessions,
        spawnMode: config.spawnMode,
        verbose: config.verbose,
        sandbox: config.sandbox,
      },
      {
        createApiClient: (deps) => ({
          registerBridgeEnvironment: async (cfg) => {
            // Mock implementation - real implementation would call actual API
            const response = await fetch(`${cfg.apiBaseUrl}/v1/environments/bridge`, {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${accessToken}`,
                'Content-Type': 'application/json',
                'anthropic-version': '2023-06-01',
                'anthropic-beta': 'environments-2025-11-01',
              },
              body: JSON.stringify({
                machine_name: cfg.machineName,
                directory: cfg.dir,
                branch: cfg.branch,
                git_repo_url: cfg.gitRepoUrl,
                max_sessions: cfg.maxSessions,
                metadata: { worker_type: cfg.workerType },
              }),
            });

            if (!response.ok) {
              const error = await response.text();
              throw new Error(`Failed to register environment: ${error}`);
            }

            return response.tson();
          },
          pollForWork: async () => {
            // Mock - in real implementation would poll for work
            return null;
          },
          acknowledgeWork: async () => {},
          stopWork: async () => {},
          deregisterEnvironment: async () => {},
          sendPermissionResponseEvent: async () => {},
          archiveSession: async () => {},
          reconnectSession: async () => {},
          heartbeatWork: async () => ({ lease_extended: true, state: 'active' }),
        }),
        createSessionSpawner: () => ({
          spawn: (opts, dir) => {
            // Mock session spawner for web
            const startTime = Date.now();
            let status: import('@mroute/core/bridge').SessionDoneStatus = 'completed';

            const done = new Promise<import('@mroute/core/bridge').SessionDoneStatus>((resolve) => {
              setTimeout(() => resolve(status), 1000);
            });

            return {
              sessionId: opts.sessionId,
              done,
              activities: [],
              accessToken: opts.accessToken,
              lastStderr: [],
              currentActivity: null,
              kill: () => { status = 'interrupted'; },
              forceKill: () => { status = 'interrupted'; },
              writeStdin: () => {},
              updateAccessToken: (token) => {},
            };
          },
        }),
        getAccessToken: () => accessToken as string,
        onAuth401: async () => false,
        getTrustedDeviceToken: () => undefined,
        onDebug: (msg) => console.log(msg),
        runnerVersion: 'mroute-web-0.1.0',
        getGitBranch: async () => 'main',
        getGitRepoUrl: async () => null,
      }
    );

    // Start the bridge
    const result: BridgeResult = await engine.start();

    if (result.success) {
      setBridgeEngine(engine);

      const status = engine.getStatus();
      const { generateConnectionUrls } = await import('@mroute/core/bridge');
      const { connectUrl } = generateConnectionUrls(
        status.environmentId || '',
        body.claudeBaseUrl ?? 'https://claude.ai'
      );

      return {
        success: true,
        bridgeId: status.bridgeId,
        environmentId: status.environmentId,
        state: status.state,
        connectUrl,
        activeSessions: status.activeSessions,
        maxSessions: status.maxSessions,
      };
    } else {
      return {
        success: false,
        error: result.error,
      };
    }
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }
});
