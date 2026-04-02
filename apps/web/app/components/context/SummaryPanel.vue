<!--
  SummaryPanel.vue - Session summary display panel
  Redesigned with modern enterprise glassmorphism aesthetics
  Dark theme: bg #0a0a0f, glass rgba(17,17,25,0.6), cyan accent #06b6d4
-->
<template>
  <DialogRoot :open="isOpen" @update:open="isOpen = $event">
    <DialogContent class="max-w-2xl border border-[var(--border)] bg-[var(--surface-primary)] p-0 max-h-[80vh] overflow-hidden">
      <!-- Glass Header -->
      <div class="relative overflow-hidden bg-gradient-to-br from-[var(--surface-secondary)] to-[var(--surface-primary)] p-4">
        <div class="absolute -right-8 -top-8 h-32 w-32 rounded-full bg-green-500/10 blur-3xl" />

        <div class="relative flex items-center justify-between">
          <div class="flex items-center gap-3">
            <div class="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-green-500/20 to-cyan-500/10 border border-green-500/20">
              <UIcon name="i-heroicons-document-text" class="h-5 w-5 text-green-400" />
            </div>
            <div>
              <DialogTitle class="text-lg font-semibold text-[var(--text-primary)]">Session Summary</DialogTitle>
              <p class="text-xs text-[var(--text-secondary)]">Overview of your conversation</p>
            </div>
          </div>
          <div class="flex items-center gap-2">
            <button
              class="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-tertiary)] hover:text-[var(--text-primary)]"
              :class="{ 'animate-spin': loading }"
              @click="generateSummary"
            >
              <UIcon name="i-heroicons-arrow-path" class="h-4 w-4" />
            </button>
            <button
              class="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-tertiary)] hover:text-[var(--text-primary)]"
              @click="isOpen = false"
            >
              <UIcon name="i-heroicons-x-mark" class="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      <!-- Content -->
      <div class="p-6 overflow-y-auto">
        <div v-if="loading" class="flex flex-col items-center justify-center py-12">
          <div class="relative h-8 w-8">
            <div class="absolute inset-0 rounded-full bg-cyan-500/20 blur-lg" />
            <UIcon name="i-heroicons-arrow-path" class="h-8 w-8 animate-spin text-cyan-400" />
          </div>
          <p class="mt-3 text-sm text-[var(--text-secondary)]">Generating summary...</p>
        </div>

        <div v-else-if="summary" class="space-y-6">
          <!-- Session Info Stats -->
          <div class="grid grid-cols-3 gap-3">
            <div class="rounded-xl border border-[var(--border)] bg-[var(--surface-secondary)] p-3 text-center">
              <UIcon name="i-heroicons-clock" class="mx-auto mb-1 h-5 w-5 text-[var(--text-tertiary)]" />
              <p class="text-xs text-[var(--text-tertiary)]">Duration</p>
              <p class="text-lg font-semibold text-[var(--text-primary)]">{{ formatDuration(summary.duration) }}</p>
            </div>
            <div class="rounded-xl border border-[var(--border)] bg-[var(--surface-secondary)] p-3 text-center">
              <UIcon name="i-heroicons-chat-bubble-left-right" class="mx-auto mb-1 h-5 w-5 text-[var(--text-tertiary)]" />
              <p class="text-xs text-[var(--text-tertiary)]">Messages</p>
              <p class="text-lg font-semibold text-[var(--text-primary)]">{{ summary.messageCount }}</p>
            </div>
            <div class="rounded-xl border border-[var(--border)] bg-[var(--surface-secondary)] p-3 text-center">
              <UIcon name="i-heroicons-bolt" class="mx-auto mb-1 h-5 w-5 text-[var(--text-tertiary)]" />
              <p class="text-xs text-[var(--text-tertiary)]">Tokens</p>
              <p class="text-lg font-semibold text-cyan-400">{{ formatNumber(summary.totalTokens) }}</p>
            </div>
          </div>

          <!-- Topics -->
          <div v-if="summary.topics && summary.topics.length > 0">
            <h4 class="mb-3 text-sm font-semibold text-[var(--text-primary)]">Topics Discussed</h4>
            <div class="flex flex-wrap gap-2">
              <span
                v-for="topic in summary.topics"
                :key="topic"
                class="rounded-full bg-cyan-500/10 px-3 py-1 text-sm font-medium text-cyan-400 border border-cyan-500/20"
              >
                {{ topic }}
              </span>
            </div>
          </div>

          <!-- Timeline -->
          <div>
            <h4 class="mb-3 text-sm font-semibold text-[var(--text-primary)]">Session Timeline</h4>
            <div class="flex items-center gap-4 rounded-xl border border-[var(--border)] bg-[var(--surface-secondary)] p-4">
              <div class="flex items-center gap-2">
                <div class="flex h-8 w-8 items-center justify-center rounded-lg bg-green-500/10">
                  <UIcon name="i-heroicons-play" class="h-4 w-4 text-green-400" />
                </div>
                <span class="text-sm text-[var(--text-secondary)]">{{ formatDateTime(summary.startTime) }}</span>
              </div>
              <div class="flex-1 h-px bg-[var(--border)]" />
              <div class="flex items-center gap-2">
                <div class="flex h-8 w-8 items-center justify-center rounded-lg bg-red-500/10">
                  <UIcon name="i-heroicons-stop" class="h-4 w-4 text-red-400" />
                </div>
                <span class="text-sm text-[var(--text-secondary)]">{{ summary.endTime ? formatDateTime(summary.endTime) : 'Ongoing' }}</span>
              </div>
            </div>
          </div>

          <!-- Key Exchanges -->
          <div v-if="summary.keyExchanges && summary.keyExchanges.length > 0">
            <h4 class="mb-3 text-sm font-semibold text-[var(--text-primary)]">Key Exchanges</h4>
            <div class="space-y-3 max-h-64 overflow-y-auto">
              <div
                v-for="(exchange, index) in summary.keyExchanges"
                :key="index"
                class="rounded-xl border border-[var(--border)] bg-[var(--surface-secondary)] p-4 space-y-3"
              >
                <div class="flex items-start gap-3">
                  <div class="flex h-6 w-6 items-center justify-center rounded-full bg-cyan-500/10">
                    <UIcon name="i-heroicons-user" class="h-3 w-3 text-cyan-400" />
                  </div>
                  <p class="text-sm text-[var(--text-secondary)] flex-1">{{ exchange.userMessage }}</p>
                </div>
                <div class="flex items-start gap-3">
                  <div class="flex h-6 w-6 items-center justify-center rounded-full bg-purple-500/10">
                    <UIcon name="i-heroicons-sparkles" class="h-3 w-3 text-purple-400" />
                  </div>
                  <p class="text-sm text-[var(--text-tertiary)] flex-1">{{ exchange.assistantResponse }}</p>
                </div>
                <p class="text-xs text-[var(--text-tertiary)] text-right">{{ formatDateTime(exchange.timestamp) }}</p>
              </div>
            </div>
          </div>

          <!-- Cost Info -->
          <div v-if="summary.cost">
            <h4 class="mb-3 text-sm font-semibold text-[var(--text-primary)]">Estimated Cost</h4>
            <div class="rounded-xl border border-[var(--border)] bg-[var(--surface-secondary)] p-4">
              <div class="flex items-baseline gap-1">
                <span class="text-2xl font-semibold text-green-400">${{ summary.cost.total.toFixed(4) }}</span>
                <span class="text-xs text-[var(--text-tertiary)]">{{ summary.cost.currency }}</span>
              </div>
            </div>
          </div>
        </div>

        <div v-else class="flex flex-col items-center justify-center py-12 text-center">
          <UIcon name="i-heroicons-inbox" class="mb-2 h-12 w-12 text-[var(--text-tertiary)]" />
          <p class="text-sm text-[var(--text-secondary)]">No summary available. Start a conversation to generate insights.</p>
        </div>
      </div>

      <!-- Footer -->
      <div v-if="summary" class="border-t border-[var(--border)] bg-[var(--surface-secondary)]/50 p-4">
        <div class="flex items-center justify-between">
          <p class="text-xs text-[var(--text-tertiary)]">
            Session ID: {{ summary.sessionId?.slice(0, 8) }}...
          </p>
          <div class="flex gap-2">
            <button
              class="flex items-center gap-1.5 rounded-lg bg-[var(--surface-tertiary)] px-3 py-2 text-sm font-medium text-[var(--text-secondary)] transition-all hover:text-[var(--text-primary)]"
              @click="copyToClipboard"
            >
              <UIcon name="i-heroicons-clipboard-document" class="h-4 w-4" />
              Copy
            </button>
            <button
              class="flex items-center gap-1.5 rounded-lg bg-green-500 px-3 py-2 text-sm font-medium text-white transition-all hover:bg-green-400 hover:shadow-lg hover:shadow-green-500/25"
              @click="downloadSummary"
            >
              <UIcon name="i-heroicons-arrow-down-tray" class="h-4 w-4" />
              Download
            </button>
          </div>
        </div>
      </div>
    </DialogContent>
  </DialogRoot>
