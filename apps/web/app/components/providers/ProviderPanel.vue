<template>
  <div class="space-y-6">
    <!-- Header -->
    <div class="flex items-center justify-between">
      <div>
        <h2 class="text-xl font-bold" style="color: var(--text-primary)">AI Providers</h2>
        <p class="text-sm mt-0.5" style="color: var(--text-muted)">Connect API keys, CLI tools, or hybrid setups</p>
      </div>
      <UButton icon="i-heroicons-plus" color="primary" @click="showAddDialog = true">
        Add Provider
      </UButton>
    </div>

    <!-- Connection Modes Info -->
    <UCard variant="soft" class="mb-4">
      <div class="flex items-start gap-3">
        <UIcon name="i-heroicons-light-bulb" class="h-5 w-5 text-amber-500 flex-shrink-0 mt-0.5" />
        <div class="text-sm" style="color: var(--text-muted)">
          <span class="font-medium" style="color: var(--text-primary)">Connection modes:</span>
          <span class="ml-1"><strong>API</strong> = Direct API key</span>
          <span class="mx-2">·</span>
          <span><strong>CLI</strong> = Tool runs locally</span>
          <span class="mx-2">·</span>
          <span><strong>Hybrid</strong> = CLI + Custom API (e.g., Claude CLI → Fireworks)</span>
        </div>
      </div>
    </UCard>

    <!-- Loading -->
    <div v-if="loadingProviders" class="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
      <div v-for="i in 6" :key="i" class="h-44 rounded-2xl animate-pulse" style="background: var(--bg-surface)" />
    </div>

    <!-- Provider Grid -->
    <div v-else class="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
      <div
        v-for="provider in mergedProviders"
        :key="provider.name"
        class="rounded-2xl p-5 cursor-pointer transition-all group"
        :style="selectedProvider === provider.name
          ? 'background: var(--bg-surface); border: 1px solid rgba(245,158,11,0.35)'
          : `background: var(--bg-surface); border: 1px solid var(--border-subtle)`"
        @click="selectProvider(provider)"
      >
        <!-- Card Header -->
        <div class="flex items-start justify-between mb-4">
          <div class="flex items-center gap-3">
            <div class="flex h-10 w-10 items-center justify-center rounded-xl flex-shrink-0" :style="`background: ${provider.iconBg}`">
              <UIcon :name="provider.icon" class="h-5 w-5" :style="`color: ${provider.iconColor}`" />
            </div>
            <div>
              <p class="font-semibold text-sm" style="color: var(--text-primary)">{{ provider.displayName }}</p>
              <div class="flex items-center gap-1.5 mt-0.5">
                <UBadge :color="getModeBadgeColor(provider.connectionMode)" variant="soft" size="xs" class="text-[10px]">
                  {{ getModeLabel(provider.connectionMode) }}
                </UBadge>
                <UBadge v-if="provider.customApiProvider" color="info" variant="soft" size="xs" class="text-[10px]">
                  via {{ provider.customApiProvider }}
                </UBadge>
              </div>
            </div>
          </div>
          <div class="status-dot" :class="getStatusDotClass(provider)" />
        </div>

        <p class="text-xs mb-4 leading-relaxed line-clamp-2" style="color: var(--text-muted)">{{ provider.description }}</p>

        <!-- Capabilities -->
        <div class="flex items-center gap-2 mb-4">
          <UTooltip v-if="provider.capabilities?.supportsStreaming" text="Streaming">
            <UIcon name="i-heroicons-signal" class="h-3.5 w-3.5 text-blue-400" />
          </UTooltip>
          <UTooltip v-if="provider.capabilities?.supportsToolCalling" text="Tool Calling">
            <UIcon name="i-heroicons-wrench" class="h-3.5 w-3.5 text-emerald-400" />
          </UTooltip>
          <UTooltip v-if="provider.capabilities?.supportsVision" text="Vision">
            <UIcon name="i-heroicons-eye" class="h-3.5 w-3.5 text-purple-400" />
          </UTooltip>
        </div>

        <!-- Status + Actions -->
        <div class="flex items-center gap-2">
          <UBadge :color="getStatusColor(provider)" variant="soft" size="xs">
            {{ getStatusLabel(provider) }}
          </UBadge>
          <div class="ml-auto flex items-center gap-1.5">
            <template v-if="!provider.configured && !provider.available">
              <UButton size="xs" color="primary" variant="soft" icon="i-heroicons-plug" @click.stop="configureProvider(provider)">
                Connect
              </UButton>
            </template>
            <template v-else>
              <UButton size="xs" variant="ghost" color="neutral" :icon="testingProvider === provider.name ? 'i-heroicons-arrow-path' : 'i-heroicons-signal'" :loading="testingProvider === provider.name" @click.stop="testProvider(provider)">Test</UButton>
              <UButton size="xs" variant="ghost" color="neutral" icon="i-heroicons-cog-6-tooth" @click.stop="configureProvider(provider)">Config</UButton>
              <UButton v-if="!isEnvProvider(provider.name)" size="xs" variant="ghost" color="error" icon="i-heroicons-trash" @click.stop="removeProvider(provider)" />
            </template>
          </div>
        </div>
      </div>
    </div>

    <!-- Add Provider Dialog -->
    <AddProviderDialog v-model="showAddDialog" @add="onProviderAdded" />

    <!-- Configure Provider Modal -->
    <UModal v-model="showConfigDialog">
      <UCard>
        <template #header>
          <div class="flex items-center gap-3">
            <div v-if="configProvider" class="flex h-8 w-8 items-center justify-center rounded-xl" :style="`background: ${configProvider.iconBg}`">
              <UIcon :name="configProvider.icon" class="h-4 w-4" :style="`color: ${configProvider.iconColor}`" />
            </div>
            <div>
              <h3 class="font-semibold" style="color: var(--text-primary)">Configure {{ configProvider?.displayName }}</h3>
            </div>
          </div>
        </template>

        <!-- Connection Mode Selection -->
        <div class="mb-4">
          <p class="text-xs font-medium mb-2" style="color: var(--text-muted)">Connection Mode</p>
          <div class="flex gap-2 p-1 rounded-lg" style="background: var(--bg-surface); border: 1px solid var(--border-subtle)">
            <button
              v-for="mode in availableConnectionModes" :key="mode.value"
              class="flex-1 px-3 py-1.5 rounded-md text-sm font-medium transition-all flex items-center justify-center gap-1.5"
              :class="selectedConnectionMode === mode.value ? 'bg-amber-500/20 text-amber-500' : 'text-gray-400 hover:text-white'"
              @click="selectedConnectionMode = mode.value"
            >
              <UIcon :name="mode.icon" class="w-4 h-4" />
              {{ mode.label }}
            </button>
          </div>
        </div>

        <!-- Mode 1: Direct API -->
        <div v-if="selectedConnectionMode === 'api'" class="space-y-4">
          <UFormGroup :label="`${configProvider?.displayName} API Key`">
            <UInput v-model="configForm.apiKey" type="password" placeholder="Enter API key" />
          </UFormGroup>
          <UFormGroup label="Base URL (optional)" hint="Custom API endpoint">
            <UInput v-model="configForm.baseUrl" :placeholder="getDefaultBaseUrl()" />
          </UFormGroup>
          <UFormGroup label="Default Model">
            <USelectMenu v-model="configForm.model" :options="configProviderModels" placeholder="Select default model" :popper="{ placement: 'bottom-start', strategy: 'absolute' }" />
          </UFormGroup>
        </div>

        <!-- Mode 2: CLI Tool -->
        <div v-else-if="selectedConnectionMode === 'cli'" class="space-y-4">
          <UCard variant="soft">
            <div class="flex items-center gap-3">
              <UIcon
                :name="cliDetectStatus === 'checking' ? 'i-heroicons-arrow-path' : cliDetectStatus === 'connected' ? 'i-heroicons-check-circle' : cliDetectStatus === 'failed' ? 'i-heroicons-x-circle' : 'i-heroicons-command-line'"
                class="h-6 w-6"
                :class="cliDetectStatus === 'checking' ? 'animate-spin' : ''"
                :style="`color: ${cliDetectStatus === 'connected' ? 'var(--success)' : cliDetectStatus === 'failed' ? '#ef4444' : 'var(--text-muted)'}`"
              />
              <div class="flex-1">
                <p class="text-sm font-medium" style="color: var(--text-primary)">{{ cliDetectStatus === 'checking' ? 'Checking...' : cliDetectStatus === 'connected' ? 'CLI Found!' : cliDetectStatus === 'failed' ? 'CLI Not Found' : 'Check CLI' }}</p>
                <p class="text-xs" style="color: var(--text-muted)">{{ getCliDetectMessage() }}</p>
              </div>
              <UButton v-if="cliDetectStatus !== 'checking'" size="xs" :color="cliDetectStatus === 'connected' ? 'success' : 'primary'" @click="detectCliProvider">{{ cliDetectStatus === 'connected' ? 'Refresh' : 'Check' }}</UButton>
            </div>
          </UCard>
          <div class="p-4 rounded-xl space-y-3" style="background: var(--bg-surface); border: 1px solid var(--border-subtle)">
            <p class="text-sm font-medium" style="color: var(--text-primary)">Setup {{ configProvider?.cliCommand }} CLI</p>
            <div class="space-y-2 text-xs" style="color: var(--text-muted)">
              <div class="flex gap-2"><span class="flex-shrink-0 font-mono px-1.5 py-0.5 rounded" style="background: var(--bg-hover)">1</span><span>Install: <code class="px-1 py-0.5 rounded font-mono" style="background: var(--bg-hover)">{{ getInstallCommand() }}</code></span></div>
              <div class="flex gap-2"><span class="flex-shrink-0 font-mono px-1.5 py-0.5 rounded" style="background: var(--bg-hover)">2</span><span>Login: <code class="px-1 py-0.5 rounded font-mono" style="background: var(--bg-hover)">{{ configProvider?.cliCommand }} auth login</code></span></div>
              <div class="flex gap-2"><span class="flex-shrink-0 font-mono px-1.5 py-0.5 rounded" style="background: var(--bg-hover)">3</span><span>Start: <code class="px-1 py-0.5 rounded font-mono" style="background: var(--bg-hover)">{{ getCliStartCommand() }}</code></span></div>
            </div>
          </div>
        </div>

        <!-- Mode 3: Hybrid (CLI + Custom API) -->
        <div v-else-if="selectedConnectionMode === 'hybrid'" class="space-y-4">
          <div class="p-4 rounded-xl space-y-4" style="background: var(--bg-surface); border: 1px solid var(--border-subtle)">
            <p class="text-sm font-medium" style="color: var(--text-primary)"><UIcon name="i-heroicons-arrow-path-rounded-square" class="w-4 h-4 inline mr-1" />Use {{ configProvider?.cliCommand }} CLI with different AI backend</p>
            <UFormGroup label="Target Provider">
              <USelectMenu v-model="configForm.customApiProvider" :options="[{ label: 'Fireworks AI', value: 'fireworks' }, { label: 'OpenRouter', value: 'openrouter' }, { label: 'Custom', value: 'custom' }]" placeholder="Select API provider" :popper="{ placement: 'bottom-start', strategy: 'absolute' }" />
            </UFormGroup>
            <UFormGroup label="API Key" :hint="`For ${configForm.customApiProvider || 'target provider'}`">
              <UInput v-model="configForm.customApiKey" type="password" placeholder="Enter API key for target provider" />
            </UFormGroup>
            <UFormGroup label="Base URL">
              <UInput v-model="configForm.customBaseUrl" placeholder="https://api.fireworks.ai/inference/v1" />
            </UFormGroup>
            <UFormGroup label="Model ID">
              <UInput v-model="configForm.customModel" placeholder="accounts/fireworks/routers/kimi-k2p5-turbo" />
            </UFormGroup>
          </div>
          <div class="p-3 rounded-lg" style="background: rgba(245,158,11,0.08); border: 1px solid rgba(245,158,11,0.2)">
            <p class="text-xs" style="color: var(--text-muted)"><UIcon name="i-heroicons-information-circle" class="w-4 h-4 inline mr-1" />This creates config that tells {{ configProvider?.cliCommand }} CLI to use the custom API instead of default.</p>
          </div>
        </div>

        <div class="mt-4">
          <UCheckbox v-model="configForm.enabled" label="Enable this provider" />
        </div>

        <template #footer>
          <div class="flex justify-end gap-2">
            <UButton variant="ghost" @click="showConfigDialog = false">Cancel</UButton>
            <UButton color="primary" :loading="savingConfig" @click="saveConfig">{{ getSaveButtonText() }}</UButton>
          </div>
        </template>
      </UCard>
    </UModal>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue';

