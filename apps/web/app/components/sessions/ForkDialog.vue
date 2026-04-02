<template>
  <UModal v-model="isOpen">
    <UCard class="w-full max-w-lg">
      <template #header>
        <div class="flex items-center justify-between">
          <div class="flex items-center gap-2">
            <UIcon name="i-heroicons-code-branch" class="text-purple-500 text-xl" />
            <h3 class="text-lg font-semibold">Fork Session</h3>
          </div>
          <UButton icon="i-heroicons-x-mark" variant="ghost" @click="close" />
        </div>
      </template>

      <div v-if="loading" class="flex items-center justify-center py-8">
        <UIcon name="i-heroicons-arrow-path" class="animate-spin text-2xl text-gray-400" />
        <span class="ml-2 text-gray-500">Loading session...</span>
      </div>

      <div v-else-if="error" class="p-4 text-center text-red-500">
        <UIcon name="i-heroicons-exclamation-circle" class="text-3xl mb-2" />
        <p>{{ error }}</p>
        <UButton variant="ghost" @click="loadSourceSession" class="mt-2">Retry</UButton>
      </div>

      <div v-else-if="sourceSession" class="space-y-4">
        <!-- Source Session Info -->
        <div class="p-4 bg-purple-50 dark:bg-purple-900/20 border border-purple-200 dark:border-purple-800 rounded-lg">
          <div class="flex items-center gap-2 mb-2">
            <UIcon name="i-heroicons-document-text" class="text-purple-500" />
            <span class="font-medium text-purple-900 dark:text-purple-200">Source Session</span>
          </div>
          <h4 class="font-semibold text-gray-900 dark:text-white">{{ sourceSession.title }}</h4>
          <p v-if="sourceSession.description" class="text-sm text-gray-500 dark:text-gray-400 mt-1">
            {{ sourceSession.description }}
          </p>
          <div class="flex flex-wrap gap-2 mt-3 text-xs">
            <UBadge size="xs" variant="soft" color="secondary">
              {{ sourceSession.messages.length }} messages
            </UBadge>
            <UBadge v-if="sourceSession.metadata.totalCost > 0" size="xs" variant="soft" color="secondary">
              ${{ sourceSession.metadata.totalCost.toFixed(4) }}
            </UBadge>
            <UBadge v-if="sourceSession.metadata.provider" size="xs" variant="soft" color="secondary">
              {{ sourceSession.metadata.provider }}
            </UBadge>
          </div>
        </div>

        <!-- Fork Configuration -->
        <div class="space-y-4">
          <h5 class="font-medium text-sm text-gray-700 dark:text-gray-300">Fork Configuration</h5>

          <UFormGroup label="New Session Title" required>
            <UInput
              v-model="forkConfig.title"
              placeholder="Enter title for forked session..."
            />
          </UFormGroup>

          <UFormGroup label="Description">
            <UTextarea
              v-model="forkConfig.description"
              placeholder="Optional description..."
              :rows="2"
            />
          </UFormGroup>

          <!-- Message Selection -->
          <UFormGroup label="Messages to Include">
            <URadioGroup
              v-model="includeMode"
              :options="includeOptions"
            />
          </UFormGroup>

          <div v-if="includeMode === 'recent'" class="pl-4 space-y-2">
            <URange
              v-model="forkConfig.includeMessages"
              :min="1"
              :max="Math.min(sourceSession.messages.length, 100)"
              :step="1"
            />
            <div class="text-xs text-gray-500">
              Include last {{ forkConfig.includeMessages }} of {{ sourceSession.messages.length }} messages
            </div>
          </div>

          <!-- Provider/Model Override -->
          <div class="p-3 bg-gray-50 dark:bg-gray-800 rounded-lg space-y-3">
            <div class="flex items-center justify-between">
              <span class="font-medium text-sm text-gray-700 dark:text-gray-300">Change Provider/Model</span>
              <UToggle v-model="overrideProvider" />
            </div>

            <div v-if="overrideProvider" class="grid grid-cols-2 gap-3">
              <UFormGroup label="Provider">
                <USelect
                  v-model="forkConfig.newProvider"
                  :options="providerOptions"
                />
              </UFormGroup>
              <UFormGroup label="Model">
                <UInput
                  v-model="forkConfig.newModel"
                  placeholder="Model name"
                />
              </UFormGroup>
            </div>
          </div>
        </div>

        <!-- Preview -->
        <div v-if="previewMessages.length > 0" class="space-y-2">
          <h5 class="font-medium text-sm text-gray-700 dark:text-gray-300">
            Preview ({{ previewMessages.length }} messages will be included)
          </h5>
          <div class="max-h-32 overflow-y-auto space-y-2 p-2 bg-gray-50 dark:bg-gray-800 rounded text-sm">
            <div
              v-for="msg in previewMessages.slice(-5)"
              :key="msg.id"
              class="flex gap-2"
            >
              <span class="font-medium text-xs text-gray-500 uppercase">{{ msg.role }}</span>
              <span class="text-gray-700 dark:text-gray-300 truncate">{{ msg.content.substring(0, 80) }}...</span>
            </div>
            <div v-if="previewMessages.length > 5" class="text-center text-xs text-gray-400">
              + {{ previewMessages.length - 5 }} more messages
            </div>
          </div>
        </div>

        <!-- Info Box -->
        <div class="p-3 bg-blue-50 dark:bg-blue-900/20 rounded-lg text-sm text-blue-700 dark:text-blue-300 flex items-start gap-2">
          <UIcon name="i-heroicons-information-circle" class="flex-shrink-0 mt-0.5" />
          <div>
            <p class="font-medium">About Forking</p>
            <p class="mt-1">Forking creates a new session with a copy of selected messages. The original session remains unchanged. Forked sessions can be useful for experimenting with different models or approaches.</p>
          </div>
        </div>
      </div>

      <template #footer>
        <div class="flex justify-end gap-2">
          <UButton variant="ghost" @click="close">Cancel</UButton>
          <UButton
            color="primary"
            icon="i-heroicons-code-branch"
            :loading="forking"
            :disabled="!canFork || !sourceSession"
            @click="confirmFork"
          >
            Create Fork
          </UButton>
        </div>
      </template>
    </UCard>
  </UModal>
