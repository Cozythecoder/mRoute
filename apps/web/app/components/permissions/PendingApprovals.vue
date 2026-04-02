<script setup lang="ts">
import {
  DialogRoot,
  DialogPortal,
  DialogOverlay,
  DialogContent,
  DialogTitle,
} from 'reka-ui'
import { ref, computed, onMounted, onUnmounted } from 'vue'
import type { PendingApproval } from '@mroute/core'
import RekaCard from '../reka/layout/RekaCard.vue'
import RekaButton from '../reka/RekaButton.vue'

interface PendingApprovalsResponse {
  count: number
  pending: PendingApproval[]
}

const pending = ref<PendingApproval[]>([])
const applyToSession = ref<Record<string, boolean>>({})
const showClearModal = ref(false)
const clearing = ref(false)

async function submitDecision(payload: {
  approvalId: string
  decision: 'approve' | 'deny' | 'cancel'
  applyToSession?: boolean
}) {
  const response = await fetch('/api/permissions/decision', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  })

  if (!response.ok) {
    throw new Error(`Failed to update approval: ${response.status}`)
  }
}

async function fetchPending() {
  try {
    const response = await fetch('/api/permissions/pending')
    if (!response.ok) {
      throw new Error(`Failed to fetch pending approvals: ${response.status}`)
    }
    const data = await response.json() as PendingApprovalsResponse
    pending.value = data.pending

    // Initialize applyToSession for new items
    for (const approval of pending.value) {
      if (!(approval.id in applyToSession.value)) {
        applyToSession.value[approval.id] = false
      }
    }
  } catch (error) {
    console.error('Failed to fetch pending approvals:', error)
  }
}

function hasArguments(approval: PendingApproval): boolean {
  return approval.request.arguments && Object.keys(approval.request.arguments).length > 0
}