interface Provider {
  name: string;
  displayName: string;
  enabled: boolean;
  available: boolean;
  configured: boolean;
  connectionMode?: 'api' | 'cli' | 'hybrid';
  customApiProvider?: string;
  capabilities: { supportsStreaming: boolean; supportsToolCalling: boolean; supportsVision: boolean; supportsAudio: boolean; };
}

interface KnownProvider {
  name: string;
  displayName: string;
  description: string;
  icon: string;
  iconColor: string;
  iconBg: string;
  cliCommand?: string;
  envVar?: string;
  supportsModes: ('api' | 'cli' | 'hybrid')[];
  available?: boolean;
  configured?: boolean;
  enabled?: boolean;
  capabilities?: Provider['capabilities'];
}

interface ProviderModel {
  id: string; modelId: string; provider: string; name: string; description: string;
  contextLength: number; maxOutputTokens: number; supportedFeatures: string[];
  pricing?: { promptCostPer1k: number; completionCostPer1k: number; currency: string };
}

const KNOWN_PROVIDERS: KnownProvider[] = [
  { name: 'anthropic', displayName: 'Claude', description: 'Claude 3.5 Sonnet, Haiku. Best for reasoning and coding.', icon: 'i-heroicons-sparkles', iconColor: '#d97706', iconBg: 'rgba(217,119,6,0.12)', cliCommand: 'claude', envVar: 'ANTHROPIC_API_KEY', supportsModes: ['api', 'cli', 'hybrid'] },
  { name: 'openai', displayName: 'OpenAI / Codex', description: 'GPT-4o, o1, Codex CLI. Industry-leading models.', icon: 'i-heroicons-bolt', iconColor: '#10b981', iconBg: 'rgba(16,185,129,0.12)', cliCommand: 'codex', envVar: 'OPENAI_API_KEY', supportsModes: ['api', 'cli', 'hybrid'] },
  { name: 'fireworks', displayName: 'Fireworks AI', description: 'Fast inference. Kimi, Llama via OpenAI-compatible API.', icon: 'i-heroicons-fire', iconColor: '#f97316', iconBg: 'rgba(249,115,22,0.12)', envVar: 'FIREWORKS_API_KEY', supportsModes: ['api'] },
  { name: 'ollama', displayName: 'Ollama (Local)', description: 'Run Llama, Mistral, Gemma locally. Open-source.', icon: 'i-heroicons-server', iconColor: '#60a5fa', iconBg: 'rgba(96,165,250,0.12)', cliCommand: 'ollama', supportsModes: ['cli'] },
  { name: 'kimi', displayName: 'Kimi (Moonshot)', description: 'Kimi K2.5 with 256K context. Long-document analysis.', icon: 'i-heroicons-moon', iconColor: '#818cf8', iconBg: 'rgba(129,140,248,0.12)', envVar: 'MOONSHOT_API_KEY', supportsModes: ['api'] },
];

