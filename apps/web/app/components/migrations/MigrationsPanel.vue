<template>
  <div class="migrations-panel space-y-6">
    <!-- Header -->
    <div class="flex items-center justify-between">
      <div class="flex items-center gap-2">
        <UIcon name="i-heroicons-arrow-path" class="h-5 w-5 text-blue-500" />
        <h2 class="text-xl font-semibold">Migrations</h2>
      </div>
      <div class="flex items-center gap-2">
        <UButton
          variant="ghost"
          size="sm"
          icon="i-heroicons-arrow-path"
          :loading="refreshing"
          @click="refresh"
        >
          Refresh
        </UButton>
      </div>
    </div>

    <!-- Migration Status -->
    <MigrationStatus :status="status || undefined" :loading="statusLoading" :error="statusError || undefined" />

    <!-- Actions -->
    <UCard v-if="status?.needsMigration">
      <template #header>
        <h3 class="font-semibold">Actions</h3>
      </template>

      <div class="flex items-center gap-4">
        <UButton
          color="primary"
          icon="i-heroicons-play"
          :loading="running"
          :disabled="running"
          @click="runAllMigrations"
        >
          Run All Migrations
        </UButton>
        <UButton
          variant="soft"
          color="neutral"
          icon="i-heroicons-eye"
          :loading="dryRunning"
          @click="dryRunMigrations"
        >
          Dry Run
        </UButton>
      </div>
    </UCard>

    <!-- Migration List -->
    <UCard>
      <template #header>
        <div class="flex items-center justify-between">
          <h3 class="font-semibold">All Migrations</h3>
          <UBadge color="neutral" size="xs">{{ filteredMigrations.length }} total</UBadge>
        </div>
      </template>

      <!-- Filters -->
      <div class="flex items-center gap-4 mb-4">
        <USelectMenu
          v-model="filterStatus"
          :options="statusFilters"
          placeholder="Filter by status"
          class="w-40"
        />
        <USelectMenu
          v-model="filterType"
          :options="typeFilters"
          placeholder="Filter by type"
          class="w-40"
        />
        <UInput
          v-model="searchQuery"
          placeholder="Search migrations..."
          icon="i-heroicons-magnifying-glass"
          class="flex-1"
        />
      </div>

      <!-- Migration Table -->
      <div v-if="migrationsLoading" class="flex items-center justify-center py-8">
        <UIcon name="i-heroicons-arrow-path" class="h-6 w-6 animate-spin text-blue-500" />
      </div>

      <div v-else-if="migrationsError" class="py-4">
        <UAlert
          color="error"
          icon="i-heroicons-exclamation-triangle"
          :title="migrationsError"
        />
      </div>

      <div v-else-if="filteredMigrations.length === 0" class="py-8 text-center text-gray-400">
        <UIcon name="i-heroicons-inbox" class="h-12 w-12 mx-auto mb-2" />
        <p>No migrations found</p>
      </div>

      <div v-else class="space-y-2">
        <div
          v-for="migration in filteredMigrations"
          :key="migration.id"
          class="flex items-start gap-3 p-3 rounded-lg border"
          :class="migrationCardClass(migration.status)"
        >
          <UIcon
            :name="statusIcon(migration.status)"
            class="h-5 w-5 mt-0.5"
            :class="statusIconClass(migration.status)"
          />

          <div class="flex-1 min-w-0">
            <div class="flex items-center gap-2">
              <span class="font-medium">{{ migration.name }}</span>
              <UBadge size="xs" :color="typeColor(migration.type)">
                {{ migration.type }}
              </UBadge>
            </div>
            <p class="text-sm text-gray-400 mt-1">{{ migration.description }}</p>
            <div class="flex items-center gap-4 mt-2 text-xs text-gray-500">
              <span>v{{ migration.version }}</span>
              <span v-if="migration.lastRun">
                Last run: {{ formatDate(migration.lastRun) }}
              </span>
            </div>
            <p v-if="migration.error" class="text-xs text-red-400 mt-1">
              Error: {{ migration.error }}
            </p>
          </div>

          <div class="flex items-center gap-1">
            <UButton
              v-if="migration.status === 'pending'"
              size="xs"
              color="primary"
              icon="i-heroicons-play"
              :loading="runningId === migration.id"
              @click="runMigration(migration.id)"
            >
              Run
            </UButton>
            <UButton
              v-if="migration.status === 'completed' || migration.status === 'failed'"
              size="xs"
              variant="soft"
              color="neutral"
              icon="i-heroicons-arrow-uturn-left"
              :loading="rollingBackId === migration.id"
              @click="rollbackMigration(migration.id)"
            >
              Rollback
            </UButton>
          </div>
        </div>
      </div>
    </UCard>

    <!-- Run Results -->
    <UCard v-if="runResults.length > 0">
      <template #header>
        <h3 class="font-semibold">Run Results</h3>
      </template>

      <div class="space-y-2">
        <div
          v-for="result in runResults"
          :key="result.id"
          class="flex items-start gap-3 p-3 rounded-lg"
          :class="result.success ? 'bg-green-900/20 border border-green-800' : 'bg-red-900/20 border border-red-800'"
        >
          <UIcon
            :name="result.success ? 'i-heroicons-check-circle' : 'i-heroicons-x-circle'"
            class="h-5 w-5 mt-0.5"
            :class="result.success ? 'text-green-500' : 'text-red-500'"
          />
          <div class="flex-1">
            <p class="font-medium">{{ result.id }}</p>
            <p v-if="result.message" class="text-sm text-gray-400">{{ result.message }}</p>
          </div>
        </div>
      </div>

      <div class="mt-4 flex justify-end">
        <UButton variant="ghost" size="sm" @click="clearResults">
          Clear Results
        </UButton>
      </div>
    </UCard>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue';
