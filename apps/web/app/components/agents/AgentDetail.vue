<script setup lang="ts">
import { ref, watch, onUnmounted, nextTick } from 'vue'
import {
  TabsRoot,
  TabsList,
  TabsTrigger,
  TabsContent,
  ScrollAreaRoot,
  ScrollAreaViewport,
  ScrollAreaScrollbar,
  ScrollAreaThumb,
  Separator
} from 'reka-ui'
import RekaCard from '../reka/layout/RekaCard.vue'
import RekaButton from '../reka/RekaButton.vue'
import RekaBadge from '../reka/feedback/RekaBadge.vue'
import Icon from '../ui/Icon.vue'
import type { Agent } from './AgentCard.vue'

interface AgentOutput {
  sequence: number
  timestamp: Date | string
  content: string
  type: 'stdout' | 'stderr' | 'system' | 'result' | 'error'
}

interface AgentDetail extends Agent {
  pid?: number
  tokenUsage: {
    promptTokens: number
    completionTokens: number
    totalTokens: number
    exceeded: boolean
  }
  config?: {
    provider?: string
    model?: string
    timeoutMs?: number
    worktree?: {
      enabled: boolean
      name?: string
      baseBranch?: string
      preserve?: boolean
    }
  }
  children: string[]
  outputs?: AgentOutput[]
}

interface Props {
  agent: AgentDetail | null
}

const props = defineProps<Props>()

const emit = defineEmits<{
  back: []
  kill: [agentId: string]
  message: [content: string]
  refresh: [agentId: string]
}>()

const outputs = ref<AgentOutput[]>([])
const messageInput = ref('')
const sending = ref(false)
const autoScroll = ref(true)
const outputContainer = ref<HTMLElement | null>(null)
const eventSource = ref<EventSource | null>(null)
const activeTab = ref('overview')

const statusConfig = {
  pending: { color: 'warning' as const, label: 'Pending' },
  running: { color: 'success' as const, label: 'Running' },
  paused: { color: 'warning' as const, label: 'Paused' },
  completed: { color: 'primary' as const, label: 'Completed' },
  failed: { color: 'error' as const, label: 'Failed' },
  killed: { color: 'neutral' as const, label: 'Killed' }
}

const typeIcons = {
  coder: 'M10 20l4-16m4 4l4 4-4 4M6 16l-4-4 4-4',
  reviewer: 'M15 12a3 3 0 11-6 0 3 3 0 016 0z M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z',
  architect: 'M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4',
  tester: 'M19.428 15.428a2 2 0 00-1.022-.547l-2.387-.477a6 6 0 00-3.86.517l-.318.158a6 6 0 01-3.86.517L6.05 15.21a2 2 0 00-1.806.547M8 4h8l-1 1v5.172a2 2 0 00.586 1.414l5 5c1.26 1.26.367 3.414-1.415 3.414H4.828c-1.782 0-2.674-2.154-1.414-3.414l5-5A2 2 0 009 10.172V5L8 4z',
  debugger: 'M10 20l4-16m4 4l4 4-4 4M6 16l-4-4 4-4M12 6l-4 4 4 4',
  custom: 'M5 3v4M3 5h4M6 17v4m-2-2h4m5-16l2.286 6.857L21 12l-5.714 2.143L13 21l-2.286-6.857L5 12l5.714-2.143L13 3z'
}

// Connect to SSE when agent changes
watch(() => props.agent?.id, (newId, oldId) => {
  if (newId && newId !== oldId) {
    eventSource.value?.close()
    outputs.value = []
    connectToStream(newId)
    loadInitialOutput(newId)
  }
}, { immediate: true })

onUnmounted(() => {
  eventSource.value?.close()
})

function connectToStream(agentId: string) {
  const es = new EventSource(`/api/agents/${agentId}/output`)
  eventSource.value = es

  es.onmessage = (event) => {
    const data = JSON.parse(event.data)

    if (data.type === 'output') {
      outputs.value.push(data.data)
      if (autoScroll.value) {
        scrollToBottom()
      }
    } else if (data.type === 'status') {
      emit('refresh', agentId)
    } else if (data.error) {
      console.error('SSE Error:', data.error)
    }
  }

  es.onerror = () => {
    es.close()
  }
}

