<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from 'vue'
import type { PermissionMode, PermissionModeConfig, PermissionRule } from '@mroute/core'
import RekaCard from '../reka/layout/RekaCard.vue'

interface PermissionModeSummary extends PermissionModeConfig {
  id: PermissionMode
  isActive: boolean
}

interface PermissionModesResponse {
  current: PermissionMode
  modes: PermissionModeSummary[]
}

interface PermissionRulesResponse {
  count: number
  rules: PermissionRule[]
}

interface PermissionPendingResponse {
  count: number
}

interface PermissionHistoryRecord {
  timestamp?: string
}

interface PermissionHistoryResponse {
  count: number
  history: PermissionHistoryRecord[]
}

const selectedMode = ref<PermissionMode>('default')
const rules = ref<PermissionRule[]>([])
const pendingCount = ref(0)
const todayDecisions = ref(0)
const currentModeConfig = ref<PermissionModeConfig | null>(null)

const modeOptions = computed(() => [
  {
    value: 'default',
    label: 'Default',
    description: 'Ask for permission when using dangerous tools',
  },
  {
    value: 'acceptEdits',
    label: 'Accept Edits',
    description: 'Auto-accept file edits, ask for other dangerous operations',
  },
  {
    value: 'bypassPermissions',
    label: 'Bypass Permissions',
    description: 'Ask only once per session for each type of operation',
  },
  {
    value: 'dontAsk',
    label: "Don't Ask",
    description: 'Fully automatic - dangerous!',
  },
  {
    value: 'plan',
    label: 'Plan Mode',
    description: 'Require plan approval before any changes',
  },
  {
    value: 'auto',
    label: 'Auto',
    description: 'Auto mode with AI classifier for risk assessment',
  },
  {
    value: 'bubble',
    label: 'Bubble',
    description: 'Bubble up all permission requests to the user',
  },
])

async function fetchModes() {
  try {
    const response = await fetch('/api/permissions/modes')
    if (!response.ok) {
      throw new Error(`Failed to fetch permission modes: ${response.status}`)
    }
    const data = await response.json() as PermissionModesResponse
    selectedMode.value = data.current
    const modeData = data.modes.find(mode => mode.id === data.current)
    currentModeConfig.value = modeData || null
  } catch (error) {
    console.error('Failed to fetch permission modes:', error)
  }
}

async function fetchRules() {
  try {
    const response = await fetch('/api/permissions/rules')
    if (!response.ok) {
      throw new Error(`Failed to fetch permission rules: ${response.status}`)
    }
    const data = await response.json() as PermissionRulesResponse
    rules.value = data.rules ?? []
  } catch (error) {
    console.error('Failed to fetch rules:', error)
  }
}

async function fetchPending() {
  try {
    const response = await fetch('/api/permissions/pending')
    if (!response.ok) {
      throw new Error(`Failed to fetch pending approvals: ${response.status}`)
    }
    const data = await response.json() as PermissionPendingResponse
    pendingCount.value = data.count
  } catch (error) {
    console.error('Failed to fetch pending:', error)
  }
}

async function fetchHistory() {
  try {
    const response = await fetch('/api/permissions/history?limit=100')
    if (!response.ok) {
      throw new Error(`Failed to fetch permission history: ${response.status}`)
    }
    const data = await response.json() as PermissionHistoryResponse
    const today = new Date().toISOString().split('T')[0] ?? ''
    todayDecisions.value = data.history.filter(h => h.timestamp && h.timestamp.startsWith(today)).length
  } catch (error) {
    console.error('Failed to fetch history:', error)
  }
}

async function onModeChange() {
  try {
    const response = await fetch('/api/permissions/mode', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ mode: selectedMode.value }),
    })
    if (!response.ok) {
      throw new Error(`Failed to update permission mode: ${response.status}`)
    }

    // Update current mode config
    const modeData = modeOptions.value.find(m => m.value === selectedMode.value)
    if (modeData) {
      currentModeConfig.value = {
        mode: selectedMode.value,
        description: modeData.description,
      }
    }

    useToast().add({
      title: 'Mode Updated',
      description: `Permission mode set to "${selectedMode.value}"`,
      color: 'success',
    })
  } catch (error) {
    useToast().add({
      title: 'Error',
      description: error instanceof Error ? error.message : 'Failed to update mode',
      color: 'error',
    })
    // Revert selection
    fetchModes()
  }
}

// Initial load
onMounted(() => {
  fetchModes()
  fetchRules()
  fetchPending()
  fetchHistory()
})

// Refresh every 30 seconds
let interval: ReturnType<typeof setInterval>
onMounted(() => {
  interval = setInterval(() => {
    fetchPending()
    fetchHistory()
  }, 30000)
})

