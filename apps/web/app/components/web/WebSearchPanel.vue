<template>
  <UCard class="h-full flex flex-col">
    <template #header>
      <div class="flex items-center justify-between">
        <div class="flex items-center gap-2">
          <UIcon name="i-heroicons-magnifying-glass" class="h-5 w-5 text-blue-500" />
          <h3 class="font-semibold">Web Search</h3>
        </div>
        <UBadge
          v-if="lastSearchTime"
          color="neutral"
          variant="soft"
          size="xs"
        >
          {{ lastSearchTime }}
        </UBadge>
      </div>
    </template>

    <!-- Search Input -->
    <div class="mb-4">
      <UInput
        v-model="searchQuery"
        placeholder="Enter your search query..."
        size="lg"
        :disabled="isSearching"
        @keyup.enter="performSearch"
      >
        <template #trailing>
          <UButton
            color="info"
            variant="ghost"
            icon="i-heroicons-arrow-right"
            :loading="isSearching"
            :disabled="!searchQuery.trim()"
            @click="performSearch"
          />
        </template>
      </UInput>

      <div class="mt-2 flex items-center gap-2">
        <USelect
          v-model="selectedModel"
          :options="modelOptions"
          size="xs"
          class="w-48"
        />
        <USelect
          v-model="maxResults"
          :options="resultCountOptions"
          size="xs"
          class="w-24"
        />
      </div>
    </div>

    <!-- Loading State -->
    <div v-if="isSearching" class="flex items-center justify-center py-8">
      <UIcon name="i-heroicons-arrow-path" class="h-6 w-6 animate-spin text-blue-500" />
      <span class="ml-2 text-gray-500">Searching the web...</span>
    </div>

    <!-- Error State -->
    <UAlert
      v-else-if="error"
      color="error"
      variant="soft"
      icon="i-heroicons-exclamation-triangle"
      :title="error"
      class="mb-4"
    />

    <!-- Results -->
    <div v-else-if="searchResults" class="flex-1 overflow-y-auto">
      <SearchResults
        :content="searchResults.content"
        :citations="searchResults.citations"
        :usage="searchResults.usage"
        @citation-click="handleCitationClick"
        @copy="copyToClipboard"
      />
    </div>

    <!-- Empty State -->
    <div v-else class="flex-1 flex flex-col items-center justify-center text-gray-500 py-8">
      <UIcon name="i-heroicons-globe-alt" class="h-12 w-12 mb-2 opacity-50" />
      <p>Search the web for information</p>
      <p class="text-sm text-gray-400 mt-1">Powered by Anthropic Claude</p>
    </div>
  </UCard>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue';
import SearchResults from './SearchResults.vue';

export interface SearchResult {
  content: string;
  citations: Array<{
    index: number;
    url: string;
    title?: string;
    publishedDate?: string;
  }>;
  usage: {
    inputTokens: number;
    outputTokens: number;
  };
  model: string;
}

const searchQuery = ref('');
const isSearching = ref(false);
const error = ref<string | null>(null);
const searchResults = ref<SearchResult | null>(null);
const lastSearchTime = ref<string>('');
const selectedModel = ref('claude-3-5-sonnet-20241022');
const maxResults = ref(10);

const modelOptions = [
  { label: 'Claude 3.5 Sonnet', value: 'claude-3-5-sonnet-20241022' },
  { label: 'Claude 3 Opus', value: 'claude-3-opus-20240229' },
  { label: 'Claude 3 Sonnet', value: 'claude-3-sonnet-20240229' },
  { label: 'Claude 3 Haiku', value: 'claude-3-haiku-20240307' }
];

const resultCountOptions = [
  { label: '5 results', value: 5 },
  { label: '10 results', value: 10 },
  { label: '20 results', value: 20 },
  { label: '30 results', value: 30 }
];

async function performSearch() {
  if (!searchQuery.value.trim()) return;

  isSearching.value = true;
  error.value = null;
  searchResults.value = null;

  try {
    const response = await $fetch('/api/web/search', {
      method: 'POST',
      body: {
        query: searchQuery.value,
        model: selectedModel.value,
        maxResults: maxResults.value
      }
    });

    searchResults.value = response as SearchResult;
    lastSearchTime.value = new Date().toLocaleTimeString();
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Search failed';
    console.error('Search error:', err);
  } finally {
    isSearching.value = false;
  }
}

function handleCitationClick(citation: { url: string; title?: string }) {
  window.open(citation.url, '_blank', 'noopener,noreferrer');
}

async function copyToClipboard(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    // Could show a toast here
  } catch {
    console.error('Failed to copy to clipboard');
  }
}

// Expose methods for parent components
defineExpose({
  performSearch,
  setQuery: (query: string) => {
    searchQuery.value = query;
  }
});
</script>
