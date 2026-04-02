<template>
  <div class="realtime-demo">
    <UContainer class="py-8">
      <!-- Header -->
      <div class="mb-8">
        <h1 class="text-3xl font-bold mb-2">Real-time Updates Demo</h1>
        <p class="text-gray-400">
          WebSocket/SSE connection with automatic fallback to HTTP polling
        </p>
      </div>

      <!-- Connection Status -->
      <UCard class="mb-6">
        <template #header>
          <div class="flex items-center gap-2">
            <UIcon name="i-heroicons-signal" class="w-5 h-5" />
            <span class="font-semibold">Connection Status</span>
          </div>
        </template>

        <div class="flex items-center gap-4">
          <UBadge
            :color="connectionColor"
            size="lg"
          >
            <UIcon
              :name="isConnected ? 'i-heroicons-wifi' : 'i-heroicons-wifi-slash'"
              class="w-4 h-4 mr-1"
            />
            {{ connectionStatus }}
          </UBadge>

          <span v-if="currentTransport" class="text-sm text-gray-500">
            Transport: <span class="font-mono">{{ currentTransport }}</span>
          </span>

          <div class="flex-1"></div>

          <UButton
            :icon="isConnected ? 'i-heroicons-x-mark' : 'i-heroicons-play'"
            :color="isConnected ? 'error' : 'success'"
            @click="toggleConnection"
          >
            {{ isConnected ? 'Disconnect' : 'Connect' }}
          </UButton>
        </div>

        <!-- Room Subscriptions -->
        <div class="mt-4">
          <p class="text-sm font-medium mb-2">Subscribed Rooms:</p>
          <div class="flex flex-wrap gap-2">
            <UBadge
              v-for="room in subscribedRooms"
              :key="room"
              color="neutral"
              variant="subtle"
            >
              {{ room }}
              <UButton
                icon="i-heroicons-x-mark"
                color="neutral"
                variant="link"
                size="xs"
                class="ml-1"
                @click="unsubscribe(room)"
              />
            </UBadge>
          </div>
        </div>
      </UCard>

      <!-- Grid Layout -->
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <!-- Activity Feed -->
        <div>
          <h2 class="text-lg font-semibold mb-3 flex items-center gap-2">
            <UIcon name="i-heroicons-bolt" class="w-5 h-5 text-yellow-500" />
            Live Activity Feed
          </h2>
          <ActivityFeed :max-activities="20" />
        </div>

        <!-- Provider Status -->
        <div>
          <h2 class="text-lg font-semibold mb-3 flex items-center gap-2">
            <UIcon name="i-heroicons-server" class="w-5 h-5 text-blue-500" />
            Provider Health
          </h2>
          <ProviderStatus />
        </div>
      </div>

      <!-- Event Log -->
      <UCard class="mt-6">
        <template #header>
          <div class="flex items-center justify-between">
            <div class="flex items-center gap-2">
              <UIcon name="i-heroicons-clipboard-document-list" class="w-5 h-5" />
              <span class="font-semibold">Event Log</span>
            </div>
            <UButton
              icon="i-heroicons-trash"
              color="neutral"
              variant="ghost"
              size="xs"
              @click="clearLog"
            >
              Clear
            </UButton>
          </div>
        </template>

        <div class="max-h-64 overflow-y-auto font-mono text-sm space-y-1">
          <div
            v-for="(entry, index) in eventLog"
            :key="index"
            class="flex items-start gap-2 p-2 rounded"
            :class="getLogEntryClass(entry)"
          >
            <span class="text-gray-500 text-xs">{{ formatTime(entry.time) }}</span>
            <UBadge size="xs" :color="getEventColor(entry.type)">
              {{ entry.type }}
            </UBadge>
            <span class="flex-1">{{ JSON.stringify(entry.data, null, 2).slice(0, 100) }}</span>
          </div>

          <div v-if="eventLog.length === 0" class="text-center text-gray-500 py-8">
            No events received yet
          </div>
        </div>
      </UCard>

      <!-- Manual Actions -->
      <UCard class="mt-6">
        <template #header>
          <div class="flex items-center gap-2">
            <UIcon name="i-heroicons-wrench" class="w-5 h-5" />
            <span class="font-semibold">Test Actions</span>
          </div>
        </template>

        <div class="flex flex-wrap gap-3">
          <UButton
            icon="i-heroicons-plus"
            color="primary"
            @click="showSpawnModal = true"
          >
            Spawn Agent
          </UButton>

          <UButton
            icon="i-heroicons-list-bullet"
            color="neutral"
            variant="soft"
            @click="fetchProviders"
          >
            Refresh Providers
          </UButton>

          <UButton
            icon="i-heroicons-arrow-path"
            color="neutral"
            variant="soft"
            @click="reconnect"
          >
            Force Reconnect
          </UButton>

          <USelect
            v-model="selectedTransport"
            :options="['auto', 'websocket', 'sse', 'polling']"
            placeholder="Transport"
            class="w-32"
          />
        </div>
      </UCard>
    </UContainer>

    <!-- Spawn Agent Modal -->
    <UModal v-model="showSpawnModal">
      <UCard>
        <template #header>
          <span class="font-semibold">Spawn New Agent</span>
        </template>

        <UForm class="space-y-4">
          <UFormGroup label="Agent Name">
            <UInput v-model="spawnForm.name" placeholder="My Agent" />
          </UFormGroup>

          <UFormGroup label="Type">
            <USelect
              v-model="spawnForm.type"
              :options="['coder', 'reviewer', 'architect', 'tester', 'debugger', 'custom']"
            />
          </UFormGroup>

          <UFormGroup label="Prompt">
            <UTextarea
              v-model="spawnForm.prompt"
              placeholder="Enter task for the agent..."
              :rows="4"
            />
          </UFormGroup>

          <div class="flex justify-end gap-2">
            <UButton
              color="neutral"
              variant="soft"
              @click="showSpawnModal = false"
            >
              Cancel
            </UButton>
            <UButton
              color="primary"
              :loading="spawning"
              @click="spawnAgent"
            >
              Spawn
            </UButton>
          </div>
        </UForm>
      </UCard>
    </UModal>
  </div>
