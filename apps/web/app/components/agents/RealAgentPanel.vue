<template>
  <div class="agent-panel">
    <!-- Header -->
    <div class="flex items-center justify-between mb-4">
      <div class="flex items-center gap-2">
        <UIcon name="i-heroicons-users" class="h-5 w-5 text-blue-500" />
        <h3 class="font-semibold">Real Agents</h3>
        <UBadge v-if="isConnected" color="success" variant="soft" size="xs">
          Live
        </UBadge>
        <UBadge v-else color="error" variant="soft" size="xs">
          Offline
        </UBadge>
      </div>
      <div class="flex items-center gap-2">
        <UBadge color="primary" variant="soft">
          {{ runningCount }} running
        </UBadge>
        <UButton
          size="xs"
          color="neutral"
          variant="ghost"
          icon="i-heroicons-arrow-path"
          :loading="isLoading"
          @click="refreshAgents"
        />
      </div>
    </div>

    <!-- Stats -->
    <div class="grid grid-cols-4 gap-2 mb-4">
      <div class="text-center p-2 bg-gray-800 rounded">
        <div class="text-lg font-bold">{{ stats.local }}</div>
        <div class="text-xs text-gray-400">Local</div>
      </div>
      <div class="text-center p-2 bg-gray-800 rounded">
        <div class="text-lg font-bold">{{ stats.docker }}</div>
        <div class="text-xs text-gray-400">Docker</div>
      </div>
      <div class="text-center p-2 bg-gray-800 rounded">
        <div class="text-lg font-bold">{{ stats.swarm }}</div>
        <div class="text-xs text-gray-400">Swarm</div>
      </div>
      <div class="text-center p-2 bg-gray-800 rounded">
        <div class="text-lg font-bold">{{ stats.remote }}</div>
        <div class="text-xs text-gray-400">Remote</div>
      </div>
    </div>

    <!-- Agent List -->
    <div class="space-y-2 max-h-96 overflow-y-auto">
      <!-- Empty State -->
      <div v-if="agents.length === 0" class="py-8 text-center border rounded-lg">
        <UIcon name="i-heroicons-users" class="mx-auto h-12 w-12 text-gray-600" />
        <p class="mt-2 text-sm text-gray-400">No active agents</p>
        <p class="mt-1 text-xs text-gray-500">Spawn a real agent to get started</p>
        <UButton
          class="mt-4"
          size="sm"
          color="primary"
          icon="i-heroicons-plus"
          @click="$emit('spawn')"
        >
          Spawn Agent
        </UButton>
      </div>

      <!-- Agent Cards -->
      <div
        v-for="agent in agents"
        :key="agent.id"
        class="agent-card border rounded-lg p-3 transition-colors"
        :class="[
          selectedAgentId === agent.id ? 'border-blue-500 bg-blue-500/5' : 'border-gray-800',
          'hover:border-gray-700 cursor-pointer'
        ]"
        @click="selectAgent(agent)"
      >
        <div class="flex items-start justify-between">
          <div class="flex items-center gap-3">
            <!-- Status Indicator -->
            <div
              class="h-2.5 w-2.5 rounded-full"
              :class="getStatusClass(agent.status)"
            />

            <!-- Type Icon -->
            <div class="rounded-lg bg-gray-800 p-2">
              <UIcon :name="getTypeIcon(agent.type)" class="h-4 w-4" />
            </div>

            <div>
              <div class="flex items-center gap-2">
                <p class="font-medium">{{ agent.name }}</p>
                <UBadge size="xs" color="neutral" variant="soft">
                  {{ agent.role }}
                </UBadge>
              </div>
              <div class="flex items-center gap-2 text-xs text-gray-400">
                <span class="capitalize">{{ agent.type }}</span>
                <span>•</span>
                <span :class="getStatusTextColor(agent.status)">{{ agent.status }}</span>
                <span v-if="agent.pid">• PID {{ agent.pid }}</span>
                <span v-if="agent.containerId">• {{ agent.containerId.slice(0, 12) }}</span>
              </div>
            </div>
          </div>

          <!-- Actions -->
          <div class="flex items-center gap-1">
            <UButton
              v-if="canStop(agent.status)"
              size="xs"
              color="error"
              variant="ghost"
              icon="i-heroicons-stop"
              @click.stop="killAgent(agent)"
            />
            <UButton
              v-if="agent.status === 'completed' || agent.status === 'failed' || agent.status === 'killed'"
              size="xs"
              color="neutral"
              variant="ghost"
              icon="i-heroicons-trash"
              @click.stop="removeAgent(agent)"
            />
            <UButton
              size="xs"
              color="neutral"
              variant="ghost"
              icon="i-heroicons-chevron-right"
              @click.stop="selectAgent(agent)"
            />
          </div>
        </div>

        <!-- Task Info -->
        <div v-if="agent.currentTaskId" class="mt-2 text-xs">
          <div class="flex items-center gap-2 text-blue-400">
            <UIcon name="i-heroicons-play" class="h-3 w-3" />
            <span>Task: {{ agent.currentTaskId.slice(0, 8) }}</span>
          </div>
        </div>

        <!-- Resource Usage -->
        <div v-if="hasResourceUsage(agent)" class="mt-2 space-y-1">
          <div class="flex items-center justify-between text-xs">
            <span class="text-gray-500">CPU: {{ agent.resourceUsage.cpuPercent.toFixed(1) }}%</span>
            <span class="text-gray-500">RAM: {{ formatBytes(agent.resourceUsage.memoryMB * 1024 * 1024) }}</span>
          </div>
          <UProgress
            :value="agent.resourceUsage.memoryMB / 512 * 100"
            :color="agent.resourceUsage.memoryMB > 400 ? 'warning' : 'primary'"
            size="xs"
          />
        </div>

        <!-- Health Status -->
        <div v-if="agent.health" class="mt-2 flex items-center gap-2 text-xs">
          <UIcon
            :name="agent.health.healthy ? 'i-heroicons-check-circle' : 'i-heroicons-exclamation-triangle'"
            :class="agent.health.healthy ? 'text-green-500' : 'text-red-500'"
            class="h-3 w-3"
          />
          <span :class="agent.health.healthy ? 'text-green-500' : 'text-red-500'">
            {{ agent.health.healthy ? 'Healthy' : agent.health.message || 'Unhealthy' }}
          </span>
        </div>
      </div>
    </div>

    <!-- Footer -->
    <div class="flex items-center justify-between mt-4 pt-4 border-t">
      <div class="text-xs text-gray-500">
        {{ agents.length }} agents • {{ runningCount }} active
      </div>
      <UButton
        size="sm"
        color="primary"
        variant="soft"
        icon="i-heroicons-plus"
        @click="$emit('spawn')"
      >
        Spawn New
      </UButton>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from 'vue';

