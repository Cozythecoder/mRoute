<!--
  HistoryPanel.vue - Command history panel component
  Redesigned with modern enterprise glassmorphism aesthetics
  Dark theme: bg #0a0a0f, glass rgba(17,17,25,0.6), cyan accent #06b6d4
-->
<script setup lang="ts">
interface HistoryEntry {
  id: string;
  timestamp: number;
  command: string;
  workingDir: string;
  projectRoot?: string;
  exitCode: number;
  duration?: number;
}

interface HistoryEntriesResponse {
  entries: HistoryEntry[];
  total?: number;
}

interface HistorySearchResponse {
  entries: HistoryEntry[];
  hasMore: boolean;
}

const emit = defineEmits<{
  close: [];
  select: [entry: HistoryEntry];
  execute: [command: string];
}>();

// State
const entries = ref<HistoryEntry[]>([]);
const filteredEntries = ref<HistoryEntry[]>([]);
const selectedIndex = ref(0);
const loading = ref(false);
const searchLoading = ref(false);
const showSearch = ref(false);
const searchQuery = ref('');
const filterType = ref('all');
const uniqueOnly = ref(false);
const hasMore = ref(false);
const limit = ref(50);

const filterOptions = [
  { label: 'All', value: 'all' },
  { label: 'Project', value: 'project' },
  { label: 'Global', value: 'global' },
  { label: 'Success', value: 'success' },
  { label: 'Failed', value: 'failed' },
];

// Computed
const selectedEntry = computed(() => {
  return filteredEntries.value[selectedIndex.value] || null;
});

// Methods
function formatDate(timestamp: number): string {
  const date = new Date(timestamp);
  const now = new Date();
  const diff = now.getTime() - date.getTime();

  // Less than 1 hour ago
  if (diff < 60 * 60 * 1000) {
    const minutes = Math.floor(diff / (60 * 1000));
    return minutes < 1 ? 'Just now' : `${minutes}m ago`;
  }

  // Less than 24 hours ago
  if (diff < 24 * 60 * 60 * 1000) {
    const hours = Math.floor(diff / (60 * 60 * 1000));
    return `${hours}h ago`;
  }

  // Less than 7 days ago
  if (diff < 7 * 24 * 60 * 60 * 1000) {
    const days = Math.floor(diff / (24 * 60 * 60 * 1000));
    return `${days}d ago`;
  }

  return date.toLocaleDateString();
}

function formatPath(path: string): string {
  const home = process.env?.HOME || '';
  return path.replace(home, '~').split('/').pop() || path;
}

function highlightMatch(command: string): string {
  if (!searchQuery.value) return escapeHtml(command);

  const regex = new RegExp(`(${escapeRegex(searchQuery.value)})`, 'gi');
  return escapeHtml(command).replace(regex, '<span class="bg-cyan-500/20 text-cyan-300 rounded px-0.5">$1</span>');
}

function escapeHtml(text: string): string {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

function escapeRegex(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function selectEntry(index: number) {
  selectedIndex.value = index;
}

function selectCurrentEntry() {
  if (selectedEntry.value) {
    emit('select', selectedEntry.value);
  }
}

async function copyCommand(command: string) {
  try {
    await navigator.clipboard.writeText(command);
    // Show toast notification
  } catch {
    // Fallback
  }
}

function executeCommand(command: string) {
  emit('execute', command);
}

async function fetchHistory() {
  loading.value = true;
  try {
    const query = new URLSearchParams({
      limit: String(limit.value),
      unique: String(uniqueOnly.value),
    });
    const response = await fetch(`/api/history?${query.toString()}`);
    if (!response.ok) {
      throw new Error(`Failed to fetch history: ${response.status}`);
    }
    const data = await response.json() as HistoryEntriesResponse;
    entries.value = data.entries;
    applyFilters();
  } finally {
    loading.value = false;
  }
}

async function handleSearch(query: string) {
  searchQuery.value = query;
  if (!query) {
    applyFilters();
    return;
  }

  searchLoading.value = true;
  try {
    const response = await fetch('/api/history/search', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        query,
        limit: limit.value,
        unique: uniqueOnly.value,
      }),
    });
    if (!response.ok) {
      throw new Error(`Failed to search history: ${response.status}`);
    }
    const data = await response.json() as HistorySearchResponse;
    filteredEntries.value = data.entries;
    hasMore.value = data.hasMore;
    selectedIndex.value = 0;
  } finally {
    searchLoading.value = false;
  }
}

