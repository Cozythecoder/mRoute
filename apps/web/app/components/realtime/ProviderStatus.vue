<template>
  <div class="provider-status-panel">
    <!-- Header -->
    <div class="flex items-center justify-between p-4 border-b border-gray-800">
      <div class="flex items-center gap-2">
        <UIcon name="i-heroicons-server" class="w-5 h-5 text-blue-500" />
        <h3 class="font-semibold">Provider Status</h3>
        <UBadge
          v-if="unhealthyCount > 0"
          color="error"
          size="xs"
        >
          {{ unhealthyCount }} issues
        </UBadge>
      </div>
      <div class="flex items-center gap-2">
        <UBadge
          :color="isConnected ? 'success' : 'neutral'"
          variant="subtle"
          size="xs"
        >
          {{ isConnected ? 'Live' : 'Offline' }}
        </UBadge>
      </div>
    </div>

    <!-- Provider List -->
    <div class="provider-list">
      <div
        v-for="[name, status] in providerStatuses"
        :key="name"
        class="provider-item p-3 border-b border-gray-800 hover:bg-gray-800/50 transition-colors"
      >
        <div class="flex items-center justify-between">
          <div class="flex items-center gap-3">
            <!-- Status Indicator -->
            <div
              class="w-2 h-2 rounded-full"
              :class="getStatusColor(status.status)"
            />

            <!-- Provider Icon -->
            <UIcon :name="getProviderIcon(name)" class="w-5 h-5 text-gray-400" />

            <!-- Provider Name -->
            <div>
              <span class="font-medium text-sm capitalize">{{ name }}</span>
              <p class="text-xs text-gray-500">{{ getStatusText(status) }}</p>
            </div>
          </div>

          <!-- Latency -->
          <div v-if="status.latency" class="text-right">
            <span class="text-xs font-mono" :class="getLatencyColor(status.latency)">
              {{ status.latency }}ms
            </span>
          </div>
        </div>

        <!-- Error Message -->
        <div v-if="status.error" class="mt-2 p-2 bg-red-900/20 rounded text-xs text-red-400">
          {{ status.error }}
        </div>
      </div>

      <!-- Empty State -->
      <div v-if="providerStatuses.size === 0" class="p-8 text-center text-gray-500">
        <UIcon name="i-heroicons-signal-slash" class="w-12 h-12 mx-auto mb-3 opacity-50" />
        <p>No provider data</p>
        <p class="text-sm mt-1">Connect to see real-time status</p>
      </div>
    </div>

    <!-- Footer -->
    <div class="p-3 border-t border-gray-800 text-xs text-gray-500 flex items-center justify-between">
      <span>{{ providerStatuses.size }} providers</span>
      <span v-if="lastUpdate">Updated {{ formatTime(lastUpdate) }}</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useRealtimeProviders } from '../../composables/useRealtimeProviders';

const realtime = useRealtimeProviders({ autoConnect: true });
const { isConnected, providerStatuses } = realtime;

const lastUpdate = ref<number | null>(null);

const unhealthyCount = computed(() => {
  return [...providerStatuses.value.values()].filter(p => p.status !== 'healthy').length;
});

// Update last update time when status changes
watch(() => [...providerStatuses.value.values()], () => {
  lastUpdate.value = Date.now();
}, { deep: true });

function getStatusColor(status: string): string {
  const colors: Record<string, string> = {
    healthy: 'bg-green-500',
    unhealthy: 'bg-red-500',
    unknown: 'bg-gray-500',
    connecting: 'bg-yellow-500 animate-pulse'
  };
  return colors[status] || 'bg-gray-500';
}

function getStatusText(status: { status: string; error?: string }): string {
  if (status.error) return 'Error';
  const texts: Record<string, string> = {
    healthy: 'Operational',
    unhealthy: 'Issue detected',
    unknown: 'Unknown',
    connecting: 'Connecting...'
  };
  return texts[status.status] || status.status;
}

function getProviderIcon(name: string): string {
  const icons: Record<string, string> = {
    anthropic: 'i-heroicons-sparkles',
    openai: 'i-heroicons-bolt',
    ollama: 'i-heroicons-server',
    bedrock: 'i-heroicons-cloud',
    vertex: 'i-heroicons-globe-alt',
    google: 'i-heroicons-globe-alt',
    cohere: 'i-heroicons-command-line',
    local: 'i-heroicons-computer-desktop',
    custom: 'i-heroicons-cog'
  };
  return icons[name] || 'i-heroicons-cpu-chip';
}

function getLatencyColor(latency: number): string {
  if (latency < 100) return 'text-green-400';
  if (latency < 300) return 'text-yellow-400';
  return 'text-red-400';
}

function formatTime(timestamp: number): string {
  const diff = Date.now() - timestamp;

  if (diff < 60000) {
    return 'just now';
  }

  if (diff < 3600000) {
    const minutes = Math.floor(diff / 60000);
    return `${minutes}m ago`;
  }

  return new Date(timestamp).toLocaleTimeString();
}
</script>

<style scoped>
@reference "tailwindcss";

.provider-status-panel {
  @apply bg-gray-900 rounded-lg border border-gray-800;
}

.provider-list {
  @apply max-h-80 overflow-y-auto;
}

.provider-item:last-child {
  @apply border-b-0;
}
</style>
