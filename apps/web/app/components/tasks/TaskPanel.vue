<script setup lang="ts">
import RekaCard from '../reka/layout/RekaCard.vue';
import { AccordionItem, AccordionTrigger, AccordionContent } from 'reka-ui';
import TaskCard from './TaskCard.vue';
import TaskList from './TaskList.vue';
import TaskDetail from './TaskDetail.vue';
import CreateTaskDialog from './CreateTaskDialog.vue';

interface Task {
  id: string;
  type: string;
  name: string;
  status: 'pending' | 'running' | 'completed' | 'failed' | 'killed' | 'cancelled';
  progress: {
    current: number;
    total: number;
    message?: string;
  };
  isBackground: boolean;
  createdAt: string;
  startedAt?: string;
  completedAt?: string;
  description?: string;
  command?: string;
  args?: string[];
  cwd?: string;
  output?: {
    stdout?: string;
    stderr?: string;
    exitCode?: number;
  };
  error?: string;
  tags?: string[];
}

interface TaskStats {
  total: number;
  running: number;
  background: number;
  stalled: number;
}

const tasks = ref<Task[]>([]);
const stats = ref<TaskStats | null>(null);
const loading = ref(false);
const selectedTask = ref<Task | null>(null);
const showDetail = ref(false);
const showCreateDialog = ref(false);
const activeFilter = ref('all');
const refreshInterval = ref<NodeJS.Timeout | null>(null);

const filters = [
  { label: 'All', value: 'all' },
  { label: 'Running', value: 'running' },
  { label: 'Pending', value: 'pending' },
  { label: 'Background', value: 'background' },
  { label: 'Completed', value: 'completed' },
];

const filteredTasks = computed(() => {
  switch (activeFilter.value) {
    case 'running':
      return tasks.value.filter(t => t.status === 'running');
    case 'pending':
      return tasks.value.filter(t => t.status === 'pending');
    case 'background':
      return tasks.value.filter(t => t.isBackground);
    case 'completed':
      return tasks.value.filter(t => ['completed', 'failed', 'killed', 'cancelled'].includes(t.status));
    default:
      return tasks.value;
  }
});

const fetchTasks = async () => {
  loading.value = true;
  try {
    const response = await $fetch('/api/tasks') as { tasks: Task[]; stats: TaskStats };
    tasks.value = response.tasks;
    stats.value = response.stats;
  } catch (error) {
    console.error('Failed to fetch tasks:', error);
  } finally {
    loading.value = false;
  }
};

const selectTask = (task: Task) => {
  selectedTask.value = task;
  showDetail.value = true;
};

const startTask = async (task: Task) => {
  try {
    await $fetch(`/api/tasks/${task.id}/start`, { method: 'POST' });
    fetchTasks();
  } catch (error) {
    console.error('Failed to start task:', error);
  }
};

const stopTask = async (task: Task) => {
  try {
    await $fetch(`/api/tasks/${task.id}/stop`, { method: 'POST' });
    fetchTasks();
  } catch (error) {
    console.error('Failed to stop task:', error);
  }
};

const cancelTask = async (task: Task) => {
  try {
    await $fetch(`/api/tasks/${task.id}/cancel`, { method: 'POST' });
    fetchTasks();
  } catch (error) {
    console.error('Failed to cancel task:', error);
  }
};

const onTaskCreated = () => {
  fetchTasks();
  showCreateDialog.value = false;
};

const onTaskUpdated = () => {
  fetchTasks();
};

onMounted(() => {
  fetchTasks();
  // Refresh every 5 seconds
  refreshInterval.value = setInterval(fetchTasks, 5000);
});

onUnmounted(() => {
  if (refreshInterval.value) {
    clearInterval(refreshInterval.value);
  }
});
</script>

<template>
  <div class="space-y-4">
    <!-- Stats Overview -->
    <div class="bg-[var(--surface-primary)] border border-[var(--border)] rounded-lg">
      <div class="p-4">
        <div class="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div class="text-center">
            <div class="text-2xl font-bold text-[var(--text-primary)]">{{ stats?.total || 0 }}</div>
            <div class="text-xs text-[var(--text-secondary)]">Total Tasks</div>
          </div>
          <div class="text-center">
            <div class="text-2xl font-bold text-blue-400">{{ stats?.running || 0 }}</div>
            <div class="text-xs text-[var(--text-secondary)]">Running</div>
          </div>
          <div class="text-center">
            <div class="text-2xl font-bold text-purple-400">{{ stats?.background || 0 }}</div>
            <div class="text-xs text-[var(--text-secondary)]">Background</div>
          </div>
          <div class="text-center">
            <div class="text-2xl font-bold text-red-400">{{ stats?.stalled || 0 }}</div>
            <div class="text-xs text-[var(--text-secondary)]">Stalled</div>
          </div>
        </div>
      </div>
    </div>

    <!-- Filter tabs -->
    <div class="flex items-center gap-2 flex-wrap">
      <button
        v-for="filter in filters"
        :key="filter.value"
        class="px-3 py-1.5 rounded-md text-sm font-medium transition-colors"
        :class="activeFilter === filter.value
          ? 'bg-[var(--accent-primary)] text-[var(--surface-primary)]'
          : 'bg-[var(--surface-secondary)] text-[var(--text-secondary)] hover:bg-[var(--surface-tertiary)]'"
        @click="activeFilter = filter.value"
      >
        {{ filter.label }}
      </button>
    </div>

    <!-- Task List -->
    <TaskList
      :tasks="filteredTasks"
      :stats="stats"
      :loading="loading"
      :selected-task="selectedTask"
      @select="selectTask"
      @start="startTask"
      @stop="stopTask"
      @cancel="cancelTask"
      @refresh="fetchTasks"
      @create="showCreateDialog = true"
    />

    <!-- Create Task Dialog -->
    <CreateTaskDialog
      v-model:open="showCreateDialog"
      @created="onTaskCreated"
    />

    <!-- Task Detail Dialog -->
    <TaskDetail
      v-model:open="showDetail"
      :task="selectedTask"
      @close="selectedTask = null; showDetail = false"
      @updated="onTaskUpdated"
    />
  </div>
</template>
