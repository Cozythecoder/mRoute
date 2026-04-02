<!--
  CompactDialog.vue - Context compaction dialog
  Redesigned with modern enterprise glassmorphism aesthetics
  Dark theme: bg #0a0a0f, glass rgba(17,17,25,0.6), cyan accent #06b6d4
-->
<template>
  <DialogRoot :open="isOpen" @update:open="isOpen = $event">
    <DialogContent class="max-w-lg border border-[var(--border)] bg-[var(--surface-primary)] p-0 max-h-[80vh] overflow-hidden">
      <!-- Glass Header -->
      <div class="relative overflow-hidden bg-gradient-to-br from-[var(--surface-secondary)] to-[var(--surface-primary)] p-4">
        <div class="absolute -right-8 -top-8 h-32 w-32 rounded-full bg-cyan-500/10 blur-3xl" />

        <div class="relative flex items-center gap-3">
          <div class="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-500/20 to-purple-500/10 border border-cyan-500/20">
            <UIcon name="i-heroicons-compress" class="h-5 w-5 text-cyan-400" />
          </div>
          <div>
            <DialogTitle class="text-lg font-semibold text-[var(--text-primary)]">Compact Context</DialogTitle>
            <p class="text-sm text-[var(--text-secondary)]">Reduce token usage by summarizing old messages</p>
          </div>
        </div>
      </div>

      <div class="p-6 overflow-y-auto space-y-6">
        <!-- Strategy Selection -->
        <div>
          <label class="mb-2 block text-sm font-medium text-[var(--text-primary)]">Compaction Strategy</label>
          <select
            v-model="selectedStrategy"
            class="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-secondary)] px-3 py-2.5 text-sm text-[var(--text-primary)] transition-all focus:border-cyan-500/50 focus:outline-none focus:ring-1 focus:ring-cyan-500/20"
          >
            <option v-for="s in strategies" :key="s.value" :value="s.value">{{ s.label }}</option>
          </select>
          <p class="mt-2 text-sm text-[var(--text-secondary)]">{{ selectedStrategyDescription }}</p>
        </div>

        <!-- Preview Stats -->
        <div class="grid grid-cols-2 gap-3">
          <div class="rounded-xl border border-[var(--border)] bg-[var(--surface-secondary)] p-3">
            <p class="text-xs text-[var(--text-tertiary)]">Current Messages</p>
            <p class="text-lg font-semibold text-[var(--text-primary)]">{{ context.messages.length }}</p>
          </div>
          <div class="rounded-xl border border-[var(--border)] bg-[var(--surface-secondary)] p-3">
            <p class="text-xs text-[var(--text-tertiary)]">Current Tokens</p>
            <p class="text-lg font-semibold text-[var(--text-primary)]">{{ formatNumber(context.totalTokens) }}</p>
          </div>
          <div class="rounded-xl border border-[var(--border)] bg-[var(--surface-secondary)] p-3">
            <p class="text-xs text-[var(--text-tertiary)]">Estimated After</p>
            <p class="text-lg font-semibold text-green-400">{{ estimatedMessages }}</p>
          </div>
          <div class="rounded-xl border border-[var(--border)] bg-[var(--surface-secondary)] p-3">
            <p class="text-xs text-[var(--text-tertiary)]">Tokens Saved</p>
            <p class="text-lg font-semibold text-green-400">{{ formatNumber(estimatedTokensSaved) }}</p>
          </div>
        </div>

        <!-- Options -->
        <div class="space-y-3">
          <label class="flex cursor-pointer items-center justify-between">
            <div>
              <p class="text-sm font-medium text-[var(--text-primary)]">Preserve system messages</p>
              <p class="text-xs text-[var(--text-secondary)]">Keep all system messages during compaction</p>
            </div>
            <input
              v-model="options.preserveSystem"
              type="checkbox"
              class="h-5 w-5 rounded border-[var(--border)] bg-[var(--surface-tertiary)] text-cyan-500 focus:ring-cyan-500/20"
            />
          </label>

          <label class="flex cursor-pointer items-center justify-between">
            <div>
              <p class="text-sm font-medium text-[var(--text-primary)]">Generate summary</p>
              <p class="text-xs text-[var(--text-secondary)]">Create a summary of removed content</p>
            </div>
            <input
              v-model="options.generateSummary"
              type="checkbox"
              class="h-5 w-5 rounded border-[var(--border)] bg-[var(--surface-tertiary)] text-cyan-500 focus:ring-cyan-500/20"
            />
          </label>
        </div>

        <!-- Target Tokens (for reactive strategy) -->
        <div v-if="selectedStrategy === 'reactive'">
          <label class="mb-2 block text-sm font-medium text-[var(--text-primary)]">Target Token Count</label>
          <p class="mb-2 text-xs text-[var(--text-secondary)]">Stop compacting when token count drops below this</p>
          <input
            v-model.number="options.targetTokens"
            type="number"
            :min="1000"
            :max="context.maxTokens"
            :step="1000"
            class="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-secondary)] px-3 py-2 text-sm text-[var(--text-primary)] transition-all focus:border-cyan-500/50 focus:outline-none focus:ring-1 focus:ring-cyan-500/20"
          />
        </div>

        <!-- Preserve Recent -->
        <div>
          <label class="mb-2 block text-sm font-medium text-[var(--text-primary)]">Preserve Recent Messages</label>
          <p class="mb-2 text-xs text-[var(--text-secondary)]">Number of recent messages to keep unchanged</p>
          <input
            v-model.number="options.preserveRecent"
            type="number"
            min="0"
            :max="Math.max(0, context.messages.length - 1)"
            class="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-secondary)] px-3 py-2 text-sm text-[var(--text-primary)] transition-all focus:border-cyan-500/50 focus:outline-none focus:ring-1 focus:ring-cyan-500/20"
          />
        </div>

        <!-- Warning -->
        <div v-if="context.usagePercent < 50" class="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3">
          <UIcon name="i-heroicons-exclamation-triangle" class="h-5 w-5 flex-shrink-0 text-amber-400" />
          <div>
            <p class="font-medium text-amber-200">Context not full</p>
            <p class="text-sm text-amber-200/70">Compaction may have limited benefit when context usage is low.</p>
          </div>
        </div>
      </div>

      <!-- Footer -->
      <div class="border-t border-[var(--border)] bg-[var(--surface-secondary)]/50 p-4">
        <div class="flex items-center justify-between">
          <button
            class="flex items-center gap-1.5 rounded-lg bg-red-500/10 px-3 py-2 text-sm font-medium text-red-400 transition-all hover:bg-red-500/20 border border-red-500/20"
            @click="showClearConfirm = true"
          >
            <UIcon name="i-heroicons-trash" class="h-4 w-4" />
            Clear All
          </button>
          <div class="flex gap-2">
            <button
              class="rounded-lg border border-[var(--border)] bg-transparent px-4 py-2 text-sm font-medium text-[var(--text-secondary)] transition-all hover:bg-[var(--surface-secondary)] hover:text-[var(--text-primary)]"
              @click="isOpen = false"
            >
              Cancel
            </button>
            <button
              class="flex items-center gap-1.5 rounded-lg bg-cyan-500 px-4 py-2 text-sm font-medium text-white transition-all hover:bg-cyan-400 hover:shadow-lg hover:shadow-cyan-500/25 disabled:cursor-not-allowed disabled:opacity-50"
              :disabled="compacting"
              @click="executeCompact"
            >
              <UIcon v-if="compacting" name="i-heroicons-arrow-path" class="h-4 w-4 animate-spin" />
              Compact Context
            </button>
          </div>
        </div>
      </div>
    </DialogContent>

    <!-- Clear Confirmation -->
    <DialogRoot :open="showClearConfirm" @update:open="showClearConfirm = $event">
      <DialogContent class="max-w-sm border border-[var(--border)] bg-[var(--surface-primary)] p-6">
        <div class="flex items-center gap-3">
          <div class="flex h-10 w-10 items-center justify-center rounded-xl bg-red-500/10">
            <UIcon name="i-heroicons-exclamation-triangle" class="h-5 w-5 text-red-400" />
          </div>
          <div>
            <DialogTitle class="text-lg font-semibold text-[var(--text-primary)]">Clear All Context?</DialogTitle>
            <p class="text-sm text-[var(--text-secondary)]">This will permanently delete all {{ context.messages.length }} messages and {{ formatNumber(context.totalTokens) }} tokens.</p>
          </div>
        </div>
        <div class="mt-4 flex justify-end gap-2">
          <button
            class="rounded-lg border border-[var(--border)] bg-transparent px-4 py-2 text-sm font-medium text-[var(--text-secondary)] transition-all hover:bg-[var(--surface-secondary)] hover:text-[var(--text-primary)]"
            @click="showClearConfirm = false"
          >
            Cancel
          </button>
          <button
            class="flex items-center gap-1.5 rounded-lg bg-red-500 px-4 py-2 text-sm font-medium text-white transition-all hover:bg-red-400 hover:shadow-lg hover:shadow-red-500/25"
            :disabled="clearing"
            @click="executeClear"
          >
            <UIcon v-if="clearing" name="i-heroicons-arrow-path" class="h-4 w-4 animate-spin" />
            Clear All
          </button>
        </div>
      </DialogContent>
    </DialogRoot>
  </DialogRoot>
