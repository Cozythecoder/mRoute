<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from "vue";
import AppPanel from "@/components/ui/AppPanel.vue";
import { useToast } from "#ui/composables/useToast";

const toast = useToast();

// Types
interface LSPServerStatus {
  id: string;
  name: string;
  languageId: string;
  enabled: boolean;
  running: boolean;
  initialized: boolean;
  capabilities?: {
    hoverProvider?: boolean;
    definitionProvider?: boolean;
    referencesProvider?: boolean;
    completionProvider?: boolean;
    documentSymbolProvider?: boolean;
    codeActionProvider?: boolean;
    documentFormattingProvider?: boolean;
    diagnosticProvider?: boolean;
  };
  documentCount: number;
  pendingRequestCount: number;
}

interface LSPServerConfig {
  id: string;
  name: string;
  languageId: string;
  fileExtensions: string[];
  command: string;
  args?: string[];
  env?: Record<string, string>;
  cwd?: string;
  enabled: boolean;
  autoStart: boolean;
  initializationOptions?: Record<string, unknown>;
  settings?: Record<string, unknown>;
}

interface PredefinedLanguage {
  id: string;
  name: string;
  languageId: string;
  command: string;
  fileExtensions: string[];
}

// State
const servers = ref<LSPServerStatus[]>([]);
const predefinedLanguages = ref<PredefinedLanguage[]>([]);
const loading = ref(false);
const showAddModal = ref(false);
const showPredefinedModal = ref(false);
const selectedLanguage = ref<string>("");
const customServerId = ref<string>("");
const startingServer = ref<string | null>(null);
const stoppingServer = ref<string | null>(null);

const form = ref<{
  id: string;
  name: string;
  languageId: string;
  fileExtensions: string;
  command: string;
  args: string;
  enabled: boolean;
  autoStart: boolean;
}>({
  id: "",
  name: "",
  languageId: "",
  fileExtensions: "",
  command: "",
  args: "",
  enabled: true,
  autoStart: true,
});

// Computed
const runningServers = computed(() => servers.value.filter((s) => s.running));
const initializedServers = computed(() => servers.value.filter((s) => s.initialized));
const enabledServers = computed(() => servers.value.filter((s) => s.enabled));

const hasHover = computed(() => servers.value.some((s) => s.capabilities?.hoverProvider));
const hasDefinition = computed(() => servers.value.some((s) => s.capabilities?.definitionProvider));
const hasReferences = computed(() => servers.value.some((s) => s.capabilities?.referencesProvider));
const hasCompletion = computed(() => servers.value.some((s) => s.capabilities?.completionProvider));
const hasFormatting = computed(() => servers.value.some((s) => s.capabilities?.documentFormattingProvider));
const hasDiagnostics = computed(() => servers.value.some((s) => s.capabilities?.diagnosticProvider));

// API Base URL
const API_BASE = "/api/lsp";

// Polling interval
let pollInterval: NodeJS.Timeout | null = null;

// Methods
async function fetchServers() {
  loading.value = true;
  try {
    const response = await fetch(`${API_BASE}/servers`);
    if (!response.ok) throw new Error("Failed to fetch LSP servers");
    const data = await response.json();
    servers.value = data.servers || [];
  } catch (error) {
    toast.add({
      title: "Error",
      description: error instanceof Error ? error.message : "Failed to fetch servers",
      color: "error",
    });
  } finally {
    loading.value = false;
  }
}

async function fetchPredefinedLanguages() {
  try {
    const response = await fetch(`${API_BASE}/languages`);
    if (!response.ok) throw new Error("Failed to fetch predefined languages");
    const data = await response.json();
    predefinedLanguages.value = data.languages || [];
  } catch (error) {
    console.error("Failed to fetch predefined languages:", error);
  }
}

