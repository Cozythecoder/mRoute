<template>
  <div class="session-list">
    <!-- Header -->
    <div class="flex items-center justify-between p-4 border-b border-gray-200 dark:border-gray-700">
      <div>
        <h2 class="text-lg font-semibold text-gray-900 dark:text-white">Sessions</h2>
        <p class="text-sm text-gray-500 dark:text-gray-400">{{ totalSessions }} total sessions</p>
      </div>
      <div class="flex gap-2">
        <UInput
          v-model="searchQuery"
          icon="i-heroicons-magnifying-glass"
          placeholder="Search sessions..."
          class="w-64"
          @input="debouncedSearch"
        />
        <UButton
          icon="i-heroicons-plus"
          color="primary"
          @click="createNewSession"
        >
          New Session
        </UButton>
      </div>
    </div>

    <!-- Filters -->
    <div class="flex items-center gap-2 p-4 border-b border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800">
      <USelect
        v-model="providerFilter"
        :options="providerOptions"
        placeholder="All Providers"
        class="w-32"
        @change="loadSessions"
      />
      <USelect
        v-model="sortBy"
        :options="sortOptions"
        placeholder="Sort by"
        class="w-32"
        @change="loadSessions"
      />
      <USelect
        v-model="sortOrder"
        :options="orderOptions"
        placeholder="Order"
        class="w-24"
        @change="loadSessions"
      />
      <UToggle
        v-model="showArchived"
        label="Show Archived"
        @change="loadSessions"
      />
    </div>

    <!-- Session List -->
    <div class="flex-1 overflow-y-auto">
      <div v-if="loading" class="flex items-center justify-center p-8">
        <UIcon name="i-heroicons-arrow-path" class="animate-spin text-2xl text-gray-400" />
      </div>

      <div v-else-if="error" class="p-8 text-center text-red-500">
        {{ error }}
        <UButton variant="ghost" @click="loadSessions">Retry</UButton>
      </div>

      <div v-else-if="sessions.length === 0" class="p-8 text-center text-gray-500">
        <UIcon name="i-heroicons-chat-bubble-left-right" class="text-4xl mb-4 text-gray-300" />
        <p>No sessions found</p>
        <UButton variant="ghost" @click="createNewSession">Create your first session</UButton>
      </div>

      <div v-else class="divide-y divide-gray-200 dark:divide-gray-700">
        <div
          v-for="session in sessions"
          :key="session.id"
          class="p-4 hover:bg-gray-50 dark:hover:bg-gray-800 cursor-pointer transition-colors"
          :class="{ 'bg-blue-50 dark:bg-blue-900/20': selectedSessionId === session.id }"
          @click="selectSession(session)"
        >
          <div class="flex items-start justify-between">
            <div class="flex-1 min-w-0">
              <div class="flex items-center gap-2">
                <UIcon
                  v-if="session.isFork"
                  name="i-heroicons-code-branch"
                  class="text-gray-400 text-sm"
                  title="Forked session"
                />
                <UIcon
                  v-if="session.isArchived"
                  name="i-heroicons-archive-box"
                  class="text-gray-400 text-sm"
                  title="Archived"
                />
                <h3 class="font-medium text-gray-900 dark:text-white truncate">
                  {{ session.title }}
                </h3>
              </div>
              <p v-if="session.description" class="text-sm text-gray-500 dark:text-gray-400 truncate mt-1">
                {{ session.description }}
              </p>
              <div class="flex items-center gap-3 mt-2 text-xs text-gray-500 dark:text-gray-400">
                <span class="flex items-center gap-1">
                  <UIcon name="i-heroicons-chat-bubble-left" class="text-xs" />
                  {{ session.messageCount }} messages
                </span>
                <span v-if="session.totalCost > 0" class="flex items-center gap-1">
                  <UIcon name="i-heroicons-currency-dollar" class="text-xs" />
                  ${{ session.totalCost.toFixed(4) }}
                </span>
                <span v-if="session.provider" class="flex items-center gap-1">
                  <UIcon name="i-heroicons-cpu-chip" class="text-xs" />
                  {{ session.provider }}
                  <span v-if="session.model" class="text-gray-400">/ {{ session.model }}</span>
                </span>
                <span class="flex items-center gap-1">
                  <UIcon name="i-heroicons-clock" class="text-xs" />
                  {{ formatRelativeTime(session.updatedAt) }}
                </span>
              </div>
              <div v-if="session.tags.length > 0" class="flex gap-1 mt-2">
                <UBadge
                  v-for="tag in session.tags.slice(0, 3)"
                  :key="tag"
                  size="xs"
                  variant="soft"
                >
                  {{ tag }}
                </UBadge>
                <UBadge v-if="session.tags.length > 3" size="xs" variant="soft">
                  +{{ session.tags.length - 3 }}
                </UBadge>
              </div>
            </div>

            <UDropdown :items="getSessionActions(session)">
              <UButton
                icon="i-heroicons-ellipsis-vertical"
                variant="ghost"
                size="xs"
                @click.stop
              />
            </UDropdown>
          </div>
        </div>
      </div>
    </div>

    <!-- Pagination -->
    <div v-if="sessions.length > 0" class="p-4 border-t border-gray-200 dark:border-gray-700 flex items-center justify-between">
      <span class="text-sm text-gray-500">
        Showing {{ sessions.length }} of {{ totalSessions }} sessions
      </span>
      <div class="flex gap-2">
        <UButton
          icon="i-heroicons-chevron-left"
          :disabled="page === 1"
          variant="ghost"
          @click="prevPage"
        />
        <span class="px-3 py-1 text-sm">Page {{ page }}</span>
        <UButton
          icon="i-heroicons-chevron-right"
          :disabled="sessions.length < pageSize"
          variant="ghost"
          @click="nextPage"
        />
      </div>
    </div>

    <!-- New Session Modal -->
    <UModal v-model="showNewSessionModal">
      <UCard>
        <template #header>
          <div class="flex items-center justify-between">
            <h3 class="text-lg font-semibold">Create New Session</h3>
            <UButton icon="i-heroicons-x-mark" variant="ghost" @click="showNewSessionModal = false" />
          </div>
        </template>

        <div class="space-y-4">
          <UFormGroup label="Title">
            <UInput v-model="newSession.title" placeholder="Enter session title..." />
          </UFormGroup>

          <UFormGroup label="Description">
            <UTextarea v-model="newSession.description" placeholder="Optional description..." :rows="2" />
          </UFormGroup>

          <div class="grid grid-cols-2 gap-4">
            <UFormGroup label="Provider">
              <USelect
                v-model="newSession.provider"
                :options="providerOptions.filter(p => p.value)"
                placeholder="Select provider"
              />
            </UFormGroup>

            <UFormGroup label="Model">
              <UInput v-model="newSession.model" placeholder="Model name (optional)" />
            </UFormGroup>
          </div>

          <UFormGroup label="Tags">
            <UInputTags v-model="newSession.tags" placeholder="Add tags..." />
          </UFormGroup>
        </div>

        <template #footer>
          <div class="flex justify-end gap-2">
            <UButton variant="ghost" @click="showNewSessionModal = false">Cancel</UButton>
            <UButton color="primary" :loading="creating" @click="confirmCreateSession">Create</UButton>
          </div>
        </template>
      </UCard>
    </UModal>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue';

