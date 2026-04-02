/**
 * Nitro WebSocket Handler for Real-time Updates
 * Supports room-based subscriptions and event broadcasting
 */

import type { Peer } from 'crossws';
import type { H3Event } from 'h3';
import { AgentManager } from '@mroute/core';
import { setGlobalBroadcaster } from '../utils/realtime';

// Global agent manager instance for event subscription
let agentManager: AgentManager | null = null;

function getAgentManager(): AgentManager {
  if (!agentManager) {
    agentManager = new AgentManager();
  }
  return agentManager;
}

// WebSocket connection state per peer
interface ConnectionState {
  authenticated: boolean;
  userId?: string;
  subscriptions: Set<string>; // Room subscriptions
  lastPing: number;
}

// In-memory state storage (peer -> state)
const connectionStates = new Map<Peer, ConnectionState>();

// Event types that can be broadcast
export type RealtimeEventType =
  | 'activity:new'
  | 'workflow:status'
  | 'agent:status'
  | 'agent:output'
  | 'provider:status'
  | 'job:progress'
  | 'chat:message'
  | 'notification'
  | 'system';

// Realtime event structure
export interface RealtimeEvent {
  type: RealtimeEventType;
  timestamp: number;
  data: unknown;
  room?: string;
}

// Subscription message
interface SubscribeMessage {
  action: 'subscribe' | 'unsubscribe';
  rooms: string[];
}

// Auth message
interface AuthMessage {
  action: 'auth';
  token: string;
}

// Ping/pong
interface PingMessage {
  action: 'ping';
}

interface PongMessage {
  action: 'pong';
}

type ClientMessage = SubscribeMessage | AuthMessage | PingMessage | PongMessage;

// Global event broadcaster
class EventBroadcaster {
  private peers: Set<Peer> = new Set();

  addPeer(peer: Peer) {
    this.peers.add(peer);
  }

  removePeer(peer: Peer) {
    this.peers.delete(peer);
  }

  broadcast(event: RealtimeEvent, targetRooms?: string[]) {
    const message = JSON.stringify(event);

    for (const peer of this.peers) {
      const state = connectionStates.get(peer);
      if (!state || !state.authenticated) continue;

      // If target rooms specified, only send to subscribed peers
      if (targetRooms && targetRooms.length > 0) {
        const hasSubscription = targetRooms.some(room => state.subscriptions.has(room));
        if (!hasSubscription) continue;
      }

      try {
        peer.send(message);
      } catch {
        // Peer disconnected, will be cleaned up on next iteration
      }
    }
  }

  broadcastToRoom(room: string, event: RealtimeEvent) {
    const message = JSON.stringify({ ...event, room });

    for (const peer of this.peers) {
      const state = connectionStates.get(peer);
      if (!state || !state.authenticated) continue;
      if (!state.subscriptions.has(room)) continue;

      try {
        peer.send(message);
      } catch {
        // Peer disconnected
      }
    }
  }
}

const broadcaster = new EventBroadcaster();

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
      timestamp: Date.now(),
      data: { agentId, status, previousStatus }
    });

    // Also broadcast to global agents room
    broadcaster.broadcastToRoom('agents:all', {
      type: 'agent:status',
      timestamp: Date.now(),
      data: { agentId, status, previousStatus }
    });
  });

  // Agent output
  manager.on('agent:output', ({ agentId, output }) => {
    broadcaster.broadcastToRoom(`agent:${agentId}`, {
      type: 'agent:output',
      timestamp: Date.now(),
      data: { agentId, output }
    });
  });

  // Agent spawned
  manager.on('agent:spawned', ({ agentId, config }) => {
    broadcaster.broadcastToRoom('agents:all', {
      type: 'activity:new',
      timestamp: Date.now(),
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
      timestamp: Date.now(),
      data: { agentId, status: 'completed', result }
    });

    broadcaster.broadcastToRoom('agents:all', {
      type: 'agent:status',
      timestamp: Date.now(),
      data: { agentId, status: 'completed' }
    });
  });

  // Agent failed
  manager.on('agent:failed', ({ agentId, error }) => {
    broadcaster.broadcastToRoom(`agent:${agentId}`, {
      type: 'workflow:status',
      timestamp: Date.now(),
      data: { agentId, status: 'failed', error }
    });

    broadcaster.broadcastToRoom('agents:all', {
      type: 'agent:status',
      timestamp: Date.now(),
      data: { agentId, status: 'failed', error }
    });
  });

  // Token usage updates
  manager.on('agent:tokenUsage', ({ agentId, usage }) => {
    broadcaster.broadcastToRoom(`agent:${agentId}`, {
      type: 'job:progress',
      timestamp: Date.now(),
      data: {
        agentId,
        type: 'tokenUsage',
        usage
      }
    });
  });
}