async function addServer() {
  loading.value = true;
  try {
    const config: LSPServerConfig = {
      id: form.value.id,
      name: form.value.name,
      languageId: form.value.languageId,
      fileExtensions: form.value.fileExtensions.split(",").map((e) => e.trim()).filter(Boolean),
      command: form.value.command,
      args: form.value.args.split(" ").filter(Boolean),
      enabled: form.value.enabled,
      autoStart: form.value.autoStart,
    };

    const response = await fetch(`${API_BASE}/servers`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(config),
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || "Failed to add server");
    }

    toast.add({
      title: "Success",
      description: `LSP server "${form.value.name}" added successfully`,
      color: "success",
    });

    showAddModal.value = false;
    resetForm();
    await fetchServers();
  } catch (error) {
    toast.add({
      title: "Error",
      description: error instanceof Error ? error.message : "Failed to add server",
      color: "error",
    });
  } finally {
    loading.value = false;
  }
}

async function addPredefinedServer() {
  if (!selectedLanguage.value) return;

  loading.value = true;
  try {
    const response = await fetch(`${API_BASE}/languages/${selectedLanguage.value}/add`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ customId: customServerId.value || undefined }),
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || "Failed to add predefined server");
    }

    const data = await response.json();

    toast.add({
      title: "Success",
      description: `LSP server "${data.server.name}" added successfully`,
      color: "success",
    });

    showPredefinedModal.value = false;
    selectedLanguage.value = "";
    customServerId.value = "";
    await fetchServers();
  } catch (error) {
    toast.add({
      title: "Error",
      description: error instanceof Error ? error.message : "Failed to add predefined server",
      color: "error",
    });
  } finally {
    loading.value = false;
  }
}

async function removeServer(serverId: string) {
  if (!confirm(`Are you sure you want to remove LSP server "${serverId}"?`)) return;

  loading.value = true;
  try {
    const response = await fetch(`${API_BASE}/servers/${serverId}`, {
      method: "DELETE",
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || "Failed to remove server");
    }

    toast.add({
      title: "Success",
      description: "LSP server removed successfully",
      color: "success",
    });

    await fetchServers();
  } catch (error) {
    toast.add({
      title: "Error",
      description: error instanceof Error ? error.message : "Failed to remove server",
      color: "error",
    });
  } finally {
    loading.value = false;
  }
}

async function startServer(serverId: string, rootUri?: string) {
  startingServer.value = serverId;
  try {
    const response = await fetch(`${API_BASE}/servers/${serverId}/start`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ rootUri }),
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || "Failed to start server");
    }

    toast.add({
      title: "Success",
      description: `LSP server "${serverId}" started successfully`,
      color: "success",
    });

    await fetchServers();
  } catch (error) {
    toast.add({
      title: "Error",
      description: error instanceof Error ? error.message : "Failed to start server",
      color: "error",
    });
  } finally {
    startingServer.value = null;
  }
}

async function stopServer(serverId: string) {
  stoppingServer.value = serverId;
  try {
    const response = await fetch(`${API_BASE}/servers/${serverId}/stop`, {
      method: "POST",
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || "Failed to stop server");
    }

    toast.add({
      title: "Success",
      description: `LSP server "${serverId}" stopped successfully`,
      color: "success",
    });

    await fetchServers();
  } catch (error) {
    toast.add({
      title: "Error",
      description: error instanceof Error ? error.message : "Failed to stop server",
      color: "error",
    });
  } finally {
    stoppingServer.value = null;
  }
}

function resetForm() {
  form.value = {
    id: "",
    name: "",
    languageId: "",
    fileExtensions: "",
    command: "",
    args: "",
    enabled: true,
    autoStart: true,
  };
}

