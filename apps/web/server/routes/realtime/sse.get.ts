/**
 * Server-Sent Events (SSE) endpoint for real-time updates
 * Fallback for environments where WebSockets aren't available
 */

import { AgentManager } from '@mroute/core';
import { setGlobalBroadcaster, type RealtimeEvent } from '../../utils/realtime';

// Global agent manager instance
let agentManager: AgentManager | null = null;

function getAgentManager(): AgentManager {
  if (!agentManager) {
    agentManager = new AgentManager();
  }
  return agentManager;
}

// SSE event types
export type SSEEventType =
  | 'activity:new'
  | 'workflow:status'
  | 'agent:status'
  | 'agent:output'
  | 'provider:status'
  | 'job:progress'
  | 'chat:message'
  | 'notification'
  | 'system';

// Active SSE connections
interface SSEConnection {
  id: string;
  event: H3Event;
  subscriptions: Set<string>;
  lastActivity: number;
  controller: AbortController;
}

const connections = new Map<string, SSEConnection>();

// Event broadcaster for SSE
class SSEBroadcaster {
  broadcast(event: { type: SSEEventType; data: unknown }, targetRooms?: string[]) {
    const timestamp = Date.now();
    const message = `data: ${JSON.stringify({ ...event, timestamp })}\n\n`;

    for (const [id, conn] of connections) {
      // Check if connection is still active
      if (conn.controller.signal.aborted) {
        connections.delete(id);
        continue;
      }

      // If target rooms specified, only send to subscribed connections
      if (targetRooms && targetRooms.length > 0) {
        const hasSubscription = targetRooms.some(room => conn.subscriptions.has(room));
        if (!hasSubscription) continue;
      }

      try {
        conn.event.node.res.write(message);
        conn.lastActivity = timestamp;
      } catch {
        // Connection broken, clean up
        conn.controller.abort();
        connections.delete(id);
      }
    }
  }

  broadcastToRoom(room: string, event: { type: SSEEventType; data: unknown }) {
    this.broadcast(event, [room]);
  }
}

const broadcaster = new SSEBroadcaster();

// Agent manager event subscription
let agentEventsSubscribed = false;

function subscribeToAgentEvents() {
  if (agentEventsSubscribed) return;
  agentEventsSubscribed = true;

  const manager = getAgentManager();

  // Agent status changes
  manager.on('agent:status', ({ agentId, status, previousStatus }) => {
    broadcaster.broadcastToRoom(`agent:${agentId}`, {
      type: 'agent:status',
      data: { agentId, status, previousStatus }
    });

    broadcaster.broadcastToRoom('agents:all', {
      type: 'agent:status',
      data: { agentId, status, previousStatus }
    });
  });

  // Agent output
  manager.on('agent:output', ({ agentId, output }) => {
    broadcaster.broadcastToRoom(`agent:${agentId}`, {
      type: 'agent:output',
      data: { agentId, output }
    });
  });

  // Agent spawned
  manager.on('agent:spawned', ({ agentId, config }) => {
    broadcaster.broadcastToRoom('agents:all', {
      type: 'activity:new',
      data: {
        type: 'agent:spawned',
        agentId,
        name: config.name,
        agentType: config.type
      }
    });
  });

  // Agent completed
  manager.on('agent:completed', ({ agentId, result }) => {
    broadcaster.broadcastToRoom(`agent:${agentId}`, {
      type: 'workflow:status',
      data: { agentId, status: 'completed', result }
    });

    broadcaster.broadcastToRoom('agents:all', {
      type: 'agent:status',
      data: { agentId, status: 'completed' }
    });
  });

  // Agent failed
  manager.on('agent:failed', ({ agentId, error }) => {
    broadcaster.broadcastToRoom(`agent:${agentId}`, {
      type: 'workflow:status',
      data: { agentId, status: 'failed', error }
    });

    broadcaster.broadcastToRoom('agents:all', {
      type: 'agent:status',
      data: { agentId, status: 'failed', error }
    });
  });

  // Token usage updates
  manager.on('agent:tokenUsage', ({ agentId, usage }) => {
    broadcaster.broadcastToRoom(`agent:${agentId}`, {
      type: 'job:progress',
      data: {
        agentId,
        type: 'tokenUsage',
        usage
      }
    });
  });
}

subscribeToAgentEvents();

// Clean up stale connections periodically
setInterval(() => {
  const now = Date.now();
  const staleThreshold = 5 * 60 * 1000; // 5 minutes

  for (const [id, conn] of connections) {
    if (now - conn.lastActivity > staleThreshold || conn.controller.signal.aborted) {
      conn.controller.abort();
      connections.delete(id);
    }
  }
}, 60000); // Check every minute

export default defineEventHandler(async (event) => {
  // Validate subscription request
  const query = getQuery(event);
  const rooms = (query.rooms as string)?.split(',') || ['agents:all'];

  // Set SSE headers
  setResponseHeaders(event, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    'Connection': 'keep-alive',
    'X-Accel-Buffering': 'no', // Disable nginx buffering
  });

  // Send initial connection message
  event.node.res.write(`data: ${JSON.stringify({
    type: 'system',
    timestamp: Date.now(),
    data: { message: 'SSE connection established', rooms }
  })}\n\n`);

  // Create connection
  const connectionId = `sse-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  const controller = new AbortController();

  const connection: SSEConnection = {
    id: connectionId,
    event,
    subscriptions: new Set(rooms),
    lastActivity: Date.now(),
    controller
  };

  connections.set(connectionId, connection);

  // Handle client disconnect
  event.node.req.on('close', () => {
    controller.abort();
    connections.delete(connectionId);
    console.log(`[SSE] Connection closed: ${connectionId}`);
  });

  // Keep connection alive with periodic comments
  const keepAlive = setInterval(() => {
    if (controller.signal.aborted) {
      clearInterval(keepAlive);
      return;
    }

    try {
      event.node.res.write(':keepalive\n\n');
      connection.lastActivity = Date.now();
    } catch {
      controller.abort();
      connections.delete(connectionId);
      clearInterval(keepAlive);
    }
  }, 30000); // Send keepalive every 30 seconds

  // Wait for connection to close
  await new Promise<void>((resolve) => {
    controller.signal.addEventListener('abort', () => {
      clearInterval(keepAlive);
      resolve();
    });
  });
});

// Register global broadcaster for server-side use
setGlobalBroadcaster({
  broadcast: (event: RealtimeEvent, rooms?: string[]) => {
    broadcaster.broadcast(event as { type: SSEEventType; data: unknown }, rooms);
  },
  broadcastToRoom: (room: string, event: RealtimeEvent) => {
    broadcaster.broadcastToRoom(room, event as { type: SSEEventType; data: unknown });
  }
});
