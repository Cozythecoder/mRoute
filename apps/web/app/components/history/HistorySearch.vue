<!--
  HistorySearch.vue - History search and filter component
  Redesigned with modern enterprise glassmorphism aesthetics
  Dark theme: bg #0a0a0f, glass rgba(17,17,25,0.6), cyan accent #06b6d4
-->
<script setup lang="ts">
interface Filters {
  type: string;
  dateRange: string;
  exitCode: string;
  unique: boolean;
}

const props = defineProps<{
  modelValue: string;
  loading?: boolean;
}>();

const emit = defineEmits<{
  'update:modelValue': [value: string];
  search: [query: string];
  filter: [filters: Filters];
  close: [];
}>();

const inputRef = ref<HTMLInputElement>();

const localQuery = ref(props.modelValue);
const showTips = ref(true);

const filters = reactive<Filters>({
  type: 'all',
  dateRange: 'all',
  exitCode: 'all',
  unique: false,
});

const typeOptions = [
  { label: 'All types', value: 'all' },
  { label: 'Project only', value: 'project' },
  { label: 'Global only', value: 'global' },
];

const dateOptions = [
  { label: 'All time', value: 'all' },
  { label: 'Today', value: 'today' },
  { label: 'This week', value: 'week' },
  { label: 'This month', value: 'month' },
];

const exitOptions = [
  { label: 'Any status', value: 'all' },
  { label: 'Success only', value: 'success' },
  { label: 'Failed only', value: 'failed' },
];

// Debounced search
let searchTimeout: NodeJS.Timeout | null = null;

function handleInput() {
  emit('update:modelValue', localQuery.value);

  if (searchTimeout) {
    clearTimeout(searchTimeout);
  }

  searchTimeout = setTimeout(() => {
    emit('search', localQuery.value);
    showTips.value = false;
  }, 300);
}

function handleSubmit() {
  if (searchTimeout) {
    clearTimeout(searchTimeout);
  }
  emit('search', localQuery.value);
  showTips.value = false;
}

function clearSearch() {
  localQuery.value = '';
  emit('update:modelValue', '');
  emit('search', '');
}

function toggleUnique() {
  filters.unique = !filters.unique;
  emitFilter();
}

function emitFilter() {
  emit('filter', { ...filters });
}

// Focus input on mount
onMounted(() => {
  inputRef.value?.focus();
});

// Sync with prop changes
watch(() => props.modelValue, (newVal) => {
  if (newVal !== localQuery.value) {
    localQuery.value = newVal;
  }
});
</script>

<template>
  <div class="border-b border-[var(--border)] p-4">
    <div class="space-y-3">
      <!-- Search Input -->
      <div class="relative">
        <UIcon
          name="i-heroicons-magnifying-glass"
          class="absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-[var(--text-tertiary)]"
        />
        <input
          ref="inputRef"
          v-model="localQuery"
          type="text"
          placeholder="Search history (fuzzy matching)..."
          class="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-primary)] py-2.5 pl-10 pr-10 text-sm text-[var(--text-primary)] placeholder-[var(--text-tertiary)] transition-all focus:border-cyan-500/50 focus:outline-none focus:ring-1 focus:ring-cyan-500/20"
          @input="handleInput"
          @keydown.enter="handleSubmit"
          @keydown.esc="$emit('close')"
        />
        <button
          v-if="localQuery"
          class="absolute right-2 top-1/2 -translate-y-1/2 flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-tertiary)] transition-colors hover:bg-[var(--surface-tertiary)] hover:text-[var(--text-primary)]"
          @click="clearSearch"
        >
          <UIcon name="i-heroicons-x-mark" class="h-4 w-4" />
        </button>
      </div>

      <!-- Filters -->
      <div class="flex flex-wrap items-center gap-2">
        <div class="relative">
          <select
            v-model="filters.type"
            class="rounded-lg border border-[var(--border)] bg-[var(--surface-secondary)] px-3 py-1.5 text-xs text-[var(--text-primary)] transition-all focus:border-cyan-500/50 focus:outline-none focus:ring-1 focus:ring-cyan-500/20"
            @change="emitFilter"
          >
            <option v-for="opt in typeOptions" :key="opt.value" :value="opt.value">
              {{ opt.label }}
            </option>
          </select>
        </div>

        <div class="relative">
          <select
            v-model="filters.dateRange"
            class="rounded-lg border border-[var(--border)] bg-[var(--surface-secondary)] px-3 py-1.5 text-xs text-[var(--text-primary)] transition-all focus:border-cyan-500/50 focus:outline-none focus:ring-1 focus:ring-cyan-500/20"
            @change="emitFilter"
          >
            <option v-for="opt in dateOptions" :key="opt.value" :value="opt.value">
              {{ opt.label }}
            </option>
          </select>
        </div>

        <div class="relative">
          <select
            v-model="filters.exitCode"
            class="rounded-lg border border-[var(--border)] bg-[var(--surface-secondary)] px-3 py-1.5 text-xs text-[var(--text-primary)] transition-all focus:border-cyan-500/50 focus:outline-none focus:ring-1 focus:ring-cyan-500/20"
            @change="emitFilter"
          >
            <option v-for="opt in exitOptions" :key="opt.value" :value="opt.value">
              {{ opt.label }}
            </option>
          </select>
        </div>

        <button
          class="flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-all"
          :class="filters.unique
            ? 'border-cyan-500/30 bg-cyan-500/10 text-cyan-400'
            : 'border-[var(--border)] bg-[var(--surface-secondary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'"
          @click="toggleUnique"
        >
          <UIcon
            :name="filters.unique ? 'i-heroicons-check' : 'i-heroicons-square-2-stack'"
            class="h-3.5 w-3.5"
          />
          Unique only
        </button>

        <div class="flex-1" />

        <span v-if="loading" class="flex items-center gap-1.5 text-xs text-[var(--text-secondary)]">
          <UIcon name="i-heroicons-arrow-path" class="h-3.5 w-3.5 animate-spin" />
          Searching...
        </span>
      </div>

      <!-- Search Tips -->
      <div v-if="showTips" class="rounded-xl border border-[var(--border)] bg-[var(--surface-secondary)]/50 p-3">
        <p class="flex items-center gap-2 text-xs font-medium text-[var(--text-primary)]">
          <UIcon name="i-heroicons-light-bulb" class="h-3.5 w-3.5 text-amber-400" />
          Search tips
        </p>
        <ul class="mt-2 space-y-1">
          <li class="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
            <span class="h-1 w-1 rounded-full bg-cyan-500/50" />
            Use fuzzy matching: "gc" matches "git commit"
          </li>
          <li class="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
            <span class="h-1 w-1 rounded-full bg-cyan-500/50" />
            Filter by project, date, or exit status
          </li>
          <li class="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
            <span class="h-1 w-1 rounded-full bg-cyan-500/50" />
            "Unique only" deduplicates for Ctrl+R style picker
          </li>
        </ul>
      </div>
    </div>
  </div>
</template>
