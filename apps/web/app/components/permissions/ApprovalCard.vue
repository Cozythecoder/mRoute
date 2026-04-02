<script setup lang="ts">
import { computed } from 'vue'
import type { PendingApproval } from '@mroute/core'
import RekaCard from '../reka/layout/RekaCard.vue'

interface Props {
  approval: PendingApproval
  showActions?: boolean
  compact?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  showActions: true,
  compact: false,
})

const emit = defineEmits<{
  approve: [id: string]
  deny: [id: string]
  cancel: [id: string]
  click: [approval: PendingApproval]
}>()

function hasArguments(): boolean {
  return props.approval.request.arguments && Object.keys(props.approval.request.arguments).length > 0
}

function formatArguments(): string {
  return JSON.stringify(props.approval.request.arguments, null, 2)
}

function formatTime(dateString: string): string {
  const date = new Date(dateString)
  const now = new Date()
  const diff = now.getTime() - date.getTime()

  if (diff < 60000) {
    return 'just now'
  } else if (diff < 3600000) {
    return `${Math.floor(diff / 60000)}m ago`
  } else if (diff < 86400000) {
    return `${Math.floor(diff / 3600000)}h ago`
  } else {
    return date.toLocaleDateString()
  }
}

function isExpiringSoon(): boolean {
  if (!props.approval.autoExpireAt) return false
  const expireAt = new Date(props.approval.autoExpireAt)
  const now = new Date()
  const diff = expireAt.getTime() - now.getTime()
  return diff < 60000 // Less than 1 minute
}
</script>

<template>
  <RekaCard
    class="border-l-4 border-l-status-warning cursor-pointer transition-all hover:border-l-accent-primary"
    :class="{ 'opacity-75': compact }"
    @click="emit('click', approval)"
  >
    <div :class="['space-y-2', compact ? 'p-3' : 'p-4']">
      <!-- Header -->
      <div class="flex items-start justify-between gap-2">
        <div class="flex items-center gap-2 flex-wrap">
          <span class="badge badge-warning text-xs">{{ approval.request.tool }}</span>
          <span class="text-xs text-text-tertiary">
            {{ formatTime(approval.requestedAt) }}
          </span>
          <span
            v-if="approval.autoExpireAt"
            class="text-xs"
            :class="isExpiringSoon() ? 'text-status-error animate-pulse' : 'text-text-tertiary'"
          >
            {{ isExpiringSoon() ? 'Expiring soon!' : `Expires ${formatTime(approval.autoExpireAt)}` }}
          </span>
        </div>
        <button
          v-if="showActions"
          class="p-1 rounded hover:bg-surface-tertiary text-text-tertiary hover:text-text-primary transition-colors"
          @click.stop="emit('cancel', approval.id)"
        >
          <svg class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </div>

      <!-- Description -->
      <p
        class="text-sm text-text-secondary"
        :class="{ 'line-clamp-2': compact }"
      >
        {{ approval.request.description }}
      </p>

      <!-- Context -->
      <div
        v-if="approval.request.context && !compact"
        class="flex flex-wrap gap-2 text-xs"
      >
        <span
          v-if="approval.request.context.cwd"
          class="badge badge-neutral"
        >
          <svg class="h-3 w-3 mr-1 inline" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z" />
          </svg>
          {{ approval.request.context.cwd }}
        </span>
        <span
          v-if="approval.request.context.file"
          class="badge badge-neutral"
        >
          <svg class="h-3 w-3 mr-1 inline" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
          </svg>
          {{ approval.request.context.file }}
        </span>
        <span
          v-if="approval.request.context.line"
          class="badge badge-neutral"
        >
          Line {{ approval.request.context.line }}
        </span>
      </div>

      <!-- Arguments Preview -->
      <div
        v-if="hasArguments() && !compact"
        class="rounded-lg bg-surface-tertiary p-2"
      >
        <pre class="max-h-24 overflow-auto text-xs text-text-secondary">{{ formatArguments() }}</pre>
      </div>

      <!-- Actions -->
      <div
        v-if="showActions"
        class="flex items-center justify-between gap-2 pt-2 border-t border-border"
        :class="{ 'mt-2': !compact }"
        @click.stop
      >
        <label class="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            class="rounded border-border bg-surface-secondary text-accent-primary focus:ring-accent-primary/50"
          />
          <span class="text-xs text-text-secondary">Apply to session</span>
        </label>
        <div class="flex gap-2">
          <button
            class="btn-secondary text-xs"
            @click="emit('deny', approval.id)"
          >
            Deny
          </button>
          <button
            class="btn-primary text-xs bg-status-warning hover:bg-status-warning/90 text-surface-primary"
            @click="emit('approve', approval.id)"
          >
            <svg class="h-3 w-3 mr-1" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
            </svg>
            Approve
          </button>
        </div>
      </div>
    </div>
  </RekaCard>
</template>
