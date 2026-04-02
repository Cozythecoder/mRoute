<template>
  <div class="space-y-6">
    <!-- Header -->
    <div class="flex items-center justify-between">
      <div>
        <h2 class="text-xl font-bold" style="color: var(--text-primary)">CLI Binary Manager</h2>
        <p class="text-sm mt-0.5" style="color: var(--text-muted)">Download, install, and manage AI CLI tools from official sources</p>
      </div>
      <div class="flex items-center gap-2">
        <UButton
          icon="i-heroicons-arrow-path"
          color="neutral"
          variant="soft"
          :loading="loading"
          @click="refreshAll"
        >
          Refresh
        </UButton>
        <UButton
          color="primary"
          icon="i-heroicons-plus"
          @click="showInstallDialog = true"
        >
          Install CLI
        </UButton>
      </div>
    </div>

    <!-- Update Alerts Banner -->
    <UCard
      v-if="availableUpdates.length > 0"
      variant="soft"
      class="border border-amber-500/30"
      style="background: rgba(245, 158, 11, 0.08)"
    >
      <div class="flex items-center justify-between">
        <div class="flex items-center gap-2">
          <UIcon name="i-heroicons-exclamation-triangle" class="text-amber-500 h-5 w-5" />
          <span style="color: var(--text-primary)">{{ availableUpdates.length }} update(s) available</span>
        </div>
        <UButton size="sm" color="warning" :loading="updatingAll" @click="updateAll">
          {{ updatingAll ? 'Updating...' : 'Update All' }}
        </UButton>
      </div>
    </UCard>

    <!-- Health Check Summary -->
    <UCard
      v-if="healthSummary"
      variant="soft"
      class="border"
      :class="healthSummary.healthy === healthSummary.total ? 'border-emerald-500/30' : 'border-red-500/30'"
      :style="healthSummary.healthy === healthSummary.total ? 'background: rgba(16, 185, 129, 0.08)' : 'background: rgba(239, 68, 68, 0.08)'"
    >
      <div class="flex items-center justify-between">
        <div class="flex items-center gap-2">
          <UIcon
            :name="healthSummary.healthy === healthSummary.total ? 'i-heroicons-check-circle' : 'i-heroicons-exclamation-circle'"
            :class="healthSummary.healthy === healthSummary.total ? 'text-emerald-500' : 'text-red-500'"
            class="h-5 w-5"
          />
          <span style="color: var(--text-primary)">
            {{ healthSummary.healthy }}/{{ healthSummary.total }} CLIs healthy
          </span>
        </div>
        <UButton size="sm" variant="ghost" :loading="healthChecking" @click="runHealthCheck">
          {{ healthChecking ? 'Checking...' : 'Run Health Check' }}
        </UButton>
      </div>
    </UCard>

    <!-- Install Directory Info -->
    <div class="flex items-center gap-2 text-xs" style="color: var(--text-muted)">
      <UIcon name="i-heroicons-folder" class="h-4 w-4" />
      <span>Install directory: <code class="font-mono">~/.mroute/bin/</code></span>
    </div>

    <!-- Loading State -->
    <div v-if="loading" class="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
      <div v-for="i in 3" :key="i" class="h-56 rounded-2xl animate-pulse" style="background: var(--bg-surface)" />
    </div>

    <!-- CLI Status Grid -->
    <div v-else class="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
      <div
        v-for="cli in cliStatuses"
        :key="cli.name"
        class="rounded-2xl p-5 transition-all group"
        :style="getCardStyle(cli)"
      >
        <!-- CLI Header -->
        <div class="flex items-start justify-between mb-4">
          <div class="flex items-center gap-3">
            <div
              class="flex h-10 w-10 items-center justify-center rounded-xl flex-shrink-0"
              :style="`background: ${getIconBg(cli.name)}`"
            >
              <UIcon :name="getCLIIcon(cli.name)" class="h-5 w-5" :style="`color: ${getIconColor(cli.name)}`" />
            </div>
            <div>
              <p class="font-semibold text-sm" style="color: var(--text-primary)">{{ getDisplayName(cli.name) }}</p>
              <UBadge :color="getStatusColor(cli) as 'error' | 'neutral' | 'primary' | 'secondary' | 'success' | 'info' | 'warning'" variant="soft" size="xs" class="text-[10px] mt-0.5">
                {{ getStatusText(cli) }}
              </UBadge>
            </div>
          </div>
          <div class="flex gap-1">
            <UTooltip v-if="cli.installed" text="Health Check">
              <UButton
                size="xs"
                variant="ghost"
                color="neutral"
                icon="i-heroicons-heart"
                @click="checkHealth(cli.name)"
              />
            </UTooltip>
            <UTooltip text="Settings">
              <UButton
                size="xs"
                variant="ghost"
                color="neutral"
                icon="i-heroicons-cog-6-tooth"
                @click="configure(cli.name)"
              />
            </UTooltip>
          </div>
        </div>

        <!-- Version Info -->
        <div class="text-sm mb-4 space-y-1" style="color: var(--text-muted)">
          <div v-if="cli.installed" class="flex items-center gap-2">
            <UIcon name="i-heroicons-check-circle" class="h-3.5 w-3.5 text-emerald-500" />
            <span>v{{ cli.version || 'unknown' }}</span>
            <span v-if="cli.updateAvailable" class="text-amber-400 flex items-center gap-1 ml-2">
              <UIcon name="i-heroicons-arrow-up" class="h-3 w-3" />
              v{{ cli.latestVersion }} available
            </span>
          </div>
          <div v-else class="flex items-center gap-2">
            <UIcon name="i-heroicons-x-circle" class="h-3.5 w-3.5 text-gray-500" />
            <span>Not installed</span>
          </div>
          <div v-if="cli.path" class="text-xs truncate font-mono opacity-70 mt-1">
            <UIcon name="i-heroicons-folder" class="h-3 w-3 inline mr-1" />
            {{ cli.path }}
          </div>
          <div v-if="cli.installDate" class="text-xs opacity-60 mt-1">
            <UIcon name="i-heroicons-calendar" class="h-3 w-3 inline mr-1" />
            Installed {{ formatDate(cli.installDate) }}
          </div>
        </div>

        <!-- Health Issues -->
        <div v-if="healthResults[cli.name]?.issues?.length" class="mb-4 space-y-1">
          <div
            v-for="issue in healthResults[cli.name].issues.slice(0, 2)"
            :key="issue"
            class="text-xs flex items-center gap-1"
            :class="issue.includes('update') ? 'text-amber-400' : 'text-red-400'"
          >
            <UIcon name="i-heroicons-exclamation-triangle" class="h-3 w-3" />
            {{ issue }}
          </div>
        </div>

        <!-- Capabilities -->
        <div class="flex items-center gap-2 mb-4">
          <UTooltip v-for="cap in getCapabilities(cli.name)" :key="cap" :text="cap">
            <UIcon :name="getCapabilityIcon(cap)" class="h-3.5 w-3.5" :style="`color: ${getCapabilityColor(cap)}`" />
          </UTooltip>
        </div>

        <!-- Actions -->
        <div class="flex items-center gap-2">
          <UButton
            v-if="!cli.installed"
            size="xs"
            color="primary"
            variant="soft"
            icon="i-heroicons-arrow-down-circle"
            :loading="installing[cli.name]"
            @click="install(cli.name)"
          >
            {{ installing[cli.name] ? 'Installing...' : 'Install' }}
          </UButton>
          <template v-else>
            <UButton
              v-if="cli.updateAvailable"
              size="xs"
              color="warning"
              variant="soft"
              icon="i-heroicons-arrow-up-circle"
              :loading="updating[cli.name]"
              @click="update(cli.name)"
            >
              {{ updating[cli.name] ? 'Updating...' : 'Update' }}
            </UButton>
            <UButton
              size="xs"
              variant="ghost"
              color="neutral"
              icon="i-heroicons-arrow-path"
              :loading="reinstalling[cli.name]"
              @click="reinstall(cli.name)"
            >
              Reinstall
            </UButton>
            <UButton
              size="xs"
              variant="ghost"
              color="error"
              icon="i-heroicons-trash"
              :loading="uninstalling[cli.name]"
              @click="uninstall(cli.name)"
            />
          </template>
        </div>
      </div>
    </div>

    <!-- Install/Update Progress Dialog -->
    <UModal v-model="showProgressDialog" :prevent-close="isInstalling">
      <UCard class="w-full max-w-lg">
        <template #header>
          <div class="flex items-center justify-between">
            <h3 class="font-semibold">{{ progressTitle }}</h3>
          </div>
        </template>

        <div class="space-y-4">
          <!-- Progress Bar -->
          <div class="space-y-2">
            <UProgress :value="installProgress" :max="100" />
            <div class="flex justify-between text-xs" style="color: var(--text-muted)">
              <span>{{ installPhase }}</span>
              <span>{{ installProgress }}%</span>
            </div>
          </div>

          <!-- Download Stats -->
          <div v-if="downloadStats.bytesDownloaded" class="text-xs text-center" style="color: var(--text-muted)">
            {{ formatBytes(downloadStats.bytesDownloaded) }} / {{ formatBytes(downloadStats.totalBytes) }}
          </div>

          <!-- Live Log Output -->
          <div
            ref="logContainer"
            class="h-40 overflow-y-auto bg-gray-900 rounded p-3 font-mono text-xs space-y-1"
          >
            <div
              v-for="(line, i) in installLogs"
              :key="i"
              class="text-gray-400"
              :class="getLogLineClass(line)"
            >
              {{ line }}
            </div>
          </div>

          <!-- Error Display -->
          <UAlert v-if="installError" color="error" :title="installError" />

          <!-- Success -->
          <UAlert v-if="installSuccess" color="success" title="Installation complete!">
            <template #description>
              Installed {{ getDisplayName(installingCLI || '') }} v{{ installedVersion }}
            </template>
          </UAlert>
        </div>

        <template #footer>
          <div class="flex justify-end gap-2">
            <UButton v-if="!isInstalling" variant="ghost" @click="closeProgressDialog">
              {{ installSuccess || installError ? 'Close' : 'Cancel' }}
            </UButton>
            <UButton
              v-if="installSuccess"
              color="primary"
              @click="closeProgressDialog"
            >
              Done
            </UButton>
            <UButton
              v-if="installError && !isInstalling"
              color="primary"
              variant="soft"
              @click="retryInstall"
            >
              Retry
            </UButton>
          </div>
        </template>
      </UCard>
    </UModal>

    <!-- Install Dialog -->
    <CLIInstallDialog v-model="showInstallDialog" @installed="onInstalled" />

    <!-- Config Dialog -->
    <HybridConfigDialog v-model="showConfigDialog" :cli="selectedCLI" @saved="onConfigSaved" />

    <!-- Uninstall Confirmation -->
    <UModal v-model="showUninstallDialog">
      <UCard>
        <template #header>
          <div class="flex items-center gap-3">
            <UIcon name="i-heroicons-exclamation-triangle" class="h-6 w-6 text-red-500" />
            <h3 class="font-semibold" style="color: var(--text-primary)">Uninstall CLI</h3>
          </div>
        </template>
        <p style="color: var(--text-muted)">
          Are you sure you want to uninstall <strong style="color: var(--text-primary)">{{ getDisplayName(cliToUninstall || '') }}</strong>?
          This will remove the CLI binary from <code class="font-mono">~/.mroute/bin/</code>.
        </p>
        <template #footer>
          <div class="flex justify-end gap-2">
            <UButton variant="ghost" @click="showUninstallDialog = false">Cancel</UButton>
            <UButton color="error" :loading="uninstalling[cliToUninstall || '']" @click="confirmUninstall">Uninstall</UButton>
          </div>
        </template>
      </UCard>
    </UModal>

    <!-- Health Check Detail Modal -->
    <UModal v-model="showHealthModal">
      <UCard class="w-full max-w-xl">
        <template #header>
          <div class="flex items-center justify-between">
            <h3 class="font-semibold">Health Check: {{ getDisplayName(healthDetailCLI || '') }}</h3>
            <UButton variant="ghost" icon="i-heroicons-x-mark" @click="showHealthModal = false" />
          </div>
        </template>

        <div v-if="healthDetail" class="space-y-4">
          <!-- Health Status -->
          <div class="flex items-center gap-3 p-3 rounded-lg" :class="healthDetail.healthy ? 'bg-emerald-500/10' : 'bg-red-500/10'">
            <UIcon
              :name="healthDetail.healthy ? 'i-heroicons-check-circle' : 'i-heroicons-x-circle'"
              :class="healthDetail.healthy ? 'text-emerald-500' : 'text-red-500'"
              class="h-8 w-8"
            />
            <div>
              <p class="font-medium" :class="healthDetail.healthy ? 'text-emerald-400' : 'text-red-400'">
                {{ healthDetail.healthy ? 'Healthy' : 'Issues Detected' }}
              </p>
              <p class="text-xs" style="color: var(--text-muted)">Checked {{ formatDate(healthDetail.timestamp) }}</p>
            </div>
          </div>

          <!-- Tests -->
          <div class="space-y-2">
            <div class="flex items-center gap-2">
              <UIcon :name="healthDetail.binaryWorks ? 'i-heroicons-check' : 'i-heroicons-x-mark'" :class="healthDetail.binaryWorks ? 'text-emerald-500' : 'text-red-500'" />
              <span class="text-sm">Binary works (version check)</span>
            </div>
            <div v-if="healthDetail.connectivityTest !== undefined" class="flex items-center gap-2">
              <UIcon :name="healthDetail.connectivityTest ? 'i-heroicons-check' : 'i-heroicons-x-mark'" :class="healthDetail.connectivityTest ? 'text-emerald-500' : 'text-amber-500'" />
              <span class="text-sm">Connectivity test</span>
            </div>
            <div v-if="healthDetail.apiKeyValid !== undefined" class="flex items-center gap-2">
              <UIcon :name="healthDetail.apiKeyValid ? 'i-heroicons-check' : 'i-heroicons-x-mark'" :class="healthDetail.apiKeyValid ? 'text-emerald-500' : 'text-amber-500'" />
              <span class="text-sm">API key validation</span>
            </div>
          </div>

          <!-- Issues -->
          <div v-if="healthDetail.issues?.length" class="space-y-2">
            <h4 class="font-medium text-sm">Issues</h4>
            <ul class="space-y-1">
              <li v-for="issue in healthDetail.issues" :key="issue" class="text-sm flex items-start gap-2">
                <UIcon name="i-heroicons-exclamation-triangle" class="h-4 w-4 text-amber-500 flex-shrink-0 mt-0.5" />
                <span>{{ issue }}</span>
              </li>
            </ul>
          </div>

          <!-- Recommendations -->
          <div v-if="healthDetail.recommendations?.length" class="space-y-2">
            <h4 class="font-medium text-sm">Recommendations</h4>
            <ul class="space-y-1">
              <li v-for="rec in healthDetail.recommendations" :key="rec" class="text-sm flex items-start gap-2">
                <UIcon name="i-heroicons-light-bulb" class="h-4 w-4 text-blue-500 flex-shrink-0 mt-0.5" />
                <span>{{ rec }}</span>
              </li>
            </ul>
          </div>
        </div>
      </UCard>
    </UModal>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, watch, nextTick } from 'vue';