const liveProviders = ref<Provider[]>([]);
const selectedProvider = ref<string | null>(null);
const providerModels = ref<ProviderModel[]>([]);
const loadingProviders = ref(false);
const loadingModels = ref(false);
const testingProvider = ref<string | null>(null);
const showAddDialog = ref(false);
const showConfigDialog = ref(false);
const configProvider = ref<KnownProvider | null>(null);
const savingConfig = ref(false);
const selectedConnectionMode = ref<'api' | 'cli' | 'hybrid'>('api');
const cliDetectStatus = ref<'idle' | 'checking' | 'connected' | 'failed'>('idle');

const configForm = ref({
  apiKey: '', baseUrl: '', model: '', enabled: true, options: {} as Record<string, string>,
  customApiProvider: 'fireworks', customApiKey: '', customBaseUrl: 'https://api.fireworks.ai/inference/v1', customModel: 'accounts/fireworks/routers/kimi-k2p5-turbo',
});

const availableConnectionModes = computed(() => {
  if (!configProvider.value) return [];
  return configProvider.value.supportsModes.map(m => ({
    value: m,
    label: m === 'api' ? 'API' : m === 'cli' ? 'CLI' : 'Hybrid',
    icon: m === 'api' ? 'i-heroicons-key' : m === 'cli' ? 'i-heroicons-command-line' : 'i-heroicons-arrow-path-rounded-square'
  }));
});

