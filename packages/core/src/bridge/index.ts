/**
 * Bridge module - Remote Control functionality for mRoute
 * Provides CCR v2 protocol support for remote control from claude.ai
 */

// Types
export type {
  SessionActivity,
  SessionActivityType,
  SessionDoneStatus,
  BridgeSession,
  BridgeConfig,
  SpawnMode,
  WorkData,
  WorkResponse,
  WorkSecret,
  BridgeState,
  BridgeStatus,
  BridgeStateFull,
  PermissionResponseEvent,
  BridgeApiClient,
  SessionSpawnOptions,
  SessionHandle,
  SessionSpawner,
  TransportType,
  TransportConfig,
  MessageHandler,
  BridgeTransport,
  OAuthTokenResponse,
  TrustedDeviceInfo,
  AuthState,
  BridgeEvent,
  BridgeEventType,
  BridgeEventListener,
  BridgeResult,
  QRCodeData,
} from './types.js';

// Constants
export {
  DEFAULT_SESSION_TIMEOUT_MS,
  DEFAULT_RECONNECT_INTERVAL_MS,
  DEFAULT_MAX_RECONNECT_ATTEMPTS,
  BRIDGE_BETA_HEADER,
  BRIDGE_LOGIN_INSTRUCTION,
  BRIDGE_LOGIN_ERROR,
  REMOTE_CONTROL_DISCONNECTED_MSG,
  BRIDGE_WORKER_TYPE,
} from './types.js';

// State Manager
export { BridgeStateManager } from './state-manager.js';

// API Client
export {
  createBridgeApiClient,
  BridgeFatalError,
  validateBridgeId,
  isExpiredErrorType,
} from './api-client.js';
export type { BridgeApiClientDeps } from './api-client.js';

// Bridge Engine
export {
  BridgeEngine,
  createBridgeEngine,
} from './engine.js';
export type { BridgeEngineDeps } from './engine.js';

// Session Spawner
export {
  createSessionSpawner,
  safeFilenameId,
} from './session-spawner.js';
export type {
  SessionSpawnerDeps,
  PermissionRequest as SpawnerPermissionRequest,
} from './session-spawner.js';

// QR Code
export {
  generateQRCodeASCII,
  generateQRCodeText,
  generateQRCodeSVG,
  generateQRCodeDataURL,
  generateConnectionUrls,
} from './qrcode.js';
export type { QRCodeOptions } from './qrcode.js';
