<template>
  <UModal v-model="isOpen">
    <UCard class="w-full max-w-lg">
      <template #header>
        <div class="flex items-center justify-between">
          <div class="flex items-center gap-2">
            <UIcon name="i-heroicons-play-circle" class="text-blue-500 text-xl" />
            <h3 class="text-lg font-semibold">Resume Session</h3>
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
        <UButton variant="ghost" @click="loadSession" class="mt-2">Retry</UButton>
      </div>

      <div v-else-if="session" class="space-y-4">
        <!-- Session Info -->
        <div class="p-4 bg-gray-50 dark:bg-gray-800 rounded-lg">
          <h4 class="font-medium text-gray-900 dark:text-white">{{ session.title }}</h4>
          <p v-if="session.description" class="text-sm text-gray-500 dark:text-gray-400 mt-1">
            {{ session.description }}
          </p>
          <div class="flex flex-wrap gap-2 mt-3 text-xs text-gray-500 dark:text-gray-400">
            <UBadge size="xs" variant="soft">
              {{ session.messages.length }} messages
            </UBadge>
            <UBadge v-if="session.metadata.totalCost > 0" size="xs" variant="soft">
              ${{ session.metadata.totalCost.toFixed(4) }}
            </UBadge>
            <UBadge v-if="session.metadata.provider" size="xs" variant="soft">
              {{ session.metadata.provider }}
            </UBadge>
            <UBadge v-if="session.isArchived" size="xs" color="neutral">
              Archived
            </UBadge>
            <UBadge v-if="session.parentId" size="xs" color="secondary">
              Fork
            </UBadge>
          </div>
        </div>

        <!-- Resume Options -->
        <div class="space-y-3">
          <h5 class="font-medium text-sm text-gray-700 dark:text-gray-300">Resume Options</h5>

          <UFormGroup label="Use Current Provider/Model">
            <div class="flex items-center gap-2">
              <UToggle v-model="useCurrentSettings" />
              <span class="text-sm text-gray-600 dark:text-gray-400">
                {{ useCurrentSettings ? 'Yes - use your current settings' : 'No - use session settings' }}
              </span>
            </div>
          </UFormGroup>

          <div v-if="!useCurrentSettings" class="grid grid-cols-2 gap-3">
            <UFormGroup label="Provider">
              <USelect
                v-model="selectedProvider"
                :options="providerOptions"
                :disabled="useCurrentSettings"
              />
            </UFormGroup>
            <UFormGroup label="Model">
              <UInput
                v-model="selectedModel"
                placeholder="Model name"
                :disabled="useCurrentSettings"
              />
            </UFormGroup>
          </div>

          <UFormGroup label="Load Message History">
            <URadioGroup
              v-model="historyMode"
              :options="historyOptions"
            />
          </UFormGroup>

          <div v-if="historyMode === 'recent'" class="pl-4">
            <URange
              v-model="recentCount"
              :min="1"
              :max="Math.min(session.messages.length, 50)"
              :step="1"
            />
            <div class="text-xs text-gray-500 mt-1">Load last {{ recentCount }} messages</div>
          </div>
        </div>

        <!-- Message Preview -->
        <div v-if="previewMessages.length > 0" class="space-y-2">
          <h5 class="font-medium text-sm text-gray-700 dark:text-gray-300">
            Preview ({{ previewMessages.length }} messages to load)
          </h5>
          <div class="max-h-40 overflow-y-auto space-y-2 p-2 bg-gray-50 dark:bg-gray-800 rounded text-sm">
            <div
              v-for="msg in previewMessages.slice(-5)"
              :key="msg.id"
              class="flex gap-2"
            >
              <span class="font-medium text-xs text-gray-500 uppercase">{{ msg.role }}</span>
              <span class="text-gray-700 dark:text-gray-300 truncate">{{ msg.content.substring(0, 100) }}...</span>
            </div>
            <div v-if="previewMessages.length > 5" class="text-center text-xs text-gray-400">
              + {{ previewMessages.length - 5 }} more messages
            </div>
          </div>
        </div>
      </div>

      <template #footer>
        <div class="flex justify-end gap-2">
          <UButton variant="ghost" @click="close">Cancel</UButton>
          <UButton
            color="primary"
            icon="i-heroicons-play"
            :loading="resuming"
            :disabled="!session || loading"
            @click="confirmResume"
          >
            Resume Session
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

