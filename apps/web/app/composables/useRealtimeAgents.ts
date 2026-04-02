/**
 * useRealtimeAgents composable - Real-time agent monitoring
 * Pre-configured for agent-related real-time events
 */

import { useRealtime, type RealtimeEvent, type UnsubscribeFn } from './useRealtime';

export interface AgentStatusEvent {
  agentId: string;
  status: string;
  previousStatus?: string;
  error?: { message: string; code?: string };
}

export interface AgentOutputEvent {
  agentId: string;
  output: {
    type: 'stdout' | 'stderr' | 'system' | 'result' | 'error';
    content: string;
    timestamp: number;
    sequence: number;
  };
}

export interface WorkflowStatusEvent {
  agentId?: string;
  workflowId?: string;
  status: 'pending' | 'running' | 'completed' | 'failed' | 'cancelled';
  result?: unknown;
  error?: { message: string; code?: string };
  progress?: { current: number; total: number };
}

export interface JobProgressEvent {
  jobId?: string;
  agentId?: string;
  type: string;
  usage?: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
}

export interface ActivityEvent {
  type: string;
  agentId?: string;
  name?: string;
  agentType?: string;
  message?: string;
  metadata?: Record<string, unknown>;
}

export function useRealtimeAgents(options: { agentId?: string; autoConnect?: boolean } = {}) {
  const { agentId, autoConnect = true } = options;

  // Base realtime connection
  const realtime = useRealtime({
    autoReconnect: autoConnect,
    enablePollingFallback: true
  });

  const isConnected = computed(() => realtime.isConnected.value);

  // Subscribe to agent-specific or global rooms on connect
  watch(isConnected, (connected) => {
    if (connected) {
      // Always subscribe to global agents room
      realtime.subscribeToRooms(['agents:all']);

      // Subscribe to specific agent room if provided
      if (agentId) {
        realtime.subscribeToRooms([`agent:${agentId}`]);
      }
    }
  }, { immediate: true });

  // Typed event handlers
  function onAgentStatus(
    handler: (event: AgentStatusEvent) => void,
    filter?: { agentId?: string }
  ): UnsubscribeFn {
    return realtime.on('agent:status', (event: RealtimeEvent) => {
      const data = event.data as AgentStatusEvent;
      if (filter?.agentId && data.agentId !== filter.agentId) return;
      handler(data);
    });
  }

  function onAgentOutput(
    handler: (event: AgentOutputEvent) => void,
    filter?: { agentId?: string }
  ): UnsubscribeFn {
    return realtime.on('agent:output', (event: RealtimeEvent) => {
      const data = event.data as AgentOutputEvent;
      if (filter?.agentId && data.agentId !== filter.agentId) return;
      handler(data);
    });
  }

  function onWorkflowStatus(
    handler: (event: WorkflowStatusEvent) => void,
    filter?: { agentId?: string; workflowId?: string }
  ): UnsubscribeFn {
    return realtime.on('workflow:status', (event: RealtimeEvent) => {
      const data = event.data as WorkflowStatusEvent;
      if (filter?.agentId && data.agentId !== filter.agentId) return;
      if (filter?.workflowId && data.workflowId !== filter.workflowId) return;
      handler(data);
    });
  }

  function onJobProgress(
    handler: (event: JobProgressEvent) => void,
    filter?: { agentId?: string; jobId?: string }
  ): UnsubscribeFn {
    return realtime.on('job:progress', (event: RealtimeEvent) => {
      const data = event.data as JobProgressEvent;
      if (filter?.agentId && data.agentId !== filter.agentId) return;
      if (filter?.jobId && data.jobId !== filter.jobId) return;
      handler(data);
    });
  }

  function onActivity(
    handler: (event: ActivityEvent) => void,
    filter?: { type?: string }
  ): UnsubscribeFn {
    return realtime.on('activity:new', (event: RealtimeEvent) => {
      const data = event.data as ActivityEvent;
      if (filter?.type && data.type !== filter.type) return;
      handler(data);
    });
  }

  // Connect to specific agent
  function watchAgent(id: string): () => void {
    realtime.subscribeToRooms([`agent:${id}`]);
    return () => realtime.unsubscribeFromRooms([`agent:${id}`]);
  }

  // Connect to workflow
  function watchWorkflow(id: string): () => void {
    realtime.subscribeToRooms([`workflow:${id}`]);
    return () => realtime.unsubscribeFromRooms([`workflow:${id}`]);
  }

  return {
    // Connection state
    isConnected,
    isReconnecting: realtime.isReconnecting,
    currentTransport: realtime.currentTransport,
    connectionState: realtime.connectionState,

    // Actions
    connect: realtime.connect,
    disconnect: realtime.disconnect,
    watchAgent,
    watchWorkflow,

    // Event handlers
    onAgentStatus,
    onAgentOutput,
    onWorkflowStatus,
    onJobProgress,
    onActivity,

    // Direct access
    subscribe: realtime.subscribe,
    subscribeToRooms: realtime.subscribeToRooms,
    unsubscribeFromRooms: realtime.unsubscribeFromRooms,
    on: realtime.on,
    off: realtime.off
  };
}

export default useRealtimeAgents;
