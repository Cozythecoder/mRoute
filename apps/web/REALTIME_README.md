# Real-time Updates System

A comprehensive WebSocket/SSE-based real-time update system for mRoute with automatic fallback to HTTP polling.

## Features

- **WebSocket** (Primary): Full-duplex communication with room-based subscriptions
- **SSE** (Fallback): Server-Sent Events for unidirectional updates
- **HTTP Polling** (Last Resort): Configurable polling interval when WebSocket/SSE unavailable
- **Automatic Reconnection**: Configurable retry with exponential backoff
- **Room-based Subscriptions**: Subscribe to specific events (per-agent, per-workflow, global)

## Architecture

```
┌─────────────┐     WebSocket/SSE     ┌─────────────┐
│   Client    │◄────────────────────►│   Server    │
│  (Vue/Nuxt) │                       │  (Nitro)    │
└─────────────┘                       └─────────────┘
        │                                    │
        │        HTTP Polling (fallback)     │
        └────────────────────────────────────┘
```

## Server Components

### WebSocket Handler (`server/routes/_ws.ts`)
- Room-based subscriptions
- Authentication support
- Heartbeat/ping-pong
- Event broadcasting to rooms

### SSE Handler (`server/routes/realtime/sse.get.ts`)
- Event stream endpoint
- Room filtering via query params
- Keepalive comments

### Polling API (`server/api/realtime/events.get.ts`)
- REST endpoint for event history
- Time-based filtering
- Room-based filtering

### Broadcasting Utility (`server/utils/realtime.ts`)
- Helper functions for server-side broadcasting
- Agent status changes
- Provider health updates
- Activity broadcasts

## Client Components

### Core Composable (`app/composables/useRealtime.ts`)
```typescript
const realtime = useRealtime({
  autoReconnect: true,
  enablePollingFallback: true,
  transport: 'auto' // 'websocket' | 'sse' | 'auto'
});

// Subscribe to rooms
realtime.subscribeToRooms(['agents:all', 'agent:123']);

// Listen to events
realtime.on('agent:status', (event) => {
  console.log('Agent status:', event.data);
});
```

### Agent-Specific Composable (`app/composables/useRealtimeAgents.ts`)
Pre-configured for agent events:
```typescript
const agents = useRealtimeAgents({ agentId: '123' });

agents.onAgentStatus((event) => {
  // Handle agent status changes
});

agents.onAgentOutput((event) => {
  // Handle agent output
});
```

### Provider Monitor (`app/composables/useRealtimeProviders.ts`)
Pre-configured for provider health:
```typescript
const providers = useRealtimeProviders();

providers.onProviderStatus((event) => {
  // Handle provider status changes
});
```

## Vue Components

### ActivityFeed (`app/components/realtime/ActivityFeed.vue`)
Displays live activity feed with:
- Agent status changes
- Workflow updates
- Job progress
- Token usage

### ProviderStatus (`app/components/realtime/ProviderStatus.vue`)
Live provider health dashboard:
- Connection status
- Latency indicators
- Error display

### AgentMonitor (`app/components/realtime/AgentMonitor.vue`)
Real-time agent monitoring:
- Output streaming
- Progress bars
- Token usage
- Status indicators

## Event Types

| Event | Description | Payload |
|-------|-------------|---------|
| `activity:new` | New activity occurred | `{ type, agentId, name }` |
| `workflow:status` | Workflow state change | `{ workflowId, status, progress }` |
| `agent:status` | Agent status change | `{ agentId, status, previousStatus }` |
| `agent:output` | Agent output data | `{ agentId, output }` |
| `provider:status` | Provider health change | `{ provider, status, latency }` |
| `job:progress` | Job progress update | `{ jobId, current, total }` |
| `chat:message` | New chat message | `{ messageId, conversationId, content }` |
| `system` | System message | `{ message }` |

## Room Names

- `agents:all` - All agent events
- `agent:{id}` - Specific agent events
- `workflows:all` - All workflow events
- `workflow:{id}` - Specific workflow events
- `providers:all` - All provider events
- `provider:{name}` - Specific provider events
- `chat:{conversationId}` - Chat conversation events
- `notifications:all` - All notifications

## Demo Page

Visit `/realtime-demo` to see the system in action:
- Connection status display
- Live activity feed
- Provider health monitoring
- Event log
- Manual agent spawning

## Configuration

Update `nuxt.config.ts`:
```typescript
nitro: {
  preset: 'node',
  experimental: {
    websocket: true
  }
}
```

## Usage Examples

### Basic Connection
```typescript
const realtime = useRealtime();
await realtime.connect();
```

### Subscribe to Specific Agent
```typescript
const agents = useRealtimeAgents({ agentId: 'my-agent' });

agents.onAgentOutput((event) => {
  console.log(event.output.content);
});
```

### Server-Side Broadcasting
```typescript
import { broadcastAgentStatus } from '~/server/utils/realtime';

// In an API handler
broadcastAgentStatus(agentId, 'running', 'pending');
```

### Custom Event Handler
```typescript
realtime.on('custom:event', (event) => {
  // Handle custom events
});
```

## Testing

Run the typecheck to verify the implementation:
```bash
pnpm typecheck
```

## Notes

- WebSocket requires `nitro.preset: 'node'` (not static)
- Authentication is token-based (extend with JWT in production)
- Event buffer size is configurable (default: 1000 events)
- Stale connections are cleaned up automatically (5-minute timeout)
