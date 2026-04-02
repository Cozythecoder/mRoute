<script setup lang="ts">
import {
  DialogRoot,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogClose
} from 'reka-ui';
import RekaCard from '../reka/layout/RekaCard.vue';
import TaskProgress from './TaskProgress.vue';

interface Task {
  id: string;
  type: string;
  name: string;
  description?: string;
  status: 'pending' | 'running' | 'completed' | 'failed' | 'killed' | 'cancelled';
  progress: {
    current: number;
    total: number;
    message?: string;
  };
  output?: {
    stdout?: string;
    stderr?: string;
    exitCode?: number;
  };
  error?: string;
  isBackground: boolean;
  createdAt: string;
  startedAt?: string;
  completedAt?: string;
  command?: string;
  args?: string[];
  cwd?: string;
  tags?: string[];
}

const props = defineProps<{
  open: boolean;
  task: Task | null;
}>();

const emit = defineEmits<{
  (e: 'update:open', value: boolean): void;
  (e: 'close'): void;
  (e: 'updated'): void;
}>();

const refreshingOutput = ref(false);
const localOutput = ref<{ stdout?: string; stderr?: string }>({});

const hasOutput = computed(() => {
  return props.task?.output?.stdout ||
    props.task?.output?.stderr ||
    props.task?.error;
});

const getStatusColor = (status: string) => {
  const colors: Record<string, string> = {
    pending: 'bg-[var(--text-tertiary)] text-[var(--text-primary)]',
    running: 'bg-blue-500/20 text-blue-400',
    completed: 'bg-green-500/20 text-green-400',
    failed: 'bg-red-500/20 text-red-400',
    killed: 'bg-orange-500/20 text-orange-400',
    cancelled: 'bg-[var(--surface-tertiary)] text-[var(--text-secondary)]'
  };
  return colors[status] || colors.pending;
};

const getTaskIcon = (type: string) => {
  switch (type) {
    case 'local_bash': return 'i-heroicons-command-line';
    case 'local_agent': return 'i-heroicons-cpu-chip';
    case 'remote_agent': return 'i-heroicons-globe-alt';
    case 'in_process_teammate': return 'i-heroicons-user-group';
    case 'local_workflow': return 'i-heroicons-arrow-path';
    case 'monitor_mcp': return 'i-heroicons-eye';
    case 'dream': return 'i-heroicons-moon';
    default: return 'i-heroicons-square-3-stack-3d';
  }
};

const getTaskIconColor = (type: string) => {
  switch (type) {
    case 'local_bash': return 'text-purple-400';
    case 'local_agent': return 'text-blue-400';
    case 'remote_agent': return 'text-green-400';
    case 'in_process_teammate': return 'text-yellow-400';
    case 'local_workflow': return 'text-orange-400';
    case 'monitor_mcp': return 'text-cyan-400';
    case 'dream': return 'text-indigo-400';
    default: return 'text-gray-400';
  }
};

const formatDate = (date: string) => {
  return new Date(date).toLocaleString();
};

const close = () => {
  emit('update:open', false);
  emit('close');
};

const startTask = async () => {
  if (!props.task) return;
  try {
    await $fetch(`/api/tasks/${props.task.id}/start`, { method: 'POST' });
    emit('updated');
  } catch (error) {
    console.error('Failed to start task:', error);
  }
};

const stopTask = async () => {
  if (!props.task) return;
  try {
    await $fetch(`/api/tasks/${props.task.id}/stop`, { method: 'POST' });
    emit('updated');
  } catch (error) {
    console.error('Failed to stop task:', error);
  }
};

const cancelTask = async () => {
  if (!props.task) return;
  try {
    await $fetch(`/api/tasks/${props.task.id}/cancel`, { method: 'POST' });
    emit('updated');
    close();
  } catch (error) {
    console.error('Failed to cancel task:', error);
  }
};

const refreshOutput = async () => {
  if (!props.task) return;
  refreshingOutput.value = true;
  try {
    const response = await $fetch(`/api/tasks/${props.task.id}/progress`) as { output?: { stdout?: string; stderr?: string } };
    localOutput.value = response.output || {};
  } catch (error) {
    console.error('Failed to refresh output:', error);
  } finally {
    refreshingOutput.value = false;
  }
};
</script>