async function loadInitialOutput(agentId: string) {
  try {
    const response = await fetch(`/api/agents/${agentId}/output`)
    const payload = await response.json() as { outputs?: AgentOutput[] }
    if (payload.outputs) {
      outputs.value = payload.outputs
      scrollToBottom()
    }
  } catch (error) {
    console.error('Failed to load output:', error)
  }
}

function scrollToBottom() {
  nextTick(() => {
    if (outputContainer.value && autoScroll.value) {
      outputContainer.value.scrollTop = outputContainer.value.scrollHeight
    }
  })
}

async function sendMessage() {
  if (!messageInput.value.trim() || !props.agent) return

  sending.value = true
  try {
    await fetch(`/api/agents/${props.agent.id}/message`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: messageInput.value, type: 'text' })
    })
    messageInput.value = ''
  } catch (error) {
    console.error('Failed to send message:', error)
  } finally {
    sending.value = false
  }
}

function clearOutput() {
  outputs.value = []
}

function getOutputClass(type: string): string {
  const classes: Record<string, string> = {
    stdout: 'text-text-secondary',
    stderr: 'text-status-error',
    system: 'text-status-warning',
    result: 'text-status-success',
    error: 'text-status-error font-semibold'
  }
  return classes[type] ?? 'text-text-secondary'
}

function getOutputLabel(type: string): string {
  const labels: Record<string, string> = {
    stdout: 'OUT',
    stderr: 'ERR',
    system: 'SYS',
    result: 'RES',
    error: 'ERR'
  }
  return labels[type] ?? 'OUT'
}

function formatTokens(tokens: number): string {
  if (tokens >= 1000) {
    return `${(tokens / 1000).toFixed(1)}k`
  }
  return tokens.toString()
}

function getTokenPercentage(): number {
  const budget = 12000
  return Math.min(100, ((props.agent?.tokenUsage.totalTokens || 0) / budget) * 100)
}

function formatTime(timestamp: Date | string): string {
  const date = new Date(timestamp)
  return date.toLocaleTimeString('en-US', {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  })
}
</script>

