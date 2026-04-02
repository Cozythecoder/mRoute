<template>
  <div class="agent-monitor">
    <!-- Header -->
    <div class="flex items-center justify-between p-4 border-b border-gray-800">
      <div class="flex items-center gap-3">
        <div
          class="w-3 h-3 rounded-full"
          :class="getStatusColor(agentStatus)"
        />
        <div>
          <h3 class="font-semibold">{{ agentName || 'Agent Monitor' }}</h3>
          <p class="text-xs text-gray-500">{{ agentId }}</p>
        </div>
      </div>
      <div class="flex items-center gap-2">
        <UBadge
          :color="isConnected ? 'success' : 'neutral'"
          variant="subtle"
          size="xs"
        >
          {{ isConnected ? 'Live' : 'Offline' }}
        </UBadge>
        <UButton
          icon="i-heroicons-x-mark"
          color="neutral"
          variant="ghost"
          size="xs"
          @click="$emit('close')"
        />
      </div>
    </div>

    <!-- Progress Section -->
    <div v-if="currentProgress" class="p-4 border-b border-gray-800 bg-gray-800/30">
      <div class="flex items-center justify-between mb-2">
        <span class="text-sm font-medium">{{ currentProgress.message || 'Processing...' }}</span>
        <span class="text-sm text-gray-500">
          {{ currentProgress.current }} / {{ currentProgress.total }}
        </span>
      </div>
      <UProgress
        :value="currentProgress.current"
        :max="currentProgress.total"
        size="sm"
        color="primary"
      />
    </div>

    <!-- Token Usage -->
    <div v-if="tokenUsage" class="p-4 border-b border-gray-800">
      <div class="flex items-center gap-4 text-sm">
        <div class="flex items-center gap-2">
          <UIcon name="i-heroicons-bolt" class="w-4 h-4 text-yellow-500" />
          <span>{{ tokenUsage.totalTokens.toLocaleString() }} tokens</span>
        </div>
        <div class="text-gray-500">
          <span class="text-xs">Prompt: {{ tokenUsage.promptTokens.toLocaleString() }}</span>
          <span class="mx-2">|</span>
          <span class="text-xs">Completion: {{ tokenUsage.completionTokens.toLocaleString() }}</span>
        </div>
      </div>
    </div>

    <!-- Output Log -->
    <div class="output-log p-4 max-h-96 overflow-y-auto">
      <TransitionGroup name="output">
        <div
          v-for="(output, index) in outputs"
          :key="`${index}-${output.sequence}`"
          class="output-line mb-2 font-mono text-sm"
          :class="getOutputClass(output.type)"
        >
          <span class="text-gray-500 text-xs mr-2">
            {{ formatTime(output.timestamp) }}
          </span>
          <span class="whitespace-pre-wrap">{{ output.content }}</span>
        </div>
      </TransitionGroup>

      <!-- Empty State -->
      <div v-if="outputs.length === 0" class="text-center text-gray-500 py-8">
        <UIcon name="i-heroicons-terminal" class="w-12 h-12 mx-auto mb-3 opacity-50" />
        <p>Waiting for output...</p>
      </div>
    </div>

    <!-- Footer -->
    <div class="p-3 border-t border-gray-800 text-xs text-gray-500 flex items-center justify-between">
      <span>{{ outputs.length }} messages</span>
      <div class="flex items-center gap-2">
        <label class="flex items-center gap-1 cursor-pointer">
          <UCheckbox v-model="autoScroll" size="xs" />
          <span>Auto-scroll</span>
        </label>
        <UButton
          icon="i-heroicons-trash"
          color="neutral"
          variant="ghost"
          size="xs"
          @click="clearOutputs"
        >
          Clear
        </UButton>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useRealtimeAgents } from '../../composables/useRealtimeAgents';

interface AgentOutput {
  type: 'stdout' | 'stderr' | 'system' | 'result' | 'error';
  content: string;
  timestamp: number;
  sequence: number;
}