onUnmounted(() => {
  clearInterval(interval)
})
</script>

<template>
  <div class="space-y-6">
    <!-- Mode Selection -->
    <RekaCard>
      <template #header>
        <div class="flex items-center gap-2">
          <svg class="h-5 w-5 text-accent-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
          </svg>
          <h3 class="font-semibold text-text-primary">Permission Mode</h3>
        </div>
      </template>

      <div class="space-y-4">
        <p class="text-sm text-text-secondary">
          Select how mRoute should handle permission requests from AI tools.
        </p>

        <div class="space-y-2">
          <label
            v-for="option in modeOptions"
            :key="option.value"
            class="flex items-start gap-3 p-3 rounded-lg border border-border cursor-pointer transition-colors hover:bg-surface-secondary"
            :class="selectedMode === option.value ? 'bg-surface-secondary border-accent-primary' : 'bg-surface-primary'"
          >
            <input
              v-model="selectedMode"
              type="radio"
              :value="option.value"
              class="mt-1 h-4 w-4 text-accent-primary border-border bg-surface-secondary focus:ring-accent-primary/50"
              @change="onModeChange"
            />
            <div class="flex-1">
              <div class="font-medium text-text-primary">{{ option.label }}</div>
              <div class="text-xs text-text-tertiary">{{ option.description }}</div>
            </div>
          </label>
        </div>

        <div
          v-if="selectedMode === 'dontAsk'"
          class="p-4 rounded-lg bg-status-error/10 border border-status-error/20"
        >
          <div class="flex gap-3">
            <svg class="h-5 w-5 text-status-error flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
            <div>
              <div class="font-medium text-status-error">Dangerous Mode</div>
              <p class="text-sm text-text-secondary">This mode allows all operations without confirmation. Use with caution!</p>
            </div>
          </div>
        </div>
      </div>
    </RekaCard>

    <!-- Quick Stats -->
    <div class="grid gap-4 sm:grid-cols-3">
      <RekaCard>
        <div class="flex items-center justify-between">
          <div>
            <p class="text-sm text-text-tertiary">Active Rules</p>
            <p class="text-2xl font-bold text-text-primary">{{ rules.length }}</p>
          </div>
          <svg class="h-8 w-8 text-text-tertiary" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 6h16M4 10h16M4 14h16M4 18h16" />
          </svg>
        </div>
      </RekaCard>

      <RekaCard>
        <div class="flex items-center justify-between">
          <div>
            <p class="text-sm text-text-tertiary">Pending</p>
            <p class="text-2xl font-bold text-status-warning">{{ pendingCount }}</p>
          </div>
          <svg class="h-8 w-8 text-status-warning" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
        </div>
      </RekaCard>

      <RekaCard>
        <div class="flex items-center justify-between">
          <div>
            <p class="text-sm text-text-tertiary">Today's Decisions</p>
            <p class="text-2xl font-bold text-status-success">{{ todayDecisions }}</p>
          </div>
          <svg class="h-8 w-8 text-status-success" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
        </div>
      </RekaCard>
    </div>

    <!-- Current Mode Details -->
    <RekaCard v-if="currentModeConfig">
      <template #header>
        <h4 class="font-semibold text-text-primary">Current Mode: {{ currentModeConfig.mode }}</h4>
      </template>

      <div class="space-y-3">
        <p class="text-sm text-text-secondary">{{ currentModeConfig.description }}</p>

        <div v-if="currentModeConfig.autoAccept?.length" class="space-y-1">
          <span class="text-xs font-medium text-status-success">Auto-accepts:</span>
          <div class="flex flex-wrap gap-2">
            <span
              v-for="tool in currentModeConfig.autoAccept"
              :key="tool"
              class="badge badge-success"
            >
              {{ tool }}
            </span>
          </div>
        </div>

        <div v-if="currentModeConfig.autoDeny?.length" class="space-y-1">
          <span class="text-xs font-medium text-status-error">Auto-denies:</span>
          <div class="flex flex-wrap gap-2">
            <span
              v-for="tool in currentModeConfig.autoDeny"
              :key="tool"
              class="badge badge-error"
            >
              {{ tool }}
            </span>
          </div>
        </div>

        <div class="flex items-center gap-2 pt-2">
          <svg
            v-if="currentModeConfig.requireConfirmation"
            class="h-4 w-4 text-status-success"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
          </svg>
          <svg
            v-else
            class="h-4 w-4 text-status-warning"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 11V7a4 4 0 118 0m-4 8v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2z" />
          </svg>
          <span class="text-sm text-text-secondary">
            {{ currentModeConfig.requireConfirmation ? 'Confirmation required' : 'No confirmation required' }}
          </span>
        </div>
      </div>
    </RekaCard>
  </div>
</template>
