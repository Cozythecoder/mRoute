<script setup lang="ts">
/**
 * MCPToolPanel - MCP tools browser and execution using Reka UI
 */
import { ref, computed, onMounted } from 'vue'
import RekaCard from '../reka/layout/RekaCard.vue'
import RekaBadge from '../reka/feedback/RekaBadge.vue'
import RekaButton from '../reka/RekaButton.vue'
import RekaDialog from '../reka/overlay/RekaDialog.vue'
import RekaInput from '../reka/RekaInput.vue'
import RekaSelect from '../reka/RekaSelect.vue'
import RekaAlert from '../reka/feedback/RekaAlert.vue'

interface MCPTool {
  name: string
  description?: string
  inputSchema: {
    type: 'object'
    properties: Record<string, unknown>
    required?: string[]
  }
  annotations?: {
    title?: string
    readOnlyHint?: boolean
    destructiveHint?: boolean
    openWorldHint?: boolean
  }
}

interface MCPServer {
  id: string
  name: string
  status?: {
    connected: boolean
  }
}

interface ToolResult {
  content: Array<{
    type: 'text' | 'image' | 'resource'
    text?: string
    data?: string
    mimeType?: string
    resource?: { uri: string; name: string }
  }>
  isError?: boolean
  error?: string
}

const API_BASE = '/api/mcp'

// State
const servers = ref<MCPServer[]>([])
const tools = ref<Array<{ serverId: string; tool: MCPTool }>>([])
const loading = ref(false)
const selectedServer = ref<string>('')
const selectedTool = ref<MCPTool | null>(null)
const searchQuery = ref('')
const showExecuteDialog = ref(false)
const executing = ref(false)
const executionResult = ref<ToolResult | null>(null)
const error = ref<string | null>(null)

const toolArgs = ref<Record<string, string | number | boolean | undefined>>({})

function isToolArgValue(value: unknown): value is string | number | boolean {
  return typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean'
}

function getToolArgString(key: string): string {
  const value = toolArgs.value[key]
  return typeof value === 'string' ? value : value === undefined ? '' : String(value)
}

function setToolArgString(key: string, value: string) {
  toolArgs.value[key] = value
}

function getToolArgNumber(key: string): string {
  const value = toolArgs.value[key]
  return typeof value === 'number' ? String(value) : ''
}

function setToolArgNumber(key: string, value: string) {
  const parsed = Number(value)
  toolArgs.value[key] = Number.isNaN(parsed) ? undefined : parsed
}

// Computed
const filteredTools = computed(() => {
  let filtered = tools.value

  if (selectedServer.value) {
    filtered = filtered.filter((t) => t.serverId === selectedServer.value)
  }

  if (searchQuery.value) {
    const query = searchQuery.value.toLowerCase()
    filtered = filtered.filter(
      (t) =>
        t.tool.name.toLowerCase().includes(query) ||
        (t.tool.description?.toLowerCase() || '').includes(query)
    )
  }

  return filtered
})

const connectedServers = computed(() =>
  servers.value.filter((s) => s.status?.connected)
)

const serverOptions = computed(() => [
  { value: '', label: 'All Servers' },
  ...connectedServers.value.map((s) => ({ value: s.id, label: s.name })),
])

// Methods
async function fetchServers() {
  try {
    const response = await fetch(`${API_BASE}/servers`)
    if (!response.ok) throw new Error('Failed to fetch servers')
    const data = await response.json()
    servers.value = data.servers || []
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Failed to fetch servers'
  }
}

async function fetchTools() {
  loading.value = true
  error.value = null
  try {
    const response = await fetch(`${API_BASE}/tools`)
    if (!response.ok) throw new Error('Failed to fetch tools')
    const data = await response.json()
    tools.value = data.tools || []
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Failed to fetch tools'
  } finally {
    loading.value = false
  }
}

async function executeTool() {
  if (!selectedTool.value) return

  const serverId = tools.value.find(
    (t) => t.tool.name === selectedTool.value!.name
  )?.serverId

  if (!serverId) {
    error.value = 'Server not found for this tool'
    return
  }

  executing.value = true
  executionResult.value = null
  error.value = null

  try {
    const response = await fetch(
      `${API_BASE}/tools/${encodeURIComponent(selectedTool.value.name)}/execute`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          serverId,
          arguments: toolArgs.value,
        }),
      }
    )

    if (!response.ok) {
      const err = await response.json()
      throw new Error(err.error || 'Failed to execute tool')
    }

    const data = await response.json()
    executionResult.value = data.result

    if (data.result.isError) {
      error.value = data.result.error || 'Tool execution failed'
    }
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Failed to execute tool'
  } finally {
    executing.value = false
  }
}