interface SessionSummary {
  id: string;
  title: string;
  description?: string;
  createdAt: string;
  updatedAt: string;
  messageCount: number;
  totalCost: number;
  provider?: string;
  model?: string;
  isFork: boolean;
  parentId?: string;
  tags: string[];
  isArchived: boolean;
}

const emit = defineEmits<{
  select: [session: SessionSummary];
  resume: [sessionId: string];
  fork: [sessionId: string];
  export: [sessionId: string];
  delete: [sessionId: string];
}>();

// State
const sessions = ref<SessionSummary[]>([]);
const loading = ref(false);
const error = ref<string | null>(null);
const selectedSessionId = ref<string | null>(null);
const totalSessions = ref(0);
const page = ref(1);
const pageSize: number = 20;

// Filters
const searchQuery = ref('');
const providerFilter = ref('');
const sortBy = ref<'created' | 'updated' | 'title' | 'cost'>('updated');
const sortOrder = ref<'asc' | 'desc'>('desc');
const showArchived = ref(false);

// Modal state
const showNewSessionModal = ref(false);
const creating = ref(false);
const newSession = ref({
  title: '',
  description: '',
  provider: '',
  model: '',
  tags: [] as string[],
});

// Options
const providerOptions = [
  { label: 'All Providers', value: '' },
  { label: 'Anthropic', value: 'anthropic' },
  { label: 'OpenAI', value: 'openai' },
  { label: 'Google', value: 'google' },
  { label: 'Ollama', value: 'ollama' },
];

const sortOptions = [
  { label: 'Updated', value: 'updated' },
  { label: 'Created', value: 'created' },
  { label: 'Title', value: 'title' },
  { label: 'Cost', value: 'cost' },
];