// Initialize subscriptions
subscribeToAgentEvents();

export default defineWebSocketHandler({
  async open(peer: Peer) {
    // Initialize connection state
    connectionStates.set(peer, {
      authenticated: false,
      subscriptions: new Set(),
      lastPing: Date.now()
    });

    broadcaster.addPeer(peer);

    // Send welcome message
    peer.send(JSON.stringify({
      type: 'system',
      timestamp: Date.now(),
      data: { message: 'Connected to mRoute realtime server' }
    }));

    console.log(`[WebSocket] Client connected: ${peer.id}`);
  },

  async close(peer: Peer, event: { code: number; reason: string }) {
    connectionStates.delete(peer);
    broadcaster.removePeer(peer);

    console.log(`[WebSocket] Client disconnected: ${peer.id} (${event.code})`);
  },

  async error(peer: Peer, error: Error) {
    console.error(`[WebSocket] Error for peer ${peer.id}:`, error);
    connectionStates.delete(peer);
    broadcaster.removePeer(peer);
  },

  async message(peer: Peer, message: { text(): string | Promise<string>; json(): unknown | Promise<unknown> }) {
    const state = connectionStates.get(peer);
    if (!state) return;

    try {
      const data = await message.json() as ClientMessage;

      switch (data.action) {
        case 'auth': {
          // Simple token validation (extend with proper JWT in production)
          const token = (data as AuthMessage).token;
          if (validateToken(token)) {
            state.authenticated = true;
            state.userId = extractUserId(token);

            peer.send(JSON.stringify({
              type: 'system',
              timestamp: Date.now(),
              data: { message: 'Authenticated successfully' }
            }));
          } else {
            peer.send(JSON.stringify({
              type: 'system',
              timestamp: Date.now(),
              data: { message: 'Authentication failed', error: true }
            }));
            peer.close(1008, 'Authentication failed');
          }
          break;
        }

        case 'subscribe': {
          if (!state.authenticated) {
            peer.send(JSON.stringify({
              type: 'system',
              timestamp: Date.now(),
              data: { message: 'Not authenticated', error: true }
            }));
            return;
          }

          const rooms = (data as SubscribeMessage).rooms;
          for (const room of rooms) {
            state.subscriptions.add(room);
          }

          peer.send(JSON.stringify({
            type: 'system',
            timestamp: Date.now(),
            data: { message: `Subscribed to: ${rooms.join(', ')}` }
          }));
          break;
        }

        case 'unsubscribe': {
          const roomsToRemove = (data as SubscribeMessage).rooms;
          for (const room of roomsToRemove) {
            state.subscriptions.delete(room);
          }

          peer.send(JSON.stringify({
            type: 'system',
            timestamp: Date.now(),
            data: { message: `Unsubscribed from: ${roomsToRemove.join(', ')}` }
          }));
          break;
        }

        case 'ping': {
          state.lastPing = Date.now();
          peer.send(JSON.stringify({
            type: 'system',
            timestamp: Date.now(),
            data: { action: 'pong' }
          }));
          break;
        }

        default: {
          peer.send(JSON.stringify({
            type: 'system',
            timestamp: Date.now(),
            data: { message: 'Unknown action', error: true }
          }));
        }
      }
    } catch (err) {
      console.error('[WebSocket] Message handling error:', err);
      peer.send(JSON.stringify({
        type: 'system',
        timestamp: Date.now(),
        data: { message: 'Invalid message format', error: true }
      }));
    }
  }
});

// Token validation (placeholder - implement proper JWT validation)
function validateToken(token: string): boolean {
  // For development, accept any non-empty token
  // In production, validate JWT with proper secret
  return typeof token === 'string' && token.length > 0;
}

function extractUserId(token: string): string | undefined {
  // Placeholder - decode JWT payload in production
  return 'anonymous';
}

// HTTP API for broadcasting events (for internal use)
export function broadcastEvent(event: RealtimeEvent, rooms?: string[]) {
  broadcaster.broadcast(event, rooms);
}

export function broadcastToRoom(room: string, event: RealtimeEvent) {
  broadcaster.broadcastToRoom(room, event);
}

// Register global broadcaster for server-side use
setGlobalBroadcaster({
  broadcast: (event: RealtimeEvent, rooms?: string[]) => {
    broadcaster.broadcast(event, rooms);
  },
  broadcastToRoom: (room: string, event: RealtimeEvent) => {
    broadcaster.broadcastToRoom(room, event);
  }
});