function openExecuteDialog(tool: MCPTool, serverId: string) {
  selectedTool.value = tool
  selectedServer.value = serverId
  toolArgs.value = {}
  executionResult.value = null
  error.value = null
  showExecuteDialog.value = true

  // Initialize default values from schema
  if (tool.inputSchema?.properties) {
    for (const [key, prop] of Object.entries(tool.inputSchema.properties)) {
      const defaultValue = (prop as { default?: unknown }).default
      if (defaultValue !== undefined && isToolArgValue(defaultValue)) {
        toolArgs.value[key] = defaultValue
      }
    }
  }
}

function getPropertyType(prop: unknown): string {
  if (typeof prop !== 'object' || prop === null) return 'text'
  const p = prop as { type?: string; enum?: unknown[] }
  if (p.enum) return 'select'
  switch (p.type) {
    case 'boolean':
      return 'checkbox'
    case 'number':
    case 'integer':
      return 'number'
    case 'string':
    default:
      return 'text'
  }
}

function isRequiredProperty(propertyName: string): boolean {
  if (!selectedTool.value?.inputSchema.required) return false
  return selectedTool.value.inputSchema.required.includes(propertyName)
}

function formatResult(result: ToolResult): string {
  if (result.isError) {
    return `Error: ${result.error || 'Unknown error'}`
  }

  return result.content
    .map((item) => {
      if (item.type === 'text' && item.text) {
        return item.text
      } else if (item.type === 'image') {
        return '[Image content]'
      } else if (item.type === 'resource' && item.resource) {
        return `[Resource: ${item.resource.name}]`
      }
      return ''
    })
    .filter(Boolean)
    .join('\n')
}

function getServerName(serverId: string): string {
  return servers.value.find((s) => s.id === serverId)?.name || serverId
}

// Lifecycle
onMounted(() => {
  fetchServers()
  fetchTools()
})
</script>