function getLanguageIcon(languageId: string): string {
  const icons: Record<string, string> = {
    typescript: "i-vscode-icons-file-type-typescript",
    javascript: "i-vscode-icons-file-type-js",
    python: "i-vscode-icons-file-type-python",
    rust: "i-vscode-icons-file-type-rust",
    go: "i-vscode-icons-file-type-go",
    json: "i-vscode-icons-file-type-json",
    css: "i-vscode-icons-file-type-css",
    html: "i-vscode-icons-file-type-html",
    lua: "i-vscode-icons-file-type-lua",
    vim: "i-vscode-icons-file-type-vim",
    yaml: "i-vscode-icons-file-type-yaml",
    dockerfile: "i-vscode-icons-file-type-docker",
    bash: "i-vscode-icons-file-type-shell",
    graphql: "i-vscode-icons-file-type-graphql",
    svelte: "i-vscode-icons-file-type-svelte",
    vue: "i-vscode-icons-file-type-vue",
    elm: "i-vscode-icons-file-type-elm",
    haskell: "i-vscode-icons-file-type-haskell",
    clojure: "i-vscode-icons-file-type-clojure",
  };
  return icons[languageId] || "i-lucide-file-code";
}

function getCapabilityIcon(capability: string): { icon: string; color: string } {
  const icons: Record<string, { icon: string; color: string }> = {
    hoverProvider: { icon: "i-lucide-mouse-pointer-2", color: "text-blue-500" },
    definitionProvider: { icon: "i-lucide-navigation", color: "text-green-500" },
    referencesProvider: { icon: "i-lucide-link", color: "text-purple-500" },
    completionProvider: { icon: "i-lucide-sparkles", color: "text-yellow-500" },
    documentSymbolProvider: { icon: "i-lucide-list-tree", color: "text-pink-500" },
    codeActionProvider: { icon: "i-lucide-zap", color: "text-orange-500" },
    documentFormattingProvider: { icon: "i-lucide-align-left", color: "text-cyan-500" },
    diagnosticProvider: { icon: "i-lucide-alert-circle", color: "text-red-500" },
  };
  return icons[capability] || { icon: "i-lucide-check", color: "text-gray-500" };
}

// Lifecycle
onMounted(() => {
  fetchServers();
  fetchPredefinedLanguages();
  // Poll every 5 seconds
  pollInterval = setInterval(fetchServers, 5000);
});

onUnmounted(() => {
  if (pollInterval) clearInterval(pollInterval);
});
</script>