function handleFilter(filters: { type: string; unique: boolean }) {
  filterType.value = filters.type;
  uniqueOnly.value = filters.unique;
  applyFilters();
}

function applyFilters() {
  let filtered = [...entries.value];

  // Apply filter type
  switch (filterType.value) {
    case 'project':
      filtered = filtered.filter(e => e.projectRoot);
      break;
    case 'global':
      filtered = filtered.filter(e => !e.projectRoot);
      break;
    case 'success':
      filtered = filtered.filter(e => e.exitCode === 0);
      break;
    case 'failed':
      filtered = filtered.filter(e => e.exitCode !== 0);
      break;
  }

  filteredEntries.value = filtered;
  selectedIndex.value = 0;
}

async function loadMore() {
  limit.value += 50;
  await fetchHistory();
}

async function clearHistory() {
  // Show confirmation dialog
  const confirmed = confirm('Clear all history? This cannot be undone.');
  if (confirmed) {
    // Call API to clear
    entries.value = [];
    filteredEntries.value = [];
  }
}

// Keyboard navigation
function handleKeydown(event: KeyboardEvent) {
  // Ctrl+R to toggle search
  if (event.ctrlKey && event.key === 'r') {
    event.preventDefault();
    showSearch.value = !showSearch.value;
    return;
  }

  // Escape to close
  if (event.key === 'Escape') {
    emit('close');
    return;
  }

  // Arrow navigation
  if (event.key === 'ArrowDown') {
    event.preventDefault();
    selectedIndex.value = Math.min(selectedIndex.value + 1, filteredEntries.value.length - 1);
  } else if (event.key === 'ArrowUp') {
    event.preventDefault();
    selectedIndex.value = Math.max(selectedIndex.value - 1, 0);
  } else if (event.key === 'Enter') {
    event.preventDefault();
    selectCurrentEntry();
  } else if (event.key === 'c' && event.ctrlKey) {
    event.preventDefault();
    if (selectedEntry.value) {
      copyCommand(selectedEntry.value.command);
    }
  }
}

// Lifecycle
onMounted(() => {
  fetchHistory();
  window.addEventListener('keydown', handleKeydown);
});

onUnmounted(() => {
  window.removeEventListener('keydown', handleKeydown);
});

// Watch for filter changes
watch([filterType, uniqueOnly], applyFilters);
</script>