<template>
  <RekaCard variant="elevated" padding="lg">
    <template #header>
      <div class="flex items-center justify-between">
        <div class="flex items-center gap-3">
          <div class="i-lucide-wrench h-5 w-5 text-accent-primary" />
          <div>
            <h2 class="text-lg font-semibold text-text-primary">MCP Tools</h2>
            <p class="text-xs text-text-tertiary">
              Discover and execute MCP tools from connected servers
            </p>
          </div>
        </div>
        <RekaButton
          variant="ghost"
          :loading="loading"
          @click="fetchTools"
        >
          <div class="i-lucide-refresh-cw h-4 w-4" />
          Refresh
        </RekaButton>
      </div>
    </template>

    <!-- Filters -->
    <div class="flex flex-col sm:flex-row gap-3 mb-6">
      <RekaSelect
        v-model="selectedServer"
        :options="serverOptions"
        placeholder="Filter by server"
        class="w-full sm:w-48"
      />
      <RekaInput
        v-model="searchQuery"
        placeholder="Search tools..."
        class="flex-1"
      >
        <template #prefix>
          <div class="i-lucide-search h-4 w-4 text-text-tertiary" />
        </template>
      </RekaInput>
    </div>

    <!-- Stats -->
    <div class="flex items-center gap-2 mb-4 text-sm text-text-secondary">
      <div class="i-lucide-bar-chart-2 h-4 w-4" />
      <span>{{ filteredTools.length }} tools available</span>
      <span v-if="selectedServer">from {{ getServerName(selectedServer) }}</span>
    </div>

    <!-- Error Alert -->
    <RekaAlert
      v-if="error"
      variant="error"
      :title="error"
      dismissible
      class="mb-4"
      @dismiss="error = null"
    />

    <!-- Loading State -->
    <div v-if="loading" class="flex justify-center py-8">
      <div class="i-lucide-loader-2 h-8 w-8 animate-spin text-accent-primary" />
    </div>

    <!-- Empty State -->
    <div
      v-else-if="filteredTools.length === 0"
      class="text-center py-8"
    >
      <div class="i-lucide-wrench h-12 w-12 mx-auto mb-3 text-text-tertiary" />
      <p v-if="tools.length === 0" class="text-text-secondary font-medium">
        No MCP tools available
      </p>
      <p v-else class="text-text-secondary font-medium">
        No tools match your search criteria
      </p>
      <p class="text-xs text-text-tertiary mt-1">
        Connect to an MCP server to see available tools
      </p>
    </div>

    <!-- Tool Grid -->
    <div v-else class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
      <RekaCard
        v-for="{ serverId, tool } in filteredTools"
        :key="`${serverId}-${tool.name}`"
        variant="outlined"
        padding="md"
        class="hover:border-accent-primary/50 transition-colors"
      >
        <div class="flex items-start justify-between mb-2">
          <div class="flex items-center gap-2">
            <div class="i-lucide-wrench h-5 w-5 text-accent-primary" />
            <h3 class="font-semibold text-text-primary">{{ tool.name }}</h3>
          </div>
          <RekaBadge size="xs" variant="neutral">
            {{ getServerName(serverId) }}
          </RekaBadge>
        </div>

        <p class="text-sm text-text-secondary mb-3 line-clamp-2">
          {{ tool.description || 'No description available' }}
        </p>

        <div class="flex items-center gap-2 text-xs text-text-tertiary">
          <span
            v-if="tool.annotations?.readOnlyHint"
            class="flex items-center gap-1"
          >
            <div class="i-lucide-eye h-3 w-3" />
            Read-only
          </span>
          <span
            v-if="tool.annotations?.destructiveHint"
            class="flex items-center gap-1 text-status-error"
          >
            <div class="i-lucide-alert-triangle h-3 w-3" />
            Destructive
          </span>
          <span
            v-if="tool.annotations?.openWorldHint"
            class="flex items-center gap-1"
          >
            <div class="i-lucide-globe h-3 w-3" />
            External
          </span>
        </div>

        <template #footer>
          <RekaButton
            variant="primary"
            size="sm"
            class="w-full"
            @click="openExecuteDialog(tool, serverId)"
          >
            <div class="i-lucide-play h-4 w-4" />
            Execute
          </RekaButton>
        </template>
      </RekaCard>
    </div>

    <!-- Execute Dialog -->
    <RekaDialog
      v-model="showExecuteDialog"
      :title="selectedTool?.name || 'Execute Tool'"
      :description="selectedTool?.description"
      size="lg"
      @close="executionResult = null"
    >
      <template #trigger>
        <span />
      </template>

      <div class="space-y-4 mt-4">
        <!-- Tool Arguments Form -->
        <div
          v-if="
            selectedTool?.inputSchema?.properties &&
            Object.keys(selectedTool.inputSchema.properties).length > 0
          "
        >
          <h4 class="font-medium text-text-primary mb-3">Arguments</h4>
          <div class="space-y-3">
            <template
              v-for="(prop, key) in selectedTool.inputSchema.properties"
              :key="key"
            >
              <!-- Select for enum properties -->
              <RekaSelect
                v-if="getPropertyType(prop) === 'select'"
                :model-value="getToolArgString(String(key))"
                :label="String(key)"
                :options="(prop as { enum: string[] }).enum?.map((v) => ({ value: v, label: v })) || []"
                :placeholder="`Select ${key}`"
                @update:model-value="setToolArgString(String(key), $event)"
              />

              <!-- Checkbox for boolean properties -->
              <div v-else-if="getPropertyType(prop) === 'checkbox'" class="flex items-center gap-2">
                <input
                  :id="String(key)"
                  v-model="toolArgs[key]"
                  type="checkbox"
                  class="rounded border-border bg-surface-secondary text-accent-primary focus:ring-accent-primary"
                />
                <label :for="String(key)" class="text-sm text-text-secondary">
                  {{ (prop as { description?: string }).description || key }}
                </label>
              </div>

              <!-- Number input -->
              <RekaInput
                v-else-if="getPropertyType(prop) === 'number'"
                :model-value="getToolArgNumber(String(key))"
                :label="String(key)"
                type="number"
                :placeholder="`Enter ${key}`"
                :required="isRequiredProperty(String(key))"
                @update:model-value="setToolArgNumber(String(key), $event)"
              />

              <!-- Default text input -->
              <RekaInput
                v-else
                :model-value="getToolArgString(String(key))"
                :label="String(key)"
                :placeholder="`Enter ${key}`"
                :required="isRequiredProperty(String(key))"
                @update:model-value="setToolArgString(String(key), $event)"
              />
            </template>
          </div>
        </div>

        <div v-else class="text-text-secondary">
          This tool takes no arguments.
        </div>

        <!-- Execution Result -->
        <div v-if="executionResult" class="mt-4">
          <h4 class="font-medium text-text-primary mb-2">Result</h4>
          <div
            :class="[
              'p-4 rounded-lg font-mono text-sm overflow-auto max-h-60',
              executionResult.isError
                ? 'bg-status-error/10 text-status-error border border-status-error/30'
                : 'bg-status-success/10 text-status-success border border-status-success/30',
            ]"
          >
            <pre>{{ formatResult(executionResult) }}</pre>
          </div>
        </div>
      </div>

      <template #footer>
        <RekaButton variant="ghost" @click="showExecuteDialog = false">
          Close
        </RekaButton>
        <RekaButton
          variant="primary"
          :loading="executing"
          @click="executeTool"
        >
          <div class="i-lucide-play h-4 w-4" />
          Execute
        </RekaButton>
      </template>
    </RekaDialog>
  </RekaCard>
</template>