</template>

<script setup lang="ts">
import {
  DialogRoot,
  DialogContent,
  DialogTitle,
} from 'reka-ui'
import type { ContextWindow, CompactStrategy } from '@mroute/core'

const props = defineProps<{
  modelValue: boolean
  context: ContextWindow
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  'compact': [strategy: string, options: Record<string, unknown>]
}>()

const isOpen = computed({
  get: () => props.modelValue,
  set: (value) => emit('update:modelValue', value)
})

// State
const compacting = ref(false)
const clearing = ref(false)
const showClearConfirm = ref(false)

const strategies = [
  { value: 'snip', label: 'Snip', description: 'Remove oldest messages to free up space. Fastest but loses context.' },
  { value: 'microcompact', label: 'Microcompact', description: 'Combine adjacent message pairs into summaries. Balanced approach.' },
  { value: 'reactive', label: 'Reactive', description: 'Automatically choose between microcompact and summary based on usage level.' },
  { value: 'summary', label: 'Summary', description: 'Generate an intelligent summary of the entire conversation. Most aggressive compaction.' },
]

const selectedStrategy = ref<CompactStrategy>('reactive')

const options = ref({
  preserveRecent: 4,
  preserveSystem: true,
  generateSummary: true,
  targetTokens: 64000,
})

