<template>
  <div
    v-if="suggestions.length > 0 && (showAll || localQuery.length > 0)"
    class="suggestions-dropdown absolute z-50 mt-1 w-full rounded-lg border border-gray-700 bg-gray-800 shadow-xl"
    :class="{ 'max-h-64 overflow-y-auto': suggestions.length > 8 }"
  >
    <div class="py-1">
      <!-- Suggestions -->
      <div
        v-for="(suggestion, index) in displayedSuggestions"
        :key="suggestion.text + index"
        class="group flex cursor-pointer items-center gap-2 px-3 py-2 transition-colors"
        :class="{
          'bg-blue-500/20': highlightedIndex === index,
          'hover:bg-gray-700': highlightedIndex !== index,
        }"
        @click="selectSuggestion(suggestion)"
        @mouseenter="highlightedIndex = index"
      >
        <!-- Type Icon -->
        <UIcon
          :name="getTypeIcon(suggestion.type)"
          class="h-4 w-4"
          :class="getTypeColor(suggestion.type)"
        />

        <!-- Suggestion Text with Highlighting -->
        <div class="flex-1 min-w-0">
          <p class="truncate text-sm" v-html="highlightMatch(suggestion.text)" />
        </div>

        <!-- Score (debug mode) -->
        <span
          v-if="debug"
          class="text-xs text-gray-600"
        >
          {{ Math.round(suggestion.score) }}
        </span>

        <!-- Type Label -->
        <UBadge
          size="xs"
          :color="getBadgeColor(suggestion.type)"
          variant="soft"
          class="shrink-0"
        >
          {{ suggestion.type }}
        </UBadge>
      </div>

      <!-- Show All Toggle -->
      <div
        v-if="suggestions.length > maxDisplay && !showAll"
        class="border-t border-gray-700 px-3 py-1.5 text-center"
      >
        <button
          class="text-xs text-gray-500 hover:text-gray-300"
          @click="showAll = true"
        >
          Show {{ suggestions.length - maxDisplay }} more...
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
interface Suggestion {
  text: string;
  score: number;
  type: 'recent' | 'frequent' | 'project' | 'match';
}

const props = defineProps<{
  query: string;
  suggestions: Suggestion[];
  maxDisplay?: number;
  debug?: boolean;
}>();

const emit = defineEmits<{
  select: [suggestion: Suggestion];
  highlight: [index: number];
}>();

const localQuery = ref(props.query);
const highlightedIndex = ref(0);
const showAll = ref(false);

const maxDisplay = computed(() => props.maxDisplay ?? 8);

const displayedSuggestions = computed(() => {
  if (showAll.value) return props.suggestions;
  return props.suggestions.slice(0, maxDisplay.value);
});

function highlightMatch(text: string): string {
  if (!localQuery.value) return escapeHtml(text);

  // Find the matching part using fuzzy matching logic
  const query = localQuery.value.toLowerCase();
  const textLower = text.toLowerCase();

  // Simple highlighting - find first occurrence
  const index = textLower.indexOf(query);
  if (index === -1) return escapeHtml(text);

  const before = text.slice(0, index);
  const match = text.slice(index, index + query.length);
  const after = text.slice(index + query.length);

  return `${escapeHtml(before)}<span class="bg-blue-500/30 text-blue-200 font-medium">${escapeHtml(match)}</span>${escapeHtml(after)}`;
}

function escapeHtml(text: string): string {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

function getTypeIcon(type: string): string {
  switch (type) {
    case 'project':
      return 'i-heroicons-folder';
    case 'frequent':
      return 'i-heroicons-star';
    case 'recent':
      return 'i-heroicons-clock';
    default:
      return 'i-heroicons-magnifying-glass';
  }
}

function getTypeColor(type: string): string {
  switch (type) {
    case 'project':
      return 'text-blue-400';
    case 'frequent':
      return 'text-amber-400';
    case 'recent':
      return 'text-gray-400';
    default:
      return 'text-gray-400';
  }
}

function getBadgeColor(type: string): 'primary' | 'warning' | 'neutral' {
  switch (type) {
    case 'project':
      return 'primary';
    case 'frequent':
      return 'warning';
    case 'recent':
      return 'neutral';
    default:
      return 'neutral';
  }
}

function selectSuggestion(suggestion: Suggestion) {
  emit('select', suggestion);
}

// Keyboard navigation
function navigateUp() {
  highlightedIndex.value = Math.max(0, highlightedIndex.value - 1);
  emit('highlight', highlightedIndex.value);
}

function navigateDown() {
  highlightedIndex.value = Math.min(
    displayedSuggestions.value.length - 1,
    highlightedIndex.value + 1
  );
  emit('highlight', highlightedIndex.value);
}

function selectHighlighted() {
  const suggestion = displayedSuggestions.value[highlightedIndex.value];
  if (suggestion) {
    emit('select', suggestion);
  }
}

function reset() {
  highlightedIndex.value = 0;
  showAll.value = false;
}

// Expose methods for parent component
defineExpose({
  navigateUp,
  navigateDown,
  selectHighlighted,
  reset,
});

// Watch for suggestions changes
watch(() => props.suggestions, () => {
  reset();
}, { immediate: true });

// Watch for query changes
watch(() => props.query, (newVal) => {
  localQuery.value = newVal;
});
</script>
