/**
 * useRealtimeProviders composable - Real-time provider monitoring
 * Monitors provider health status and connection changes
 */

import { useRealtime, type RealtimeEvent, type UnsubscribeFn } from './useRealtime';

export interface ProviderStatusEvent {
  provider: string;
  status: 'healthy' | 'unhealthy' | 'unknown' | 'connecting';
  latency?: number;
  error?: string;
}

export function useRealtimeProviders(options: { autoConnect?: boolean } = {}) {
  const { autoConnect = true } = options;

  // Base realtime connection
  const realtime = useRealtime({
    autoReconnect: autoConnect,
    enablePollingFallback: true
  });

  // State
  const providerStatuses = ref<Map<string, ProviderStatusEvent>>(new Map());

  // Subscribe to providers room on connect
  watch(realtime.isConnected, (connected) => {
    if (connected) {
      realtime.subscribeToRooms(['providers:all']);
    }
  }, { immediate: true });

  // Listen for provider status updates
  realtime.on('provider:status', (event: RealtimeEvent) => {
    const data = event.data as ProviderStatusEvent;
    providerStatuses.value.set(data.provider, data);
  });

  // Computed getters
  const isConnected = computed(() => realtime.isConnected.value);

  const healthyProviders = computed(() => {
    return [...providerStatuses.value.values()].filter(p => p.status === 'healthy');
  });

  const unhealthyProviders = computed(() => {
    return [...providerStatuses.value.values()].filter(p => p.status !== 'healthy');
  });

  // Get status for specific provider
  function getProviderStatus(provider: string): ProviderStatusEvent | undefined {
    return providerStatuses.value.get(provider);
  }

  // Check if provider is healthy
  function isProviderHealthy(provider: string): boolean {
    return providerStatuses.value.get(provider)?.status === 'healthy';
  }

  // Watch specific provider
  function watchProvider(provider: string, handler: (event: ProviderStatusEvent) => void): UnsubscribeFn {
    // Subscribe to specific provider room
    realtime.subscribeToRooms([`provider:${provider}`]);

    const unsubscribe = realtime.on('provider:status', (event: RealtimeEvent) => {
      const data = event.data as ProviderStatusEvent;
      if (data.provider === provider) {
        handler(data);
      }
    });

    return () => {
      unsubscribe();
      realtime.unsubscribeFromRooms([`provider:${provider}`]);
    };
  }

  // Watch all providers
  function onProviderStatus(handler: (event: ProviderStatusEvent) => void): UnsubscribeFn {
    return realtime.on('provider:status', (event: RealtimeEvent) => {
      handler(event.data as ProviderStatusEvent);
    });
  }

  return {
    // State
    providerStatuses: readonly(providerStatuses),
    isConnected,
    isReconnecting: realtime.isReconnecting,
    currentTransport: realtime.currentTransport,

    // Computed
    healthyProviders,
    unhealthyProviders,

    // Actions
    connect: realtime.connect,
    disconnect: realtime.disconnect,
    getProviderStatus,
    isProviderHealthy,
    watchProvider,
    onProviderStatus,

    // Direct access
    subscribe: realtime.subscribe,
    subscribeToRooms: realtime.subscribeToRooms,
    unsubscribeFromRooms: realtime.unsubscribeFromRooms
  };
}

export default useRealtimeProviders;
