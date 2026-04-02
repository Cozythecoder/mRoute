<template>
  <UModal v-model="isOpen" :prevent-close="isInstalling">
    <UCard class="w-full max-w-lg">
      <template #header>
        <div class="flex items-center justify-between">
          <h3 class="font-semibold">Install CLI Binary</h3>
          <UButton v-if="!isInstalling" variant="ghost" icon="i-heroicons-x-mark" @click="close" />
        </div>
      </template>

      <div class="space-y-4">
        <!-- CLI Selection -->
        <UFormGroup v-if="!selectedCLI" label="Select CLI" required>
          <USelectMenu
            v-model="selectedCLI"
            :options="availableCLIs"
            placeholder="Choose a CLI to install"
            option-attribute="label"
            value-attribute="value"
            :popper="{ placement: 'bottom-start', strategy: 'absolute' }"
          />
          <p class="text-xs text-gray-400 mt-1">
            Downloads the official binary from GitHub releases
          </p>
        </UFormGroup>

        <!-- Selected CLI Info -->
        <div v-if="selectedCLI" class="p-3 bg-gray-800/50 rounded-lg">
          <div class="flex items-center gap-3">
            <div
              class="flex h-10 w-10 items-center justify-center rounded-xl"
              :style="`background: ${getIconBg(selectedCLI)}`"
            >
              <UIcon :name="getCLIIcon(selectedCLI)" class="h-5 w-5" :style="`color: ${getIconColor(selectedCLI)}`" />
            </div>
            <div>
              <p class="font-medium text-sm">{{ getDisplayName(selectedCLI) }}</p>
              <p class="text-xs text-gray-400">{{ getCLIDescription(selectedCLI) }}</p>
            </div>
          </div>
        </div>

        <!-- Version Selection -->
        <UFormGroup label="Version">
          <div class="flex gap-2">
            <URadio
              v-model="versionType"
              value="latest"
              label="Latest"
              help="Download the most recent release"
            />
            <URadio
              v-model="versionType"
              value="specific"
              label="Specific"
              help="Download a specific version"
            />
          </div>
          <UInput
            v-if="versionType === 'specific'"
            v-model="specificVersion"
            placeholder="e.g., 0.1.0"
            class="mt-2"
          />
        </UFormGroup>

        <!-- Advanced Options -->
        <UFormGroup>
          <UCheckbox v-model="skipVerify" label="Skip checksum verification" />
        </UFormGroup>

        <!-- Install Location -->
        <div class="p-3 bg-gray-800/50 rounded-lg">
          <p class="text-xs text-gray-400 mb-1">Install location:</p>
          <code class="text-xs font-mono">~/.mroute/bin/</code>
        </div>

        <!-- Progress (shown during install) -->
        <div v-if="isInstalling" class="space-y-3">
          <div class="space-y-2">
            <UProgress :value="progress" :max="100" />
            <div class="flex justify-between text-xs" style="color: var(--text-muted)">
              <span>{{ statusMessage }}</span>
              <span>{{ progress }}%</span>
            </div>
          </div>

          <!-- Download Stats -->
          <div v-if="bytesDownloaded" class="text-xs text-center text-gray-400">
            {{ formatBytes(bytesDownloaded) }} / {{ formatBytes(totalBytes) }}
          </div>

          <!-- Live Log Output -->
          <div class="h-32 overflow-y-auto bg-gray-900 rounded p-2 font-mono text-xs">
            <div v-for="(line, i) in logs" :key="i" class="text-gray-400" :class="getLogClass(line)">
              {{ line }}
            </div>
          </div>
        </div>

        <!-- Error Display -->
        <UAlert v-if="error" color="error" :title="error" />

        <!-- Success -->
        <UAlert v-if="success" color="success" title="Installation complete!">
          <template #description>
            <div class="space-y-1">
              <p>Installed {{ getDisplayName(selectedCLI) }} v{{ installedVersion }}</p>
              <p class="text-xs text-emerald-600">Location: ~/.mroute/bin/{{ selectedCLI }}</p>
            </div>
          </template>
        </UAlert>
      </div>

      <template #footer>
        <div class="flex justify-end gap-2">
          <UButton v-if="!isInstalling && !success" variant="ghost" @click="close">
            Cancel
          </UButton>
          <UButton
            v-if="!isInstalling && !success"
            color="primary"
            :disabled="!canInstall"
            :loading="isInstalling"
            @click="startInstall"
          >
            Install
          </UButton>
          <UButton v-if="success" color="primary" @click="close">
            Done
          </UButton>
          <UButton
            v-if="error && !isInstalling"
            color="primary"
            variant="soft"
            @click="startInstall"
          >
            Retry
          </UButton>
        </div>
      </template>
    </UCard>
  </UModal>
</template>

<script setup lang="ts">
import { ref, computed, watch, nextTick } from 'vue';

interface CLIOption {
  label: string;
  value: string;
  description: string;
}

const props = defineProps<{
  modelValue: boolean;
}>();

const emit = defineEmits<{
  'update:modelValue': [value: boolean];
  'installed': [cli: string, version: string];
}>();

// State
const isOpen = computed({
  get: () => props.modelValue,
  set: (value) => emit('update:modelValue', value),
});

const selectedCLI = ref<string | null>(null);
const versionType = ref<'latest' | 'specific'>('latest');
const specificVersion = ref('');
const skipVerify = ref(false);
const isInstalling = ref(false);
const progress = ref(0);
const statusMessage = ref('');
const bytesDownloaded = ref(0);
const totalBytes = ref(0);
const logs = ref<string[]>([]);
const error = ref('');
const success = ref(false);
const installedVersion = ref('');