interface BinaryStatus {
  name: string;
  installed: boolean;
  version?: string;
  latestVersion?: string;
  path?: string;
  installDate?: string;
  lastChecked?: string;
  updateAvailable: boolean;
  healthy: boolean;
  size?: number;
  issues?: string[];
}

interface HealthCheckResult {
  name: string;
  healthy: boolean;
  version?: string;
  binaryWorks: boolean;
  connectivityTest?: boolean;
  apiKeyValid?: boolean;
  issues: string[];
  recommendations: string[];
  timestamp: string;
}

interface CLIStatusSummary {
  total: number;
  installed: number;
  notInstalled: number;
  updatesAvailable: number;
  healthy: number;
}

interface CLIStatusResponse {
  clis: BinaryStatus[];
  summary: CLIStatusSummary;
}

interface CLIHealthSummary {
  total: number;
  healthy: number;
  hasIssues: number;
  notInstalled: number;
}

interface CLIHealthCheckResponse {
  results: HealthCheckResult[];
  summary: CLIHealthSummary;
}

interface SingleHealthCheckResponse {
  result: HealthCheckResult;
}

interface SuccessResponse {
  success: boolean;
}

const cliStatuses = ref<BinaryStatus[]>([]);
const healthResults = ref<Record<string, HealthCheckResult>>({});
const loading = ref(false);
const updatingAll = ref(false);
const healthChecking = ref(false);
const healthSummary = ref<CLIHealthSummary | null>(null);

