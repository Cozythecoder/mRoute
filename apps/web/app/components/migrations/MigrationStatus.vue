<template>
  <div class="migration-status space-y-6">
    <!-- Status Card -->
    <UCard>
      <template #header>
        <div class="flex items-center gap-2">
          <UIcon :name="statusIcon" class="h-5 w-5" :class="statusColorClass" />
          <h3 class="font-semibold">Migration Status</h3>
        </div>
      </template>

      <div v-if="loading" class="flex items-center justify-center py-8">
        <UIcon name="i-heroicons-arrow-path" class="h-6 w-6 animate-spin text-blue-500" />
      </div>

      <div v-else-if="error" class="py-4">
        <UAlert
          color="error"
          icon="i-heroicons-exclamation-triangle"
          :title="error"
        />
      </div>

      <div v-else-if="status" class="space-y-4">
        <!-- Summary Stats -->
        <div class="grid grid-cols-4 gap-4">
          <div class="text-center">
            <p class="text-2xl font-bold">{{ status.summary.total }}</p>
            <p class="text-xs text-gray-400">Total</p>
          </div>
          <div class="text-center">
            <p class="text-2xl font-bold text-green-500">{{ status.summary.completed }}</p>
            <p class="text-xs text-gray-400">Completed</p>
          </div>
          <div class="text-center">
            <p class="text-2xl font-bold text-yellow-500">{{ status.summary.pending }}</p>
            <p class="text-xs text-gray-400">Pending</p>
          </div>
          <div class="text-center">
            <p class="text-2xl font-bold text-red-500">{{ status.summary.failed }}</p>
            <p class="text-xs text-gray-400">Failed</p>
          </div>
        </div>

        <!-- Status Message -->
        <UAlert
          :color="statusAlertColor"
          :icon="statusAlertIcon"
          :title="statusTitle"
          :description="statusDescription"
        />

        <!-- Next Migration -->
        <div v-if="status.nextPending" class="border-t border-gray-800 pt-4">
          <h4 class="text-sm font-medium text-gray-400 mb-2">Next Migration</h4>
          <div class="flex items-start gap-3 p-3 bg-gray-900 rounded-lg">
            <UIcon name="i-heroicons-clock" class="h-5 w-5 text-yellow-500 mt-0.5" />
            <div>
              <p class="font-medium">{{ status.nextPending.name }}</p>
              <p class="text-sm text-gray-400">{{ status.nextPending.description }}</p>
              <div class="flex items-center gap-2 mt-2">
                <UBadge size="xs" :color="typeColor(status.nextPending.type)">
                  {{ status.nextPending.type }}
                </UBadge>
                <span class="text-xs text-gray-500">v{{ status.nextPending.version }}</span>
              </div>
            </div>
          </div>
        </div>

        <!-- Failed Migrations -->
        <div v-if="status.recentFailed.length > 0" class="border-t border-gray-800 pt-4">
          <h4 class="text-sm font-medium text-gray-400 mb-2">Failed Migrations</h4>
          <div v-for="failed in status.recentFailed" :key="failed.id" class="flex items-start gap-2 mb-2">
            <UIcon name="i-heroicons-x-circle" class="h-4 w-4 text-red-500 mt-0.5" />
            <div>
              <p class="text-sm font-medium">{{ failed.name }}</p>
              <p v-if="failed.error" class="text-xs text-red-400">{{ failed.error }}</p>
            </div>
          </div>
        </div>
      </div>
    </UCard>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';

interface MigrationStatus {
  id: string;
  name: string;
  description: string;
  type: 'settings' | 'model' | 'config';
  version: string;
  timestamp: string;
  status: 'pending' | 'running' | 'completed' | 'failed' | 'rolled_back';
  lastRun?: string;
  error?: string;
}

interface StatusSummary {
  total: number;
  pending: number;
  completed: number;
  failed: number;
  running: number;
}

interface MigrationStatusResponse {
  summary: StatusSummary;
  needsMigration: boolean;
  allCompleted: boolean;
  hasFailed: boolean;
  nextPending: MigrationStatus | null;
  recentFailed: MigrationStatus[];
}

const props = defineProps<{
  status?: MigrationStatusResponse;
  loading?: boolean;
  error?: string;
}>();

const statusIcon = computed(() => {
  if (!props.status) return 'i-heroicons-question-mark-circle';
  if (props.status.allCompleted) return 'i-heroicons-check-circle';
  if (props.status.hasFailed) return 'i-heroicons-exclamation-triangle';
  if (props.status.needsMigration) return 'i-heroicons-clock';
  return 'i-heroicons-information-circle';
});

const statusColorClass = computed(() => {
  if (!props.status) return 'text-gray-500';
  if (props.status.allCompleted) return 'text-green-500';
  if (props.status.hasFailed) return 'text-red-500';
  if (props.status.needsMigration) return 'text-yellow-500';
  return 'text-blue-500';
});

const statusAlertColor = computed(() => {
  if (!props.status) return 'neutral';
  if (props.status.allCompleted) return 'success';
  if (props.status.hasFailed) return 'error';
  if (props.status.needsMigration) return 'warning';
  return 'info';
});

const statusAlertIcon = computed(() => {
  if (!props.status) return 'i-heroicons-information-circle';
  if (props.status.allCompleted) return 'i-heroicons-check-circle';
  if (props.status.hasFailed) return 'i-heroicons-exclamation-triangle';
  if (props.status.needsMigration) return 'i-heroicons-arrow-path';
  return 'i-heroicons-information-circle';
});

const statusTitle = computed(() => {
  if (!props.status) return 'Loading...';
  if (props.status.allCompleted) return 'All Migrations Complete';
  if (props.status.hasFailed) return 'Some Migrations Failed';
  if (props.status.needsMigration) return 'Migrations Required';
  return 'Migration Status';
});

const statusDescription = computed(() => {
  if (!props.status) return 'Checking migration status...';
  if (props.status.allCompleted) return 'All migrations have been successfully applied.';
  if (props.status.hasFailed) return `${props.status.summary.failed} migration(s) failed. Check the logs below.`;
  if (props.status.needsMigration) return `${props.status.summary.pending} migration(s) pending. Run migrations to apply them.`;
  return 'No migrations to run.';
});

function typeColor(type: string): 'info' | 'secondary' | 'warning' | 'neutral' {
  switch (type) {
    case 'settings':
      return 'info';
    case 'model':
      return 'secondary';
    case 'config':
      return 'warning';
    default:
      return 'neutral';
  }
}
</script>