interface ProgressInfo {
  current: number;
  total: number;
  message?: string;
}

interface TokenUsage {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
}

const props = defineProps<{
  agentId: string;
  agentName?: string;
}>();

const emit = defineEmits<{
  close: [];
}>();

const outputs = ref<AgentOutput[]>([]);
const agentStatus = ref<string>('unknown');
const currentProgress = ref<ProgressInfo | null>(null);
const tokenUsage = ref<TokenUsage | null>(null);
const autoScroll = ref(true);
const outputContainer = ref<HTMLElement | null>(null);

// Real-time connection for specific agent
const realtime = useRealtimeAgents({ agentId: props.agentId, autoConnect: true });
const { isConnected } = realtime;

// Event handlers
realtime.onAgentStatus((event) => {
  agentStatus.value = event.status;

  // Add status change to output
  outputs.value.push({
    type: 'system',
    content: `Status changed: ${event.status}`,
    timestamp: Date.now(),
    sequence: outputs.value.length
  });

  scrollToBottom();
}, { agentId: props.agentId });

realtime.onAgentOutput((event) => {
  outputs.value.push({
    type: event.output.type,
    content: event.output.content,
    timestamp: event.output.timestamp,
    sequence: event.output.sequence
  });

  // Trim if too many
  if (outputs.value.length > 1000) {
    outputs.value = outputs.value.slice(-500);
  }

  scrollToBottom();
}, { agentId: props.agentId });

realtime.onJobProgress((event) => {
  if (event.type === 'tokenUsage' && event.usage) {
    tokenUsage.value = event.usage;
  }
}, { agentId: props.agentId });

realtime.onWorkflowStatus((event) => {
  if (event.progress) {
    currentProgress.value = {
      current: event.progress.current,
      total: event.progress.total,
      message: `Workflow ${event.status}`
    };
  }
}, { agentId: props.agentId });

// Helper functions
function getStatusColor(status: string): string {
  const colors: Record<string, string> = {
    pending: 'bg-gray-400',
    running: 'bg-green-500 animate-pulse',
    paused: 'bg-yellow-500',
    completed: 'bg-blue-500',
    failed: 'bg-red-500',
    killed: 'bg-gray-600'
  };
  return colors[status] || 'bg-gray-400';
}

function getOutputClass(type: string): string {
  const classes: Record<string, string> = {
    stdout: 'text-gray-300',
    stderr: 'text-red-400',
    system: 'text-blue-400',
    result: 'text-green-400',
    error: 'text-red-400'
  };
  return classes[type] || 'text-gray-300';
}

function formatTime(timestamp: number): string {
  return new Date(timestamp).toLocaleTimeString([], { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

function clearOutputs() {
  outputs.value = [];
}

function scrollToBottom() {
  if (!autoScroll.value) return;

  nextTick(() => {
    const container = outputContainer.value;
    if (container) {
      container.scrollTop = container.scrollHeight;
    }
  });
}

// Cleanup on unmount
onUnmounted(() => {
  realtime.disconnect();
});
</script>

<style scoped>
.agent-monitor {
  @apply bg-gray-900 rounded-lg border border-gray-800 flex flex-col;
}

.output-log {
  @apply flex-1 overflow-y-auto font-mono text-sm;
  scrollbar-width: thin;
  scrollbar-color: theme('colors.gray.700') transparent;
}

.output-log::-webkit-scrollbar {
  width: 6px;
}

.output-log::-webkit-scrollbar-track {
  background: transparent;
}

.output-log::-webkit-scrollbar-thumb {
  @apply bg-gray-700 rounded-full;
}

/* Transition animations */
.output-enter-active,
.output-leave-active {
  @apply transition-all duration-200;
}

.output-enter-from {
  @apply opacity-0 translate-y-1;
}

.output-leave-to {
  @apply opacity-0;
}
</style>