// Dialog states
const showInstallDialog = ref(false);
const showConfigDialog = ref(false);
const showUninstallDialog = ref(false);
const showHealthModal = ref(false);
const showProgressDialog = ref(false);

const selectedCLI = ref<string | null>(null);
const cliToUninstall = ref<string | null>(null);
const healthDetailCLI = ref<string | null>(null);
const healthDetail = computed(() => healthDetailCLI.value ? healthResults.value[healthDetailCLI.value] : null);

// Installation states
const installing = ref<Record<string, boolean>>({});
const updating = ref<Record<string, boolean>>({});
const reinstalling = ref<Record<string, boolean>>({});
const uninstalling = ref<Record<string, boolean>>({});

// Progress tracking
const installingCLI = ref<string | null>(null);
const isInstalling = ref(false);
const installProgress = ref(0);
const installPhase = ref('');
const installLogs = ref<string[]>([]);
const installError = ref('');
const installSuccess = ref(false);
const installedVersion = ref('');
const downloadStats = ref({ bytesDownloaded: 0, totalBytes: 0 });
const logContainer = ref<HTMLElement | null>(null);

let eventSource: EventSource | null = null;

// CLI metadata for display
const CLI_METADATA: Record<string, { displayName: string; icon: string; iconColor: string; iconBg: string; capabilities: string[] }> = {
  claude: {
    displayName: 'Claude CLI',
    icon: 'i-heroicons-sparkles',
    iconColor: '#d97706',
    iconBg: 'rgba(217,119,6,0.12)',
    capabilities: ['streaming', 'toolCalling', 'vision', 'multiTurn'],
  },
  codex: {
    displayName: 'Codex CLI',
    icon: 'i-heroicons-bolt',
    iconColor: '#10b981',
    iconBg: 'rgba(16,185,129,0.12)',
    capabilities: ['streaming', 'toolCalling', 'vision', 'coding'],
  },
  ollama: {
    displayName: 'Ollama',
    icon: 'i-heroicons-server',
    iconColor: '#60a5fa',
    iconBg: 'rgba(96,165,250,0.12)',
    capabilities: ['streaming', 'toolCalling', 'local'],
  },
};

