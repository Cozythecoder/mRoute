/**
 * useRealtime composable - WebSocket/SSE client with automatic fallback
 * Provides real-time updates with room-based subscriptions
 */

// Local type definitions (avoid importing from server files)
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

// Event payload types for each event type
export interface RealtimeEventPayloads {
  'activity:new': {
    type: string;
    agentId?: string;
    name?: string;
    agentType?: string;
    message?: string;
    metadata?: Record<string, unknown>;
  };
  'workflow:status': {
    agentId?: string;
    workflowId?: string;
    status: 'pending' | 'running' | 'completed' | 'failed' | 'cancelled';
    result?: unknown;
    error?: { message: string; code?: string };
    progress?: { current: number; total: number };
  };
  'agent:status': {
    agentId: string;
    status: string;
    previousStatus?: string;
    error?: { message: string; code?: string };
  };
  'agent:output': {
    agentId: string;
    output: {
      type: 'stdout' | 'stderr' | 'system' | 'result' | 'error';
      content: string;
      timestamp: number;
      sequence: number;
    };
  };
  'provider:status': {
    provider: string;
    status: 'healthy' | 'unhealthy' | 'unknown' | 'connecting';
    latency?: number;
    error?: string;
  };
  'job:progress': {
    jobId?: string;
    agentId?: string;
    type: string;
    current?: number;
    total?: number;
    message?: string;
    usage?: {
      promptTokens: number;
      completionTokens: number;
      totalTokens: number;
    };
  };
  'chat:message': {
    messageId: string;
    conversationId: string;
    role: 'user' | 'assistant' | 'system';
    content: string;
    timestamp: number;
  };
  'notification': {
    id: string;
    type: 'info' | 'success' | 'warning' | 'error';
    title: string;
    message: string;
    data?: Record<string, unknown>;
  };
  'system': {
    message: string;
    action?: string;
    error?: boolean;
  };
}

export interface RealtimeEvent<T extends RealtimeEventType = RealtimeEventType> {
  type: T;
  timestamp: number;
  data: RealtimeEventPayloads[T];
  room?: string;
}

export type RealtimeEventHandler<T extends RealtimeEventType = RealtimeEventType> = (
  event: RealtimeEvent<T>
) => void;

export type UnsubscribeFn = () => void;
type RealtimeSubscriptionType = RealtimeEventType | '*'

export interface UseRealtimeOptions {
  /** WebSocket URL (default: ws://localhost:3000/_ws) */
  wsUrl?: string;
  /** SSE URL (default: /realtime/sse) */
  sseUrl?: string;
  /** Auth token for connection */
  authToken?: string;
  /** Auto-reconnect on disconnect */
  autoReconnect?: boolean;
  /** Reconnection delay in ms (default: 3000) */
  reconnectDelay?: number;
  /** Maximum reconnection attempts (default: 10) */
  maxReconnectAttempts?: number;
  /** Heartbeat interval in ms (default: 30000) */
  heartbeatInterval?: number;
  /** Preferred transport: 'websocket' | 'sse' | 'auto' (default: 'auto') */
  transport?: 'websocket' | 'sse' | 'auto';
  /** Enable fallback to polling if both WS and SSE fail */
  enablePollingFallback?: boolean;
  /** Polling interval in ms (default: 5000) */
  pollingInterval?: number;
}

export interface RealtimeConnectionState {
  status: 'connecting' | 'connected' | 'disconnected' | 'reconnecting' | 'failed';
  transport: 'websocket' | 'sse' | 'polling' | null;
  rooms: string[];
  lastError: string | null;
  reconnectAttempts: number;
}