const mergedProviders = computed(() => KNOWN_PROVIDERS.map(kp => {
  const live = liveProviders.value.find(lp => lp.name === kp.name);
  return { ...kp, available: live?.available ?? false, configured: live?.configured ?? false, enabled: live?.enabled ?? false, connectionMode: live?.connectionMode, customApiProvider: live?.customApiProvider, capabilities: live?.capabilities ?? { supportsStreaming: false, supportsToolCalling: false, supportsVision: false, supportsAudio: false } };
}));

const selectedProviderData = computed(() => selectedProvider.value ? mergedProviders.value.find(p => p.name === selectedProvider.value) ?? null : null);
const configProviderModels = computed(() => providerModels.value.map(m => ({ label: m.name, value: m.modelId })));

async function loadProviders() {
  loadingProviders.value = true;
  try {
    const response = await $fetch('/api/providers') as any;
    liveProviders.value = response?.providers ?? [];
  } finally { loadingProviders.value = false; }
}

async function loadModels(providerName: string) {
  loadingModels.value = true;
  try {
    const response = await $fetch(`/api/providers/${providerName}/models`) as any;
    providerModels.value = response?.models ?? [];
  } finally { loadingModels.value = false; }
}

function selectProvider(provider: KnownProvider) { selectedProvider.value = provider.name; loadModels(provider.name); }