const progressTitle = computed(() => {
  if (!installingCLI.value) return 'Installing...';
  const action = updating.value[installingCLI.value] ? 'Updating' : 'Installing';
  return `${action} ${getDisplayName(installingCLI.value)}`;
});

const availableUpdates = computed(() => cliStatuses.value.filter(c => c.updateAvailable));

// Fetch all CLI statuses
async function refreshAll() {
  loading.value = true;
  try {
    const response = await fetch('/api/cli/status', { method: 'GET' });
    if (!response.ok) {
      throw new Error(`Failed to fetch CLI status: ${response.status}`);
    }
    const data = await response.json() as CLIStatusResponse;
    cliStatuses.value = data.clis;
  } catch (error) {
    console.error('Failed to refresh:', error);
    useToast().add({ title: 'Refresh Failed', description: String(error), color: 'error' });
  } finally {
    loading.value = false;
  }
}

// Run health check
async function runHealthCheck() {
  healthChecking.value = true;
  try {
    const response = await fetch('/api/cli/health-check', { method: 'GET' });
    if (!response.ok) {
      throw new Error(`Failed to run health check: ${response.status}`);
    }
    const data = await response.json() as CLIHealthCheckResponse;

    healthResults.value = {};
    for (const result of data.results) {
      healthResults.value[result.name] = result;
    }
    healthSummary.value = data.summary;
  } catch (error) {
    useToast().add({ title: 'Health Check Failed', description: String(error), color: 'error' });
  } finally {
    healthChecking.value = false;
  }
}

