/**
 * Bridge types and interfaces for Remote Control functionality
 * Based on the CCR (Claude Code Remote) protocol
 */

// =============================================================================
// Session Types
// =============================================================================

/** Session activity types for tracking what a session is doing */
export type SessionActivityType = 'tool_start' | 'text' | 'result' | 'error' | 'idle';

/** Individual session activity entry */
export interface SessionActivity {
  type: SessionActivityType;
  summary: string;
  timestamp: number;
}

/** Session completion status */
export type SessionDoneStatus = 'completed' | 'failed' | 'interrupted';

/** Bridge session representation */
export interface BridgeSession {
  id: string;
  status: 'active' | 'completed' | 'failed' | 'interrupted';
  startTime: number;
  endTime?: number;
  activities: SessionActivity[];
  currentActivity: SessionActivity | null;
  accessToken?: string;
  url?: string;
  metadata?: Record<string, unknown>;
}

// =============================================================================
// Bridge Configuration
// =============================================================================

/** How the bridge chooses session working directories */
export type SpawnMode = 'single-session' | 'worktree' | 'same-dir';

/** Bridge configuration options */
export interface BridgeConfig {
  /** Working directory */
  dir: string;
  /** Machine name shown in claude.ai */
  machineName: string;
  /** Current git branch */
  branch: string;
  /** Git repository URL */
  gitRepoUrl: string | null;
  /** Maximum concurrent sessions */
  maxSessions: number;
  /** Session spawning mode */
  spawnMode: SpawnMode;
  /** Enable verbose logging */
  verbose: boolean;
  /** Enable sandbox mode */
  sandbox: boolean;
  /** Unique bridge instance ID */
  bridgeId: string;
  /** Worker type for filtering on claude.ai */
  workerType: string;
  /** Environment ID for reconnection */
  environmentId?: string;
  /** Backend-issued environment ID for re-registration */
  reuseEnvironmentId?: string;
  /** API base URL */
  apiBaseUrl: string;
  /** Session ingress URL for WebSocket/SSE */
  sessionIngressUrl: string;
  /** Debug file path */
  debugFile?: string;
  /** Per-session timeout in ms (default: 24 hours) */
  sessionTimeoutMs?: number;
}

// =============================================================================
// Work/Environment Types
// =============================================================================

/** Work data from the environments API */
export interface WorkData {
  type: 'session' | 'healthcheck';
  id: string;
}

/** Work response from polling */
export interface WorkResponse {
  id: string;
  type: 'work';
  environment_id: string;
  state: string;
  data: WorkData;
  secret: string; // base64url-encoded JSON
  created_at: string;
}

/** Decoded work secret */
export interface WorkSecret {
  version: number;
  session_ingress_token: string;
  api_base_url: string;
  sources: Array<{
    type: string;
    git_info?: {
      type: string;
      repo: string;
      ref?: string;
      token?: string;
    };
  }>;
  auth: Array<{ type: string; token: string }>;
  claude_code_args?: Record<string, string> | null;
  mcp_config?: unknown | null;
  environment_variables?: Record<string, string> | null;
  /** Whether to use CCR v2 protocol */
  use_code_sessions?: boolean;
}

// =============================================================================
// Bridge State
// =============================================================================

/** Current bridge connection state */
export type BridgeState = 'idle' | 'connecting' | 'connected' | 'reconnecting' | 'failed' | 'stopped';

/** Bridge status information */
export interface BridgeStatus {
  state: BridgeState;
  bridgeId: string;
  environmentId?: string;
  connectUrl?: string;
  sessionUrl?: string;
  activeSessions: number;
  maxSessions: number;
  error?: string;
  lastActivity?: number;
}

/** Complete bridge state including sessions */
export interface BridgeStateFull {
  status: BridgeStatus;
  sessions: BridgeSession[];
  config: BridgeConfig;
}

// =============================================================================
// API Client Types
// =============================================================================

/** Permission response event for tool approval */
export interface PermissionResponseEvent {
  type: 'control_response';
  response: {
    subtype: 'success';
    request_id: string;
    response: Record<string, unknown>;
  };
}