export function useRealtime(options: UseRealtimeOptions = {}) {
  const {
    wsUrl = getWebSocketUrl(),
    sseUrl = '/realtime/sse',
    authToken = getDefaultAuthToken(),
    autoReconnect = true,
    reconnectDelay = 3000,
    maxReconnectAttempts = 10,
    heartbeatInterval = 30000,
    transport: preferredTransport = 'auto',
    enablePollingFallback = true,
    pollingInterval = 5000
  } = options;

  // State
  const connectionState = ref<RealtimeConnectionState>({
    status: 'disconnected',
    transport: null,
    rooms: [],
    lastError: null,
    reconnectAttempts: 0
  });

  // Internal state
  let ws: WebSocket | null = null;
  let eventSource: EventSource | null = null;
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  let heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  let pollingTimer: ReturnType<typeof setInterval> | null = null;
  const subscriptions = new Map<RealtimeSubscriptionType, Set<RealtimeEventHandler>>();
  const roomSubscriptions = new Set<string>();
  const eventQueue: RealtimeEvent[] = [];

  // Getters
  const isConnected = computed(() => connectionState.value.status === 'connected');
  const isReconnecting = computed(() => connectionState.value.status === 'reconnecting');
  const currentTransport = computed(() => connectionState.value.transport);

  // Helper functions
  function getWebSocketUrl(): string {
    if (typeof window === 'undefined') return '';
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${protocol}//${window.location.host}/_ws`;
  }

  function getDefaultAuthToken(): string {
    // Try to get from localStorage or return a default dev token
    if (typeof window === 'undefined') return 'dev-token';
    return localStorage.getItem('mroute-auth-token') || 'dev-token';
  }

  // Event subscription management
  function on<T extends RealtimeSubscriptionType>(
    eventType: T,
    handler: RealtimeEventHandler<T extends RealtimeEventType ? T : RealtimeEventType>
  ): UnsubscribeFn {
    if (!subscriptions.has(eventType)) {
      subscriptions.set(eventType, new Set());
    }
    subscriptions.get(eventType)!.add(handler as RealtimeEventHandler);

    return () => {
      subscriptions.get(eventType)?.delete(handler as RealtimeEventHandler);
    };
  }

  function off<T extends RealtimeSubscriptionType>(
    eventType: T,
    handler: RealtimeEventHandler<T extends RealtimeEventType ? T : RealtimeEventType>
  ): void {
    subscriptions.get(eventType)?.delete(handler as RealtimeEventHandler);
  }

  function emit<T extends RealtimeEventType>(event: RealtimeEvent<T>): void {
    const handlers = subscriptions.get(event.type);
    if (handlers) {
      for (const handler of handlers) {
        try {
          handler(event);
        } catch (err) {
          console.error('[useRealtime] Error in event handler:', err);
        }
      }
    }

    // Also emit wildcard handlers
    const wildcardHandlers = subscriptions.get('*');
    if (wildcardHandlers) {
      for (const handler of wildcardHandlers) {
        try {
          handler(event);
        } catch (err) {
          console.error('[useRealtime] Error in wildcard handler:', err);
        }
      }
    }
  }

  // WebSocket connection
  async function connectWebSocket(): Promise<boolean> {
    if (!wsUrl) return false;

    return new Promise((resolve) => {
      try {
        connectionState.value.status = 'connecting';
        connectionState.value.transport = 'websocket';

        ws = new WebSocket(wsUrl);

        ws.onopen = () => {
          connectionState.value.status = 'connected';
          connectionState.value.reconnectAttempts = 0;
          connectionState.value.lastError = null;

          // Authenticate
          ws!.send(JSON.stringify({ action: 'auth', token: authToken }));

          // Subscribe to rooms
          if (roomSubscriptions.size > 0) {
            subscribeToRooms([...roomSubscriptions]);
          }

          // Start heartbeat
          startHeartbeat();

          // Process queued events
          processEventQueue();

          resolve(true);
        };

        ws.onmessage = (event) => {
          try {
            const data = JSON.parse(event.data) as RealtimeEvent;
            emit(data);
          } catch {
            // Not JSON, ignore
          }
        };

        ws.onclose = (event) => {
          connectionState.value.status = 'disconnected';
          stopHeartbeat();

          if (autoReconnect && event.code !== 1000) {
            scheduleReconnect();
          }
        };

        ws.onerror = (error) => {
          connectionState.value.lastError = 'WebSocket error';
          resolve(false);
        };
      } catch {
        resolve(false);
      }
    });
  }

  // SSE connection
  async function connectSSE(): Promise<boolean> {
    return new Promise((resolve) => {
      try {
        connectionState.value.status = 'connecting';
        connectionState.value.transport = 'sse';

        const rooms = [...roomSubscriptions];
        const url = `${sseUrl}?rooms=${rooms.join(',')}`;

        eventSource = new EventSource(url);

        eventSource.onopen = () => {
          connectionState.value.status = 'connected';
          connectionState.value.reconnectAttempts = 0;
          connectionState.value.lastError = null;
          resolve(true);
        };

        eventSource.onmessage = (event) => {
          try {
            const data = JSON.parse(event.data) as RealtimeEvent;
            emit(data);
          } catch {
            // Not JSON, ignore keepalive comments
          }
        };

        eventSource.onerror = () => {
          connectionState.value.status = 'disconnected';
          connectionState.value.lastError = 'SSE error';

          if (autoReconnect) {
            scheduleReconnect();
          }
          resolve(false);
        };
      } catch {
        resolve(false);
      }
    });
  }

  // Polling fallback
  async function connectPolling(): Promise<boolean> {
    if (!enablePollingFallback) return false;

    connectionState.value.status = 'connected';
    connectionState.value.transport = 'polling';
    connectionState.value.reconnectAttempts = 0;

    // Start polling timer
    pollingTimer = setInterval(async () => {
      try {
        // Fetch recent events from REST API
        const rooms = [...roomSubscriptions];
        if (rooms.length === 0) return;

        const response = await $fetch<{ events: RealtimeEvent[] }>(
          `/api/realtime/events?rooms=${rooms.join(',')}`
        );

        if (response.events) {
          for (const event of response.events) {
            emit(event);
          }
        }
      } catch (err) {
        console.error('[useRealtime] Polling error:', err);
      }
    }, pollingInterval);

    return true;
  }

  // Main connection function
  async function connect(): Promise<boolean> {
    if (isConnected.value) return true;

    // Try WebSocket first
    if (preferredTransport === 'auto' || preferredTransport === 'websocket') {
      const wsSuccess = await connectWebSocket();
      if (wsSuccess) return true;
    }

    // Fall back to SSE
    if (preferredTransport === 'auto' || preferredTransport === 'sse') {
      const sseSuccess = await connectSSE();
      if (sseSuccess) return true;
    }

    // Last resort: polling
    if (enablePollingFallback) {
      const pollingSuccess = await connectPolling();
      if (pollingSuccess) return true;
    }

    connectionState.value.status = 'failed';
    connectionState.value.lastError = 'All connection methods failed';
    return false;
  }

  // Disconnect
  function disconnect(): void {
    // Stop timers
    if (reconnectTimer) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
    stopHeartbeat();
    stopPolling();

    // Close WebSocket
    if (ws) {
      ws.close(1000, 'Client disconnect');
      ws = null;
    }

    // Close SSE
    if (eventSource) {
      eventSource.close();
      eventSource = null;
    }

    connectionState.value.status = 'disconnected';
    connectionState.value.transport = null;
  }

  // Reconnection
  function scheduleReconnect(): void {
    if (connectionState.value.reconnectAttempts >= maxReconnectAttempts) {
      connectionState.value.status = 'failed';
      connectionState.value.lastError = 'Max reconnection attempts reached';
      return;
    }

    connectionState.value.status = 'reconnecting';
    connectionState.value.reconnectAttempts++;

    reconnectTimer = setTimeout(() => {
      connect();
    }, reconnectDelay);
  }

  // Heartbeat
  function startHeartbeat(): void {
    if (!ws || heartbeatInterval <= 0) return;

    heartbeatTimer = setInterval(() => {
      if (ws?.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ action: 'ping' }));
      }
    }, heartbeatInterval);
  }

  function stopHeartbeat(): void {
    if (heartbeatTimer) {
      clearInterval(heartbeatTimer);
      heartbeatTimer = null;
    }
  }

  function stopPolling(): void {
    if (pollingTimer) {
      clearInterval(pollingTimer);
      pollingTimer = null;
    }
  }

  // Room subscriptions
  function subscribeToRooms(rooms: string[]): void {
    if (ws?.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ action: 'subscribe', rooms }));
    }
    for (const room of rooms) {
      roomSubscriptions.add(room);
    }
    connectionState.value.rooms = [...roomSubscriptions];
  }

  function unsubscribeFromRooms(rooms: string[]): void {
    if (ws?.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ action: 'unsubscribe', rooms }));
    }
    for (const room of rooms) {
      roomSubscriptions.delete(room);
    }
    connectionState.value.rooms = [...roomSubscriptions];
  }

  function subscribe(room: string): UnsubscribeFn {
    subscribeToRooms([room]);
    return () => unsubscribeFromRooms([room]);
  }

  // Event queue processing
  function processEventQueue(): void {
    while (eventQueue.length > 0) {
      const event = eventQueue.shift();
      if (event) emit(event);
    }
  }

  // Manual send (for WebSocket only)
  function send(data: unknown): boolean {
    if (ws?.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(data));
      return true;
    }
    return false;
  }

  // Lifecycle
  onMounted(() => {
    // Auto-connect on mount if configured
    if (options.autoReconnect !== false) {
      connect();
    }
  });

  onUnmounted(() => {
    disconnect();
    subscriptions.clear();
    roomSubscriptions.clear();
  });

  return {
    // State
    connectionState: readonly(connectionState),
    isConnected,
    isReconnecting,
    currentTransport,

    // Actions
    connect,
    disconnect,
    subscribe,
    subscribeToRooms,
    unsubscribeFromRooms,
    on,
    off,
    send,

    // Direct access (for advanced use)
    get rooms() { return [...roomSubscriptions]; }
  };
}

export default useRealtime;