</template>

<script setup lang="ts">
import {
  DialogRoot,
  DialogContent,
  DialogTitle,
} from 'reka-ui'
import type { ContextSummary } from '@mroute/core'

const props = defineProps<{
  modelValue: boolean
  sessionId?: string
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
}>()

const isOpen = computed({
  get: () => props.modelValue,
  set: (value) => emit('update:modelValue', value)
})

// State
const loading = ref(false)
const summary = ref<ContextSummary | null>(null)

const sessionId = computed(() => props.sessionId || 'default')

// Methods
function formatNumber(num: number): string {
  if (num >= 1000) {
    return (num / 1000).toFixed(1) + 'k'
  }
  return num.toString()
}

function formatDuration(seconds: number): string {
  if (seconds < 60) return `${seconds}s`
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ${seconds % 60}s`
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  return `${hours}h ${minutes}m`
}

function formatDateTime(timestamp: Date | string): string {
  const date = new Date(timestamp)
  return date.toLocaleString([], {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  })
}

async function generateSummary() {
  loading.value = true
  try {
    const response = await $fetch<ContextSummary>('/api/context/summary', {
      query: { sessionId: sessionId.value }
    })
    summary.value = response
  } catch (error) {
    console.error('Failed to generate summary:', error)
  } finally {
    loading.value = false
  }
}

function copyToClipboard() {
  if (!summary.value) return

  const text = [
    `Session Summary`,
    `================`,
    `Duration: ${formatDuration(summary.value.duration)}`,
    `Messages: ${summary.value.messageCount}`,
    `Tokens: ${formatNumber(summary.value.totalTokens)}`,
    ``,
    `Topics: ${summary.value.topics?.join(', ') || 'None'}`,
    ``,
    `Key Exchanges:`,
    ...(summary.value.keyExchanges?.map((ex, i) => [
      `${i + 1}. User: ${ex.userMessage}`,
      `   Assistant: ${ex.assistantResponse}`,
      ''
    ]).flat() || []),
    summary.value.cost ? `Cost: $${summary.value.cost.total.toFixed(4)}` : ''
  ].join('\n')

  navigator.clipboard.writeText(text)
}

function downloadSummary() {
  if (!summary.value) return

  const text = [
    `Session Summary`,
    `================`,
    `Session ID: ${summary.value.sessionId}`,
    `Duration: ${formatDuration(summary.value.duration)}`,
    `Messages: ${summary.value.messageCount}`,
    `Tokens: ${formatNumber(summary.value.totalTokens)}`,
    ``,
    `Topics: ${summary.value.topics?.join(', ') || 'None'}`,
    ``,
    `Key Exchanges:`,
    ...(summary.value.keyExchanges?.map((ex, i) => [
      `${i + 1}. User: ${ex.userMessage}`,
      `   Assistant: ${ex.assistantResponse}`,
      `   Time: ${formatDateTime(ex.timestamp)}`,
      ''
    ]).flat() || []),
    summary.value.cost ? `Cost: $${summary.value.cost.total.toFixed(4)} ${summary.value.cost.currency}` : ''
  ].join('\n')

  const blob = new Blob([text], { type: 'text/plain' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `session-summary-${sessionId.value}-${new Date().toISOString().split('T')[0]}.txt`
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}

// Load on open
watch(isOpen, (open) => {
  if (open) {
    generateSummary()
  }
})
</script>