import MigrationStatus from './MigrationStatus.vue';

interface Migration {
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

interface MigrationResponse {
  migrations: Migration[];
  total: number;
  pending: number;
  completed: number;
  failed: number;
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
  nextPending: Migration | null;
  recentFailed: Migration[];
}

interface RunResult {
  id: string;
  success: boolean;
  message?: string;
}

// State
const migrations = ref<Migration[]>([]);
const status = ref<MigrationStatusResponse | undefined>(undefined);
const migrationsLoading = ref(false);
const statusLoading = ref(false);
const running = ref(false);
const dryRunning = ref(false);
const refreshing = ref(false);
const migrationsError = ref<string | null>(null);
const statusError = ref<string | null>(null);
const runResults = ref<RunResult[]>([]);
const runningId = ref<string | null>(null);
const rollingBackId = ref<string | null>(null);

// Filters
const filterStatus = ref<string>('all');
const filterType = ref<string>('all');
const searchQuery = ref('');

const statusFilters = [
  { value: 'all', label: 'All Status' },
  { value: 'pending', label: 'Pending' },
  { value: 'completed', label: 'Completed' },
  { value: 'failed', label: 'Failed' },
];

const typeFilters = [
  { value: 'all', label: 'All Types' },
  { value: 'settings', label: 'Settings' },
  { value: 'model', label: 'Model' },
  { value: 'config', label: 'Config' },
];

// Computed
const filteredMigrations = computed(() => {
  let result = migrations.value;

  if (filterStatus.value !== 'all') {
    result = result.filter(m => m.status === filterStatus.value);
  }

  if (filterType.value !== 'all') {
    result = result.filter(m => m.type === filterType.value);
  }

  if (searchQuery.value) {
    const query = searchQuery.value.toLowerCase();
    result = result.filter(m =>
      m.name.toLowerCase().includes(query) ||
      m.description.toLowerCase().includes(query) ||
      m.id.toLowerCase().includes(query)
    );
  }

  return result;
});

// Methods
function statusIcon(status: string): string {
  switch (status) {
    case 'completed':
      return 'i-heroicons-check-circle';
    case 'pending':
      return 'i-heroicons-clock';
    case 'failed':
      return 'i-heroicons-x-circle';
    case 'running':
      return 'i-heroicons-arrow-path';
    case 'rolled_back':
      return 'i-heroicons-arrow-uturn-left';
    default:
      return 'i-heroicons-question-mark-circle';
  }
}

function statusIconClass(status: string): string {
  switch (status) {
    case 'completed':
      return 'text-green-500';
    case 'pending':
      return 'text-yellow-500';
    case 'failed':
      return 'text-red-500';
    case 'running':
      return 'text-blue-500 animate-spin';
    case 'rolled_back':
      return 'text-gray-500';
    default:
      return 'text-gray-500';
  }
}

function migrationCardClass(status: string): string {
  switch (status) {
    case 'completed':
      return 'border-green-800 bg-green-900/10';
    case 'pending':
      return 'border-yellow-800 bg-yellow-900/10';
    case 'failed':
      return 'border-red-800 bg-red-900/10';
    case 'running':
      return 'border-blue-800 bg-blue-900/10';
    default:
      return 'border-gray-800';
  }
}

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

function formatDate(date: string): string {
  return new Date(date).toLocaleString();
}

async function fetchMigrations() {
  migrationsLoading.value = true;
  migrationsError.value = null;

  try {
    const response = await $fetch<MigrationResponse>('/api/migrations');
    migrations.value = response.migrations;
  } catch (error) {
    migrationsError.value = error instanceof Error ? error.message : 'Failed to fetch migrations';
  } finally {
    migrationsLoading.value = false;
  }
}

async function fetchStatus() {
  statusLoading.value = true;
  statusError.value = null;

  try {
    status.value = await $fetch<MigrationStatusResponse>('/api/migrations/status');
  } catch (error) {
    statusError.value = error instanceof Error ? error.message : 'Failed to fetch status';
  } finally {
    statusLoading.value = false;
  }
}

async function refresh() {
  refreshing.value = true;
  await Promise.all([fetchMigrations(), fetchStatus()]);
  refreshing.value = false;
}

async function runMigration(id: string) {
  runningId.value = id;

  try {
    const response = await $fetch<{ results: RunResult[]; summary: { total: number; success: number; failed: number } }>('/api/migrations/run', {
      method: 'POST',
      body: { id },
    });
    runResults.value.push(...response.results);
    await refresh();
  } catch (error) {
    runResults.value.push({
      id,
      success: false,
      message: error instanceof Error ? error.message : 'Failed to run migration',
    });
  } finally {
    runningId.value = null;
  }
}

async function runAllMigrations() {
  running.value = true;

  try {
    const response = await $fetch<{ results: RunResult[]; summary: { total: number; success: number; failed: number } }>('/api/migrations/run', {
      method: 'POST',
      body: {},
    });
    runResults.value = response.results;
    await refresh();
  } catch (error) {
    runResults.value.push({
      id: 'all',
      success: false,
      message: error instanceof Error ? error.message : 'Failed to run migrations',
    });
  } finally {
    running.value = false;
  }
}

async function dryRunMigrations() {
  dryRunning.value = true;

  try {
    const response = await $fetch<{ results: RunResult[]; summary: { total: number; success: number; failed: number } }>('/api/migrations/run', {
      method: 'POST',
      body: { dryRun: true },
    });
    runResults.value = response.results;
  } catch (error) {
    runResults.value.push({
      id: 'dry-run',
      success: false,
      message: error instanceof Error ? error.message : 'Dry run failed',
    });
  } finally {
    dryRunning.value = false;
  }
}

async function rollbackMigration(id: string) {
  rollingBackId.value = id;

  try {
    const result = await $fetch<{ id: string; success: boolean; message?: string }>('/api/migrations/rollback', {
      method: 'POST',
      body: { id },
    });
    runResults.value.push({
      id: `${id} (rollback)`,
      success: result.success,
      message: result.message,
    });
    await refresh();
  } catch (error) {
    runResults.value.push({
      id: `${id} (rollback)`,
      success: false,
      message: error instanceof Error ? error.message : 'Failed to rollback migration',
    });
  } finally {
    rollingBackId.value = null;
  }
}

function clearResults() {
  runResults.value = [];
}

// Lifecycle
onMounted(() => {
  refresh();
});
</script>