async function checkHealth(name: string) {
  try {
    const response = await fetch(`/api/cli/health-check?cli=${encodeURIComponent(name)}`, { method: 'GET' });
    if (!response.ok) {
      throw new Error(`Failed to fetch health details: ${response.status}`);
    }
    const data = await response.json() as SingleHealthCheckResponse;
    healthResults.value[name] = data.result;
    healthDetailCLI.value = name;
    showHealthModal.value = true;
  } catch (error) {
    useToast().add({ title: 'Health Check Failed', description: String(error), color: 'error' });
  }
}

// Install CLI using SSE for progress
async function install(name: string, isReinstall = false) {
  installingCLI.value = name;
  isInstalling.value = true;
  installProgress.value = 0;
  installPhase.value = 'Starting...';
  installLogs.value = [];
  installError.value = '';
  installSuccess.value = false;
  installedVersion.value = '';
  downloadStats.value = { bytesDownloaded: 0, totalBytes: 0 };
  showProgressDialog.value = true;

  if (isReinstall) {
    reinstalling.value[name] = true;
  } else {
    installing.value[name] = true;
  }

  // Close any existing SSE connection
  if (eventSource) {
    eventSource.close();
  }

  // Use SSE for real-time progress
  eventSource = new EventSource('/api/cli/install-binary', {
    method: 'POST',
    body: JSON.stringify({
      cli: name,
      force: isReinstall,
    }),
  } as EventSourceInit);

  eventSource.onmessage = (event) => {
    try {
      const data = JSON.parse(event.data);

      if (data.phase) {
        installProgress.value = data.progress;
        installPhase.value = data.message;

        if (data.bytesDownloaded) {
          downloadStats.value = {
            bytesDownloaded: data.bytesDownloaded,
            totalBytes: data.totalBytes,
          };
        }

        if (data.phase === 'error') {
          installLogs.value.push(`[ERROR] ${data.message}`);
        } else {
          installLogs.value.push(`[${data.phase.toUpperCase()}] ${data.message}`);
        }
      }

      // Auto-scroll logs
      nextTick(() => {
        if (logContainer.value) {
          logContainer.value.scrollTop = logContainer.value.scrollHeight;
        }
      });
    } catch {
      installLogs.value.push(event.data);
    }
  };

  eventSource.addEventListener('progress', (event) => {
    try {
      const data = JSON.parse(event.data);
      installProgress.value = data.progress;
      installPhase.value = data.message;

      if (data.bytesDownloaded) {
        downloadStats.value = {
          bytesDownloaded: data.bytesDownloaded,
          totalBytes: data.totalBytes,
        };
      }

      installLogs.value.push(`[${data.phase?.toUpperCase() || 'INFO'}] ${data.message}`);

      nextTick(() => {
        if (logContainer.value) {
          logContainer.value.scrollTop = logContainer.value.scrollHeight;
        }
      });
    } catch {
      installLogs.value.push(event.data);
    }
  });

  eventSource.addEventListener('complete', (event) => {
    try {
      const data = JSON.parse(event.data);
      installSuccess.value = true;
      installedVersion.value = data.version;
      installLogs.value.push(`[SUCCESS] Installed ${getDisplayName(data.cli)} v${data.version}`);
      isInstalling.value = false;
      installing.value[name] = false;
      reinstalling.value[name] = false;
      refreshAll();
    } catch {
      // Ignore parse errors
    }
    eventSource?.close();
  });

  eventSource.addEventListener('error', (event) => {
    try {
      const data = JSON.parse((event as MessageEvent).data);
      installError.value = data.error || 'Installation failed';
      if (data.logs) {
        installLogs.value.push(...data.logs);
      }
    } catch {
      installError.value = 'Installation failed';
    }
    isInstalling.value = false;
    installing.value[name] = false;
    reinstalling.value[name] = false;
    eventSource?.close();
  });

  eventSource.onerror = () => {
    if (!installSuccess.value && !installError.value) {
      installError.value = 'Connection lost';
    }
    isInstalling.value = false;
    installing.value[name] = false;
    reinstalling.value[name] = false;
    eventSource?.close();
  };
}