<template>
  <Card class="h-full flex flex-col bg-surface-primary border-border">
    <CardHeader class="p-4 border-b border-border flex-shrink-0">
      <!-- Header -->
      <div class="flex items-center justify-between">
        <div class="flex items-center gap-3">
          <button
            class="btn-ghost p-1.5"
            @click="emit('back')"
          >
            <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 19l-7-7m0 0l7-7m-7 7h18" />
            </svg>
          </button>

          <div v-if="agent" class="flex items-center gap-3">
            <div
              class="w-10 h-10 rounded-lg flex items-center justify-center"
              :class="[
                agent.type === 'coder' && 'bg-accent-primary/10 text-accent-primary',
                agent.type === 'reviewer' && 'bg-accent-secondary/10 text-accent-secondary',
                agent.type === 'architect' && 'bg-status-success/10 text-status-success',
                agent.type === 'tester' && 'bg-status-warning/10 text-status-warning',
                agent.type === 'debugger' && 'bg-status-error/10 text-status-error',
                agent.type === 'custom' && 'bg-surface-tertiary text-text-secondary'
              ]"
            >
              <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" :d="typeIcons[agent.type]" />
              </svg>
            </div>
            <div>
              <CardTitle class="text-lg font-semibold text-text-primary">
                {{ agent.name }}
              </CardTitle>
              <CardDescription class="text-xs text-text-tertiary flex items-center gap-1.5 mt-0.5">
                <span class="uppercase">{{ agent.mode }}</span>
                <span>•</span>
                <RekaBadge
                  :variant="statusConfig[agent.status].color"
                  class="text-xs px-1.5 py-0"
                >
                  {{ statusConfig[agent.status].label }}
                </RekaBadge>
              </CardDescription>
            </div>
          </div>

          <div v-else>
            <CardTitle class="text-lg font-semibold text-text-primary">Agent Details</CardTitle>
          </div>
        </div>

        <div v-if="agent" class="flex items-center gap-2">
          <button
            v-if="agent.status === 'running'"
            class="btn-danger"
            @click="emit('kill', agent.id)"
          >
            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 10a1 1 0 011-1h4a1 1 0 011 1v4a1 1 0 01-1 1h-4a1 1 0 01-1-1v-4z" />
            </svg>
            Kill
          </button>

          <button
            class="btn-secondary"
            @click="emit('refresh', agent.id)"
          >
            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
            </svg>
            Refresh
          </button>
        </div>
      </div>
    </CardHeader>

    <CardContent v-if="!agent" class="flex-1 flex items-center justify-center p-8">
      <div class="text-center">
        <div class="w-16 h-16 rounded-2xl bg-surface-secondary flex items-center justify-center mx-auto mb-4">
          <svg class="w-8 h-8 text-text-tertiary" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
          </svg>
        </div>
        <p class="text-text-secondary">Select an agent to view details</p>
      </div>
    </CardContent>

    <template v-else>
      <TabsRoot v-model="activeTab" class="flex-1 flex flex-col min-h-0">
        <TabsList class="flex border-b border-border px-4 bg-transparent flex-shrink-0">
          <TabsTrigger
            value="overview"
            class="px-4 py-3 text-sm font-medium text-text-tertiary border-b-2 border-transparent data-[state=active]:text-accent-primary data-[state=active]:border-accent-primary transition-colors"
          >
            Overview
          </TabsTrigger>
          <TabsTrigger
            value="output"
            class="px-4 py-3 text-sm font-medium text-text-tertiary border-b-2 border-transparent data-[state=active]:text-accent-primary data-[state=active]:border-accent-primary transition-colors"
          >
            Output
            <RekaBadge v-if="outputs.length > 0" variant="neutral" class="ml-2 text-xs">
              {{ outputs.length }}
            </RekaBadge>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="overview" class="flex-1 overflow-y-auto p-4 m-0">
          <div class="space-y-4">
            <!-- Info Grid -->
            <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div class="card bg-surface-secondary p-3">
                <p class="text-xs text-text-tertiary mb-1">Type</p>
                <p class="font-medium text-text-primary capitalize">{{ agent.type }}</p>
              </div>
              <div class="card bg-surface-secondary p-3">
                <p class="text-xs text-text-tertiary mb-1">Mode</p>
                <p class="font-medium text-text-primary uppercase">{{ agent.mode }}</p>
              </div>
              <div v-if="agent.pid" class="card bg-surface-secondary p-3">
                <p class="text-xs text-text-tertiary mb-1">PID</p>
                <p class="font-medium text-text-primary">{{ agent.pid }}</p>
              </div>
              <div class="card bg-surface-secondary p-3">
                <p class="text-xs text-text-tertiary mb-1">Messages</p>
                <p class="font-medium text-text-primary">{{ agent.messageCount || 0 }}</p>
              </div>
            </div>

            <Separator class="bg-border" />

            <!-- Token Usage -->
            <div class="card bg-surface-secondary p-4">
              <div class="flex items-center justify-between mb-2">
                <p class="text-sm font-medium text-text-primary">Token Usage</p>
                <p
                  class="text-sm"
                  :class="agent.tokenUsage.exceeded ? 'text-status-error' : 'text-text-tertiary'"
                >
                  {{ formatTokens(agent.tokenUsage.totalTokens) }} / {{ formatTokens(12000) }}
                </p>
              </div>
              <div class="h-2 bg-surface-tertiary rounded-full overflow-hidden">
                <div
                  class="h-full rounded-full transition-all"
                  :class="agent.tokenUsage.exceeded ? 'bg-status-error' : 'bg-accent-primary'"
                  :style="{ width: `${getTokenPercentage()}%` }"
                />
              </div>
              <div class="flex gap-4 mt-3 text-xs text-text-tertiary">
                <span>Prompt: {{ formatTokens(agent.tokenUsage.promptTokens) }}</span>
                <span>Completion: {{ formatTokens(agent.tokenUsage.completionTokens) }}</span>
              </div>
            </div>

            <Separator class="bg-border" />

            <!-- Configuration -->
            <div v-if="agent.config" class="space-y-3">
              <h4 class="text-sm font-semibold text-text-primary">Configuration</h4>
              <div class="grid gap-3 sm:grid-cols-2">
                <div class="card bg-surface-secondary p-3">
                  <p class="text-xs text-text-tertiary mb-1">Provider</p>
                  <p class="font-medium text-text-primary">{{ agent.config.provider || 'Default' }}</p>
                </div>
                <div class="card bg-surface-secondary p-3">
                  <p class="text-xs text-text-tertiary mb-1">Model</p>
                  <p class="font-medium text-text-primary">{{ agent.config.model || 'Default' }}</p>
                </div>
                <div v-if="agent.config.timeoutMs" class="card bg-surface-secondary p-3">
                  <p class="text-xs text-text-tertiary mb-1">Timeout</p>
                  <p class="font-medium text-text-primary">{{ (agent.config.timeoutMs / 1000).toFixed(0) }}s</p>
                </div>
              </div>
            </div>

            <Separator v-if="agent.children.length > 0" class="bg-border" />

            <!-- Children -->
            <div v-if="agent.children.length > 0">
              <h4 class="text-sm font-semibold text-text-primary mb-3">Teammates ({{ agent.children.length }})</h4>
              <div class="flex flex-wrap gap-2">
                <RekaBadge
                  v-for="childId in agent.children"
                  :key="childId"
                  variant="neutral"
                  class="cursor-pointer hover:bg-surface-tertiary"
                >
                  {{ childId.slice(0, 8) }}...
                </RekaBadge>
              </div>
            </div>
          </div>
        </TabsContent>

        <TabsContent value="output" class="flex-1 flex flex-col min-h-0 m-0">
          <!-- Output Controls -->
          <div class="flex items-center justify-between p-3 border-b border-border bg-surface-secondary flex-shrink-0">
            <div class="flex items-center gap-2 text-text-primary">
              <svg class="w-4 h-4 text-text-tertiary" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 9l3 3-3 3m5 0h3M5 20h14a2 2 0 002-2V6a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
              </svg>
              <span class="text-sm font-medium">Terminal Output</span>
            </div>
            <div class="flex items-center gap-2">
              <button
                class="btn-ghost text-xs px-2 py-1"
                :class="autoScroll && 'text-accent-primary'"
                @click="autoScroll = !autoScroll"
              >
                {{ autoScroll ? 'Auto' : 'Manual' }}
              </button>
              <button
                class="btn-ghost text-xs px-2 py-1"
                @click="clearOutput"
              >
                Clear
              </button>
            </div>
          </div>

          <!-- Output Content -->
          <ScrollAreaRoot ref="outputContainer" class="flex-1 bg-background">
            <ScrollAreaViewport class="h-full">
              <div v-if="outputs.length === 0" class="flex h-full items-center justify-center text-text-tertiary p-8">
                <p>Waiting for output...</p>
              </div>
              <div v-else class="p-3 space-y-1 font-mono text-sm">
                <div
                  v-for="output in outputs"
                  :key="output.sequence"
                  class="whitespace-pre-wrap break-all"
                  :class="getOutputClass(output.type)"
                >
                  <span class="mr-2 text-xs text-text-tertiary">{{ formatTime(output.timestamp) }}</span>
                  <span
                    class="mr-2 text-xs font-semibold"
                    :class="[
                      output.type === 'stderr' && 'text-status-error',
                      output.type === 'system' && 'text-status-warning',
                      output.type === 'result' && 'text-status-success',
                      output.type === 'stdout' && 'text-accent-primary'
                    ]"
                  >
                    [{{ getOutputLabel(output.type) }}]
                  </span>
                  {{ output.content }}
                </div>
              </div>
            </ScrollAreaViewport>
            <ScrollAreaScrollbar orientation="vertical" class="w-2 bg-surface-secondary rounded-full">
              <ScrollAreaThumb class="bg-border rounded-full" />
            </ScrollAreaScrollbar>
          </ScrollAreaRoot>

          <!-- Message Input -->
          <div v-if="agent.status === 'running'" class="p-3 border-t border-border flex-shrink-0">
            <div class="flex gap-2">
              <input
                v-model="messageInput"
                type="text"
                placeholder="Send message to agent..."
                class="input-base flex-1"
                @keydown.enter.prevent="sendMessage"
              />
              <button
                class="btn-primary"
                :disabled="!messageInput.trim() || sending"
                @click="sendMessage"
              >
                <span v-if="sending" class="animate-spin">
                  <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24">
                    <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                    <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                  </svg>
                </span>
                <span v-else>
                  <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
                  </svg>
                </span>
                Send
              </button>
            </div>
          </div>
        </TabsContent>
      </TabsRoot>
    </template>
  </Card>
</template>
