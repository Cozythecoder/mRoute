<template>
  <UModal v-model="isOpen">
    <UCard>
      <template #header>
        <div class="flex items-center justify-between">
          <div class="flex items-center gap-2">
            <UIcon name="i-heroicons-globe-alt" class="h-5 w-5 text-blue-500" />
            <h3 class="font-semibold">Fetch URL Content</h3>
          </div>
          <UButton
            color="neutral"
            variant="ghost"
            icon="i-heroicons-x-mark"
            size="xs"
            @click="close"
          />
        </div>
      </template>

      <!-- URL Input -->
      <div class="space-y-4">
        <UFormGroup label="URL" required>
          <UInput
            v-model="url"
            placeholder="https://example.com/article"
            :disabled="isLoading"
            @keyup.enter="fetchUrl"
          >
            <template #trailing>
              <UButton
                v-if="url"
                color="neutral"
                variant="ghost"
                icon="i-heroicons-x-mark"
                size="xs"
                @click="url = ''"
              />
            </template>
          </UInput>
          <template #hint>
            <span class="text-xs text-gray-500">
              Only pre-approved hosts are allowed. Common sources: GitHub, Stack Overflow, MDN, Wikipedia, docs sites.
            </span>
          </template>
        </UFormGroup>

        <div class="flex items-center gap-4">
          <UFormGroup label="Max Length" class="flex-1">
            <USelect
              v-model="maxLength"
              :options="lengthOptions"
              :disabled="isLoading"
            />
          </UFormGroup>

          <UFormGroup label="Format" class="flex-1">
            <USelect
              v-model="convertToMarkdown"
              :options="formatOptions"
              :disabled="isLoading"
            />
          </UFormGroup>
        </div>

        <UCheckbox
          v-model="showPreview"
          label="Show content preview"
          :disabled="isLoading"
        />
      </div>

      <!-- Error -->
      <UAlert
        v-if="error"
        color="error"
        variant="soft"
        icon="i-heroicons-exclamation-triangle"
        :title="error"
        class="mt-4"
      />

      <!-- Loading -->
      <div v-if="isLoading" class="flex items-center justify-center py-8">
        <UIcon name="i-heroicons-arrow-path" class="h-6 w-6 animate-spin text-blue-500" />
        <span class="ml-2 text-gray-500">Fetching content...</span>
      </div>

      <!-- Results -->
      <div v-else-if="fetchResult" class="mt-4 space-y-4">
        <!-- Metadata -->
        <div class="bg-gray-900 rounded-lg p-3 text-sm">
          <div class="flex items-center gap-2 mb-2">
            <UIcon name="i-heroicons-document-text" class="h-4 w-4 text-gray-400" />
            <span class="font-medium text-gray-200">{{ fetchResult.title }}</span>
          </div>
          <div class="text-xs text-gray-500 space-y-1">
            <p v-if="fetchResult.metadata.description">
              {{ fetchResult.metadata.description }}
            </p>
            <div class="flex items-center gap-3">
              <span>{{ formatUrl(fetchResult.finalUrl) }}</span>
              <span v-if="fetchResult.metadata.publishedDate">
                · {{ formatDate(fetchResult.metadata.publishedDate) }}
              </span>
              <span v-if="fetchResult.truncated" class="text-amber-500">
                · Truncated
              </span>
            </div>
          </div>
        </div>

        <!-- Content Preview -->
        <WebContentViewer
          v-if="showPreview"
          :content="fetchResult.content"
          :content-type="fetchResult.contentType"
        />

        <!-- Actions -->
        <div class="flex items-center gap-2">
          <UButton
            color="primary"
            variant="solid"
            icon="i-heroicons-clipboard-document"
            @click="copyContent"
          >
            Copy Content
          </UButton>
          <UButton
            color="neutral"
            variant="soft"
            icon="i-heroicons-arrow-path"
            @click="reset"
          >
            Fetch Another
          </UButton>
        </div>
      </div>

      <template #footer>
        <div class="flex items-center justify-between">
          <span class="text-xs text-gray-500">
            Fetched content is automatically converted to markdown
          </span>
          <UButton
            color="primary"
            :loading="isLoading"
            :disabled="!isValidUrl"
            @click="fetchUrl"
          >
            Fetch
          </UButton>
        </div>
      </template>
    </UCard>
  </UModal>
</template>

<script setup lang="ts">
import { ref, computed, watch } from 'vue';
import WebContentViewer from './WebContentViewer.vue';

export interface FetchResult {
  url: string;
  title: string;
  content: string;
  contentType: string;
  fetchedAt: string;
  truncated: boolean;
  originalLength: number;
  finalUrl: string;
  metadata: {
    description?: string;
    author?: string;
    publishedDate?: string;
    siteName?: string;
  };
}

const props = defineProps<{
  modelValue: boolean;
  initialUrl?: string;
}>();

const emit = defineEmits<{
  'update:modelValue': [value: boolean];
  fetch: [result: FetchResult];
}>();

const isOpen = computed({
  get: () => props.modelValue,
  set: (value) => emit('update:modelValue', value)
});

const url = ref(props.initialUrl || '');
const maxLength = ref(10000);
const convertToMarkdown = ref(true);
const showPreview = ref(true);
const isLoading = ref(false);
const error = ref<string | null>(null);
const fetchResult = ref<FetchResult | null>(null);

const lengthOptions = [
  { label: '5,000 chars', value: 5000 },
  { label: '10,000 chars', value: 10000 },
  { label: '25,000 chars', value: 25000 },
  { label: '50,000 chars', value: 50000 }
];

const formatOptions = [
  { label: 'Markdown', value: true },
  { label: 'Plain HTML', value: false }
];

const isValidUrl = computed(() => {
  if (!url.value) return false;
  try {
    const parsed = new URL(url.value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
});

watch(() => props.initialUrl, (newUrl) => {
  if (newUrl) {
    url.value = newUrl;
  }
});

async function fetchUrl() {
  if (!isValidUrl.value) return;

  isLoading.value = true;
  error.value = null;
  fetchResult.value = null;

  try {
    const response = await $fetch('/api/web/fetch', {
      method: 'POST',
      body: {
        url: url.value,
        maxLength: maxLength.value,
        convertToMarkdown: convertToMarkdown.value
      }
    });

    fetchResult.value = response as FetchResult;
    emit('fetch', fetchResult.value);
  } catch (err: any) {
    error.value = err?.statusMessage || err?.message || 'Failed to fetch URL';
    console.error('Fetch error:', err);
  } finally {
    isLoading.value = false;
  }
}

function close() {
  isOpen.value = false;
}

function reset() {
  url.value = '';
  fetchResult.value = null;
  error.value = null;
}

function formatUrl(urlStr: string): string {
  try {
    const parsed = new URL(urlStr);
    return parsed.hostname;
  } catch {
    return urlStr;
  }
}

function formatDate(dateStr: string): string {
  try {
    const date = new Date(dateStr);
    return date.toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    });
  } catch {
    return dateStr;
  }
}

async function copyContent() {
  if (!fetchResult.value) return;

  const text = `# ${fetchResult.value.title}\n\n` +
    `Source: ${fetchResult.value.finalUrl}\n` +
    `Fetched: ${new Date(fetchResult.value.fetchedAt).toLocaleString()}\n\n` +
    fetchResult.value.content;

  try {
    await navigator.clipboard.writeText(text);
    // Could show a toast notification here
  } catch {
    console.error('Failed to copy');
  }
}

// Expose methods for programmatic control
defineExpose({
  fetchUrl,
  reset,
  setUrl: (newUrl: string) => {
    url.value = newUrl;
  }
});
</script>
