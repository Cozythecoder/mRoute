/**
 * Type declarations for Real-time Updates System
 */

import type { RealtimeEventType, RealtimeEvent } from '../app/composables/useRealtime';

// Extend Nitro H3EventContext for WebSocket
export {};

declare module 'nitro' {
  interface Nitro {
    websocket?: {
      broadcast: (event: RealtimeEvent, rooms?: string[]) => void;
    };
  }
}

// WebSocket message types
export interface WebSocketAuthMessage {
  action: 'auth';
  token: string;
}

export interface WebSocketSubscribeMessage {
  action: 'subscribe' | 'unsubscribe';
  rooms: string[];
}

export interface WebSocketPingMessage {
  action: 'ping';
}

export type WebSocketClientMessage =
  | WebSocketAuthMessage
  | WebSocketSubscribeMessage
  | WebSocketPingMessage;

// Connection state for realtime composable
export interface RealtimeConnectionOptions {
  wsUrl?: string;
  sseUrl?: string;
  authToken?: string;
  autoReconnect?: boolean;
  reconnectDelay?: number;
  maxReconnectAttempts?: number;
  heartbeatInterval?: number;
  transport?: 'websocket' | 'sse' | 'auto';
  enablePollingFallback?: boolean;
  pollingInterval?: number;
}

// Re-export from composables
export type {
  RealtimeEventType,
  RealtimeEvent,
  RealtimeEventPayloads,
  RealtimeEventHandler,
  UnsubscribeFn,
  UseRealtimeOptions,
  RealtimeConnectionState
} from '../app/composables/useRealtime';

export type {
  AgentStatusEvent,
  AgentOutputEvent,
  WorkflowStatusEvent,
  JobProgressEvent,
  ActivityEvent
} from '../app/composables/useRealtimeAgents';

export type {
  ProviderStatusEvent
} from '../app/composables/useRealtimeProviders';