const orderOptions = [
  { label: 'Desc', value: 'desc' },
  { label: 'Asc', value: 'asc' },
];

// Debounce search
let searchTimeout: ReturnType<typeof setTimeout>;
function debouncedSearch() {
  clearTimeout(searchTimeout);
  searchTimeout = setTimeout(() => {
    page.value = 1;
    loadSessions();
  }, 300);
}

// Actions
function getSessionActions(session: SessionSummary) {
  const actions = [
    {
      label: 'Resume',
      icon: 'i-heroicons-play',
      click: () => emit('resume', session.id),
    },
    {
      label: 'Fork',
      icon: 'i-heroicons-code-branch',
      click: () => emit('fork', session.id),
    },
    {
      label: 'Export',
      icon: 'i-heroicons-arrow-down-tray',
      click: () => emit('export', session.id),
    },
    session.isArchived
      ? {
          label: 'Unarchive',
          icon: 'i-heroicons-archive-box-arrow-up',
          click: () => unarchiveSession(session.id),
        }
      : {
          label: 'Archive',
          icon: 'i-heroicons-archive-box',
          click: () => archiveSession(session.id),
        },
    {
      label: 'Delete',
      icon: 'i-heroicons-trash',
      class: 'text-red-500',
      click: () => confirmDelete(session),
    },
  ];
  return [actions];
}

function selectSession(session: SessionSummary) {
  selectedSessionId.value = session.id;
  emit('select', session);
}

function createNewSession() {
  newSession.value = {
    title: '',
    description: '',
    provider: 'anthropic',
    model: 'claude-3-5-sonnet-20241022',
    tags: [],
  };
  showNewSessionModal.value = true;
}

async function confirmCreateSession() {
  if (!newSession.value.title.trim()) return;

  creating.value = true;
  try {
    const response = await fetch('/api/sessions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: newSession.value.title,
        description: newSession.value.description || undefined,
        provider: newSession.value.provider || undefined,
        model: newSession.value.model || undefined,
        tags: newSession.value.tags,
      }),
    });

    if (!response.ok) throw new Error('Failed to create session');

    const session = await response.json();
    showNewSessionModal.value = false;
    await loadSessions();
    selectSession(session);
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Failed to create session';
  } finally {
    creating.value = false;
  }
}

async function confirmDelete(session: SessionSummary) {
  if (!confirm(`Are you sure you want to delete "${session.title}"? This cannot be undone.`)) {
    return;
  }

  try {
    const response = await fetch(`/api/sessions/${session.id}`, {
      method: 'DELETE',
    });

    if (!response.ok) throw new Error('Failed to delete session');

    emit('delete', session.id);
    await loadSessions();
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Failed to delete session';
  }
}

async function archiveSession(sessionId: string) {
  // Implementation would go here - API endpoint needs to be added
  await loadSessions();
}

async function unarchiveSession(sessionId: string) {
  // Implementation would go here - API endpoint needs to be added
  await loadSessions();
}

function prevPage() {
  if (page.value > 1) {
    page.value--;
    loadSessions();
  }
}

function nextPage() {
  page.value++;
  loadSessions();
}

async function loadSessions() {
  loading.value = true;
  error.value = null;

  try {
    const params = new URLSearchParams();
    if (searchQuery.value) params.set('search', searchQuery.value);
    if (providerFilter.value) params.set('provider', providerFilter.value);
    params.set('sortBy', sortBy.value);
    params.set('sortOrder', sortOrder.value);
    if (showArchived.value) params.set('archived', 'true');
    params.set('page', page.value.toString());
    params.set('pageSize', pageSize.toString());

    const response = await fetch(`/api/sessions?${params}`);
    if (!response.ok) throw new Error('Failed to load sessions');

    const data = await response.json();
    sessions.value = data.sessions || [];
    totalSessions.value = data.total || 0;
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Failed to load sessions';
  } finally {
    loading.value = false;
  }
}

function formatRelativeTime(dateString: string): string {
  const date = new Date(dateString);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffSecs = Math.floor(diffMs / 1000);
  const diffMins = Math.floor(diffSecs / 60);
  const diffHours = Math.floor(diffMins / 60);
  const diffDays = Math.floor(diffHours / 24);

  if (diffSecs < 60) return 'just now';
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays < 7) return `${diffDays}d ago`;
  return date.toLocaleDateString();
}

// Lifecycle
onMounted(() => {
  loadSessions();
});

// Expose for parent component
defineExpose({
  loadSessions,
  refresh: loadSessions,
});
</script>

<style scoped>
.session-list {
  @apply flex flex-col h-full;
}
</style>