interface Agent {
  id: string;
  name: string;
  type: 'local' | 'docker' | 'swarm' | 'remote';
  role: string;
  status: string;
  pid?: number;
  containerId?: string;
  currentTaskId?: string;
  resourceUsage: {
    cpuPercent: number;
    memoryMB: number;
    peakMemoryMB: number;
  };
  health: {
    healthy: boolean;
    message?: string;
  };
  children: string[];
}

const props = defineProps<{
  selectedAgentId?: string;
}>();

const emit = defineEmits<{
  select: [agent: Agent];
  spawn: [];
  kill: [agentId: string];
  remove: [agentId: string];
}>();

const agents = ref<Agent[]>([]);
const isLoading = ref(false);
const isConnected = ref(false);
const refreshInterval = ref<NodeJS.Timeout | null>(null);

const runningCount = computed(() =>
  agents.value.filter(a =>
    a.status === 'running' ||
    a.status === 'executing' ||
    a.status === 'ready'
  ).length
);

const stats = computed(() => ({
  local: agents.value.filter(a => a.type === 'local').length,
  docker: agents.value.filter(a => a.type === 'docker').length,
  swarm: agents.value.filter(a => a.type === 'swarm').length,
  remote: agents.value.filter(a => a.type === 'remote').length,
}));

async function refreshAgents() {
  isLoading.value = true;
  try {
    const result = await fetch('/api/agents/list')
    const response = await result.json() as { success: boolean; agents: Agent[] }
    if (response.success) {
      agents.value = response.agents;
      isConnected.value = true;
    }
  } catch (error) {
    console.error('Failed to refresh agents:', error);
    isConnected.value = false;
  } finally {
    isLoading.value = false;
  }
}

function selectAgent(agent: Agent) {
  emit('select', agent);
}

async function killAgent(agent: Agent) {
  try {
    await fetch(`/api/agents/${agent.id}/kill`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ force: false }),
    });
    await refreshAgents();
  } catch (error) {
    console.error('Failed to kill agent:', error);
  }
}

function removeAgent(agent: Agent) {
  // Just remove from UI for now (agent already killed)
  emit('remove', agent.id);
}

function canStop(status: string): boolean {
  return ['running', 'executing', 'ready', 'spawning', 'initializing'].includes(status);
}

function hasResourceUsage(agent: Agent): boolean {
  return agent.resourceUsage.memoryMB > 0 || agent.resourceUsage.cpuPercent > 0;
}

function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
}

function getStatusClass(status: string): string {
  const classes: Record<string, string> = {
    spawning: 'bg-yellow-500 animate-pulse',
    initializing: 'bg-yellow-500 animate-pulse',
    ready: 'bg-blue-500',
    running: 'bg-green-500 animate-pulse',
    executing: 'bg-green-500 animate-pulse',
    paused: 'bg-amber-500',
    completed: 'bg-blue-500',
    failed: 'bg-red-500',
    killed: 'bg-gray-500',
    crashed: 'bg-red-700',
    restarting: 'bg-yellow-500 animate-pulse',
  };
  return classes[status] || 'bg-gray-500';
}

function getStatusTextColor(status: string): string {
  const colors: Record<string, string> = {
    spawning: 'text-yellow-500',
    initializing: 'text-yellow-500',
    ready: 'text-blue-500',
    running: 'text-green-500',
    executing: 'text-green-500',
    paused: 'text-amber-500',
    completed: 'text-blue-500',
    failed: 'text-red-500',
    killed: 'text-gray-500',
    crashed: 'text-red-700',
    restarting: 'text-yellow-500',
  };
  return colors[status] || 'text-gray-500';
}

function getTypeIcon(type: string): string {
  const icons: Record<string, string> = {
    local: 'i-heroicons-computer-desktop',
    docker: 'i-heroicons-cube',
    swarm: 'i-heroicons-user-group',
    remote: 'i-heroicons-globe-alt',
  };
  return icons[type] || 'i-heroicons-sparkles';
}

// Auto-refresh
onMounted(() => {
  refreshAgents();
  refreshInterval.value = setInterval(refreshAgents, 5000); // Refresh every 5 seconds
});

onUnmounted(() => {
  if (refreshInterval.value) {
    clearInterval(refreshInterval.value);
  }
});
</script>

<style scoped>
.agent-card {
  transition: all 0.2s ease;
}

.agent-card:hover {
  transform: translateX(2px);
}
</style>