function retryInstall() {
  if (installingCLI.value) {
    install(installingCLI.value, reinstalling.value[installingCLI.value] || false);
  }
}

function closeProgressDialog() {
  showProgressDialog.value = false;
  eventSource?.close();
  eventSource = null;
}

function reinstall(name: string) {
  install(name, true);
}

// Update CLI
async function update(name: string) {
  updating.value[name] = true;
  await install(name, true);
  updating.value[name] = false;
}

// Update all
async function updateAll() {
  updatingAll.value = true;
  try {
    const updates = availableUpdates.value.map(c => c.name);
    for (const cli of updates) {
      await update(cli);
    }
    useToast().add({ title: 'Updates Complete', description: `Updated ${updates.length} CLI(s)`, color: 'success' });
    await refreshAll();
  } catch (error) {
    useToast().add({ title: 'Update Failed', description: String(error), color: 'error' });
  } finally {
    updatingAll.value = false;
  }
}

// Configure
async function configure(cli: string) {
  selectedCLI.value = cli;
  showConfigDialog.value = true;
}

// Uninstall
async function uninstall(cli: string) {
  cliToUninstall.value = cli;
  showUninstallDialog.value = true;
}

async function confirmUninstall() {
  if (!cliToUninstall.value) return;
  uninstalling.value[cliToUninstall.value] = true;
  try {
    const response = await fetch('/api/cli/uninstall', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ cli: cliToUninstall.value }),
    });
    if (!response.ok) {
      throw new Error(`Failed to uninstall CLI: ${response.status}`);
    }
    const data = await response.json() as SuccessResponse;

    if (data.success) {
      useToast().add({ title: 'Uninstalled', description: `${getDisplayName(cliToUninstall.value)} removed`, color: 'success' });
      showUninstallDialog.value = false;
      await refreshAll();
    } else {
      throw new Error('Uninstall failed');
    }
  } catch (error) {
    useToast().add({ title: 'Uninstall Failed', description: String(error), color: 'error' });
  } finally {
    uninstalling.value[cliToUninstall.value] = false;
    cliToUninstall.value = null;
  }
}

