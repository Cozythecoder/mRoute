/**
 * Realtime broadcasting utility for server-side use
 * Allows any API endpoint to broadcast real-time events
 */

import type { H3Event } from 'h3';
import type { RealtimeEvent, RealtimeEventType } from '../routes/_ws';

// Re-export types
export type { RealtimeEvent, RealtimeEventType };

// Internal broadcaster state (shared with _ws.ts via global)
declare global {
  var __realtimeBroadcaster: {
    broadcast: (event: RealtimeEvent, rooms?: string[]) => void;
    broadcastToRoom: (room: string, event: RealtimeEvent) => void;
  } | undefined;
}

/**
 * Broadcast an event to all connected clients or specific rooms
 */
export function broadcastEvent(
  event: Omit<RealtimeEvent, 'timestamp'>,
  rooms?: string[]
): void {
  const fullEvent: RealtimeEvent = {
    ...event,
    timestamp: Date.now()
  };

  if (globalThis.__realtimeBroadcaster) {
    globalThis.__realtimeBroadcaster.broadcast(fullEvent, rooms);
  }

  // Also broadcast via SSE broadcaster if available
  // (handled via separate import to avoid circular deps)
}

/**
 * Broadcast to a specific room
 */
export function broadcastToRoom(
  room: string,
  event: Omit<RealtimeEvent, 'timestamp' | 'room'>
): void {
  const fullEvent: RealtimeEvent = {
    ...event,
    room,
    timestamp: Date.now()
  };

  if (globalThis.__realtimeBroadcaster) {
    globalThis.__realtimeBroadcaster.broadcastToRoom(room, fullEvent);
  }
}

/**
 * Broadcast agent status change
 */
export function broadcastAgentStatus(
  agentId: string,
  status: string,
  previousStatus?: string,
  error?: { message: string; code?: string }
): void {
  broadcastToRoom(`agent:${agentId}`, {
    type: 'agent:status',
    data: { agentId, status, previousStatus, error }
  });

  broadcastToRoom('agents:all', {
    type: 'agent:status',
    data: { agentId, status, previousStatus, error }
  });
}

/**
 * Broadcast agent output
 */
export function broadcastAgentOutput(
  agentId: string,
  output: {
    type: 'stdout' | 'stderr' | 'system' | 'result' | 'error';
    content: string;
    timestamp: number;
    sequence: number;
  }
): void {
  broadcastToRoom(`agent:${agentId}`, {
    type: 'agent:output',
    data: { agentId, output }
  });
}

/**
 * Broadcast workflow status change
 */
export function broadcastWorkflowStatus(
  workflowId: string,
  status: 'pending' | 'running' | 'completed' | 'failed' | 'cancelled',
  data?: {
    result?: unknown;
    error?: { message: string; code?: string };
    progress?: { current: number; total: number };
  }
): void {
  broadcastToRoom(`workflow:${workflowId}`, {
    type: 'workflow:status',
    data: { workflowId, status, ...data }
  });
}

/**
 * Broadcast provider status change
 */
export function broadcastProviderStatus(
  provider: string,
  status: 'healthy' | 'unhealthy' | 'unknown' | 'connecting',
  details?: {
    latency?: number;
    error?: string;
  }
): void {
  broadcastToRoom('providers:all', {
    type: 'provider:status',
    data: { provider, status, ...details }
  });

  broadcastToRoom(`provider:${provider}`, {
    type: 'provider:status',
    data: { provider, status, ...details }
  });
}

/**
 * Broadcast job progress update
 */
export function broadcastJobProgress(
  jobId: string,
  progress: {
    current: number;
    total: number;
    message?: string;
  }
): void {
  broadcastToRoom(`job:${jobId}`, {
    type: 'job:progress',
    data: { jobId, ...progress }
  });
}

/**
 * Broadcast new activity
 */
export function broadcastActivity(
  type: string,
  data: {
    agentId?: string;
    name?: string;
    message?: string;
    metadata?: Record<string, unknown>;
  }
): void {
  broadcastToRoom('activity:all', {
    type: 'activity:new',
    data: { type, ...data }
  });
}

/**
 * Broadcast chat message
 */
export function broadcastChatMessage(
  conversationId: string,
  message: {
    messageId: string;
    role: 'user' | 'assistant' | 'system';
    content: string;
  }
): void {
  broadcastToRoom(`chat:${conversationId}`, {
    type: 'chat:message',
    data: {
      ...message,
      conversationId,
      timestamp: Date.now()
    }
  });
}

/**
 * Broadcast notification
 */
export function broadcastNotification(
  notification: {
    id: string;
    type: 'info' | 'success' | 'warning' | 'error';
    title: string;
    message: string;
    data?: Record<string, unknown>;
  },
  targetRooms?: string[]
): void {
  const rooms = targetRooms || ['notifications:all'];
  broadcastEvent(
    {
      type: 'notification',
      data: notification
    },
    rooms
  );
}

// Helper to set up broadcaster from _ws.ts
export function setGlobalBroadcaster(broadcaster: {
  broadcast: (event: RealtimeEvent, rooms?: string[]) => void;
  broadcastToRoom: (room: string, event: RealtimeEvent) => void;
}): void {
  globalThis.__realtimeBroadcaster = broadcaster;
}