<template>
  <AppPanel title="LSP Servers" icon="i-lucide-code-2">
    <div class="space-y-4">
      <!-- Header -->
      <div class="flex items-center justify-between">
        <div class="flex items-center gap-4">
          <UBadge color="neutral" size="sm">
            {{ servers.length }} configured
          </UBadge>
          <UBadge v-if="runningServers.length > 0" color="success" size="sm">
            {{ runningServers.length }} running
          </UBadge>
          <UBadge v-if="initializedServers.length > 0" color="info" size="sm">
            {{ initializedServers.length }} initialized
          </UBadge>
        </div>
        <div class="flex gap-2">
          <UButton
            size="sm"
            color="neutral"
            variant="soft"
            icon="i-lucide-list"
            @click="showPredefinedModal = true"
          >
            Add Predefined
          </UButton>
          <UButton
            size="sm"
            color="primary"
            icon="i-lucide-plus"
            @click="showAddModal = true"
          >
            Add Server
          </UButton>
        </div>
      </div>

      <!-- Capabilities Summary -->
      <div class="grid grid-cols-4 gap-2 p-3 bg-gray-50 dark:bg-gray-800 rounded-lg">
        <div class="flex items-center gap-2 text-xs">
          <UIcon name="i-lucide-mouse-pointer-2" class="w-4 h-4 text-blue-500" />
          <span>Hover</span>
          <UIcon v-if="hasHover" name="i-lucide-check" class="w-3 h-3 text-green-500" />
          <UIcon v-else name="i-lucide-x" class="w-3 h-3 text-gray-400" />
        </div>
        <div class="flex items-center gap-2 text-xs">
          <UIcon name="i-lucide-navigation" class="w-4 h-4 text-green-500" />
          <span>Definition</span>
          <UIcon v-if="hasDefinition" name="i-lucide-check" class="w-3 h-3 text-green-500" />
          <UIcon v-else name="i-lucide-x" class="w-3 h-3 text-gray-400" />
        </div>
        <div class="flex items-center gap-2 text-xs">
          <UIcon name="i-lucide-link" class="w-4 h-4 text-purple-500" />
          <span>References</span>
          <UIcon v-if="hasReferences" name="i-lucide-check" class="w-3 h-3 text-green-500" />
          <UIcon v-else name="i-lucide-x" class="w-3 h-3 text-gray-400" />
        </div>
        <div class="flex items-center gap-2 text-xs">
          <UIcon name="i-lucide-sparkles" class="w-4 h-4 text-yellow-500" />
          <span>Completion</span>
          <UIcon v-if="hasCompletion" name="i-lucide-check" class="w-3 h-3 text-green-500" />
          <UIcon v-else name="i-lucide-x" class="w-3 h-3 text-gray-400" />
        </div>
      </div>

      <!-- Servers List -->
      <div v-if="loading && servers.length === 0" class="flex justify-center py-8">
        <ULoadingBar />
      </div>

      <div v-else-if="servers.length === 0" class="text-center py-8 text-gray-500">
        <UIcon name="i-lucide-code-2" class="w-12 h-12 mx-auto mb-2 opacity-50" />
        <p>No LSP servers configured</p>
        <p class="text-sm mt-1">Add a server to get language features</p>
      </div>

      <div v-else class="space-y-2">
        <div
          v-for="server in servers"
          :key="server.id"
          class="border rounded-lg p-3 transition-colors"
          :class="{
            'bg-green-50 dark:bg-green-900/10 border-green-200 dark:border-green-800': server.initialized,
            'bg-yellow-50 dark:bg-yellow-900/10 border-yellow-200 dark:border-yellow-800': server.running && !server.initialized,
            'bg-gray-50 dark:bg-gray-800 border-gray-200 dark:border-gray-700': !server.running,
          }"
        >
          <div class="flex items-start justify-between">
            <div class="flex items-center gap-3">
              <UIcon :name="getLanguageIcon(server.languageId)" class="w-5 h-5" />
              <div>
                <div class="font-medium flex items-center gap-2">
                  {{ server.name }}
                  <UBadge
                    v-if="server.initialized"
                    color="info"
                    size="xs"
                  >
                    initialized
                  </UBadge>
                  <UBadge
                    v-else-if="server.running"
                    color="warning"
                    size="xs"
                  >
                    starting
                  </UBadge>
                  <UBadge
                    v-else
                    color="neutral"
                    size="xs"
                  >
                    stopped
                  </UBadge>
                </div>
                <div class="text-xs text-gray-500">
                  {{ server.languageId }} · {{ server.documentCount }} documents · {{ server.pendingRequestCount }} pending
                </div>
              </div>
            </div>
            <div class="flex items-center gap-1">
              <UButton
                v-if="!server.running"
                size="xs"
                color="success"
                variant="soft"
                icon="i-lucide-play"
                :loading="startingServer === server.id"
                @click="startServer(server.id)"
              >
                Start
              </UButton>
              <UButton
                v-else
                size="xs"
                color="error"
                variant="soft"
                icon="i-lucide-square"
                :loading="stoppingServer === server.id"
                @click="stopServer(server.id)"
              >
                Stop
              </UButton>
              <UButton
                size="xs"
                color="neutral"
                variant="ghost"
                icon="i-lucide-trash-2"
                @click="removeServer(server.id)"
              />
            </div>
          </div>

          <!-- Capabilities -->
          <div v-if="server.capabilities && server.initialized" class="mt-3 flex flex-wrap gap-2">
            <div
              v-for="[cap, enabled] in Object.entries(server.capabilities).filter(([, v]) => v)"
              :key="cap"
              class="flex items-center gap-1 text-xs px-2 py-1 rounded bg-white dark:bg-gray-700"
            >
              <UIcon :name="getCapabilityIcon(cap).icon" :class="getCapabilityIcon(cap).color" class="w-3 h-3" />
              <span class="capitalize">{{ cap.replace("Provider", "").replace(/([A-Z])/g, " $1").trim() }}</span>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Add Server Modal -->
    <UModal v-model="showAddModal">
      <UCard>
        <template #header>
          <div class="flex items-center gap-2">
            <UIcon name="i-lucide-plus" />
            <h3 class="text-lg font-semibold">Add LSP Server</h3>
          </div>
        </template>

        <div class="space-y-4">
          <UFormGroup label="Server ID" required>
            <UInput v-model="form.id" placeholder="typescript-server" />
          </UFormGroup>

          <UFormGroup label="Name" required>
            <UInput v-model="form.name" placeholder="TypeScript Language Server" />
          </UFormGroup>

          <UFormGroup label="Language ID" required>
            <UInput v-model="form.languageId" placeholder="typescript" />
            <template #hint>
              <span class="text-xs text-gray-500">e.g., typescript, python, rust</span>
            </template>
          </UFormGroup>

          <UFormGroup label="File Extensions" required>
            <UInput v-model="form.fileExtensions" placeholder=".ts, .tsx, .js, .jsx" />
            <template #hint>
              <span class="text-xs text-gray-500">Comma-separated list</span>
            </template>
          </UFormGroup>

          <UFormGroup label="Command" required>
            <UInput v-model="form.command" placeholder="typescript-language-server" />
          </UFormGroup>

          <UFormGroup label="Arguments">
            <UInput v-model="form.args" placeholder="--stdio" />
            <template #hint>
              <span class="text-xs text-gray-500">Space-separated arguments</span>
            </template>
          </UFormGroup>

          <div class="flex gap-4">
            <UCheckbox v-model="form.enabled" label="Enabled" />
            <UCheckbox v-model="form.autoStart" label="Auto-start" />
          </div>
        </div>

        <template #footer>
          <div class="flex justify-end gap-2">
            <UButton color="neutral" variant="soft" @click="showAddModal = false">
              Cancel
            </UButton>
            <UButton color="primary" :loading="loading" @click="addServer">
              Add Server
            </UButton>
          </div>
        </template>
      </UCard>
    </UModal>

    <!-- Add Predefined Modal -->
    <UModal v-model="showPredefinedModal">
      <UCard>
        <template #header>
          <div class="flex items-center gap-2">
            <UIcon name="i-lucide-list" />
            <h3 class="text-lg font-semibold">Add Predefined LSP Server</h3>
          </div>
        </template>

        <div class="space-y-4">
          <UFormGroup label="Language" required>
            <USelectMenu
              v-model="selectedLanguage"
              :options="predefinedLanguages.map(l => ({ label: l.name, value: l.id }))"
              placeholder="Select a language..."
            />
          </UFormGroup>

          <UFormGroup label="Custom Server ID (optional)">
            <UInput v-model="customServerId" :placeholder="selectedLanguage || 'custom-id'" />
            <template #hint>
              <span class="text-xs text-gray-500">Leave empty to use default ID</span>
            </template>
          </UFormGroup>

          <div v-if="selectedLanguage" class="p-3 bg-gray-50 dark:bg-gray-800 rounded-lg text-sm">
            <div v-for="lang in predefinedLanguages.filter(l => l.id === selectedLanguage)" :key="lang.id">
              <p><strong>Command:</strong> {{ lang.command }}</p>
              <p><strong>Extensions:</strong> {{ lang.fileExtensions.join(", ") }}</p>
            </div>
          </div>
        </div>

        <template #footer>
          <div class="flex justify-end gap-2">
            <UButton color="neutral" variant="soft" @click="showPredefinedModal = false">
              Cancel
            </UButton>
            <UButton
              color="primary"
              :loading="loading"
              :disabled="!selectedLanguage"
              @click="addPredefinedServer"
            >
              Add Server
            </UButton>
          </div>
        </template>
      </UCard>
    </UModal>
  </AppPanel>
</template>
