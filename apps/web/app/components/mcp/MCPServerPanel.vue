<script setup lang="ts">
/**
 * MCPServerPanel - MCP server management using Reka UI
 */
import { ref, computed, onMounted } from 'vue'
import RekaCard from '../reka/layout/RekaCard.vue'
import RekaBadge from '../reka/feedback/RekaBadge.vue'
import RekaButton from '../reka/RekaButton.vue'
import RekaDialog from '../reka/overlay/RekaDialog.vue'
import RekaInput from '../reka/RekaInput.vue'
import RekaSelect from '../reka/RekaSelect.vue'
import RekaTabs from '../reka/navigation/RekaTabs.vue'
import RekaAlert from '../reka/feedback/RekaAlert.vue'

type TransportType = 'stdio' | 'http' | 'websocket'

interface MCPServer {
  id: string
  name: string
  description?: string
  transport: {
    type: TransportType
    command?: string
    url?: string
  }
  enabled: boolean
  autoConnect?: boolean
  status?: {
    connected: boolean
    healthy: boolean
    lastError?: string
    version?: string
  }
}

interface MCPServerForm {
  id: string
  name: string
  description: string
  transportType: TransportType
  command: string
  args: string
  url: string
  enabled: boolean
  autoConnect: boolean
}

const API_BASE = '/api/mcp'

// State
const servers = ref<MCPServer[]>([])
const loading = ref(false)
const showAddDialog = ref(false)
const editingServer = ref<MCPServer | null>(null)
const testingServer = ref<string | null>(null)
const error = ref<string | null>(null)

const form = ref<MCPServerForm>({
  id: '',
  name: '',
  description: '',
  transportType: 'stdio',
  command: '',
  args: '',
  url: '',
  enabled: true,
  autoConnect: true,
})

// Computed
const connectedServers = computed(() =>
  servers.value.filter((s) => s.status?.connected)
)

const enabledServers = computed(() =>
  servers.value.filter((s) => s.enabled)
)

const activeTab = ref('servers')

const tabItems = [
  { id: 'servers', label: 'Servers', icon: 'i-lucide-server' },
  { id: 'stats', label: 'Statistics', icon: 'i-lucide-bar-chart-3' },
]

// Methods
async function fetchServers() {
  loading.value = true
  error.value = null
  try {
    const response = await fetch(`${API_BASE}/servers`)
    if (!response.ok) throw new Error('Failed to fetch servers')
    const data = await response.json()
    servers.value = data.servers || []
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Failed to fetch MCP servers'
  } finally {
    loading.value = false
  }
}

async function addServer() {
  try {
    const serverConfig = {
      id: form.value.id,
      name: form.value.name,
      description: form.value.description || undefined,
      transport: {
        type: form.value.transportType,
        ...(form.value.transportType === 'stdio'
          ? {
              command: form.value.command,
              args: form.value.args.split(' ').filter(Boolean),
            }
          : { url: form.value.url }),
      },
      enabled: form.value.enabled,
      autoConnect: form.value.autoConnect,
    }

    const method = editingServer.value ? 'PUT' : 'POST'
    const url = editingServer.value
      ? `${API_BASE}/servers/${editingServer.value.id}`
      : `${API_BASE}/servers`

    const response = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(serverConfig),
    })

    if (!response.ok) {
      const err = await response.json()
      throw new Error(err.error || `Failed to ${editingServer.value ? 'update' : 'add'} server`)
    }

    resetForm()
    showAddDialog.value = false
    await fetchServers()
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Failed to save server'
  }
}

async function removeServer(server: MCPServer) {
  try {
    const response = await fetch(`${API_BASE}/servers/${server.id}`, {
      method: 'DELETE',
    })

    if (!response.ok) throw new Error('Failed to remove server')
    await fetchServers()
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Failed to remove server'
  }
}

async function connectServer(server: MCPServer) {
  try {
    const response = await fetch(`${API_BASE}/servers/${server.id}/connect`, {
      method: 'POST',
    })

    if (!response.ok) throw new Error('Failed to connect')
    await fetchServers()
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Failed to connect'
  }
}

async function disconnectServer(server: MCPServer) {
  try {
    const response = await fetch(`${API_BASE}/servers/${server.id}/disconnect`, {
      method: 'POST',
    })

    if (!response.ok) throw new Error('Failed to disconnect')
    await fetchServers()
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Failed to disconnect'
  }
}

async function testServer(server: MCPServer) {
  testingServer.value = server.id
  try {
    const response = await fetch(`${API_BASE}/servers/${server.id}/test`, {
      method: 'POST',
    })

    const data = await response.json()
    if (!data.healthy) {
      error.value = data.error || `${server.name} health check failed`
    }
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Failed to test server'
  } finally {
    testingServer.value = null
  }
}

function resetForm() {
  form.value = {
    id: '',
    name: '',
    description: '',
    transportType: 'stdio',
    command: '',
    args: '',
    url: '',
    enabled: true,
    autoConnect: true,
  }
  editingServer.value = null
}

