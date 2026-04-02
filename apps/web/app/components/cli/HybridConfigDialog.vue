<template>
  <UModal v-model="isOpen">
    <UCard class="w-full max-w-xl">
      <template #header>
        <div class="flex items-center justify-between">
          <h3 class="font-semibold">Hybrid Config: {{ getDisplayName(cli) }}</h3>
          <UButton variant="ghost" icon="i-heroicons-x-mark" @click="close" />
        </div>
      </template>

      <div class="space-y-4">
        <!-- Info Banner -->
        <UAlert color="primary">
          <template #title>Hybrid Mode</template>
          <template #description>
            Use {{ getDisplayName(cli) }} CLI with a custom API backend (e.g., Claude CLI → Fireworks API)
          </template>
        </UAlert>

        <!-- API Provider Selection -->
        <UFormGroup label="API Provider" required>
          <USelectMenu
            v-model="config.apiProvider"
            :options="providerOptions"
            placeholder="Select API provider"
            :popper="{ placement: 'bottom-start', strategy: 'absolute' }"
          />
        </UFormGroup>

        <!-- API Key -->
        <UFormGroup label="API Key" required>
          <UInput
            v-model="config.apiKey"
            type="password"
            placeholder="Enter API key"
          />
        </UFormGroup>

        <!-- Base URL (optional) -->
        <UFormGroup label="Base URL (optional)">
          <UInput
            v-model="config.baseUrl"
            placeholder="https://api.example.com/v1"
          />
          <p class="text-xs text-gray-400 mt-1">
            Leave empty to use provider default
          </p>
        </UFormGroup>

        <!-- Model -->
        <UFormGroup label="Model">
          <UInput
            v-model="config.model"
            :placeholder="getModelPlaceholder(config.apiProvider)"
          />
        </UFormGroup>

        <!-- Custom Headers -->
        <UFormGroup label="Custom Headers (JSON)">
          <UTextarea
            v-model="customHeadersJson"
            placeholder='{"X-Custom-Header": "value"}'
            :rows="2"
          />
        </UFormGroup>

        <!-- Config Preview -->
        <div class="p-3 bg-gray-800 rounded-lg">
          <p class="text-xs text-gray-400 mb-1">Config Preview:</p>
          <pre class="text-xs font-mono overflow-x-auto">{{ configPreview }}</pre>
        </div>

        <!-- Existing Config Warning -->
        <UAlert v-if="hasExistingConfig" color="warning">
          <template #title>Existing Config Detected</template>
          <template #description>
            This will overwrite existing config.
            <UCheckbox v-model="backupExisting" label="Backup existing config" />
          </template>
        </UAlert>

        <!-- Error/Success -->
        <UAlert v-if="error" color="error" :title="error" />
        <UAlert v-if="success" color="success" title="Configuration saved!">
          <template #description>
            Config written to {{ configPath }}
          </template>
        </UAlert>
      </div>

      <template #footer>
        <div class="flex justify-end gap-2">
          <UButton variant="ghost" @click="close">
            Cancel
          </UButton>
          <UButton
            color="primary"
            :loading="saving"
            :disabled="!canSave"
            @click="save"
          >
            Save Config
          </UButton>
        </div>
      </template>
    </UCard>
  </UModal>
</template>

<script setup lang="ts">
import { ref, computed, watch, onMounted } from 'vue';

interface HybridConfig {
  apiProvider: string;
  apiKey: string;
  baseUrl?: string;
  model?: string;
  customHeaders?: Record<string, string>;
}

interface HybridConfigLoadResponse {
  config?: HybridConfig;
}

interface HybridConfigSaveResponse {
  configPath: string;
}

const props = defineProps<{
  modelValue: boolean;
  cli: string | null;
}>();

const emit = defineEmits<{
  'update:modelValue': [value: boolean];
  'saved': [cli: string];
}>();

// State
const isOpen = computed({
  get: () => props.modelValue,
  set: (value) => emit('update:modelValue', value),
});

const config = ref({
  apiProvider: '',
  apiKey: '',
  baseUrl: '',
  model: '',
});

