<template>
  <UModal :model-value="!!agentId" @update:model-value="close">
    <UCard class="max-w-4xl w-full">
      <template #header>
        <div class="flex items-center justify-between">
          <div class="flex items-center gap-3">
            <div
              class="h-3 w-3 rounded-full"
              :class="getStatusClass(agent?.status)"
            />
            <div>
              <h3 class="font-semibold">{{ agent?.name || 'Agent Details' }}</h3>
              <p class="text-xs text-gray-400">
                {{ agent?.type }} • {{ agent?.role }} • {{ agent?.id?.slice(0, 8) }}
              </p>
            </div>
          </div>
          <div class="flex items-center gap-2">
            <UBadge :color="agent?.health?.healthy ? 'success' : 'error'" variant="soft">
              {{ agent?.health?.healthy ? 'Healthy' : 'Unhealthy' }}
            </UBadge>
            <UButton color="neutral" variant="ghost" icon="i-heroicons-x-mark" @click="close" />
          </div>
        </div>
      </template>

      <div v-if="!agent" class="py-8 text-center">
        <UIcon name="i-heroicons-arrow-path" class="mx-auto h-8 w-8 animate-spin text-gray-600" />
        <p class="mt-2 text-sm text-gray-400">Loading agent details...</p>
      </div>

      <div v-else class="space-y-4">
        <!-- Overview Cards -->
        <div class="grid grid-cols-4 gap-3">
          <div class="bg-gray-800 p-3 rounded-lg">
            <div class="text-xs text-gray-400">Status</div>
            <div class="text-lg font-semibold capitalize" :class="getStatusTextColor(agent.status)">
              {{ agent.status }}
            </div>
            <div v-if="agent.process?.pid" class="text-xs text-gray-500 mt-1">
              PID: {{ agent.process.pid }}
            </div>
          </div>

          <div class="bg-gray-800 p-3 rounded-lg">
            <div class="text-xs text-gray-400">CPU Usage</div>
            <div class="text-lg font-semibold">{{ agent.resourceUsage?.cpuPercent?.toFixed(1) || 0 }}%</div>
            <UProgress
              :value="agent.resourceUsage?.cpuPercent || 0"
              :color="(agent.resourceUsage?.cpuPercent || 0) > 80 ? 'error' : 'primary'"
              size="xs"
              class="mt-1"
            />
          </div>

          <div class="bg-gray-800 p-3 rounded-lg">
            <div class="text-xs text-gray-400">Memory</div>
            <div class="text-lg font-semibold">{{ formatBytes((agent.resourceUsage?.memoryMB || 0) * 1024 * 1024) }}</div>
            <UProgress
              :value="(agent.resourceUsage?.memoryMB || 0) / 512 * 100"
              :color="(agent.resourceUsage?.memoryMB || 0) > 400 ? 'error' : 'primary'"
              size="xs"
              class="mt-1"
            />
          </div>

          <div class="bg-gray-800 p-3 rounded-lg">
            <div class="text-xs text-gray-400">Tasks</div>
            <div class="text-lg font-semibold">
              {{ agent.completedTasks }} <span class="text-sm text-gray-500">done</span>
            </div>
            <div v-if="agent.pendingTasks > 0" class="text-xs text-gray-500 mt-1">
              {{ agent.pendingTasks }} pending
            </div>
          </div>
        </div>

        <!-- Current Task -->
        <div v-if="agent.currentTask" class="bg-blue-900/20 border border-blue-500/30 p-3 rounded-lg">
          <div class="flex items-center gap-2 text-blue-400 mb-2">
            <UIcon name="i-heroicons-play" class="h-4 w-4" />
            <span class="font-medium">Current Task</span>
          </div>
          <div class="text-sm">{{ agent.currentTask.description }}</div>
          <div class="text-xs text-gray-400 mt-1">
            Type: {{ agent.currentTask.type }} • ID: {{ agent.currentTask.id.slice(0, 8) }}
          </div>
        </div>

        <!-- Tabs -->
        <UTabs v-model="activeTab" :items="tabItems" />

        <div v-if="activeTab === 'logs'" class="bg-gray-900 rounded-lg p-3 h-64 overflow-auto font-mono text-xs">
          <div v-if="logs.length === 0" class="text-gray-500 text-center py-8">
            No logs yet...
          </div>
          <div
            v-for="(log, i) in logs"
            :key="i"
            class="py-1 border-b border-gray-800"
            :class="getLogLevelClass(log.level)"
          >
            <span class="text-gray-500">[{{ formatTime(log.timestamp) }}]</span>
            <span class="uppercase font-bold ml-1">{{ log.level }}:</span>
            <span class="ml-2">{{ log.message }}</span>
          </div>
        </div>

        <div v-else-if="activeTab === 'output'" class="bg-gray-900 rounded-lg p-3 h-64 overflow-auto font-mono text-xs">
          <div v-if="output.length === 0" class="text-gray-500 text-center py-8">
            No output yet...
          </div>
          <div
            v-for="(line, i) in output"
            :key="i"
            class="py-0.5"
            :class="{
              'text-red-400': line.type === 'stderr' || line.type === 'error',
              'text-green-400': line.type === 'result',
              'text-blue-400': line.type === 'progress',
              'text-gray-300': line.type === 'stdout',
              'text-gray-500': line.type === 'system',
            }"
          >
            <span class="text-gray-600">[{{ formatTime(line.timestamp) }}]</span>
            <span class="ml-1 text-gray-500">[{{ line.type }}]</span>
            <span class="ml-2">{{ line.content }}</span>
          </div>
        </div>

        <div v-else class="space-y-3">
          <div class="grid grid-cols-2 gap-3">
            <div>
              <div class="text-xs text-gray-500">Agent ID</div>
              <div class="text-sm font-mono">{{ agent.id }}</div>
            </div>
            <div>
              <div class="text-xs text-gray-500">Type</div>
              <div class="text-sm">{{ agent.type }}</div>
            </div>
            <div>
              <div class="text-xs text-gray-500">Role</div>
              <div class="text-sm">{{ agent.role }}</div>
            </div>
            <div>
              <div class="text-xs text-gray-500">Priority</div>
              <div class="text-sm capitalize">{{ agent.priority }}</div>
            </div>
            <div>
              <div class="text-xs text-gray-500">Spawned</div>
              <div class="text-sm">{{ formatDate(agent.spawnedAt) }}</div>
            </div>
            <div v-if="agent.startedAt">
              <div class="text-xs text-gray-500">Started</div>
              <div class="text-sm">{{ formatDate(agent.startedAt) }}</div>
            </div>
            <div v-if="agent.process?.containerId">
              <div class="text-xs text-gray-500">Container ID</div>
              <div class="text-sm font-mono">{{ agent.process.containerId.slice(0, 12) }}</div>
            </div>
            <div>
              <div class="text-xs text-gray-500">Auto Restart</div>
              <div class="text-sm">{{ agent.autoRestart ? 'Yes' : 'No' }} (max: {{ agent.maxRestarts }})</div>
            </div>
          </div>

          <div v-if="agent.resources">
            <div class="text-xs text-gray-500 mb-1">Resource Limits</div>
            <div class="text-sm">
              <span v-if="agent.resources.cpu">CPU: {{ agent.resources.cpu }} cores</span>
              <span v-if="agent.resources.memoryMB">• Memory: {{ agent.resources.memoryMB }} MB</span>
              <span v-if="agent.resources.diskMB">• Disk: {{ agent.resources.diskMB }} MB</span>
            </div>
          </div>

          <div v-if="agent.children?.length">
            <div class="text-xs text-gray-500 mb-1">Child Agents ({{ agent.children.length }})</div>
            <div class="flex flex-wrap gap-1">
              <UBadge v-for="child in agent.children" :key="child" size="xs" color="neutral">
                {{ child.slice(0, 8) }}
              </UBadge>
            </div>
          </div>
        </div>

        <!-- Actions -->
        <div class="flex items-center justify-between pt-4 border-t">
          <div class="text-xs text-gray-500">
            Last updated: {{ lastUpdated }}
          </div>
          <div class="flex items-center gap-2">
            <UButton
              v-if="canStop(agent.status)"
              color="error"
              variant="soft"
              icon="i-heroicons-stop"
              @click="killAgent"
            >
              Stop
            </UButton>
            <UButton
              v-if="canStop(agent.status)"
              color="error"
              icon="i-heroicons-x-circle"
              @click="killAgentForce"
            >
              Kill Force
            </UButton>
            <UButton
              v-if="agent.status === 'completed' || agent.status === 'failed'"
              color="primary"
              icon="i-heroicons-play"
              @click="restartAgent"
            >
              Restart
            </UButton>
          </div>
        </div>
      </div>
    </UCard>
  </UModal>
