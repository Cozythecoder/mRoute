<!--
  ConfigDiff.vue - Settings change diff viewer component
  Redesigned with modern enterprise glassmorphism aesthetics
  Dark theme: bg #0a0a0f, glass rgba(17,17,25,0.6), cyan accent #06b6d4
-->
<script setup lang="ts">
import RekaCard from '../reka/layout/RekaCard.vue'
import type { SettingsChange } from '~/types/settings'

const props = defineProps<{
  changes: SettingsChange[]
}>()

const emit = defineEmits<{
  (e: 'revert', key: string): void
}>()

// Format value for display
function formatValue(value: unknown): string {
  if (value === undefined) return '(undefined)'
  if (value === null) return '(null)'
  if (typeof value === 'boolean') return value ? 'true' : 'false'
  if (typeof value === 'object') {
    if (Array.isArray(value)) {
      if (value.length === 0) return '[]'
      if (value.every(v => typeof v === 'string')) {
        return `[${value.join(', ')}]`
      }
      return `[${value.length} items]`
    }
    return JSON.stringify(value)
  }
  return String(value)
}

// Get color for value type (for syntax highlighting effect)
function getValueColor(value: unknown): string {
  if (value === null || value === undefined) return 'text-[var(--text-tertiary)]'
  if (typeof value === 'boolean') return 'text-purple-400'
  if (typeof value === 'number') return 'text-cyan-400'
  if (typeof value === 'string') return 'text-green-400'
  return 'text-[var(--text-secondary)]'
}
</script>

<template>
  <RekaCard variant="outlined" padding="md">
    <div class="mb-4 flex items-center justify-between">
      <h4 class="font-medium text-[var(--text-primary)] flex items-center gap-2">
        <UIcon name="i-heroicons-document-text" class="h-5 w-5 text-cyan-400" />
        Pending Changes
      </h4>
      <span class="rounded-full bg-cyan-500/10 px-2.5 py-0.5 text-xs font-medium text-cyan-400 border border-cyan-500/20">
        {{ changes.length }} change{{ changes.length === 1 ? '' : 's' }}
      </span>
    </div>

    <div class="space-y-2">
      <div
        v-for="change in changes"
        :key="change.key"
        class="diff-item relative overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--surface-secondary)] p-3 transition-all hover:border-cyan-500/30"
      >
        <!-- Gradient indicator -->
        <div class="absolute left-0 top-0 bottom-0 w-1 bg-gradient-to-b from-red-500/50 to-green-500/50" />

        <div class="flex items-center justify-between gap-4 pl-3">
          <div class="flex-1 min-w-0">
            <code class="text-sm font-mono text-cyan-400">{{ change.key }}</code>
          </div>
          <button
            type="button"
            class="flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-[var(--text-tertiary)] transition-colors hover:bg-[var(--surface-tertiary)] hover:text-[var(--text-primary)]"
            @click="emit('revert', change.key)"
          >
            <UIcon name="i-heroicons-arrow-path" class="h-3 w-3" />
            Revert
          </button>
        </div>

        <div class="mt-2 grid gap-1.5 pl-3 text-sm font-mono">
          <!-- Old Value -->
          <div class="flex items-start gap-2 rounded-lg bg-red-500/10 p-2 border border-red-500/20">
            <span class="text-red-400 font-bold select-none">-</span>
            <span class="truncate text-red-300/80" :title="formatValue(change.oldValue)" :class="getValueColor(change.oldValue)">
              {{ formatValue(change.oldValue) }}
            </span>
          </div>

          <!-- New Value -->
          <div class="flex items-start gap-2 rounded-lg bg-green-500/10 p-2 border border-green-500/20">
            <span class="text-green-400 font-bold select-none">+</span>
            <span class="truncate text-green-300/80" :title="formatValue(change.newValue)" :class="getValueColor(change.newValue)">
              {{ formatValue(change.newValue) }}
            </span>
          </div>
        </div>
      </div>
    </div>

    <!-- Empty State -->
    <div
      v-if="changes.length === 0"
      class="flex flex-col items-center justify-center py-8 text-[var(--text-secondary)]"
    >
      <div class="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--surface-tertiary)]">
        <UIcon name="i-heroicons-check-circle" class="h-5 w-5 text-green-400" />
      </div>
      <p class="mt-2 text-sm">No pending changes</p>
    </div>
  </RekaCard>
</template>