function openEditDialog(server: MCPServer) {
  editingServer.value = server
  form.value = {
    id: server.id,
    name: server.name,
    description: server.description || '',
    transportType: server.transport.type,
    command: server.transport.command || '',
    args: '',
    url: server.transport.url || '',
    enabled: server.enabled,
    autoConnect: server.autoConnect ?? true,
  }
  showAddDialog.value = true
}

function getStatusVariant(server: MCPServer) {
  if (!server.status?.connected) return 'neutral' as const
  if (server.status.healthy) return 'success' as const
  return 'warning' as const
}

function getStatusText(server: MCPServer): string {
  if (!server.status?.connected) return 'Disconnected'
  if (server.status.healthy) return 'Connected'
  return 'Unhealthy'
}

function getTransportIcon(type: TransportType) {
  switch (type) {
    case 'stdio': return 'i-lucide-terminal'
    case 'websocket': return 'i-lucide-zap'
    default: return 'i-lucide-globe'
  }
}

const transportOptions = [
  { value: 'stdio', label: 'stdio (Local Process)' },
  { value: 'http', label: 'HTTP/SSE (Remote)' },
  { value: 'websocket', label: 'WebSocket (Real-time)' },
]

// Lifecycle
onMounted(() => {
  fetchServers()
})
</script>

