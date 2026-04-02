/**
 * Bridge API client for communicating with claude.ai environments API
 */

import type {
  BridgeApiClient,
  BridgeConfig,
  WorkResponse,
  PermissionResponseEvent,
} from './types.js';
import {
  BRIDGE_LOGIN_INSTRUCTION,
  BRIDGE_BETA_HEADER,
} from './types.js';

/** Dependencies for creating the API client */
export interface BridgeApiClientDeps {
  /** Base URL for API calls */
  baseUrl: string;
  /** Function to get current access token */
  getAccessToken: () => string | undefined;
  /** Runner version string */
  runnerVersion: string;
  /** Optional debug callback */
  onDebug?: (msg: string) => void;
  /** Optional auth 401 handler for token refresh */
  onAuth401?: (staleAccessToken: string) => Promise<boolean>;
  /** Optional trusted device token getter */
  getTrustedDeviceToken?: () => string | undefined;
}

/** Fatal bridge errors that shouldn't be retried */
export class BridgeFatalError extends Error {
  readonly status: number;
  readonly errorType: string | undefined;

  constructor(message: string, status: number, errorType?: string) {
    super(message);
    this.name = 'BridgeFatalError';
    this.status = status;
    this.errorType = errorType;
  }
}

/** Safe ID pattern for URL interpolation */
const SAFE_ID_PATTERN = /^[a-zA-Z0-9_-]+$/;

/**
 * Validate that a server-provided ID is safe for URL interpolation
 */
export function validateBridgeId(id: string, label: string): string {
  if (!id || !SAFE_ID_PATTERN.test(id)) {
    throw new Error(`Invalid ${label}: contains unsafe characters`);
  }
  return id;
}

/**
 * Check if error type indicates session/environment expiry
 */
export function isExpiredErrorType(errorType: string | undefined): boolean {
  if (!errorType) return false;
  return errorType.includes('expired') || errorType.includes('lifetime');
}

/**
 * Create a bridge API client
 */
