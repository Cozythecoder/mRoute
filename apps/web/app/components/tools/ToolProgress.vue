<template>
  <div class="tool-progress">
    <!-- Progress Bar -->
    <div v-if="progress" class="progress-section">
      <div class="flex items-center justify-between mb-2">
        <span class="text-sm font-medium text-gray-700 dark:text-gray-300 capitalize">
          {{ progress.stage }}
        </span>
        <span v-if="progress.percent !== undefined" class="text-sm text-gray-500">
          {{ progress.percent }}%
        </span>
      </div>

      <UProgress
        :value="progress.percent || 0"
        :color="progressColor"
        :animation="isActive ? 'swing' : undefined"
      />

      <p v-if="progress.message" class="text-sm text-gray-500 mt-2">
        {{ progress.message }}
      </p>

      <!-- Partial Results -->
      <div v-if="progress.partial" class="partial-results mt-3">
        <p class="text-xs text-gray-400 mb-1">Partial results:</p>
        <pre class="partial-content">{{ formatPartial(progress.partial) }}</pre>
      </div>

      <!-- Metadata -->
      <div v-if="progress.metadata && Object.keys(progress.metadata).length > 0" class="metadata mt-2">
        <div class="flex flex-wrap gap-2">
          <UBadge
            v-for="(value, key) in progress.metadata"
            :key="key"
            color="neutral"
            size="xs"
            variant="soft"
          >
            {{ key }}: {{ formatMetadataValue(value) }}
          </UBadge>
        </div>
      </div>
    </div>

    <!-- Execution Status Indicator -->
    <div class="status-section mt-4">
      <div class="flex items-center gap-2">
        <!-- Active Spinner -->
        <UIcon
          v-if="isActive"
          name="i-heroicons-arrow-path"
          class="w-5 h-5 animate-spin text-blue-500"
        />

        <!-- Success Icon -->
        <UIcon
          v-else-if="isComplete"
          name="i-heroicons-check-circle"
          class="w-5 h-5 text-green-500"
        />

        <!-- Error Icon -->
        <UIcon
          v-else-if="isError"
          name="i-heroicons-x-circle"
          class="w-5 h-5 text-red-500"
        />

        <!-- Status Text -->
        <span
          class="text-sm font-medium"
          :class="statusTextClass"
        >
          {{ statusText }}
        </span>
      </div>

      <!-- Execution Time -->
      <p v-if="executionTime" class="text-xs text-gray-400 mt-1">
        Execution time: {{ formatDuration(executionTime) }}
      </p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';

interface ToolProgressType {
  stage: string;
  percent?: number;
  message?: string;
  partial?: unknown;
  metadata?: Record<string, unknown>;
}

interface Props {
  progress?: ToolProgressType | null;
  result?: unknown;
}

const props = defineProps<Props>();

// Computed properties
const isActive = computed(() => {
  if (!props.progress) return false;
  return !['complete', 'error', 'failed'].includes(props.progress.stage);
});

const isComplete = computed(() => {
  if (!props.progress) return false;
  return props.progress.stage === 'complete';
});

const isError = computed(() => {
  if (!props.progress) return false;
  return props.progress.stage === 'error' || props.progress.stage === 'failed';
});

const progressColor = computed(() => {
  if (isError.value) return 'error';
  if (isComplete.value) return 'success';
  return 'info';
});

const statusText = computed(() => {
  if (!props.progress) return 'Waiting to start...';

  switch (props.progress.stage) {
    case 'starting':
      return 'Starting...';
    case 'preparing':
      return 'Preparing...';
    case 'reading':
      return 'Reading...';
    case 'writing':
      return 'Writing...';
    case 'editing':
      return 'Editing...';
    case 'searching':
      return 'Searching...';
    case 'fetching':
      return 'Fetching...';
    case 'processing':
      return 'Processing...';
    case 'matching':
      return 'Matching...';
    case 'parsing':
      return 'Parsing...';
    case 'waiting':
      return 'Waiting for user...';
    case 'spawning':
      return 'Spawning agent...';
    case 'running':
      return 'Running...';
    case 'creating':
      return 'Creating...';
    case 'updating':
      return 'Updating...';
    case 'stopping':
      return 'Stopping...';
    case 'connecting':
      return 'Connecting...';
    case 'downloading':
      return 'Downloading...';
    case 'saving':
      return 'Saving...';
    case 'complete':
      return 'Complete';
    case 'error':
    case 'failed':
      return 'Failed';
    default:
      return props.progress.stage.charAt(0).toUpperCase() + props.progress.stage.slice(1);
  }
});

const statusTextClass = computed(() => {
  if (isError.value) return 'text-red-600 dark:text-red-400';
  if (isComplete.value) return 'text-green-600 dark:text-green-400';
  return 'text-blue-600 dark:text-blue-400';
});

const executionTime = computed(() => {
  if (props.result && typeof props.result === 'object') {
    return (props.result as any).executionTime;
  }
  return undefined;
});

// Helper functions
function formatPartial(partial: unknown): string {
  if (typeof partial === 'string') return partial;
  if (typeof partial === 'number') return String(partial);
  try {
    return JSON.stringify(partial, null, 2);
  } catch {
    return String(partial);
  }
}

function formatMetadataValue(value: unknown): string {
  if (typeof value === 'string') return value;
  if (typeof value === 'number') return String(value);
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  try {
    return JSON.stringify(value).substring(0, 50);
  } catch {
    return '...';
  }
}

function formatDuration(ms: number): string {
  if (ms < 1000) {
    return `${ms}ms`;
  }
  if (ms < 60000) {
    return `${(ms / 1000).toFixed(1)}s`;
  }
  const minutes = Math.floor(ms / 60000);
  const seconds = ((ms % 60000) / 1000).toFixed(1);
  return `${minutes}m ${seconds}s`;
}
</script>

<style scoped>
.tool-progress {
  @apply p-4 bg-gray-50 dark:bg-gray-800 rounded-lg;
}

.progress-section {
  @apply space-y-2;
}

.partial-results {
  @apply bg-white dark:bg-gray-700 p-2 rounded border border-gray-200 dark:border-gray-600;
}

.partial-content {
  @apply text-xs font-mono text-gray-600 dark:text-gray-300 whitespace-pre-wrap;
  max-height: 150px;
  overflow-y: auto;
}

.metadata {
  @apply pt-2 border-t border-gray-200 dark:border-gray-700;
}

.status-section {
  @apply pt-3 border-t border-gray-200 dark:border-gray-700;
}
</style>
