<template>
  <div
    class="rounded-lg border p-3 text-sm"
    :class="getStatusClasses(status.status)"
  >
    <div class="flex items-center gap-2 mb-2">
      <UIcon :name="getSystemIcon(status.system)" class="w-4 h-4" />
      <span class="font-medium capitalize">{{ status.system }}</span>
      <UBadge
        :color="(getStatusColor(status.status) as 'error' | 'primary' | 'secondary' | 'success' | 'info' | 'warning' | 'neutral')"
        size="xs"
        variant="soft"
        class="ml-auto"
      >
        {{ status.status }}
      </UBadge>
    </div>

    <!-- Status-specific content -->
    <div class="space-y-2">
      <!-- Progress bar if available -->
      <div v-if="status.progress !== undefined">
        <UProgress :value="status.progress" class="h-1.5" />
        <p v-if="status.progressMessage" class="text-xs mt-1 opacity-80">
          {{ status.progressMessage }}
        </p>
      </div>

      <!-- Agent count for swarm -->
      <div v-if="status.system === 'swarm' && status.agentCount" class="flex items-center gap-2 text-xs">
        <UIcon name="i-heroicons-users" class="w-3 h-3" />
        <span>{{ status.agentCount }} agents</span>
      </div>

      <!-- Task list if available -->
      <div v-if="status.tasks && status.tasks.length > 0" class="space-y-1">
        <p class="text-xs font-medium opacity-70">Tasks:</p>
        <div
          v-for="task in status.tasks"
          :key="task.id"
          class="flex items-center gap-2 text-xs pl-2"
        >
          <UIcon
            :name="getTaskStatusIcon(task.status)"
            class="w-3 h-3"
            :class="getTaskStatusColor(task.status)"
          />
          <span class="truncate">{{ task.name }}</span>
        </div>
      </div>

      <!-- Result preview -->
      <div v-if="status.result" class="mt-2 pt-2 border-t border-current border-opacity-20">
        <p class="text-xs font-medium opacity-70 mb-1">Result:</p>
        <p class="text-xs opacity-90 line-clamp-3">{{ formatResult(status.result) }}</p>
      </div>

      <!-- Error message -->
      <div v-if="status.error" class="mt-2 text-xs text-red-400">
        <UIcon name="i-heroicons-exclamation-triangle" class="w-3 h-3 inline mr-1" />
        {{ status.error }}
      </div>

      <!-- Action buttons -->
      <div v-if="status.actions && status.actions.length > 0" class="flex gap-2 mt-2 pt-2 border-t border-current border-opacity-20">
        <UButton
          v-for="action in status.actions"
          :key="action.id"
          size="xs"
          :color="getActionColor(action.variant)"
          :variant="(action.variant === 'error' ? 'soft' : action.variant) as 'soft' | 'link' | 'solid' | 'outline' | 'subtle' | 'ghost' | undefined"
          @click="handleAction(action)"
        >
          {{ action.label }}
        </UButton>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
interface TaskStatus {
  id: string;
  name: string;
  status: 'pending' | 'running' | 'completed' | 'failed';
}

interface SystemAction {
  id: string;
  label: string;
  variant?: 'primary' | 'secondary' | 'neutral' | 'error';
  handler?: () => void;
}

interface SystemStatus {
  system: string;
  status: 'starting' | 'running' | 'completed' | 'error' | 'stopped';
  id?: string;
  progress?: number;
  progressMessage?: string;
  agentCount?: number;
  tasks?: TaskStatus[];
  result?: unknown;
  error?: string;
  actions?: SystemAction[];
}

const props = defineProps<{
  status: SystemStatus;
}>();

const emit = defineEmits<{
  action: [action: SystemAction];
}>();

function getStatusClasses(status: string): string {
  const baseClasses = 'border-opacity-30';
  switch (status) {
    case 'starting':
      return `bg-blue-500/10 border-blue-500/30 text-blue-400 ${baseClasses}`;
    case 'running':
      return `bg-purple-500/10 border-purple-500/30 text-purple-400 ${baseClasses}`;
    case 'completed':
      return `bg-green-500/10 border-green-500/30 text-green-400 ${baseClasses}`;
    case 'error':
      return `bg-red-500/10 border-red-500/30 text-red-400 ${baseClasses}`;
    case 'stopped':
      return `bg-gray-500/10 border-gray-500/30 text-gray-400 ${baseClasses}`;
    default:
      return `bg-neutral-500/10 border-neutral-500/30 text-neutral-400 ${baseClasses}`;
  }
}

function getStatusColor(status: string): 'error' | 'primary' | 'secondary' | 'success' | 'info' | 'warning' | 'neutral' {
  switch (status) {
    case 'starting':
      return 'info';
    case 'running':
      return 'primary';
    case 'completed':
      return 'success';
    case 'error':
      return 'error';
    case 'stopped':
      return 'neutral';
    default:
      return 'neutral';
  }
}

function getActionColor(variant: string | undefined): 'error' | 'primary' | 'secondary' | 'success' | 'info' | 'warning' | 'neutral' {
  const colorMap: Record<string, 'error' | 'primary' | 'secondary' | 'success' | 'info' | 'warning' | 'neutral'> = {
    primary: 'primary',
    secondary: 'secondary',
    neutral: 'neutral',
    error: 'error',
    success: 'success',
    warning: 'warning',
    info: 'info',
  };
  return colorMap[variant || 'neutral'] || 'neutral';
}

function getSystemIcon(system: string): string {
  const icons: Record<string, string> = {
    swarm: 'i-heroicons-user-group',
    agent: 'i-heroicons-user',
    batch: 'i-heroicons-squares-2x2',
    sparc: 'i-heroicons-cube-transparent',
    tool: 'i-heroicons-wrench',
    chat: 'i-heroicons-chat-bubble-left',
    mcp: 'i-heroicons-server',
    bridge: 'i-heroicons-arrow-path',
  };
  return icons[system] || 'i-heroicons-sparkles';
}

function getTaskStatusIcon(status: string): string {
  switch (status) {
    case 'completed':
      return 'i-heroicons-check-circle';
    case 'running':
      return 'i-heroicons-arrow-path';
    case 'failed':
      return 'i-heroicons-x-circle';
    default:
      return 'i-heroicons-clock';
  }
}

function getTaskStatusColor(status: string): string {
  switch (status) {
    case 'completed':
      return 'text-green-400';
    case 'running':
      return 'text-blue-400 animate-spin';
    case 'failed':
      return 'text-red-400';
    default:
      return 'text-gray-400';
  }
}

function formatResult(result: unknown): string {
  if (typeof result === 'string') return result;
  if (typeof result === 'object' && result !== null) {
    // Try to extract a summary from common result shapes
    const obj = result as Record<string, unknown>;
    if (obj.summary) return String(obj.summary);
    if (obj.message) return String(obj.message);
    if (obj.output) return String(obj.output);
    if (obj.content) return String(obj.content);
    return JSON.stringify(result).slice(0, 200);
  }
  return String(result);
}

function handleAction(action: SystemAction) {
  if (action.handler) {
    action.handler();
  }
  emit('action', action);
}
</script>

<style scoped>
.line-clamp-3 {
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
</style>