</template>

<script setup lang="ts">
import { ref, computed, watch, onMounted, onUnmounted } from 'vue';

interface LogEntry {
  level: 'debug' | 'info' | 'warn' | 'error';
  message: string;
  timestamp: string;
  source: string;
}

interface OutputEntry {
  type: string;
  content: string;
  timestamp: string;
}

interface Agent {
  id: string;
  name: string;
  type: string;
  role: string;
  status: string;
  priority: string;
  autoRestart: boolean;
  maxRestarts: number;
  process?: {
    pid?: number;
    containerId?: string;
  };
  resourceUsage?: {
    cpuPercent: number;
    memoryMB: number;
  };
  health?: {
    healthy: boolean;
  };
  currentTask?: {
    id: string;
    type: string;
    description: string;
  };
  completedTasks: number;
  pendingTasks: number;
  children?: string[];
  resources?: {
    cpu?: number;
    memoryMB?: number;
    diskMB?: number;
  };
  spawnedAt: string;
  startedAt?: string;
}

const props = defineProps<{
  agentId?: string;
}>();

const emit = defineEmits<{
  close: [];
  kill: [agentId: string, force: boolean];
}>();

const agent = ref<Agent | null>(null);
const logs = ref<LogEntry[]>([]);
const output = ref<OutputEntry[]>([]);
const activeTab = ref('logs');
const lastUpdated = ref('Never');
const eventSource = ref<EventSource | null>(null);
const refreshInterval = ref<NodeJS.Timeout | null>(null);