<template>
  <div class="flex h-full flex-col overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface-primary)]">
    <!-- Glass Header -->
    <div class="relative overflow-hidden bg-gradient-to-br from-[var(--surface-secondary)] to-[var(--surface-primary)] p-4">
      <div class="absolute -right-8 -top-8 h-32 w-32 rounded-full bg-cyan-500/10 blur-3xl" />

      <div class="relative flex items-center justify-between">
        <div class="flex items-center gap-3">
          <div class="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-500/20 to-purple-500/10 border border-cyan-500/20">
            <UIcon name="i-heroicons-clock" class="h-5 w-5 text-cyan-400" />
          </div>
          <div>
            <h2 class="text-lg font-semibold text-[var(--text-primary)]">Command History</h2>
            <p class="text-xs text-[var(--text-secondary)]">
              {{ filteredEntries.length }} entries
              <span v-if="searchQuery"> matching "{{ searchQuery }}"</span>
            </p>
          </div>
        </div>
        <div class="flex items-center gap-1">
          <button
            class="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-secondary)] transition-colors"
            :class="showSearch ? 'bg-cyan-500/10 text-cyan-400' : 'hover:bg-[var(--surface-tertiary)] hover:text-[var(--text-primary)]'"
            @click="showSearch = !showSearch"
          >
            <UIcon name="i-heroicons-magnifying-glass" class="h-4 w-4" />
          </button>
          <button
            class="flex h-8 w-8 items-center justify-center rounded-lg text-red-400 transition-colors hover:bg-red-500/10"
            @click="clearHistory"
          >
            <UIcon name="i-heroicons-trash" class="h-4 w-4" />
          </button>
          <button
            class="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-tertiary)] hover:text-[var(--text-primary)]"
            @click="$emit('close')"
          >
            <UIcon name="i-heroicons-x-mark" class="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>

    <!-- Search Interface -->
    <HistorySearch
      v-if="showSearch"
      v-model="searchQuery"
      :loading="searchLoading"
      @search="handleSearch"
      @filter="handleFilter"
    />

    <!-- Filter Bar -->
    <div v-if="!showSearch" class="flex items-center gap-2 border-b border-[var(--border)] bg-[var(--surface-secondary)]/50 p-2">
      <div class="relative">
        <select
          v-model="filterType"
          class="rounded-lg border border-[var(--border)] bg-[var(--surface-primary)] px-3 py-1.5 text-xs text-[var(--text-primary)] transition-all focus:border-cyan-500/50 focus:outline-none"
        >
          <option v-for="opt in filterOptions" :key="opt.value" :value="opt.value">
            {{ opt.label }}
          </option>
        </select>
      </div>
      <label class="flex cursor-pointer items-center gap-2">
        <div class="relative inline-flex h-5 w-9 items-center">
          <input
            v-model="uniqueOnly"
            type="checkbox"
            class="peer sr-only"
          />
          <div class="h-5 w-9 rounded-full bg-[var(--surface-tertiary)] transition-colors peer-checked:bg-cyan-500" />
          <div class="absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-white transition-transform peer-checked:translate-x-4" />
        </div>
        <span class="text-xs text-[var(--text-secondary)]">Unique only</span>
      </label>
    </div>

    <!-- History List -->
    <div class="flex-1 overflow-y-auto">
      <div
        v-for="(entry, index) in filteredEntries"
        :key="entry.id"
        class="group cursor-pointer border-b border-[var(--border)] p-3 transition-all duration-200"
        :class="[
          selectedIndex === index
            ? 'border-l-2 border-l-cyan-500 bg-cyan-500/5'
            : 'hover:bg-[var(--surface-secondary)]'
        ]"
        @click="selectEntry(index)"
        @mouseenter="selectedIndex = index"
      >
        <div class="flex items-start gap-3">
          <!-- Exit Code Indicator -->
          <div
            class="mt-1.5 h-2.5 w-2.5 rounded-full flex-shrink-0"
            :class="entry.exitCode === 0 ? 'bg-green-500' : 'bg-red-500'"
          />

          <!-- Content -->
          <div class="min-w-0 flex-1">
            <div class="flex items-center gap-2">
              <p class="truncate font-mono text-sm text-[var(--text-primary)]" v-html="highlightMatch(entry.command)" />
            </div>
            <div class="mt-1 flex items-center gap-2 text-xs text-[var(--text-tertiary)]">
              <span class="flex items-center gap-1">
                <UIcon name="i-heroicons-calendar" class="h-3 w-3" />
                {{ formatDate(entry.timestamp) }}
              </span>
              <span class="text-[var(--border)]">•</span>
              <span v-if="entry.workingDir" class="truncate">
                {{ formatPath(entry.workingDir) }}
              </span>
              <span
                v-if="entry.projectRoot"
                class="inline-flex items-center rounded-full bg-cyan-500/10 px-1.5 py-0.5 text-[10px] font-medium text-cyan-400 border border-cyan-500/20"
              >
                project
              </span>
            </div>
          </div>

          <!-- Actions -->
          <div class="flex items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100">
            <button
              class="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-tertiary)] hover:text-[var(--text-primary)]"
              @click.stop="copyCommand(entry.command)"
            >
              <UIcon name="i-heroicons-clipboard-document" class="h-4 w-4" />
            </button>
            <button
              class="flex h-7 w-7 items-center justify-center rounded-lg text-green-400 transition-colors hover:bg-green-500/10"
              @click.stop="executeCommand(entry.command)"
            >
              <UIcon name="i-heroicons-play" class="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      <!-- Empty State -->
      <div v-if="filteredEntries.length === 0" class="flex h-64 items-center justify-center">
        <div class="text-center">
          <div class="flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--surface-secondary)] mx-auto">
            <UIcon name="i-heroicons-clock" class="h-7 w-7 text-[var(--text-tertiary)]" />
          </div>
          <p class="mt-3 text-sm text-[var(--text-secondary)]">
            {{ searchQuery ? 'No matching entries found' : 'No history entries yet' }}
          </p>
        </div>
      </div>

      <!-- Load More -->
      <div v-if="hasMore" class="p-4 text-center">
        <button
          class="flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-secondary)] px-4 py-2 text-sm font-medium text-[var(--text-primary)] transition-all hover:bg-[var(--surface-tertiary)] disabled:opacity-50"
          :disabled="loading"
          @click="loadMore"
        >
          <UIcon v-if="loading" name="i-heroicons-arrow-path" class="h-4 w-4 animate-spin" />
          Load more
        </button>
      </div>
    </div>

    <!-- Selected Entry Preview -->
    <div
      v-if="selectedEntry"
      class="border-t border-[var(--border)] bg-[var(--surface-secondary)] p-4"
    >
      <div class="flex items-center justify-between">
        <span class="text-sm font-medium text-[var(--text-primary)]">Selected Command</span>
        <div class="flex items-center gap-2">
          <button
            class="flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-primary)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition-all hover:text-[var(--text-primary)]"
            @click="copyCommand(selectedEntry.command)"
          >
            <UIcon name="i-heroicons-clipboard-document" class="h-3.5 w-3.5" />
            Copy
          </button>
          <button
            class="flex items-center gap-1.5 rounded-lg bg-cyan-500 px-3 py-1.5 text-xs font-medium text-white transition-all hover:bg-cyan-400 hover:shadow-lg hover:shadow-cyan-500/25"
            @click="executeCommand(selectedEntry.command)"
          >
            <UIcon name="i-heroicons-play" class="h-3.5 w-3.5" />
            Execute
          </button>
        </div>
      </div>
      <pre class="mt-3 max-h-32 overflow-auto rounded-xl border border-[var(--border)] bg-[var(--surface-primary)] p-3 font-mono text-sm text-[var(--text-secondary)]">{{ selectedEntry.command }}</pre>
    </div>

    <!-- Keyboard Shortcuts -->
    <div class="border-t border-[var(--border)] bg-[var(--surface-secondary)]/50 p-3">
      <div class="flex items-center justify-between text-xs text-[var(--text-tertiary)]">
        <div class="flex items-center gap-4">
          <span class="flex items-center gap-1">
            <kbd class="rounded bg-[var(--surface-primary)] px-1.5 py-0.5 font-mono text-[10px]">↑↓</kbd>
            Navigate
          </span>
          <span class="flex items-center gap-1">
            <kbd class="rounded bg-[var(--surface-primary)] px-1.5 py-0.5 font-mono text-[10px]">Enter</kbd>
            Select
          </span>
          <span class="flex items-center gap-1">
            <kbd class="rounded bg-[var(--surface-primary)] px-1.5 py-0.5 font-mono text-[10px]">Ctrl+C</kbd>
            Copy
          </span>
          <span class="flex items-center gap-1">
            <kbd class="rounded bg-[var(--surface-primary)] px-1.5 py-0.5 font-mono text-[10px]">Ctrl+R</kbd>
            Search
          </span>
        </div>
        <span class="flex items-center gap-1">
          <kbd class="rounded bg-[var(--surface-primary)] px-1.5 py-0.5 font-mono text-[10px]">ESC</kbd>
          Close
        </span>
      </div>
    </div>
  </div>
</template>