const props = defineProps<{
  modelValue: boolean;
  sessionId: string;
  currentProvider?: string;
  currentModel?: string;
}>();

const emit = defineEmits<{
  'update:modelValue': [value: boolean];
  resume: [sessionId: string, options: ResumeOptions];
}>();

interface ResumeOptions {
  provider?: string;
  model?: string;
  useCurrentSettings: boolean;
  historyMode: 'all' | 'recent' | 'none';
  recentCount?: number;
}

// State
const isOpen = computed({
  get: () => props.modelValue,
  set: (value) => emit('update:modelValue', value),
});

const session = ref<Session | null>(null);
const loading = ref(false);
const error = ref<string | null>(null);
const resuming = ref(false);

// Options state
const useCurrentSettings = ref(false);
const selectedProvider = ref('');
const selectedModel = ref('');
const historyMode = ref<'all' | 'recent' | 'none'>('all');
const recentCount = ref(10);

// Constants
const providerOptions = [
  { label: 'Anthropic', value: 'anthropic' },
  { label: 'OpenAI', value: 'openai' },
  { label: 'Google', value: 'google' },
  { label: 'Ollama', value: 'ollama' },
];

const historyOptions = [
  { label: 'Load all messages', value: 'all' },
  { label: 'Load recent messages only', value: 'recent' },
  { label: 'Start fresh (no history)', value: 'none' },
];

// Computed
const previewMessages = computed(() => {
  if (!session.value) return [];

  switch (historyMode.value) {
    case 'none':
      return [];
    case 'recent':
      return session.value.messages.slice(-recentCount.value);
    case 'all':
    default:
      return session.value.messages;
  }
});

// Methods
function close() {
  isOpen.value = false;
}

async function loadSession() {
  if (!props.sessionId) return;

  loading.value = true;
  error.value = null;

  try {
    const response = await fetch(`/api/sessions/${props.sessionId}`);
    if (!response.ok) throw new Error('Failed to load session');

    session.value = await response.json();

    // Initialize options from session
    selectedProvider.value = session.value?.metadata.provider || 'anthropic';
    selectedModel.value = session.value?.metadata.model || '';
    recentCount.value = Math.min(10, session.value?.messages.length || 0);
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Failed to load session';
  } finally {
    loading.value = false;
  }
}

async function confirmResume() {
  if (!session.value) return;

  resuming.value = true;

  try {
    const options: ResumeOptions = {
      useCurrentSettings: useCurrentSettings.value,
      historyMode: historyMode.value,
      recentCount: historyMode.value === 'recent' ? recentCount.value : undefined,
    };

    if (!useCurrentSettings.value) {
      options.provider = selectedProvider.value;
      options.model = selectedModel.value || undefined;
    } else {
      options.provider = props.currentProvider;
      options.model = props.currentModel;
    }

    // First call resume API
    await fetch(`/api/sessions/${props.sessionId}/resume`, {
      method: 'POST',
    });

    emit('resume', props.sessionId, options);
    close();
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Failed to resume session';
  } finally {
    resuming.value = false;
  }
}

// Watch
watch(() => props.sessionId, (newId) => {
  if (newId && isOpen.value) {
    loadSession();
  }
}, { immediate: true });

watch(isOpen, (open) => {
  if (open && props.sessionId) {
    loadSession();
  }
});

// Expose
defineExpose({
  loadSession,
});
</script>
