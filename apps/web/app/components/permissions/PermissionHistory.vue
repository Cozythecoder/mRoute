<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import type { PermissionDecisionRecord, PermissionDecision } from '@mroute/core'
import RekaCard from '../reka/layout/RekaCard.vue'
import RekaButton from '../reka/RekaButton.vue'

interface PermissionHistoryResponse {
  count: number
  history: PermissionDecisionRecord[]
}

const history = ref<PermissionDecisionRecord[]>([])
const filterDecision = ref<'all' | 'allow' | 'deny'>('all')
const limit = ref(50)
const offset = ref(0)

const filteredHistory = computed(() => {
  let filtered = history.value
  if (filterDecision.value !== 'all') {
    filtered = filtered.filter(h => h.decision === filterDecision.value)
  }
  return filtered.slice(offset.value, offset.value + limit.value)
})

function decisionColor(decision: PermissionDecision): string {
  switch (decision) {
    case 'allow': return 'badge-success'
    case 'deny': return 'badge-error'
    case 'ask': return 'badge-warning'
    default: return 'badge-neutral'
  }
}

function decisionBorderClass(decision: PermissionDecision): string {
  switch (decision) {
    case 'allow': return 'border-l-status-success'
    case 'deny': return 'border-l-status-error'
    case 'ask': return 'border-l-status-warning'
    default: return 'border-l-border'
  }
}

function decisionIconClass(decision: PermissionDecision): string {
  switch (decision) {
    case 'allow': return 'text-status-success'
    case 'deny': return 'text-status-error'
    case 'ask': return 'text-status-warning'
    default: return 'text-text-tertiary'
  }
}

function formatTime(dateString: string): string {
  const date = new Date(dateString)
  return date.toLocaleString()
}

async function fetchHistory() {
  try {
    const response = await fetch(`/api/permissions/history?limit=${limit.value * 2}`)
    if (!response.ok) {
      throw new Error(`Failed to fetch permission history: ${response.status}`)
    }
    const data = await response.json() as PermissionHistoryResponse
    history.value = data.history
  } catch (error) {
    console.error('Failed to fetch history:', error)
  }
}

onMounted(() => {
  fetchHistory()
})
</script>

<template>
  <div class="space-y-4">
    <!-- Header -->
    <div class="flex items-center justify-between">
      <h3 class="font-semibold text-text-primary">Decision History</h3>
      <div class="flex items-center gap-2">
        <select
          v-model="filterDecision"
          class="input-base w-auto text-sm py-1.5 px-3"
        >
          <option value="all">All</option>
          <option value="allow">Allowed</option>
          <option value="deny">Denied</option>
        </select>
        <RekaButton variant="secondary" size="sm" @click="fetchHistory">
          <svg class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
          </svg>
          Refresh
        </RekaButton>
      </div>
    </div>

    <!-- Empty State -->
    <RekaCard v-if="filteredHistory.length === 0" variant="outlined">
      <div class="py-8 text-center text-text-tertiary">
        <svg class="mx-auto mb-2 h-12 w-12" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
        <p class="text-text-secondary">No decision history</p>
        <p class="mt-1 text-xs">Permission decisions will appear here</p>
      </div>
    </RekaCard>

    <!-- History Table -->
    <div v-else class="border border-border rounded-lg overflow-hidden">
      <table class="w-full">
        <thead>
          <tr class="border-b border-border bg-surface-secondary">
            <th class="text-left py-3 px-4 text-xs font-medium text-text-tertiary uppercase tracking-wider">Decision</th>
            <th class="text-left py-3 px-4 text-xs font-medium text-text-tertiary uppercase tracking-wider">Tool</th>
            <th class="text-left py-3 px-4 text-xs font-medium text-text-tertiary uppercase tracking-wider">Mode</th>
            <th class="text-left py-3 px-4 text-xs font-medium text-text-tertiary uppercase tracking-wider">Time</th>
            <th class="text-center py-3 px-4 text-xs font-medium text-text-tertiary uppercase tracking-wider">Status</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="record in filteredHistory"
            :key="record.id"
            class="border-b border-border last:border-0 hover:bg-surface-secondary/50 transition-colors border-l-4"
            :class="decisionBorderClass(record.decision)"
          >
            <td class="py-3 px-4">
              <span :class="['badge', decisionColor(record.decision)]">
                {{ record.decision }}
              </span>
            </td>
            <td class="py-3 px-4">
              <span class="badge badge-neutral">{{ record.tool }}</span>
            </td>
            <td class="py-3 px-4 text-sm text-text-secondary">
              {{ record.mode }}
            </td>
            <td class="py-3 px-4 text-xs text-text-tertiary">
              {{ formatTime(record.timestamp) }}
            </td>
            <td class="py-3 px-4 text-center">
              <svg
                v-if="record.decision === 'allow'"
                class="h-5 w-5 mx-auto text-status-success"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <svg
                v-else-if="record.decision === 'deny'"
                class="h-5 w-5 mx-auto text-status-error"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2m7-2a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <svg
                v-else-if="record.decision === 'ask'"
                class="h-5 w-5 mx-auto text-status-warning"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8.228 9c.549-1.165 2.03-2 3.772-2 2.21 0 4 1.343 4 3 0 1.4-1.278 2.575-3.006 2.907-.542.104-.994.54-.994 1.093m0 3h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <svg
                v-else
                class="h-5 w-5 mx-auto text-text-tertiary"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M20 12H4" />
              </svg>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- Pagination -->
    <div v-if="history.length > limit" class="flex items-center justify-center gap-2">
      <RekaButton
        variant="secondary"
        size="sm"
        :disabled="offset === 0"
        @click="offset = Math.max(0, offset - limit)"
      >
        Previous
      </RekaButton>
      <span class="text-sm text-text-tertiary">
        {{ offset + 1 }} - {{ Math.min(offset + limit, history.length) }} of {{ history.length }}
      </span>
      <RekaButton
        variant="secondary"
        size="sm"
        :disabled="offset + limit >= history.length"
        @click="offset = offset + limit"
      >
        Next
      </RekaButton>
    </div>
  </div>
</template>