export function createBridgeApiClient(deps: BridgeApiClientDeps): BridgeApiClient {
  let consecutiveEmptyPolls = 0;
  const EMPTY_POLL_LOG_INTERVAL = 100;

  function debug(msg: string): void {
    deps.onDebug?.(msg);
  }

  function getHeaders(accessToken: string): Record<string, string> {
    const headers: Record<string, string> = {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      'anthropic-version': '2023-06-01',
      'anthropic-beta': BRIDGE_BETA_HEADER,
      'x-environment-runner-version': deps.runnerVersion,
    };

    const deviceToken = deps.getTrustedDeviceToken?.();
    if (deviceToken) {
      headers['X-Trusted-Device-Token'] = deviceToken;
    }

    return headers;
  }

  function resolveAuth(): string {
    const accessToken = deps.getAccessToken();
    if (!accessToken) {
      throw new Error(BRIDGE_LOGIN_INSTRUCTION);
    }
    return accessToken;
  }

  async function makeRequest<T>(
    url: string,
    options: RequestInit,
    context: string
  ): Promise<{ status: number; data: T }> {
    const accessToken = resolveAuth();
    const headers = {
      ...getHeaders(accessToken),
      ...(options.headers || {}),
    };

    const response = await fetch(url, {
      ...options,
      headers,
    });

    // Handle 401 with token refresh
    if (response.status === 401 && deps.onAuth401) {
      debug(`[bridge:api] ${context}: 401 received, attempting token refresh`);
      const refreshed = await deps.onAuth401(accessToken);
      if (refreshed) {
        debug(`[bridge:api] ${context}: Token refreshed, retrying request`);
        const newToken = resolveAuth();
        const retryResponse = await fetch(url, {
          ...options,
          headers: {
            ...getHeaders(newToken),
            ...(options.headers || {}),
          },
        });

        if (retryResponse.status !== 401) {
          const data = await parseResponse<T>(retryResponse);
          return { status: retryResponse.status, data };
        }
        debug(`[bridge:api] ${context}: Retry after refresh also got 401`);
      } else {
        debug(`[bridge:api] ${context}: Token refresh failed`);
      }
    }

    const data = await parseResponse<T>(response);
    return { status: response.status, data };
  }

  async function parseResponse<T>(response: Response): Promise<T> {
    const text = await response.text();
    if (!text) return null as T;
    try {
      return JSON.parse(text) as T;
    } catch {
      return text as T;
    }
  }

  function handleErrorStatus(
    status: number,
    data: unknown,
    context: string
  ): void {
    if (status === 200 || status === 204) return;

    const detail = extractErrorDetail(data);
    const errorType = extractErrorTypeFromData(data);

    switch (status) {
      case 401:
        throw new BridgeFatalError(
          `${context}: Authentication failed (401)${detail ? `: ${detail}` : ''}. ${BRIDGE_LOGIN_INSTRUCTION}`,
          401,
          errorType
        );
      case 403:
        throw new BridgeFatalError(
          isExpiredErrorType(errorType)
            ? 'Remote Control session has expired. Please restart bridge.'
            : `${context}: Access denied (403)${detail ? `: ${detail}` : ''}. Check your organization permissions.`,
          403,
          errorType
        );
      case 404:
        throw new BridgeFatalError(
          detail ??
            `${context}: Not found (404). Remote Control may not be available for this organization.`,
          404,
          errorType
        );
      case 410:
        throw new BridgeFatalError(
          detail ??
            'Remote Control session has expired. Please restart bridge.',
          410,
          errorType ?? 'environment_expired'
        );
      case 429:
        throw new Error(
          `${context}: Rate limited (429). Polling too frequently.`
        );
      default:
        throw new Error(
          `${context}: Failed with status ${status}${detail ? `: ${detail}` : ''}`
        );
    }
  }

  return {
    async registerBridgeEnvironment(config: BridgeConfig) {
      debug(`[bridge:api] POST /v1/environments/bridge bridgeId=${config.bridgeId}`);

      const response = await makeRequest<{
        environment_id: string;
        environment_secret: string;
      }>(
        `${deps.baseUrl}/v1/environments/bridge`,
        {
          method: 'POST',
          body: JSON.stringify({
            machine_name: config.machineName,
            directory: config.dir,
            branch: config.branch,
            git_repo_url: config.gitRepoUrl,
            max_sessions: config.maxSessions,
            metadata: { worker_type: config.workerType },
            ...(config.reuseEnvironmentId && {
              environment_id: config.reuseEnvironmentId,
            }),
          }),
        },
        'Registration'
      );

      handleErrorStatus(response.status, response.data, 'Registration');
      debug(
        `[bridge:api] POST /v1/environments/bridge -> ${response.status} environment_id=${response.data.environment_id}`
      );
      return response.data;
    },

    async pollForWork(
      environmentId: string,
      environmentSecret: string,
      signal?: AbortSignal,
      reclaimOlderThanMs?: number
    ) {
      validateBridgeId(environmentId, 'environmentId');

      const prevEmptyPolls = consecutiveEmptyPolls;
      consecutiveEmptyPolls = 0;

      const params = reclaimOlderThanMs !== undefined
        ? `?reclaim_older_than_ms=${reclaimOlderThanMs}`
        : '';

      try {
        const response = await fetch(
          `${deps.baseUrl}/v1/environments/${environmentId}/work/poll${params}`,
          {
            method: 'GET',
            headers: getHeaders(environmentSecret),
            signal,
          }
        );

        const data = await parseResponse<WorkResponse | null>(response);
        handleErrorStatus(response.status, data, 'Poll');

        if (!data) {
          consecutiveEmptyPolls = prevEmptyPolls + 1;
          if (
            consecutiveEmptyPolls === 1 ||
            consecutiveEmptyPolls % EMPTY_POLL_LOG_INTERVAL === 0
          ) {
            debug(
              `[bridge:api] GET .../work/poll -> ${response.status} (no work, ${consecutiveEmptyPolls} consecutive empty polls)`
            );
          }
          return null;
        }

        debug(
          `[bridge:api] GET .../work/poll -> ${response.status} workId=${data.id} type=${data.data?.type}${data.data?.id ? ` sessionId=${data.data.id}` : ''}`
        );
        return data;
      } catch (err) {
        if (err instanceof BridgeFatalError) throw err;
        throw new Error(`Poll failed: ${err instanceof Error ? err.message : String(err)}`);
      }
    },

    async acknowledgeWork(environmentId: string, workId: string, sessionToken: string) {
      validateBridgeId(environmentId, 'environmentId');
      validateBridgeId(workId, 'workId');

      debug(`[bridge:api] POST .../work/${workId}/ack`);

      const response = await fetch(
        `${deps.baseUrl}/v1/environments/${environmentId}/work/${workId}/ack`,
        {
          method: 'POST',
          headers: getHeaders(sessionToken),
          body: JSON.stringify({}),
        }
      );

      const data = await parseResponse<unknown>(response);
      handleErrorStatus(response.status, data, 'Acknowledge');
      debug(`[bridge:api] POST .../work/${workId}/ack -> ${response.status}`);
    },

    async stopWork(environmentId: string, workId: string, force: boolean) {
      validateBridgeId(environmentId, 'environmentId');
      validateBridgeId(workId, 'workId');

      debug(`[bridge:api] POST .../work/${workId}/stop force=${force}`);

      const response = await makeRequest<unknown>(
        `${deps.baseUrl}/v1/environments/${environmentId}/work/${workId}/stop`,
        {
          method: 'POST',
          body: JSON.stringify({ force }),
        },
        'StopWork'
      );

      handleErrorStatus(response.status, response.data, 'StopWork');
      debug(`[bridge:api] POST .../work/${workId}/stop -> ${response.status}`);
    },

    async deregisterEnvironment(environmentId: string) {
      validateBridgeId(environmentId, 'environmentId');

      debug(`[bridge:api] DELETE /v1/environments/bridge/${environmentId}`);

      const response = await makeRequest<unknown>(
        `${deps.baseUrl}/v1/environments/bridge/${environmentId}`,
        {
          method: 'DELETE',
        },
        'Deregister'
      );

      handleErrorStatus(response.status, response.data, 'Deregister');
      debug(
        `[bridge:api] DELETE /v1/environments/bridge/${environmentId} -> ${response.status}`
      );
    },

    async archiveSession(sessionId: string) {
      validateBridgeId(sessionId, 'sessionId');

      debug(`[bridge:api] POST /v1/sessions/${sessionId}/archive`);

      const response = await makeRequest<unknown>(
        `${deps.baseUrl}/v1/sessions/${sessionId}/archive`,
        {
          method: 'POST',
          body: JSON.stringify({}),
        },
        'ArchiveSession'
      );

      // 409 = already archived (idempotent, not an error)
      if (response.status === 409) {
        debug(
          `[bridge:api] POST /v1/sessions/${sessionId}/archive -> 409 (already archived)`
        );
        return;
      }

      handleErrorStatus(response.status, response.data, 'ArchiveSession');
      debug(
        `[bridge:api] POST /v1/sessions/${sessionId}/archive -> ${response.status}`
      );
    },

    async reconnectSession(environmentId: string, sessionId: string) {
      validateBridgeId(environmentId, 'environmentId');
      validateBridgeId(sessionId, 'sessionId');

      debug(
        `[bridge:api] POST /v1/environments/${environmentId}/bridge/reconnect session_id=${sessionId}`
      );

      const response = await makeRequest<unknown>(
        `${deps.baseUrl}/v1/environments/${environmentId}/bridge/reconnect`,
        {
          method: 'POST',
          body: JSON.stringify({ session_id: sessionId }),
        },
        'ReconnectSession'
      );

      handleErrorStatus(response.status, response.data, 'ReconnectSession');
      debug(`[bridge:api] POST .../bridge/reconnect -> ${response.status}`);
    },

    async heartbeatWork(environmentId: string, workId: string, sessionToken: string) {
      validateBridgeId(environmentId, 'environmentId');
      validateBridgeId(workId, 'workId');

      debug(`[bridge:api] POST .../work/${workId}/heartbeat`);

      const response = await fetch(
        `${deps.baseUrl}/v1/environments/${environmentId}/work/${workId}/heartbeat`,
        {
          method: 'POST',
          headers: getHeaders(sessionToken),
          body: JSON.stringify({}),
        }
      );

      const data = await parseResponse<{
        lease_extended: boolean;
        state: string;
        last_heartbeat: string;
        ttl_seconds: number;
      }>(response);

      handleErrorStatus(response.status, data, 'Heartbeat');
      debug(
        `[bridge:api] POST .../work/${workId}/heartbeat -> ${response.status} lease_extended=${data.lease_extended} state=${data.state}`
      );
      return data;
    },

    async sendPermissionResponseEvent(
      sessionId: string,
      event: PermissionResponseEvent,
      sessionToken: string
    ) {
      validateBridgeId(sessionId, 'sessionId');

      debug(
        `[bridge:api] POST /v1/sessions/${sessionId}/events type=${event.type}`
      );

      const response = await fetch(
        `${deps.baseUrl}/v1/sessions/${sessionId}/events`,
        {
          method: 'POST',
          headers: getHeaders(sessionToken),
          body: JSON.stringify({ events: [event] }),
        }
      );

      const data = await parseResponse<unknown>(response);
      handleErrorStatus(
        response.status,
        data,
        'SendPermissionResponseEvent'
      );
      debug(
        `[bridge:api] POST /v1/sessions/${sessionId}/events -> ${response.status}`
      );
    },
  };
}

function extractErrorDetail(data: unknown): string | undefined {
  if (data && typeof data === 'object') {
    if ('message' in data && typeof data.message === 'string') {
      return data.message;
    }
    if ('error' in data && data.error && typeof data.error === 'object') {
      const err = data.error as Record<string, unknown>;
      if ('message' in err && typeof err.message === 'string') {
        return err.message;
      }
    }
  }
  return undefined;
}

function extractErrorTypeFromData(data: unknown): string | undefined {
  if (data && typeof data === 'object') {
    if (
      'error' in data &&
      data.error &&
      typeof data.error === 'object' &&
      'type' in data.error &&
      typeof data.error.type === 'string'
    ) {
      return data.error.type;
    }
  }
  return undefined;
}
