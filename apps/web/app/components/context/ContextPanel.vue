<!--
  ContextPanel.vue - Context window management panel
  Redesigned with modern enterprise glassmorphism aesthetics
  Dark theme: bg #0a0a0f, glass rgba(17,17,25,0.6), cyan accent #06b6d4
-->
<template>
  <div class="context-panel h-full">
    <!-- Glass Header -->
    <div class="relative overflow-hidden bg-gradient-to-br from-[var(--surface-secondary)] to-[var(--surface-primary)] p-4">
      <div class="absolute -right-8 -top-8 h-32 w-32 rounded-full bg-cyan-500/10 blur-3xl" />

      <div class="relative mb-4 flex items-center justify-between">
        <div class="flex items-center gap-3">
          <div class="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-500/20 to-purple-500/10 border border-cyan-500/20">
            <UIcon name="i-heroicons-window" class="h-5 w-5 text-cyan-400" />
          </div>
          <div>
            <h3 class="text-lg font-semibold text-[var(--text-primary)]">Context Window</h3>
            <p class="text-xs text-[var(--text-secondary)]">Manage conversation context</p>
          </div>
        </div>
        <div class="flex items-center gap-2">
          <span
            class="rounded-full px-2.5 py-1 text-xs font-medium border"
            :class="usageColorClass"
          >
            {{ Math.round(context.usagePercent) }}% used
          </span>
          <button
            class="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-tertiary)] hover:text-[var(--text-primary)]"
            :class="{ 'animate-spin': loading }"
            @click="refreshContext"
          >
            <UIcon name="i-heroicons-arrow-path" class="h-4 w-4" />
          </button>
        </div>
      </div>

      <!-- Token Usage Bar -->
      <div>
        <div class="mb-1 flex justify-between text-sm">
          <span class="text-[var(--text-secondary)]">Token Usage</span>
          <span class="text-[var(--text-primary)]">{{ formatNumber(context.totalTokens) }} / {{ formatNumber(context.maxTokens) }}</span>
        </div>
        <div class="h-2 overflow-hidden rounded-full bg-[var(--surface-tertiary)]">
          <div
            class="h-full transition-all duration-300"
            :class="usageBarClass"
            :style="{ width: `${Math.min(context.usagePercent, 100)}%` }"
          />
        </div>
        <div class="mt-1 flex justify-between text-xs text-[var(--text-tertiary)]">
          <span>{{ formatNumber(context.remainingTokens) }} remaining</span>
          <span v-if="context.usagePercent > 80" class="text-amber-400">Approaching limit</span>
        </div>
      </div>
    </div>

    <!-- Stats Grid -->
    <div class="grid grid-cols-2 gap-2 border-b border-[var(--border)] bg-[var(--surface-secondary)]/30 p-4">
      <div class="rounded-xl border border-[var(--border)] bg-[var(--surface-secondary)] p-3">
        <p class="text-xs text-[var(--text-tertiary)]">Messages</p>
        <p class="text-xl font-semibold text-[var(--text-primary)]">{{ context.messages.length }}</p>
      </div>
      <div class="rounded-xl border border-[var(--border)] bg-[var(--surface-secondary)] p-3">
        <p class="text-xs text-[var(--text-tertiary)]">Images</p>
        <p class="text-xl font-semibold text-[var(--text-primary)]">{{ imageCount }}</p>
      </div>
      <div class="rounded-xl border border-[var(--border)] bg-[var(--surface-secondary)] p-3">
        <p class="text-xs text-[var(--text-tertiary)]">User</p>
        <p class="text-xl font-semibold text-cyan-400">{{ formatNumber(userTokens) }}</p>
      </div>
      <div class="rounded-xl border border-[var(--border)] bg-[var(--surface-secondary)] p-3">
        <p class="text-xs text-[var(--text-tertiary)]">Assistant</p>
        <p class="text-xl font-semibold text-purple-400">{{ formatNumber(assistantTokens) }}</p>
      </div>
    </div>

    <!-- Message List -->
    <div class="flex-1 overflow-y-auto p-4">
      <div class="mb-3 flex items-center justify-between">
        <h4 class="text-sm font-semibold text-[var(--text-primary)]">Recent Messages</h4>
        <span class="text-xs text-[var(--text-tertiary)]">Last 10 shown</span>
      </div>

      <div class="space-y-2">
        <div
          v-for="message in recentMessages"
          :key="message.id"
          class="group rounded-xl border border-[var(--border)] bg-[var(--surface-secondary)] p-3 transition-all hover:border-cyan-500/30"
        >
          <div class="flex items-center gap-2 mb-2">
            <span
              class="rounded-full px-2 py-0.5 text-[10px] font-medium uppercase"
              :class="roleBadgeClass(message.role)"
            >
              {{ message.role }}
            </span>
            <span class="text-xs text-[var(--text-tertiary)]">{{ formatTime(message.timestamp) }}</span>
            <span v-if="message.tokenCount" class="ml-auto text-xs text-[var(--text-tertiary)]">
              {{ formatNumber(message.tokenCount) }} tokens
            </span>
          </div>
          <p class="text-sm text-[var(--text-secondary)] line-clamp-2">{{ messageContent(message) }}</p>
          <div v-if="message.metadata?.hasImages" class="mt-2">
            <span class="inline-flex items-center gap-1 rounded-md bg-[var(--surface-tertiary)] px-2 py-0.5 text-xs text-[var(--text-tertiary)]">
              <UIcon name="i-heroicons-photo" class="h-3 w-3" />
              {{ message.metadata.imageCount }} image(s)
            </span>
          </div>
        </div>

        <div v-if="context.messages.length === 0" class="flex flex-col items-center justify-center py-8 text-center">
          <UIcon name="i-heroicons-inbox" class="mb-2 h-8 w-8 text-[var(--text-tertiary)]" />
          <p class="text-sm text-[var(--text-secondary)]">No messages in context</p>
        </div>

        <div v-if="context.messages.length > 10" class="text-center text-xs text-[var(--text-tertiary)]">
          {{ context.messages.length - 10 }} older messages hidden
        </div>
      </div>
    </div>

    <!-- Actions -->
    <div class="border-t border-[var(--border)] bg-[var(--surface-secondary)]/30 p-4">
      <div class="flex gap-2">
        <button
          class="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-amber-500/10 px-3 py-2 text-sm font-medium text-amber-400 transition-all hover:bg-amber-500/20 border border-amber-500/20 disabled:opacity-50"
          :disabled="context.messages.length < 2"
          @click="showSnipDialog = true"
        >
          <UIcon name="i-heroicons-scissors" class="h-4 w-4" />
          Snip
        </button>
        <button
          class="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-cyan-500/10 px-3 py-2 text-sm font-medium text-cyan-400 transition-all hover:bg-cyan-500/20 border border-cyan-500/20"
          @click="showCompactDialog = true"
        >
          <UIcon name="i-heroicons-compress" class="h-4 w-4" />
          Compact
        </button>
        <button
          class="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-green-500/10 px-3 py-2 text-sm font-medium text-green-400 transition-all hover:bg-green-500/20 border border-green-500/20"
          @click="showSummaryDialog = true"
        >
          <UIcon name="i-heroicons-document-text" class="h-4 w-4" />
          Summary
        </button>
      </div>
    </div>

    <!-- Snip Dialog -->
    <DialogRoot :open="showSnipDialog" @update:open="showSnipDialog = $event">
      <DialogContent class="max-w-sm border border-[var(--border)] bg-[var(--surface-primary)] p-0">
        <div class="p-6">
          <div class="flex items-center gap-3 mb-4">
            <div class="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/10 border border-amber-500/20">
              <UIcon name="i-heroicons-scissors" class="h-5 w-5 text-amber-400" />
            </div>
            <div>
              <DialogTitle class="text-lg font-semibold text-[var(--text-primary)]">Snip Messages</DialogTitle>
              <p class="text-sm text-[var(--text-secondary)]">Remove oldest messages to free up tokens</p>
            </div>
          </div>

          <div class="space-y-4">
            <div>
              <label class="mb-1.5 block text-sm font-medium text-[var(--text-primary)]">Messages to remove</label>
              <input
                v-model.number="snipCount"
                type="number"
                min="1"
                :max="Math.max(1, context.messages.length - 2)"
                class="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-secondary)] px-3 py-2 text-sm text-[var(--text-primary)] transition-all focus:border-cyan-500/50 focus:outline-none focus:ring-1 focus:ring-cyan-500/20"
              />
            </div>
            <p class="text-sm text-[var(--text-secondary)]">
              This will remove approximately <span class="font-medium text-cyan-400">{{ estimatedTokensRemoved }}</span> tokens.
            </p>
          </div>

          <div class="mt-6 flex justify-end gap-2">
            <button
              class="rounded-lg border border-[var(--border)] bg-transparent px-4 py-2 text-sm font-medium text-[var(--text-secondary)] transition-all hover:bg-[var(--surface-secondary)] hover:text-[var(--text-primary)]"
              @click="showSnipDialog = false"
            >
              Cancel
            </button>
            <button
              class="flex items-center gap-1.5 rounded-lg bg-amber-500 px-4 py-2 text-sm font-medium text-white transition-all hover:bg-amber-400 hover:shadow-lg hover:shadow-amber-500/25"
              :disabled="snipping"
              @click="executeSnip"
            >
              <UIcon v-if="snipping" name="i-heroicons-arrow-path" class="h-4 w-4 animate-spin" />
              Snip {{ snipCount }} Messages
            </button>
          </div>
        </div>
      </DialogContent>
    </DialogRoot>

    <!-- Compact Dialog -->
    <CompactDialog
      v-model="showCompactDialog"
      :context="context"
      @compact="executeCompact"
    />

    <!-- Summary Dialog -->
    <SummaryPanel
      v-model="showSummaryDialog"
      :session-id="sessionId"
    />
  </div>