// Computed
const selectedStrategyDescription = computed(() => {
  return strategies.find(s => s.value === selectedStrategy.value)?.description || ''
})

const estimatedMessages = computed(() => {
  switch (selectedStrategy.value) {
    case 'snip':
      return Math.max(1, props.context.messages.length - options.value.preserveRecent)
    case 'microcompact':
      // Roughly half the non-recent messages become summaries
      const nonRecent = Math.max(0, props.context.messages.length - options.value.preserveRecent)
      return options.value.preserveRecent + Math.ceil(nonRecent / 2)
    case 'reactive':
    case 'summary':
      // Just recent messages + 1 summary
      return options.value.preserveRecent + 1
    default:
      return props.context.messages.length
  }
})

const estimatedTokensSaved = computed(() => {
  const avgTokensPerMsg = props.context.totalTokens / Math.max(1, props.context.messages.length)
  const messagesRemoved = Math.max(0, props.context.messages.length - estimatedMessages.value)
  return Math.floor(messagesRemoved * avgTokensPerMsg * 0.7) // 70% savings average
})

// Methods
function formatNumber(num: number): string {
  if (num >= 1000) {
    return (num / 1000).toFixed(1) + 'k'
  }
  return num.toString()
}

function executeCompact() {
  emit('compact', selectedStrategy.value, {
    preserveRecent: options.value.preserveRecent,
    preserveSystem: options.value.preserveSystem,
    generateSummary: options.value.generateSummary,
    targetTokens: options.value.targetTokens,
  })
}

async function executeClear() {
  clearing.value = true
  try {
    const response = await fetch('/api/context/clear', {
      method: 'POST',
    })
    if (!response.ok) {
      throw new Error(`Clear failed: ${response.status}`)
    }
    showClearConfirm.value = false
    isOpen.value = false
    window.location.reload()
  } catch (error) {
    console.error('Clear failed:', error)
  } finally {
    clearing.value = false
  }
}
</script>