</template>

<script setup lang="ts">
import { ref, computed, watch } from 'vue';

interface SessionMessage {
  id: string;
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string;
  timestamp: string;
}

interface Session {
  id: string;
  title: string;
  description?: string;
  createdAt: string;
  updatedAt: string;
  messages: SessionMessage[];
  metadata: {
    provider?: string;
    model?: string;
    temperature?: number;
    maxTokens?: number;
    totalCost: number;
    totalTokens: number;
    messageCount: number;
  };
  parentId?: string;
  forkCount: number;
  isArchived: boolean;
  tags: string[];
}

interface ForkConfig {
  title: string;
  description: string;
  includeMessages: number;
  newProvider?: string;
  newModel?: string;
}

const props = defineProps<{
  modelValue: boolean;
  sourceSessionId: string;
}>();

const emit = defineEmits<{
  'update:modelValue': [value: boolean];
  fork: [sessionId: string];
}>();

// State
const isOpen = computed({
  get: () => props.modelValue,
  set: (value) => emit('update:modelValue', value),
});

const sourceSession = ref<Session | null>(null);
const loading = ref(false);
const error = ref<string | null>(null);
const forking = ref(false);

// Fork configuration
const forkConfig = ref<ForkConfig>({
  title: '',
  description: '',
  includeMessages: 10,
});

const includeMode = ref<'all' | 'recent' | 'none'>('recent');
const overrideProvider = ref(false);

// Options
const providerOptions = [
  { label: 'Anthropic', value: 'anthropic' },
  { label: 'OpenAI', value: 'openai' },
  { label: 'Google', value: 'google' },
  { label: 'Ollama', value: 'ollama' },
];

const includeOptions = [
  { label: 'Include all messages', value: 'all' },
  { label: 'Include recent messages', value: 'recent' },
  { label: 'Start fresh (no messages)', value: 'none' },
];

// Computed
const canFork = computed(() => {
  return forkConfig.value.title.trim().length > 0;
});

const previewMessages = computed(() => {
  if (!sourceSession.value) return [];

  switch (includeMode.value) {
    case 'none':
      return [];
    case 'recent':
      return sourceSession.value.messages.slice(-forkConfig.value.includeMessages);
    case 'all':
    default:
      return sourceSession.value.messages;
  }
});

// Methods
function close() {
  isOpen.value = false;
}

async function loadSourceSession() {
  if (!props.sourceSessionId) return;

  loading.value = true;
  error.value = null;

  try {
    const response = await fetch(`/api/sessions/${props.sourceSessionId}`);
    if (!response.ok) throw new Error('Failed to load source session');

    sourceSession.value = await response.json();

    // Set default title
    if (sourceSession.value) {
      forkConfig.value = {
        title: `${sourceSession.value.title} (Fork)`,
        description: `Forked from "${sourceSession.value.title}"`,
        includeMessages: Math.min(10, sourceSession.value.messages.length),
      };
    }
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Failed to load session';
  } finally {
    loading.value = false;
  }
}

async function confirmFork() {
  if (!sourceSession.value || !canFork.value) return;

  forking.value = true;

  try {
    const requestBody: Record<string, unknown> = {
      title: forkConfig.value.title,
      description: forkConfig.value.description,
    };

    // Add include messages based on mode
    if (includeMode.value === 'all') {
      requestBody.includeMessages = -1;
    } else if (includeMode.value === 'recent') {
      requestBody.includeMessages = forkConfig.value.includeMessages;
    } else {
      requestBody.includeMessages = 0;
    }

    // Add provider/model override if enabled
    if (overrideProvider.value) {
      requestBody.newProvider = forkConfig.value.newProvider;
      requestBody.newModel = forkConfig.value.newModel;
    }

    const response = await fetch(`/api/sessions/${props.sourceSessionId}/fork`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(requestBody),
    });

    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(errorData.error || 'Failed to fork session');
    }

    const forked = await response.json();
    emit('fork', forked.id);
    close();
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Failed to fork session';
  } finally {
    forking.value = false;
  }
}

// Watch for include mode changes
watch(includeMode, (newMode) => {
  if (newMode === 'all' && sourceSession.value) {
    forkConfig.value.includeMessages = sourceSession.value.messages.length;
  } else if (newMode === 'recent') {
    forkConfig.value.includeMessages = Math.min(10, sourceSession.value?.messages.length || 10);
  } else if (newMode === 'none') {
    forkConfig.value.includeMessages = 0;
  }
});

// Watch
watch(() => props.sourceSessionId, (newId) => {
  if (newId && isOpen.value) {
    loadSourceSession();
  }
}, { immediate: true });

watch(isOpen, (open) => {
  if (open && props.sourceSessionId) {
    loadSourceSession();
  }
});

// Expose
defineExpose({
  loadSourceSession,
});
</script>