async function testProvider(provider: KnownProvider) {
  testingProvider.value = provider.name;
  try {
    const result = await $fetch(`/api/providers/${provider.name}/test`, { method: 'POST' }) as any;
    useToast().add({ title: result.success ? 'Connected' : 'Failed', description: result.success ? `${provider.displayName} OK (${result.latency}ms)` : result.error, color: result.success ? 'success' : 'error' });
    await loadProviders();
  } catch (err) {
    useToast().add({ title: 'Test Failed', description: String(err), color: 'error' });
  } finally { testingProvider.value = null; }
}

function configureProvider(provider: KnownProvider) {
  configProvider.value = provider;
  selectedConnectionMode.value = provider.supportsModes[0] || 'api';
  configForm.value = { apiKey: '', baseUrl: '', model: '', enabled: provider.enabled ?? true, options: {}, customApiProvider: 'fireworks', customApiKey: '', customBaseUrl: 'https://api.fireworks.ai/inference/v1', customModel: 'accounts/fireworks/routers/kimi-k2p5-turbo' };
  cliDetectStatus.value = 'idle';
  showConfigDialog.value = true;
  loadModels(provider.name);
}

async function saveConfig() {
  if (!configProvider.value) return;
  savingConfig.value = true;
  try {
    const body: any = { mode: selectedConnectionMode.value, enabled: configForm.value.enabled };
    if (selectedConnectionMode.value === 'api') {
      body.apiKey = configForm.value.apiKey || undefined;
      body.baseUrl = configForm.value.baseUrl || undefined;
      body.model = configForm.value.model || undefined;
    } else if (selectedConnectionMode.value === 'cli') {
      body.cliCommand = configProvider.value.cliCommand;
    } else if (selectedConnectionMode.value === 'hybrid') {
      body.cliCommand = configProvider.value.cliCommand;
      body.customApiProvider = configForm.value.customApiProvider;
      body.customApiKey = configForm.value.customApiKey;
      body.customBaseUrl = configForm.value.customBaseUrl;
      body.customModel = configForm.value.customModel;
    }
    const response = await fetch(`/api/providers/${configProvider.value.name}/config`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });
    if (!response.ok) {
      throw new Error(`Failed to save provider config: ${response.status}`);
    }
    showConfigDialog.value = false;
    await loadProviders();
    useToast().add({ title: 'Connected', description: `${configProvider.value.displayName} configured`, color: 'success' });
  } catch (err) {
    useToast().add({ title: 'Failed', description: String(err), color: 'error' });
  } finally { savingConfig.value = false; }
}

