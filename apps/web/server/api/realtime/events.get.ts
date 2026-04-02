/**
 * HTTP Polling endpoint for real-time events
 * Provides event history for clients using polling fallback
 */

import { AgentManager } from '@mroute/core';

// Global agent manager instance
let agentManager: AgentManager | null = null;

function getAgentManager(): AgentManager {
  if (!agentManager) {
    agentManager = new AgentManager();
  }
  return agentManager;
}

// In-memory event buffer (circular buffer of last N events)
const MAX_EVENTS = 1000;
const eventBuffer: Array<{
  id: string;
  timestamp: number;
  type: string;
  data: unknown;
  rooms: string[];
}> = [];

// Track agent events
let eventsSubscribed = false;

function subscribeToEvents() {
  if (eventsSubscribed) return;
  eventsSubscribed = true;

  const manager = getAgentManager();

  // Helper to add event to buffer
  function addEvent(type: string, data: unknown, rooms: string[]) {
    const event = {
      id: `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      timestamp: Date.now(),
      type,
      data,
      rooms
    };

    eventBuffer.push(event);

    // Trim buffer if too large
    if (eventBuffer.length > MAX_EVENTS) {
      eventBuffer.shift();
    }
  }

  // Agent status changes
  manager.on('agent:status', ({ agentId, status, previousStatus }) => {
    addEvent('agent:status', { agentId, status, previousStatus }, [
      `agent:${agentId}`,
      'agents:all'
    ]);
  });

  // Agent output
  manager.on('agent:output', ({ agentId, output }) => {
    addEvent('agent:output', { agentId, output }, [`agent:${agentId}`]);
  });

  // Agent spawned
  manager.on('agent:spawned', ({ agentId, config }) => {
    addEvent('activity:new', {
      type: 'agent:spawned',
      agentId,
      name: config.name,
      agentType: config.type
    }, ['agents:all']);
  });

  // Agent completed
  manager.on('agent:completed', ({ agentId, result }) => {
    addEvent('workflow:status', { agentId, status: 'completed', result }, [
      `agent:${agentId}`,
      'agents:all'
    ]);
  });

  // Agent failed
  manager.on('agent:failed', ({ agentId, error }) => {
    addEvent('workflow:status', { agentId, status: 'failed', error }, [
      `agent:${agentId}`,
      'agents:all'
    ]);
  });

  // Token usage
  manager.on('agent:tokenUsage', ({ agentId, usage }) => {
    addEvent('job:progress', {
      agentId,
      type: 'tokenUsage',
      usage
    }, [`agent:${agentId}`]);
  });
}

subscribeToEvents();

// Clean old events periodically (keep last 24 hours)
setInterval(() => {
  const cutoff = Date.now() - 24 * 60 * 60 * 1000;
  while (eventBuffer.length > 0 && eventBuffer[0]!.timestamp < cutoff) {
    eventBuffer.shift();
  }
}, 60000);

export default defineEventHandler(async (event) => {
  const query = getQuery(event);
  const rooms = (query.rooms as string)?.split(',') || ['agents:all'];
  const since = query.since ? parseInt(query.since as string, 10) : undefined;
  const limit = query.limit ? Math.min(parseInt(query.limit as string, 10), 100) : 50;

  // Filter events by room and time
  let events = eventBuffer.filter(event => {
    // Check room membership
    const inRoom = event.rooms.some(room => rooms.includes(room));
    if (!inRoom) return false;

    // Check time filter
    if (since && event.timestamp <= since) return false;

    return true;
  });

  // Sort by timestamp (newest last for proper ordering)
  events = events.sort((a, b) => a.timestamp - b.timestamp);

  // Apply limit
  if (events.length > limit) {
    events = events.slice(events.length - limit);
  }

  return {
    events: events.map(e => ({
      type: e.type,
      timestamp: e.timestamp,
      data: e.data
    })),
    count: events.length,
    timestamp: Date.now()
  };
});