function formatArguments(approval: PendingApproval): string {
  return JSON.stringify(approval.request.arguments, null, 2)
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

async function approveApproval(id: string) {
  try {
    await submitDecision({
      approvalId: id,
      decision: 'approve',
      applyToSession: applyToSession.value[id],
    })

    useToast().add({
      title: 'Approved',
      description: 'Permission request has been approved',
      color: 'success',
    })

    await fetchPending()
  } catch (error) {
    useToast().add({
      title: 'Error',
      description: error instanceof Error ? error.message : 'Failed to approve',
      color: 'error',
    })
  }
}

async function denyApproval(id: string) {
  try {
    await submitDecision({
      approvalId: id,
      decision: 'deny',
      applyToSession: applyToSession.value[id],
    })

    useToast().add({
      title: 'Denied',
      description: 'Permission request has been denied',
      color: 'error',
    })

    await fetchPending()
  } catch (error) {
    useToast().add({
      title: 'Error',
      description: error instanceof Error ? error.message : 'Failed to deny',
      color: 'error',
    })
  }
}

async function cancelApproval(id: string) {
  try {
    await submitDecision({
      approvalId: id,
      decision: 'cancel',
    })

    useToast().add({
      title: 'Cancelled',
      description: 'Permission request has been cancelled',
      color: 'neutral',
    })

    await fetchPending()
  } catch (error) {
    useToast().add({
      title: 'Error',
      description: error instanceof Error ? error.message : 'Failed to cancel',
      color: 'error',
    })
  }
}

function confirmClearAll() {
  showClearModal.value = true
}

async function clearAll() {
  clearing.value = true
  try {
    // Cancel all pending approvals one by one
    const promises = pending.value.map(a => submitDecision({
      approvalId: a.id,
      decision: 'cancel',
    }))

    await Promise.all(promises)

    useToast().add({
      title: 'Cleared',
      description: `Cancelled ${pending.value.length} pending approvals`,
      color: 'neutral',
    })

    await fetchPending()
    showClearModal.value = false
  } catch (error) {
    useToast().add({
      title: 'Error',
      description: error instanceof Error ? error.message : 'Failed to clear approvals',
      color: 'error',
    })
  } finally {
    clearing.value = false
  }
}

// Poll for updates every 5 seconds
let interval: ReturnType<typeof setInterval>
onMounted(() => {
  fetchPending()
  interval = setInterval(fetchPending, 5000)
})

onUnmounted(() => {
  clearInterval(interval)
})
</script>

<template>
  <div class="space-y-4">
    <!-- Header -->
    <div class="flex items-center justify-between">
      <h3 class="font-semibold text-text-primary">Pending Approvals</h3>
      <div class="flex items-center gap-2">
        <span class="badge badge-warning">{{ pending.length }} pending</span>
        <RekaButton
          v-if="pending.length > 0"
          variant="ghost"
          size="sm"
          @click="confirmClearAll"
        >
          <svg class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
          </svg>
          Clear All
        </RekaButton>
      </div>
    </div>

    <!-- Empty State -->
    <RekaCard v-if="pending.length === 0" variant="outlined">
      <div class="py-8 text-center text-text-tertiary">
        <svg class="mx-auto mb-2 h-12 w-12 text-status-success" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
        <p class="text-text-secondary">No pending approvals</p>
        <p class="mt-1 text-xs">All permission requests have been handled</p>
      </div>
    </RekaCard>

    <!-- Pending List -->
    <div v-else class="space-y-2">
      <RekaCard
        v-for="approval in pending"
        :key="approval.id"
        variant="default"
        class="border-l-4 border-l-status-warning"
      >
        <div class="space-y-3">
          <!-- Header -->
          <div class="flex items-start justify-between">
            <div class="flex items-center gap-2 flex-wrap">
              <span class="badge badge-warning">{{ approval.request.tool }}</span>
              <span class="text-xs text-text-tertiary">
                {{ formatTime(approval.requestedAt) }}
              </span>
              <span v-if="approval.autoExpireAt" class="text-xs text-status-error">
                Expires {{ formatTime(approval.autoExpireAt) }}
              </span>
            </div>
            <button
              class="p-1 rounded hover:bg-surface-tertiary text-text-tertiary hover:text-text-primary transition-colors"
              @click="cancelApproval(approval.id)"
            >
              <svg class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          <!-- Description -->
          <p class="text-sm text-text-secondary">{{ approval.request.description }}</p>

          <!-- Context -->
          <div v-if="approval.request.context" class="flex flex-wrap gap-2 text-xs">
            <span
              v-if="approval.request.context.cwd"
              class="badge badge-neutral"
            >
              {{ approval.request.context.cwd }}
            </span>
            <span
              v-if="approval.request.context.file"
              class="badge badge-neutral"
            >
              {{ approval.request.context.file }}
            </span>
          </div>

          <!-- Arguments Preview -->
          <div v-if="hasArguments(approval)" class="rounded-lg bg-surface-tertiary p-2">
            <pre class="max-h-24 overflow-auto text-xs text-text-secondary">{{ formatArguments(approval) }}</pre>
          </div>

          <!-- Actions -->
          <div class="flex items-center justify-between gap-2 pt-2 border-t border-border">
            <label class="flex items-center gap-2 cursor-pointer">
              <input
                v-model="applyToSession[approval.id]"
                type="checkbox"
                class="rounded border-border bg-surface-secondary text-accent-primary focus:ring-accent-primary/50"
              />
              <span class="text-xs text-text-secondary">Apply to session</span>
            </label>
            <div class="flex gap-2">
              <RekaButton variant="secondary" size="sm" @click="denyApproval(approval.id)">
                Deny
              </RekaButton>
              <RekaButton
                size="sm"
                class="bg-status-warning hover:bg-status-warning/90 text-surface-primary"
                @click="approveApproval(approval.id)"
              >
                <svg class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
                </svg>
                Approve
              </RekaButton>
            </div>
          </div>
        </div>
      </RekaCard>
    </div>

    <!-- Clear All Confirmation Dialog -->
    <DialogRoot v-model:open="showClearModal">
      <DialogRootPortal>
        <DialogRootOverlay class="fixed inset-0 z-50 bg-surface-primary/80 backdrop-blur-sm" />
        <DialogContent class="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-50 w-full max-w-md p-6 bg-surface-secondary border border-border rounded-xl shadow-2xl">
          <DialogTitle class="text-lg font-semibold text-status-error mb-4">
            Clear All Pending Approvals
          </DialogTitle>

          <p class="text-text-secondary mb-6">
            Are you sure you want to clear all {{ pending.length }} pending approval requests? This will cancel them, not deny them.
          </p>

          <div class="flex justify-end gap-2">
            <RekaButton variant="secondary" @click="showClearModal = false">
              Cancel
            </RekaButton>
            <RekaButton variant="danger" :loading="clearing" @click="clearAll">
              Clear All
            </RekaButton>
          </div>
        </DialogContent>
      </DialogPortal>
    </DialogRoot>
  </div>
</template>