</template>

<script setup lang="ts">
import { useRealtime } from '../composables/useRealtime';
import ActivityFeed from '../components/realtime/ActivityFeed.vue';
import ProviderStatus from '../components/realtime/ProviderStatus.vue';

const realtime = useRealtime({
  autoReconnect: true,
  enablePollingFallback: true,
  transport: 'auto'
});

const { isConnected, isReconnecting, currentTransport, connectionState } = realtime;

// Local state
const eventLog = ref<Array<{ type: string; data: unknown; time: number }>>([]);
const subscribedRooms = ref<string[]>(['agents:all', 'providers:all']);
const selectedTransport = ref<'auto' | 'websocket' | 'sse' | 'polling'>('auto');
const showSpawnModal = ref(false);
const spawning = ref(false);

const spawnForm = reactive<{
  name: string
  type: 'coder' | 'reviewer' | 'architect' | 'tester' | 'debugger' | 'custom'
  prompt: string
}>({
  name: '',
  type: 'custom',
  prompt: ''
});

// Computed
const connectionStatus = computed(() => {
  if (isConnected.value) return 'Connected';
  if (isReconnecting.value) return 'Reconnecting...';
  return 'Disconnected';
});

const connectionColor = computed(() => {
  if (isConnected.value) return 'success';
  if (isReconnecting.value) return 'warning';
  return 'error';
});

// Event handlers
realtime.on('*', (event) => {
  eventLog.value.unshift({
    type: event.type,
    data: event.data,
    time: Date.now()
  });

  // Keep only last 100
  if (eventLog.value.length > 100) {
    eventLog.value = eventLog.value.slice(0, 100);
  }
});

// Actions
function toggleConnection() {
  if (isConnected.value) {
    realtime.disconnect();
  } else {
    realtime.connect();
  }
}

function reconnect() {
  realtime.disconnect();
  setTimeout(() => realtime.connect(), 100);
}

function unsubscribe(room: string) {
  realtime.unsubscribeFromRooms([room]);
  subscribedRooms.value = subscribedRooms.value.filter(r => r !== room);
}

function clearLog() {
  eventLog.value = [];
}

async function fetchProviders() {
  await $fetch('/api/providers');
}

async function spawnAgent() {
  if (!spawnForm.prompt) return;

  spawning.value = true;
  try {
    const result = await $fetch<{ success: boolean; agent: { id: string } }>('/api/agents/spawn', {
      method: 'POST',
      body: {
        name: spawnForm.name || undefined,
        type: 'local',
        role: spawnForm.type,
        prompt: spawnForm.prompt
      }
    });

    // Subscribe to new agent's room
    const room = `agent:${result.agent.id}`;
    realtime.subscribeToRooms([room]);
    subscribedRooms.value.push(room);

    showSpawnModal.value = false;
    spawnForm.name = '';
    spawnForm.prompt = '';
  } finally {
    spawning.value = false;
  }
}

function getLogEntryClass(entry: { type: string }) {
  const classes: Record<string, string> = {
    'agent:status': 'bg-blue-900/20',
    'agent:output': 'bg-gray-800/50',
    'workflow:status': 'bg-purple-900/20',
    'activity:new': 'bg-green-900/20',
    'provider:status': 'bg-yellow-900/20',
    'system': 'bg-gray-700/50'
  };
  return classes[entry.type] || '';
}

function getEventColor(type: string): 'error' | 'neutral' | 'primary' | 'secondary' | 'success' | 'info' | 'warning' {
  const colors: Record<string, 'error' | 'neutral' | 'primary' | 'secondary' | 'success' | 'info' | 'warning'> = {
    'agent:status': 'primary',
    'agent:output': 'neutral',
    'workflow:status': 'secondary',
    'activity:new': 'success',
    'provider:status': 'warning',
    'system': 'neutral'
  };
  return colors[type] || 'neutral';
}

function formatTime(time: number): string {
  return new Date(time).toLocaleTimeString([], { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

// Subscribe to initial rooms
onMounted(() => {
  realtime.subscribeToRooms(subscribedRooms.value);
});

onUnmounted(() => {
  realtime.disconnect();
});
</script>