<template>
  <DialogRoot :open="open" @update:open="emit('update:open', $event)">
    <DialogContent
      class="max-w-2xl max-h-[90vh] overflow-hidden bg-[var(--surface-primary)] border border-[var(--border)] text-[var(--text-primary)]"
    >
      <template v-if="task">
        <div class="p-6 pb-0">
          <div class="flex items-center justify-between">
            <div class="flex items-center gap-3">
              <UIcon
                :name="getTaskIcon(task.type)"
                class="h-6 w-6"
                :class="getTaskIconColor(task.type)"
              />
              <div>
                <DialogTitle class="text-lg font-semibold">{{ task.name }}</DialogTitle>
                <DialogDescription class="text-xs text-[var(--text-tertiary)]">
                  {{ task.id }}
                </DialogDescription>
              </div>
            </div>
            <DialogRootClose
              class="p-2 rounded-md text-[var(--text-secondary)] hover:bg-[var(--surface-secondary)] transition-colors"
            >
              <UIcon name="i-heroicons-x-mark" class="h-5 w-5" />
            </DialogRootClose>
          </div>
        </div>

        <div class="flex-1 space-y-6 overflow-y-auto p-6 scrollbar-thin">
          <!-- Status -->
          <div class="flex items-center gap-4">
            <span
              class="inline-flex items-center px-3 py-1 rounded-full text-sm font-medium"
              :class="getStatusColor(task.status)"
            >
              {{ task.status }}
            </span>
            <span v-if="task.isBackground" class="text-xs text-[var(--text-tertiary)]">Background Task</span>
          </div>

          <!-- Progress -->
          <div v-if="task.status === 'running' || task.progress.current > 0">
            <label class="mb-1 block text-sm font-medium text-[var(--text-secondary)]">Progress</label>
            <TaskProgress :progress="task.progress" size="lg" />
          </div>

          <!-- Details -->
          <div class="space-y-3">
            <div
              v-if="task.description"
              class="bg-[var(--surface-secondary)] border border-[var(--border)] rounded-lg"
            >
              <div class="p-3">
                <label class="block text-xs text-[var(--text-tertiary)] mb-1">Description</label>
                <p class="text-sm text-[var(--text-primary)]">{{ task.description }}</p>
              </div>
            </div>

            <div
              v-if="task.command"
              class="bg-[var(--surface-secondary)] border border-[var(--border)] rounded-lg"
            >
              <div class="p-3">
                <label class="block text-xs text-[var(--text-tertiary)] mb-1">Command</label>
                <code class="block font-mono text-sm text-[var(--text-primary)]">
                  {{ task.command }} {{ task.args?.join(' ') }}
                </code>
                <p v-if="task.cwd" class="mt-1 text-xs text-[var(--text-tertiary)]">
                  Working dir: {{ task.cwd }}
                </p>
              </div>
            </div>
          </div>

          <!-- Timeline -->
          <div class="space-y-2">
            <label class="block text-sm font-medium text-[var(--text-secondary)]">Timeline</label>
            <div class="space-y-1 text-sm">
              <p>
                <span class="text-[var(--text-tertiary)]">Created:</span>
                <span class="text-[var(--text-primary)] ml-1">{{ formatDate(task.createdAt) }}</span>
              </p>
              <p v-if="task.startedAt">
                <span class="text-[var(--text-tertiary)]">Started:</span>
                <span class="text-[var(--text-primary)] ml-1">{{ formatDate(task.startedAt) }}</span>
              </p>
              <p v-if="task.completedAt">
                <span class="text-[var(--text-tertiary)]">Completed:</span>
                <span class="text-[var(--text-primary)] ml-1">{{ formatDate(task.completedAt) }}</span>
              </p>
            </div>
          </div>

          <!-- Tags -->
          <div v-if="task.tags?.length" class="flex flex-wrap gap-2">
            <span
              v-for="tag in task.tags"
              :key="tag"
              class="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-[var(--surface-tertiary)] text-[var(--text-secondary)]"
            >
              {{ tag }}
            </span>
          </div>

          <!-- Output -->
          <div v-if="hasOutput" class="space-y-2">
            <div class="flex items-center justify-between">
              <label class="block text-sm font-medium text-[var(--text-secondary)]">Output</label>
              <button
                v-if="task.status === 'running'"
                class="p-1.5 rounded-md text-[var(--text-secondary)] hover:bg-[var(--surface-secondary)] transition-colors"
                :class="{ 'animate-spin': refreshingOutput }"
                @click="refreshOutput"
              >
                <UIcon name="i-heroicons-arrow-path" class="h-4 w-4" />
              </button>
            </div>

            <div class="space-y-2">
              <div
                v-if="task.output?.stdout"
                class="max-h-64 overflow-auto rounded-lg bg-[var(--background)] p-3 font-mono text-sm scrollbar-thin"
              >
                <div class="mb-1 text-xs text-[var(--text-tertiary)]">stdout</div>
                <pre class="whitespace-pre-wrap text-[var(--text-primary)]">{{ task.output.stdout }}</pre>
              </div>
              <div
                v-if="task.output?.stderr"
                class="max-h-64 overflow-auto rounded-lg bg-red-500/10 p-3 font-mono text-sm scrollbar-thin"
              >
                <div class="mb-1 text-xs text-red-400">stderr</div>
                <pre class="whitespace-pre-wrap text-red-300">{{ task.output.stderr }}</pre>
              </div>
              <div
                v-if="task.error"
                class="rounded-lg bg-red-500/10 p-3"
              >
                <div class="mb-1 text-xs text-red-400">Error</div>
                <p class="text-sm text-red-300">{{ task.error }}</p>
              </div>
            </div>
          </div>
        </div>

        <!-- Actions -->
        <div class="p-6 pt-0 gap-2 flex justify-end border-t border-[var(--border)]">
          <button
            v-if="task.status === 'pending'"
            class="inline-flex items-center gap-1.5 px-4 py-2 rounded-md text-sm font-medium bg-[var(--status-success)] text-white hover:bg-[var(--status-success)]/90 transition-colors"
            @click="startTask"
          >
            <UIcon name="i-heroicons-play" class="h-4 w-4" />
            Start
          </button>
          <button
            v-if="task.status === 'running'"
            class="inline-flex items-center gap-1.5 px-4 py-2 rounded-md text-sm font-medium bg-[var(--status-warning)] text-white hover:bg-[var(--status-warning)]/90 transition-colors"
            @click="stopTask"
          >
            <UIcon name="i-heroicons-stop" class="h-4 w-4" />
            Stop
          </button>
          <button
            v-if="['running', 'pending'].includes(task.status)"
            class="inline-flex items-center gap-1.5 px-4 py-2 rounded-md text-sm font-medium bg-red-500/20 text-red-400 hover:bg-red-500/30 transition-colors"
            @click="cancelTask"
          >
            <UIcon name="i-heroicons-x-mark" class="h-4 w-4" />
            Cancel
          </button>
          <button
            class="inline-flex items-center gap-1.5 px-4 py-2 rounded-md text-sm font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-secondary)] transition-colors"
            @click="close"
          >
            Close
          </button>
        </div>
      </template>
    </DialogContent>
  </DialogRoot>
</template>
