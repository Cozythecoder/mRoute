<template>
  <div class="space-y-4">
    <!-- Timeline Header -->
    <div class="flex items-center justify-between">
      <h3 class="text-lg font-medium">Task Execution Timeline</h3>
      <UBadge :color="overallStatusColor">
        {{ overallStatus }}
      </UBadge>
    </div>

    <!-- Progress Overview -->
    <div class="bg-gray-900 rounded-lg p-4">
      <div class="flex items-center justify-between mb-2">
        <span class="text-sm text-gray-400">Overall Progress</span>
        <span class="text-sm font-medium">{{ overallProgress }}%</span>
      </div>
      <UProgress
        :value="overallProgress"
        :color="overallProgress === 100 ? 'success' : 'primary'"
        size="md"
      />
    </div>

    <!-- Phase Cards -->
    <div class="space-y-3">
      <div
        v-for="(phase, index) in phases"
        :key="phase.id"
        class="relative"
      >
        <!-- Connector Line -->
        <div
          v-if="index < phases.length - 1"
          class="absolute left-6 top-14 w-0.5 h-8 bg-gray-800"
          :class="{ 'bg-green-500': phase.status === 'completed' }"
        />

        <div
          class="flex items-start gap-4 p-4 rounded-lg border transition-all"
          :class="getPhaseCardClass(phase.status)"
        >
          <!-- Status Icon -->
          <div
            class="flex-shrink-0 w-12 h-12 rounded-full flex items-center justify-center"
            :class="getStatusIconClass(phase.status)"
          >
            <UIcon :name="getStatusIcon(phase.status)" class="w-6 h-6" />
          </div>

          <!-- Phase Info -->
          <div class="flex-1 min-w-0">
            <div class="flex items-center justify-between mb-1">
              <h4 class="font-medium">{{ phase.name }}</h4>
              <UBadge :color="getPhaseStatusColor(phase.status)" size="sm">
                {{ phase.status.replace('_', ' ') }}
              </UBadge>
            </div>

            <!-- Progress Bar -->
            <div class="mb-2">
              <UProgress
                :value="phase.progress"
                :color="getPhaseProgressColor(phase.status)"
                size="sm"
              />
            </div>

            <!-- Timing -->
            <div class="flex items-center gap-4 text-xs text-gray-400">
              <span v-if="phase.startTime" class="flex items-center gap-1">
                <UIcon name="i-heroicons-play" class="w-3 h-3" />
                Started {{ formatTime(phase.startTime) }}
              </span>
              <span v-if="phase.endTime" class="flex items-center gap-1">
                <UIcon name="i-heroicons-check" class="w-3 h-3" />
                Completed {{ formatTime(phase.endTime) }}
              </span>
              <span v-if="phase.startTime && !phase.endTime" class="flex items-center gap-1">
                <UIcon name="i-heroicons-clock" class="w-3 h-3" />
                Duration: {{ formatDuration(phase.startTime) }}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Empty State -->
    <div v-if="phases.length === 0" class="py-12 text-center">
      <UIcon name="i-heroicons-list-bullet" class="mx-auto h-12 w-12 text-gray-600" />
      <p class="mt-2 text-sm text-gray-400">No task phases yet</p>
      <p class="mt-1 text-xs text-gray-500">Phases will appear as the swarm progresses</p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';

interface TaskPhase {
  id: string;
  name: string;
  status: 'pending' | 'in_progress' | 'completed' | 'failed';
  progress: number;
  startTime?: number;
  endTime?: number;
}

const props = defineProps<{
  phases: TaskPhase[];
}>();

// Computed statistics
const overallProgress = computed(() => {
  if (props.phases.length === 0) return 0;
  const total = props.phases.reduce((sum, p) => sum + p.progress, 0);
  return Math.round(total / props.phases.length);
});

const overallStatus = computed(() => {
  if (props.phases.length === 0) return 'Not Started';
  if (props.phases.every(p => p.status === 'completed')) return 'Completed';
  if (props.phases.some(p => p.status === 'in_progress')) return 'In Progress';
  if (props.phases.some(p => p.status === 'failed')) return 'Failed';
  return 'Pending';
});

const overallStatusColor = computed<'error' | 'neutral' | 'primary' | 'secondary' | 'success' | 'info' | 'warning'>(() => {
  const status = overallStatus.value;
  const colors: Record<string, 'error' | 'neutral' | 'primary' | 'secondary' | 'success' | 'info' | 'warning'> = {
    'Completed': 'success',
    'In Progress': 'primary',
    'Failed': 'error',
    'Pending': 'neutral',
    'Not Started': 'neutral',
  };
  return colors[status] ?? 'neutral';
});

// Helper functions
function getPhaseCardClass(status: string): string {
  const classes: Record<string, string> = {
    pending: 'bg-gray-900/50 border-gray-800',
    in_progress: 'bg-purple-500/5 border-purple-500/50',
    completed: 'bg-green-500/5 border-green-500/30',
    failed: 'bg-red-500/5 border-red-500/30',
  };
  return classes[status] ?? 'bg-gray-900/50 border-gray-800';
}

function getStatusIconClass(status: string): string {
  const classes: Record<string, string> = {
    pending: 'bg-gray-800 text-gray-500',
    in_progress: 'bg-purple-500/20 text-purple-400 animate-pulse',
    completed: 'bg-green-500/20 text-green-400',
    failed: 'bg-red-500/20 text-red-400',
  };
  return classes[status] ?? 'bg-gray-800 text-gray-500';
}

function getStatusIcon(status: string): string {
  const icons: Record<string, string> = {
    pending: 'i-heroicons-clock',
    in_progress: 'i-heroicons-play',
    completed: 'i-heroicons-check',
    failed: 'i-heroicons-x-mark',
  };
  return icons[status] ?? 'i-heroicons-question-mark-circle';
}

function getPhaseStatusColor(status: string): 'error' | 'neutral' | 'primary' | 'secondary' | 'success' | 'info' | 'warning' {
  const colors: Record<string, 'error' | 'neutral' | 'primary' | 'secondary' | 'success' | 'info' | 'warning'> = {
    pending: 'neutral',
    in_progress: 'primary',
    completed: 'success',
    failed: 'error',
  };
  return colors[status] ?? 'neutral';
}

function getPhaseProgressColor(status: string): 'error' | 'neutral' | 'primary' | 'secondary' | 'success' | 'info' | 'warning' {
  const colors: Record<string, 'error' | 'neutral' | 'primary' | 'secondary' | 'success' | 'info' | 'warning'> = {
    pending: 'neutral',
    in_progress: 'primary',
    completed: 'success',
    failed: 'error',
  };
  return colors[status] ?? 'neutral';
}

function formatTime(timestamp: number): string {
  return new Date(timestamp).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function formatDuration(startTime: number): string {
  const diff = Date.now() - startTime;
  const seconds = Math.floor(diff / 1000);
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);

  if (hours > 0) {
    return `${hours}h ${minutes % 60}m`;
  }
  if (minutes > 0) {
    return `${minutes}m ${seconds % 60}s`;
  }
  return `${seconds}s`;
}
</script>