const customHeadersJson = ref('');
const backupExisting = ref(true);
const saving = ref(false);
const error = ref('');
const success = ref(false);
const hasExistingConfig = ref(false);
const configPath = ref('');

// Options
const providerOptions = [
  { label: 'OpenAI', value: 'openai' },
  { label: 'Anthropic', value: 'anthropic' },
  { label: 'Fireworks AI', value: 'fireworks' },
  { label: 'Google AI', value: 'google' },
  { label: 'Cohere', value: 'cohere' },
  { label: 'OpenRouter', value: 'openrouter' },
];

// Computed
const canSave = computed(() =>
  props.cli && config.value.apiProvider && config.value.apiKey
);

const configPreview = computed(() => {
  const headers = parseHeaders();
  const fullConfig = {
    apiProvider: config.value.apiProvider,
    apiKey: config.value.apiKey ? '***' : '',
    baseUrl: config.value.baseUrl || undefined,
    model: config.value.model || undefined,
    ...(Object.keys(headers).length > 0 && { customHeaders: headers }),
  };
  return JSON.stringify(fullConfig, null, 2);
});

// Methods
async function loadExistingConfig() {
  if (!props.cli) return;

  try {
    const response = await fetch(`/api/cli/hybrid-config?cli=${encodeURIComponent(props.cli)}`);
    if (!response.ok) {
      throw new Error(`Failed to load hybrid config: ${response.status}`);
    }
    const data = await response.json() as HybridConfigLoadResponse;
    if (data.config) {
      hasExistingConfig.value = true;
      config.value = { ...config.value, ...data.config };
      if (data.config.customHeaders) {
        customHeadersJson.value = JSON.stringify(data.config.customHeaders, null, 2);
      }
    }
  } catch {
    hasExistingConfig.value = false;
  }
}

async function save() {
  if (!props.cli || !canSave.value) return;

  saving.value = true;
  error.value = '';
  success.value = false;

  try {
    const headers = parseHeaders();
    const response = await fetch('/api/cli/hybrid-config', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        cli: props.cli,
        apiProvider: config.value.apiProvider,
        apiKey: config.value.apiKey,
        baseUrl: config.value.baseUrl || undefined,
        model: config.value.model || undefined,
        customHeaders: Object.keys(headers).length > 0 ? headers : undefined,
        backupExisting: backupExisting.value,
      }),
    });
    if (!response.ok) {
      throw new Error(`Failed to save hybrid config: ${response.status}`);
    }
    const data = await response.json() as HybridConfigSaveResponse;

    success.value = true;
    configPath.value = data.configPath;
    emit('saved', props.cli);
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Failed to save config';
  } finally {
    saving.value = false;
  }
}

function parseHeaders(): Record<string, string> {
  try {
    return customHeadersJson.value ? JSON.parse(customHeadersJson.value) : {};
  } catch {
    return {};
  }
}

function getModelPlaceholder(provider: string): string {
  const placeholders: Record<string, string> = {
    openai: 'gpt-4o',
    anthropic: 'claude-3-5-sonnet-20241022',
    fireworks: 'accounts/fireworks/models/llama-v3p1-405b-instruct',
    google: 'gemini-1.5-flash',
    cohere: 'command-r',
    openrouter: 'anthropic/claude-3.5-sonnet',
  };
  return placeholders[provider] || 'model-id';
}

function getDisplayName(name: string | null): string {
  if (!name) return '';
  const names: Record<string, string> = {
    claude: 'Claude CLI',
    codex: 'Codex CLI',
    kimi: 'Kimi CLI',
    minimax: 'MiniMax CLI',
    gemini: 'Gemini CLI',
  };
  return names[name] || name;
}

function close() {
  reset();
  isOpen.value = false;
}

function reset() {
  config.value = { apiProvider: '', apiKey: '', baseUrl: '', model: '' };
  customHeadersJson.value = '';
  backupExisting.value = true;
  saving.value = false;
  error.value = '';
  success.value = false;
  hasExistingConfig.value = false;
}

// Watch for dialog open
watch(() => props.modelValue, (open) => {
  if (open && props.cli) {
    loadExistingConfig();
  }
});
</script>