async function removeProvider(provider: KnownProvider) {
  if (!confirm(`Remove ${provider.displayName}?`)) return;
  try {
    await $fetch(`/api/providers/${provider.name}`, { method: 'DELETE' });
    await loadProviders();
    if (selectedProvider.value === provider.name) { selectedProvider.value = null; providerModels.value = []; }
    useToast().add({ title: 'Removed', color: 'success' });
  } catch (err) { useToast().add({ title: 'Failed', description: String(err), color: 'error' }); }
}

function onProviderAdded() { showAddDialog.value = false; loadProviders(); }
function getStatusDotClass(p: KnownProvider) { return p.available ? 'online' : p.configured ? 'offline' : 'unconfigured'; }
function getStatusColor(p: KnownProvider) { return p.available ? 'success' : p.configured ? 'warning' : 'neutral'; }
function getStatusLabel(p: KnownProvider) { return p.available ? 'Online' : p.configured ? 'Offline' : 'Not Connected'; }
function getModeBadgeColor(m?: string) { return m === 'api' ? 'primary' : m === 'cli' ? 'neutral' : m === 'hybrid' ? 'warning' : 'neutral'; }
function getModeLabel(m?: string) { return m === 'api' ? 'API' : m === 'cli' ? 'CLI' : m === 'hybrid' ? 'Hybrid' : 'Not Set'; }
function isEnvProvider(name: string) { return ['anthropic', 'openai', 'ollama'].includes(name); }
function formatNumber(num: number) { return num >= 1000000 ? `${(num / 1000000).toFixed(1)}M` : num >= 1000 ? `${(num / 1000).toFixed(0)}K` : String(num); }
function getDefaultBaseUrl() { const name = configProvider.value?.name; return name === 'anthropic' ? 'https://api.anthropic.com/v1' : name === 'openai' ? 'https://api.openai.com/v1' : name === 'fireworks' ? 'https://api.fireworks.ai/inference/v1' : ''; }
function getCliDetectMessage() { const cli = configProvider.value?.cliCommand; if (cliDetectStatus.value === 'checking') return `Checking for ${cli}...`; if (cliDetectStatus.value === 'connected') return `${cli} CLI found`; if (cliDetectStatus.value === 'failed') return `${cli} not found in PATH`; return `Check if ${cli} is installed`; }
function getInstallCommand() { const cli = configProvider.value?.cliCommand; if (cli === 'claude') return 'npm install -g @anthropic-ai/claude-cli'; if (cli === 'codex') return 'npm install -g @openai/codex'; if (cli === 'ollama') return 'brew install ollama'; return `npm install -g ${cli}`; }
function getCliStartCommand() { const cli = configProvider.value?.cliCommand; if (cli === 'claude') return 'claude'; if (cli === 'codex') return 'codex'; if (cli === 'ollama') return 'ollama serve'; return cli; }
function getSaveButtonText() { return selectedConnectionMode.value === 'hybrid' ? 'Create Hybrid Config' : selectedConnectionMode.value === 'cli' ? 'Connect CLI' : 'Save API Key'; }

async function detectCliProvider() {
  if (!configProvider.value?.cliCommand) return;
  cliDetectStatus.value = 'checking';
  try {
    const result = await $fetch('/api/cli/check', { method: 'POST', body: { command: configProvider.value.cliCommand } }) as any;
    cliDetectStatus.value = result.found ? 'connected' : 'failed';
  } catch { cliDetectStatus.value = 'failed'; }
}

onMounted(() => { loadProviders(); });
</script>