</template>

<script setup lang="ts">
import {
  DialogRoot,
  DialogContent,
  DialogTitle,
} from 'reka-ui'
import type { ContextWindow, ContextMessage } from '@mroute/core'
import CompactDialog from './CompactDialog.vue'
import SummaryPanel from './SummaryPanel.vue'

const props = defineProps<{
  sessionId?: string
}>()

const sessionId = computed(() => props.sessionId || 'default')

// State
const loading = ref(false)
const showSnipDialog = ref(false)
const showCompactDialog = ref(false)
const showSummaryDialog = ref(false)
const snipCount = ref(2)
const snipping = ref(false)

// API response types (timestamps come as strings from JSON)
interface ApiContextMessage extends Omit<ContextMessage, 'timestamp'> {
  timestamp: string
}

interface ApiContextWindow extends Omit<ContextWindow, 'messages' | 'createdAt' | 'updatedAt'> {
  messages: ApiContextMessage[]
  createdAt: string
  updatedAt: string
}

// Default context state
const context = ref<ContextWindow>({
  id: '',
  messages: [],
  totalTokens: 0,
  maxTokens: 128000,
  remainingTokens: 128000,
  usagePercent: 0,
  createdAt: new Date(),
  updatedAt: new Date(),
})

// Computed
const usageColorClass = computed(() => {
  if (context.value.usagePercent > 90) return 'bg-red-500/10 text-red-400 border border-red-500/20'
  if (context.value.usagePercent > 75) return 'bg-amber-500/10 text-amber-400 border border-amber-500/20'
  if (context.value.usagePercent > 50) return 'bg-yellow-500/10 text-yellow-400 border border-yellow-500/20'
  return 'bg-green-500/10 text-green-400 border border-green-500/20'
})