const tabItems = [
  { key: 'logs', label: 'Logs', icon: 'i-heroicons-document-text' },
  { key: 'output', label: 'Output', icon: 'i-heroicons-terminal' },
  { key: 'info', label: 'Info', icon: 'i-heroicons-information-circle' },
];

async function fetchAgentDetails() {
  if (!props.agentId) return;

  try {
    const result = await fetch(`/api/agents/${props.agentId}`)
    const response = await result.json() as {
      success: boolean
      agent: Agent & { logs?: LogEntry[] }
    }
    if (response.success) {
      agent.value = response.agent;
      logs.value = response.agent.logs || [];
      lastUpdated.value = new Date().toLocaleTimeString();
    }
  } catch (error) {
    console.error('Failed to fetch agent details:', error);
  }
}

function setupEventStream() {
  if (!props.agentId || eventSource.value) return;

  eventSource.value = new EventSource(`/api/agents/${props.agentId}/output`);

  eventSource.value.onmessage = (event) => {
    try {
      const data = JSON.parse(event.data);

      if (data.type === 'output' && data.data) {
        output.value.push(data.data);
        // Keep only last 500 lines
        if (output.value.length > 500) {
          output.value = output.value.slice(-500);
        }
      }

      if (data.type === 'status') {
        agent.value = { ...agent.value, status: data.status } as Agent;
      }

      if (data.type === 'error') {
        console.error('SSE error:', data.error);
      }
    } catch {
      // Not JSON, treat as plain output
      output.value.push({
        type: 'stdout',
        content: event.data,
        timestamp: new Date().toISOString(),
      });
    }
  };

  eventSource.value.onerror = () => {
    eventSource.value?.close();
    eventSource.value = null;
  };
}

function close() {
  eventSource.value?.close();
  eventSource.value = null;
  emit('close');
}

function killAgent() {
  if (props.agentId) {
    emit('kill', props.agentId, false);
  }
}

function killAgentForce() {
  if (props.agentId) {
    emit('kill', props.agentId, true);
  }
}

function restartAgent() {
  // Restart logic would go here
  console.log('Restart agent:', props.agentId);
}

function canStop(status: string): boolean {
  return ['running', 'executing', 'ready', 'spawning', 'initializing'].includes(status);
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

function getLogLevelClass(level: string): string {
  const classes: Record<string, string> = {
    debug: 'text-gray-500',
    info: 'text-blue-400',
    warn: 'text-yellow-400',
    error: 'text-red-400',
  };
  return classes[level] || 'text-gray-400';
}

function formatTime(timestamp: string): string {
  return new Date(timestamp).toLocaleTimeString();
}

function formatDate(timestamp: string): string {
  return new Date(timestamp).toLocaleString();
}

function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
}

// Watch for agent ID changes
watch(() => props.agentId, (newId) => {
  if (newId) {
    fetchAgentDetails();
    setupEventStream();
  } else {
    eventSource.value?.close();
    eventSource.value = null;
  }
}, { immediate: true });

// Auto-refresh details
onMounted(() => {
  refreshInterval.value = setInterval(() => {
    if (props.agentId && activeTab.value === 'info') {
      fetchAgentDetails();
    }
  }, 3000);
});

onUnmounted(() => {
  eventSource.value?.close();
  if (refreshInterval.value) {
    clearInterval(refreshInterval.value);
  }
});
</script>