<template>
  <RekaCard variant="elevated" padding="lg">
    <template #header>
      <div class="flex items-center justify-between">
        <div class="flex items-center gap-3">
          <div class="i-lucide-plug h-5 w-5 text-accent-primary" />
          <div>
            <h2 class="text-lg font-semibold text-text-primary">MCP Servers</h2>
            <p class="text-xs text-text-tertiary">
              Manage Model Context Protocol servers for extended capabilities
            </p>
          </div>
        </div>
        <RekaButton variant="primary" @click="showAddDialog = true">
          <div class="i-lucide-plus h-4 w-4" />
          Add Server
        </RekaButton>
      </div>
    </template>

    <!-- Error Alert -->
    <RekaAlert
      v-if="error"
      variant="error"
      :title="error"
      dismissible
      class="mb-4"
      @dismiss="error = null"
    />

    <RekaTabs
      v-model="activeTab"
      :items="tabItems"
      variant="underline"
    >
      <template #servers>
        <div class="pt-4 space-y-4">
          <!-- Stats -->
          <div class="grid grid-cols-3 gap-4">
            <RekaCard variant="outlined" padding="sm">
              <div class="text-2xl font-bold text-text-primary">{{ servers.length }}</div>
              <div class="text-xs text-text-tertiary uppercase tracking-wider">Total Servers</div>
            </RekaCard>
            <RekaCard variant="outlined" padding="sm">
              <div class="text-2xl font-bold text-status-success">{{ connectedServers.length }}</div>
              <div class="text-xs text-text-tertiary uppercase tracking-wider">Connected</div>
            </RekaCard>
            <RekaCard variant="outlined" padding="sm">
              <div class="text-2xl font-bold text-text-primary">{{ enabledServers.length }}</div>
              <div class="text-xs text-text-tertiary uppercase tracking-wider">Enabled</div>
            </RekaCard>
          </div>

          <!-- Loading State -->
          <div v-if="loading" class="flex justify-center py-8">
            <div class="i-lucide-loader-2 h-8 w-8 animate-spin text-accent-primary" />
          </div>

          <!-- Empty State -->
          <div v-else-if="servers.length === 0" class="text-center py-8">
            <div class="i-lucide-server h-12 w-12 mx-auto mb-3 text-text-tertiary" />
            <p class="text-text-secondary font-medium">No MCP servers configured</p>
            <p class="text-xs text-text-tertiary mt-1">
              Add a server to start using MCP tools and resources
            </p>
          </div>

          <!-- Server List -->
          <div v-else class="space-y-3">
            <RekaCard
              v-for="server in servers"
              :key="server.id"
              variant="outlined"
              padding="md"
              :class="{ 'opacity-50': !server.enabled }"
            >
              <div class="flex items-start justify-between gap-4">
                <div class="flex items-start gap-3 flex-1 min-w-0">
                  <div
                    :class="getTransportIcon(server.transport.type)"
                    class="h-10 w-10 rounded-lg flex items-center justify-center"
                    :class="{
                      'bg-accent-primary/10 text-accent-primary': getStatusVariant(server) === 'success',
                      'bg-surface-tertiary text-text-tertiary': getStatusVariant(server) === 'neutral',
                      'bg-status-warning/10 text-status-warning': getStatusVariant(server) === 'warning',
                    }"
                  />
                  <div class="flex-1 min-w-0">
                    <div class="flex items-center gap-2 flex-wrap">
                      <h3 class="font-semibold text-text-primary">{{ server.name }}</h3>
                      <RekaBadge
                        :variant="server.enabled ? 'info' : 'neutral'"
                        size="xs"
                        :label="server.enabled ? 'Enabled' : 'Disabled'"
                      />
                    </div>
                    <p class="text-sm text-text-secondary">
                      {{ server.description || 'No description' }}
                    </p>
                    <div class="flex items-center gap-4 mt-1 text-xs text-text-tertiary">
                      <span>ID: {{ server.id }}</span>
                      <span>Type: {{ server.transport.type }}</span>
                      <span v-if="server.transport.command">
                        Command: {{ server.transport.command }}
                      </span>
                      <span v-if="server.transport.url">
                        URL: {{ server.transport.url }}
                      </span>
                    </div>
                    <div v-if="server.status" class="flex items-center gap-2 mt-2">
                      <RekaBadge
                        :variant="getStatusVariant(server)"
                        size="xs"
                        :label="getStatusText(server)"
                      />
                      <span
                        v-if="server.status.lastError"
                        class="text-xs text-status-error"
                      >
                        {{ server.status.lastError }}
                      </span>
                    </div>
                  </div>
                </div>

                <div class="flex items-center gap-1">
                  <RekaButton
                    v-if="!server.status?.connected"
                    variant="ghost"
                    size="sm"
                    @click="connectServer(server)"
                  >
                    <div class="i-lucide-plug h-4 w-4" />
                    Connect
                  </RekaButton>
                  <RekaButton
                    v-else
                    variant="ghost"
                    size="sm"
                    @click="disconnectServer(server)"
                  >
                    <div class="i-lucide-unplug h-4 w-4" />
                    Disconnect
                  </RekaButton>
                  <RekaButton
                    variant="ghost"
                    size="sm"
                    :loading="testingServer === server.id"
                    @click="testServer(server)"
                  >
                    <div class="i-lucide-activity h-4 w-4" />
                  </RekaButton>
                  <RekaButton
                    variant="ghost"
                    size="sm"
                    @click="openEditDialog(server)"
                  >
                    <div class="i-lucide-pencil h-4 w-4" />
                  </RekaButton>
                  <RekaButton
                    variant="ghost"
                    size="sm"
                    class="text-status-error hover:text-status-error"
                    @click="removeServer(server)"
                  >
                    <div class="i-lucide-trash-2 h-4 w-4" />
                  </RekaButton>
                </div>
              </div>
            </RekaCard>
          </div>
        </div>
      </template>

      <template #stats>
        <div class="pt-4">
          <div class="grid grid-cols-2 gap-4">
            <RekaCard variant="outlined" padding="md">
              <div class="text-3xl font-bold text-accent-primary">
                {{ connectedServers.length }}/{{ servers.length }}
              </div>
              <div class="text-sm text-text-secondary mt-1">Connection Rate</div>
            </RekaCard>
            <RekaCard variant="outlined" padding="md">
              <div class="text-3xl font-bold text-status-success">
                {{ servers.filter(s => s.status?.healthy).length }}
              </div>
              <div class="text-sm text-text-secondary mt-1">Healthy Servers</div>
            </RekaCard>
          </div>
        </div>
      </template>
    </RekaTabs>

    <!-- Add/Edit Dialog -->
    <RekaDialog
      v-model="showAddDialog"
      :title="editingServer ? 'Edit Server' : 'Add MCP Server'"
      description="Configure a new Model Context Protocol server"
      size="lg"
      @close="resetForm"
    >
      <template #trigger>
        <span />
      </template>

      <form class="space-y-4 mt-4">
        <div class="grid grid-cols-2 gap-4">
          <RekaInput
            v-model="form.id"
            label="Server ID"
            placeholder="my-mcp-server"
            :disabled="!!editingServer"
            required
          />
          <RekaInput
            v-model="form.name"
            label="Name"
            placeholder="My MCP Server"
            required
          />
        </div>

        <RekaInput
          v-model="form.description"
          label="Description"
          placeholder="Optional description"
        />

        <RekaSelect
          v-model="form.transportType"
          label="Transport Type"
          :options="transportOptions"
          required
        />

        <template v-if="form.transportType === 'stdio'">
          <RekaInput
            v-model="form.command"
            label="Command"
            placeholder="npx @modelcontextprotocol/server-filesystem"
            required
          />
          <RekaInput
            v-model="form.args"
            label="Arguments (space-separated)"
            placeholder="/path/to/directory"
          />
        </template>

        <template v-else>
          <RekaInput
            v-model="form.url"
            label="URL"
            :placeholder="form.transportType === 'http' ? 'http://localhost:3000' : 'ws://localhost:3000'"
            required
          />
        </template>

        <div class="flex items-center gap-6">
          <label class="flex items-center gap-2 text-sm text-text-secondary cursor-pointer">
            <input
              v-model="form.enabled"
              type="checkbox"
              class="rounded border-border bg-surface-secondary text-accent-primary focus:ring-accent-primary"
            />
            Enabled
          </label>
          <label class="flex items-center gap-2 text-sm text-text-secondary cursor-pointer">
            <input
              v-model="form.autoConnect"
              type="checkbox"
              class="rounded border-border bg-surface-secondary text-accent-primary focus:ring-accent-primary"
            />
            Auto-connect
          </label>
        </div>
      </form>

      <template #footer>
        <RekaButton variant="ghost" @click="showAddDialog = false">
          Cancel
        </RekaButton>
        <RekaButton variant="primary" @click="addServer">
          {{ editingServer ? 'Save Changes' : 'Add Server' }}
        </RekaButton>
      </template>
    </RekaDialog>
  </RekaCard>
</template>