let eventSource: EventSource | null = null;

// CLI metadata
const CLI_METADATA: Record<string, { displayName: string; icon: string; iconColor: string; iconBg: string; description: string }> = {
  claude: {
    displayName: 'Claude CLI',
    icon: 'i-heroicons-sparkles',
    iconColor: '#d97706',
    iconBg: 'rgba(217,119,6,0.12)',
    description: "Anthropic's official Claude CLI for AI assistance",
  },
  codex: {
    displayName: 'Codex CLI',
    icon: 'i-heroicons-bolt',
    iconColor: '#10b981',
    iconBg: 'rgba(16,185,129,0.12)',
    description: "OpenAI's official Codex CLI for coding assistance",
  },
  ollama: {
    displayName: 'Ollama',
    icon: 'i-heroicons-server',
    iconColor: '#60a5fa',
    iconBg: 'rgba(96,165,250,0.12)',
    description: 'Local LLM runner and model manager',
  },
};

// Available CLIs
const availableCLIs = computed<CLIOption[]>(() => [
  { label: 'Claude CLI', value: 'claude', description: "Anthropic's official CLI" },
  { label: 'Codex CLI', value: 'codex', description: "OpenAI's official CLI" },
  { label: 'Ollama', value: 'ollama', description: 'Local LLM runner' },
]);

// Computed
const canInstall = computed(() => selectedCLI.value);

// Methods
async function startInstall() {
  if (!selectedCLI.value) return;

  isInstalling.value = true;
  progress.value = 0;
  statusMessage.value = 'Starting...';
  bytesDownloaded.value = 0;
  totalBytes.value = 0;
  logs.value = [];
  error.value = '';
  success.value = false;

  // Close any existing SSE connection
  if (eventSource) {
    eventSource.close();
  }

  const version = versionType.value === 'specific' ? specificVersion.value : undefined;

  // Use SSE for real-time progress
  eventSource = new EventSource('/api/cli/install-binary', {
    method: 'POST',
    body: JSON.stringify({
      cli: selectedCLI.value,
      version,
      skipVerify: skipVerify.value,
    }),
  } as EventSourceInit);

  eventSource.addEventListener('progress', (event) => {
    try {
      const data = JSON.parse(event.data);
      progress.value = data.progress;
      statusMessage.value = data.message;

      if (data.bytesDownloaded) {
        bytesDownloaded.value = data.bytesDownloaded;
        totalBytes.value = data.totalBytes;
      }

      logs.value.push(`[${data.phase?.toUpperCase() || 'INFO'}] ${data.message}`);

      nextTick(() => {
        const container = document.querySelector('.font-mono.text-xs');
        if (container) {
          container.scrollTop = container.scrollHeight;
        }
      });
    } catch {
      logs.value.push(event.data);
    }
  });

  eventSource.addEventListener('complete', (event) => {
    try {
      const data = JSON.parse(event.data);
      success.value = true;
      installedVersion.value = data.version;
      logs.value.push(`[SUCCESS] Installed v${data.version}`);
      isInstalling.value = false;
      emit('installed', selectedCLI.value!, data.version);
    } catch {
      // Ignore parse errors
    }
    eventSource?.close();
  });

  eventSource.addEventListener('error', (event) => {
    try {
      const data = JSON.parse((event as MessageEvent).data);
      error.value = data.error || 'Installation failed';
      if (data.logs) {
        logs.value.push(...data.logs);
      }
    } catch {
      error.value = 'Installation failed';
    }
    isInstalling.value = false;
    eventSource?.close();
  });

  eventSource.onerror = () => {
    if (!success.value && !error.value) {
      error.value = 'Connection lost';
    }
    isInstalling.value = false;
    eventSource?.close();
  };
}

function close() {
  if (isInstalling.value) return;
  reset();
  isOpen.value = false;
}

function reset() {
  selectedCLI.value = null;
  versionType.value = 'latest';
  specificVersion.value = '';
  skipVerify.value = false;
  isInstalling.value = false;
  progress.value = 0;
  statusMessage.value = '';
  bytesDownloaded.value = 0;
  totalBytes.value = 0;
  logs.value = [];
  error.value = '';
  success.value = false;
  installedVersion.value = '';
  eventSource?.close();
  eventSource = null;
}

function getDisplayName(name: string | null): string {
  if (!name) return '';
  return CLI_METADATA[name]?.displayName || name;
}

function getCLIDescription(name: string | null): string {
  if (!name) return '';
  return CLI_METADATA[name]?.description || '';
}

function getCLIIcon(name: string): string {
  return CLI_METADATA[name]?.icon || 'i-heroicons-command-line';
}

function getIconColor(name: string): string {
  return CLI_METADATA[name]?.iconColor || '#9ca3af';
}

function getIconBg(name: string): string {
  return CLI_METADATA[name]?.iconBg || 'rgba(156,163,175,0.12)';
}

function formatBytes(bytes: number): string {
  if (!bytes) return '0 B';
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(1024));
  return `${(bytes / Math.pow(1024, i)).toFixed(1)} ${sizes[i]}`;
}

function getLogClass(line: string): string {
  if (line.includes('[ERROR]')) return 'text-red-400';
  if (line.includes('[SUCCESS]')) return 'text-emerald-400';
  if (line.includes('[DOWNLOADING]')) return 'text-blue-400';
  return '';
}

// Watch for dialog open
watch(() => props.modelValue, (open) => {
  if (open) {
    // Reset state when opening
    reset();
  }
});
</script>