// Event handlers
function onInstalled() {
  showInstallDialog.value = false;
  refreshAll();
}

function onConfigSaved() {
  showConfigDialog.value = false;
  useToast().add({ title: 'Config Saved', description: 'CLI configuration updated', color: 'success' });
}

// Helpers
function getCardStyle(cli: BinaryStatus) {
  const baseStyle = 'background: var(--bg-surface); border: 1px solid';
  if (!cli.installed) {
    return `${baseStyle} var(--border-subtle); opacity: 0.8;`;
  }
  if (cli.updateAvailable) {
    return `${baseStyle} rgba(245,158,11,0.35);`;
  }
  if (cli.healthy) {
    return `${baseStyle} rgba(16,185,129,0.35);`;
  }
  return `${baseStyle} rgba(239,68,68,0.35);`;
}

function getStatusColor(cli: BinaryStatus): string {
  if (!cli.installed) return 'neutral';
  if (cli.updateAvailable) return 'warning';
  if (cli.healthy) return 'success';
  return 'error';
}

function getStatusText(cli: BinaryStatus): string {
  if (!cli.installed) return 'Not Installed';
  if (cli.updateAvailable) return 'Update Available';
  if (cli.healthy) return 'Healthy';
  return 'Unhealthy';
}

function getDisplayName(name: string): string {
  return CLI_METADATA[name]?.displayName || name;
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

function getCapabilities(name: string): string[] {
  return CLI_METADATA[name]?.capabilities || ['streaming'];
}

function getCapabilityIcon(cap: string): string {
  const icons: Record<string, string> = {
    streaming: 'i-heroicons-signal',
    toolCalling: 'i-heroicons-wrench',
    vision: 'i-heroicons-eye',
    audio: 'i-heroicons-speaker-wave',
    coding: 'i-heroicons-code-bracket',
    multiTurn: 'i-heroicons-chat-bubble-left-right',
    local: 'i-heroicons-computer-desktop',
  };
  return icons[cap] || 'i-heroicons-check';
}

function getCapabilityColor(cap: string): string {
  const colors: Record<string, string> = {
    streaming: '#60a5fa',
    toolCalling: '#34d399',
    vision: '#a78bfa',
    audio: '#f472b6',
    coding: '#10b981',
    multiTurn: '#f59e0b',
    local: '#6b7280',
  };
  return colors[cap] || '#9ca3af';
}

function formatDate(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString();
}

function formatBytes(bytes: number): string {
  if (!bytes) return '0 B';
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(1024));
  return `${(bytes / Math.pow(1024, i)).toFixed(1)} ${sizes[i]}`;
}

function getLogLineClass(line: string): string {
  if (line.includes('[ERROR]')) return 'text-red-400';
  if (line.includes('[SUCCESS]')) return 'text-emerald-400';
  if (line.includes('[DOWNLOADING]')) return 'text-blue-400';
  if (line.includes('[VERIFYING]')) return 'text-amber-400';
  return '';
}

// Lifecycle
onMounted(() => {
  refreshAll();
  runHealthCheck();
});
</script>