const usageBarClass = computed(() => {
  if (context.value.usagePercent > 90) return 'bg-red-500'
  if (context.value.usagePercent > 75) return 'bg-amber-500'
  if (context.value.usagePercent > 50) return 'bg-yellow-500'
  return 'bg-cyan-500'
})

const recentMessages = computed(() => {
  return context.value.messages.slice(-10).reverse()
})

const imageCount = computed(() => {
  return context.value.messages.reduce((count, m) => {
    return count + (m.metadata?.imageCount || 0)
  }, 0)
})

const userTokens = computed(() => {
  return context.value.messages
    .filter(m => m.role === 'user')
    .reduce((sum, m) => sum + (m.tokenCount || 0), 0)
})

const assistantTokens = computed(() => {
  return context.value.messages
    .filter(m => m.role === 'assistant')
    .reduce((sum, m) => sum + (m.tokenCount || 0), 0)
})

const estimatedTokensRemoved = computed(() => {
  let tokens = 0
  for (let i = 0; i < Math.min(snipCount.value, context.value.messages.length); i++) {
    tokens += context.value.messages[i]?.tokenCount || 100
  }
  return tokens
})

// Methods
function formatNumber(num: number): string {
  if (num >= 1000) {
    return (num / 1000).toFixed(1) + 'k'
  }
  return num.toString()
}

function formatTime(timestamp: Date | string): string {
  const date = new Date(timestamp)
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

function roleBadgeClass(role: string): string {
  switch (role) {
    case 'user': return 'bg-cyan-500/10 text-cyan-400 border border-cyan-500/20'
    case 'assistant': return 'bg-purple-500/10 text-purple-400 border border-purple-500/20'
    case 'system': return 'bg-[var(--surface-tertiary)] text-[var(--text-secondary)] border border-[var(--border)]'
    case 'tool': return 'bg-green-500/10 text-green-400 border border-green-500/20'
    default: return 'bg-[var(--surface-tertiary)] text-[var(--text-secondary)] border border-[var(--border)]'
  }
}

function messageContent(message: ContextMessage): string {
  if (typeof message.content === 'string') {
    return message.content
  }
  // Handle LLMContentPart[]
  const textPart = message.content.find(p => p.type === 'text')
  return textPart?.text || '[No text content]'
}

async function refreshContext() {
  loading.value = true
  try {
    const response = await $fetch<ApiContextWindow>('/api/context', {
      query: { sessionId: sessionId.value }
    })

    // Transform string timestamps to Date objects
    context.value = {
      ...response,
      createdAt: new Date(response.createdAt),
      updatedAt: new Date(response.updatedAt),
      messages: response.messages.map((m) => ({
        ...m,
        timestamp: new Date(m.timestamp),
      })),
    }
  } catch (error) {
    console.error('Failed to refresh context:', error)
  } finally {
    loading.value = false
  }
}

async function executeSnip() {
  snipping.value = true
  try {
    await $fetch('/api/context/snip', {
      method: 'POST',
      body: {
        sessionId: sessionId.value,
        count: snipCount.value
      }
    })
    await refreshContext()
    showSnipDialog.value = false
  } catch (error) {
    console.error('Snip failed:', error)
  } finally {
    snipping.value = false
  }
}

async function executeCompact(strategy: string, options: Record<string, unknown>) {
  try {
    await $fetch('/api/context/compact', {
      method: 'POST',
      body: {
        sessionId: sessionId.value,
        strategy,
        options
      }
    })
    await refreshContext()
    showCompactDialog.value = false
  } catch (error) {
    console.error('Compact failed:', error)
  }
}

// Initial load
onMounted(() => {
  refreshContext()
})
</script>