/** Bridge API client interface */
export interface BridgeApiClient {
  registerBridgeEnvironment(config: BridgeConfig): Promise<{
    environment_id: string;
    environment_secret: string;
  }>;
  pollForWork(
    environmentId: string,
    environmentSecret: string,
    signal?: AbortSignal,
    reclaimOlderThanMs?: number
  ): Promise<WorkResponse | null>;
  acknowledgeWork(
    environmentId: string,
    workId: string,
    sessionToken: string
  ): Promise<void>;
  stopWork(environmentId: string, workId: string, force: boolean): Promise<void>;
  deregisterEnvironment(environmentId: string): Promise<void>;
  sendPermissionResponseEvent(
    sessionId: string,
    event: PermissionResponseEvent,
    sessionToken: string
  ): Promise<void>;
  archiveSession(sessionId: string): Promise<void>;
  reconnectSession(environmentId: string, sessionId: string): Promise<void>;
  heartbeatWork(
    environmentId: string,
    workId: string,
    sessionToken: string
  ): Promise<{ lease_extended: boolean; state: string }>;
}

// =============================================================================
// Session Spawner Types
// =============================================================================

/** Options for spawning a new session */
export interface SessionSpawnOptions {
  sessionId: string;
  sdkUrl: string;
  accessToken: string;
  useCcrV2?: boolean;
  workerEpoch?: number;
  onFirstUserMessage?: (text: string) => void;
}

/** Session handle for managing a running session */
export interface SessionHandle {
  sessionId: string;
  done: Promise<SessionDoneStatus>;
  kill(): void;
  forceKill(): void;
  activities: SessionActivity[];
  currentActivity: SessionActivity | null;
  accessToken: string;
  lastStderr: string[];
  writeStdin(data: string): void;
  updateAccessToken(token: string): void;
}

/** Session spawner interface */
export interface SessionSpawner {
  spawn(opts: SessionSpawnOptions, dir: string): SessionHandle;
}

// =============================================================================
// Transport Types
// =============================================================================

/** Supported transport types */
export type TransportType = 'websocket' | 'sse';

/** Transport configuration */
export interface TransportConfig {
  type: TransportType;
  url: string;
  reconnectInterval?: number;
  maxReconnectAttempts?: number;
}

/** Message handler for transport */
export type MessageHandler = (message: unknown) => void | Promise<void>;

/** Transport interface for WebSocket/SSE */
export interface BridgeTransport {
  connect(): Promise<void>;
  disconnect(): void;
  send(message: unknown): Promise<void>;
  onMessage(handler: MessageHandler): void;
  isConnected(): boolean;
}

// =============================================================================
// OAuth & Auth Types
// =============================================================================

/** OAuth token response */
export interface OAuthTokenResponse {
  access_token: string;
  refresh_token?: string;
  expires_in?: number;
  token_type: string;
}

/** Trusted device token storage */
export interface TrustedDeviceInfo {
  token: string;
  createdAt: number;
  expiresAt?: number;
  deviceName: string;
}

/** Authentication state */
export interface AuthState {
  accessToken?: string;
  refreshToken?: string;
  expiresAt?: number;
  trustedDevice?: TrustedDeviceInfo;
}

// =============================================================================
// Event Types
// =============================================================================

/** Bridge event types */
export type BridgeEventType =
  | 'state_change'
  | 'session_start'
  | 'session_end'
  | 'session_activity'
  | 'error'
  | 'permission_request';

/** Bridge event */
export interface BridgeEvent {
  type: BridgeEventType;
  timestamp: number;
  data: unknown;
}

/** Event listener */
export type BridgeEventListener = (event: BridgeEvent) => void;

// =============================================================================
// Constants
// =============================================================================

/** Default session timeout: 24 hours */
export const DEFAULT_SESSION_TIMEOUT_MS = 24 * 60 * 60 * 1000;

/** Default reconnect interval: 5 seconds */
export const DEFAULT_RECONNECT_INTERVAL_MS = 5000;

/** Default max reconnect attempts */
export const DEFAULT_MAX_RECONNECT_ATTEMPTS = 10;

/** Beta header for API calls */
export const BRIDGE_BETA_HEADER = 'environments-2025-11-01';

/** Bridge-related error messages */
export const BRIDGE_LOGIN_INSTRUCTION =
  'Remote Control is only available with claude.ai subscriptions. Please sign in with your claude.ai account.';

export const BRIDGE_LOGIN_ERROR =
  'Error: You must be logged in to use Remote Control.\n\n' + BRIDGE_LOGIN_INSTRUCTION;

export const REMOTE_CONTROL_DISCONNECTED_MSG = 'Remote Control disconnected.';

/** Worker type for bridge identification */
export const BRIDGE_WORKER_TYPE = 'mroute_bridge';

// =============================================================================
// Utility Types
// =============================================================================

/** Bridge operation result */
export interface BridgeResult<T = void> {
  success: boolean;
  data?: T;
  error?: string;
}

/** QR code data for connection */
export interface QRCodeData {
  url: string;
  qrText: string;
  expiresAt?: number;
}
