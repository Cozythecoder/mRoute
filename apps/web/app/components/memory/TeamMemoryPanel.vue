<script setup lang="ts">
import { ref, computed } from 'vue'
import {
  DialogRoot,
  DialogPortal,
  DialogOverlay,
  DialogContent,
  DialogTitle,
  DialogClose
} from 'reka-ui'
import RekaButton from '../reka/RekaButton.vue'
import RekaInput from '../reka/RekaInput.vue'
import MemoryList from './MemoryList.vue'
import type { TeamMemorySync } from '@mroute/core'
import type { AppMemory } from '~/types/memory'

interface Props {
  projectPath?: string
  initialRemoteUrl?: string
}

const props = defineProps<Props>()

const loading = ref(false)
const syncing = ref(false)
const memories = ref<AppMemory[]>([])
const remoteUrl = ref(props.initialRemoteUrl || '')

const syncStatus = ref<TeamMemorySync>({
  lastSyncAt: new Date(0),
  syncStatus: 'idle',
  pendingPulls: 0,
  pendingPushes: 0,
  conflicts: 0
})

const lastSyncResult = ref<{ pulled: number; pushed: number } | null>(null)
const showSettings = ref(false)

const settings = ref({
  remoteUrl: props.initialRemoteUrl || '',
  autoSync: false,
  syncInterval: 5,
  conflictResolution: 'merge' as 'local' | 'remote' | 'merge'
})

const conflictOptions = [
  { value: 'merge', label: 'Merge (default)' },
  { value: 'local', label: 'Keep local' },
  { value: 'remote', label: 'Keep remote' }
]

const statusConfig: Record<string, { color: string; icon: string; label: string }> = {
  idle: { color: 'text-slate-400 bg-slate-400/10', icon: 'M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z', label: 'Idle' },
  syncing: { color: 'text-accent-primary bg-accent-primary/10', icon: 'M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15', label: 'Syncing' },
  error: { color: 'text-status-error bg-status-error/10', icon: 'M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z', label: 'Error' },
  connected: { color: 'text-emerald-400 bg-emerald-400/10', icon: 'M5 13l4 4L19 7', label: 'Connected' }
}

const statusInfo = computed(() => statusConfig[syncStatus.value.syncStatus] || statusConfig.idle)

const formattedLastSync = computed(() => {
  const date = syncStatus.value.lastSyncAt
  if (!date || date.getTime() === 0) return 'Never'

  const d = new Date(date)
  const now = new Date()
  const diff = now.getTime() - d.getTime()
  const minutes = Math.floor(diff / 60000)
  const hours = Math.floor(diff / 3600000)
  const days = Math.floor(diff / 86400000)

  if (minutes < 1) return 'Just now'
  if (minutes < 60) return `${minutes}m ago`
  if (hours < 24) return `${hours}h ago`
  return `${days}d ago`
})

const hasPendingChanges = computed(() =>
  syncStatus.value.pendingPulls > 0 || syncStatus.value.pendingPushes > 0
)

const hasConflicts = computed(() => syncStatus.value.conflicts > 0)

const loadTeamMemories = async () => {
  loading.value = true
  try {
    const params = new URLSearchParams()
    if (props.projectPath) params.append('project', props.projectPath)
    if (remoteUrl.value) params.append('remoteUrl', remoteUrl.value)

    const response = await fetch(`/api/memory/team?${params}`)
    const data = await response.json()

    memories.value = data.memories || []
    syncStatus.value = data.syncStatus
    remoteUrl.value = data.config?.remoteUrl || remoteUrl.value
  } catch (error) {
    console.error('Failed to load team memories:', error)
  } finally {
    loading.value = false
  }
}

const sync = async () => {
  syncing.value = true
  try {
    const response = await fetch('/api/memory/team/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        direction: 'sync',
        projectPath: props.projectPath,
        remoteUrl: remoteUrl.value,
        resolveConflicts: settings.value.conflictResolution
      })
    })

    const result = await response.json()
    lastSyncResult.value = { pulled: result.pulled, pushed: result.pushed }

    await loadTeamMemories()
  } catch (error) {
    console.error('Failed to sync:', error)
  } finally {
    syncing.value = false
  }
}

const pull = async () => {
  syncing.value = true
  try {
    const response = await fetch('/api/memory/team/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        direction: 'pull',
        projectPath: props.projectPath,
        remoteUrl: remoteUrl.value
      })
    })

    const result = await response.json()
    lastSyncResult.value = { pulled: result.pulled, pushed: 0 }

    await loadTeamMemories()
  } catch (error) {
    console.error('Failed to pull:', error)
  } finally {
    syncing.value = false
  }
}

const push = async () => {
  syncing.value = true
  try {
    const response = await fetch('/api/memory/team/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        direction: 'push',
        projectPath: props.projectPath,
        remoteUrl: remoteUrl.value
      })
    })

    const result = await response.json()
    lastSyncResult.value = { pulled: 0, pushed: result.pushed }

    await loadTeamMemories()
  } catch (error) {
    console.error('Failed to push:', error)
  } finally {
    syncing.value = false
  }
}

const resolveConflicts = async () => {
  syncing.value = true
  try {
    await fetch('/api/memory/team/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        direction: 'sync',
        projectPath: props.projectPath,
        remoteUrl: remoteUrl.value,
        resolveConflicts: settings.value.conflictResolution
      })
    })

    await loadTeamMemories()
  } catch (error) {
    console.error('Failed to resolve conflicts:', error)
  } finally {
    syncing.value = false
  }
}

const saveSettings = () => {
  remoteUrl.value = settings.value.remoteUrl
  localStorage.setItem('team-memory-settings', JSON.stringify(settings.value))
  showSettings.value = false

  if (settings.value.autoSync) {
    sync()
  }
}

onMounted(() => {
  const saved = localStorage.getItem('team-memory-settings')
  if (saved) {
    const parsed = JSON.parse(saved)
    settings.value = { ...settings.value, ...parsed }
    remoteUrl.value = settings.value.remoteUrl
  }
  loadTeamMemories()
})
</script>

<template>
  <div class="h-full flex flex-col">
    <!-- Header -->
    <div class="flex items-center justify-between mb-6">
      <div class="flex items-center gap-3">
        <div class="w-10 h-10 rounded-xl bg-surface-secondary border border-border flex items-center justify-center">
          <svg class="w-5 h-5 text-emerald-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
          </svg>
        </div>
        <div>
          <div class="flex items-center gap-2">
            <h3 class="text-lg font-semibold text-text-primary">Team Memory</h3>
            <span v-if="memories.length > 0" class="px-2 py-0.5 text-xs font-medium bg-surface-tertiary text-text-secondary rounded-full">
              {{ memories.length }}
            </span>
          </div>
          <p class="text-sm text-text-tertiary">Share and sync memories with your team</p>
        </div>
      </div>

      <div class="flex items-center gap-2">
        <button
          class="p-2 rounded-lg text-text-tertiary hover:text-text-primary hover:bg-surface-secondary transition-colors"
          title="Settings"
          @click="showSettings = true"
        >
          <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
          </svg>
        </button>
        <RekaButton
          :variant="syncStatus.syncStatus === 'error' ? 'danger' : 'primary'"
          :loading="syncing"
          @click="sync"
        >
          <svg v-if="!syncing" class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
          </svg>
          Sync
        </RekaButton>
      </div>
    </div>

    <!-- Sync Status Card -->
    <div class="mb-4 rounded-xl border border-border bg-surface-secondary p-4">
      <div class="flex items-center justify-between">
        <div class="flex items-center gap-3">
          <div :class="['w-10 h-10 rounded-xl flex items-center justify-center', statusInfo.color]">
            <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" :d="statusInfo.icon" />
            </svg>
          </div>
          <div>
            <p class="text-sm font-medium text-text-primary">{{ statusInfo.label }}</p>
            <p class="text-xs text-text-tertiary">Last sync: {{ formattedLastSync }}</p>
          </div>
        </div>

        <div class="flex items-center gap-4">
          <!-- Pending Changes -->
          <div v-if="hasPendingChanges" class="flex items-center gap-3 text-sm">
            <span v-if="syncStatus.pendingPulls > 0" class="flex items-center gap-1 text-accent-primary">
              <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 14l-7 7m0 0l-7-7m7 7V3" />
              </svg>
              {{ syncStatus.pendingPulls }} to pull
            </span>
            <span v-if="syncStatus.pendingPushes > 0" class="flex items-center gap-1 text-emerald-400">
              <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 10l7-7m0 0l7 7m-7-7v18" />
              </svg>
              {{ syncStatus.pendingPushes }} to push
            </span>
          </div>
        </div>
      </div>

      <!-- Conflicts Alert -->
      <div v-if="hasConflicts" class="mt-3 flex items-center justify-between rounded-lg bg-amber-500/10 border border-amber-500/20 p-3">
        <div class="flex items-center gap-2 text-amber-400">
          <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
          </svg>
          <span class="text-sm font-medium">{{ syncStatus.conflicts }} conflict{{ syncStatus.conflicts === 1 ? '' : 's' }} need resolution</span>
        </div>
        <RekaButton variant="secondary" size="sm" @click="resolveConflicts">
          Resolve
        </RekaButton>
      </div>

      <!-- Remote URL -->
      <div v-if="remoteUrl" class="mt-3 pt-3 border-t border-border">
        <div class="flex items-center gap-2 text-sm">
          <span class="text-text-tertiary">Remote:</span>
          <code class="px-2 py-1 bg-surface-tertiary rounded text-xs text-text-secondary truncate max-w-xs">
            {{ remoteUrl }}
          </code>
        </div>
      </div>
    </div>

    <!-- Action Bar -->
    <div class="flex items-center justify-between mb-4">
      <div class="flex items-center gap-2">
        <RekaButton variant="secondary" size="sm" :loading="syncing" @click="pull">
          <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 14l-7 7m0 0l-7-7m7 7V3" />
          </svg>
          Pull
        </RekaButton>
        <RekaButton variant="secondary" size="sm" :loading="syncing" @click="push">
          <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 10l7-7m0 0l7 7m-7-7v18" />
          </svg>
          Push
        </RekaButton>
      </div>

      <p v-if="lastSyncResult" class="text-xs text-text-tertiary">
        Last: {{ lastSyncResult.pulled }} pulled, {{ lastSyncResult.pushed }} pushed
      </p>
    </div>

    <!-- Memory List -->
    <div class="flex-1 overflow-auto">
      <MemoryList
        :memories="memories"
        :loading="loading"
        empty-title="No team memories yet"
        empty-description="Sync with your team to share memories"
      />
    </div>

    <!-- Settings Dialog -->
    <DialogRoot v-model:open="showSettings">
      <DialogRootPortal>
        <DialogRootOverlay class="fixed inset-0 z-50 bg-surface-primary/80 backdrop-blur-sm" />
        <DialogContent class="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-50 w-full max-w-md p-6 bg-surface-secondary border border-border rounded-xl shadow-2xl focus:outline-none">
          <DialogTitle class="text-lg font-semibold text-text-primary mb-4">
            Team Memory Settings
          </DialogTitle>

          <div class="space-y-4">
            <RekaInput
              v-model="settings.remoteUrl"
              label="Remote URL"
              placeholder="https://..."
              description="URL to sync team memories with"
            />

            <div class="flex items-center justify-between">
              <div>
                <p class="text-sm font-medium text-text-primary">Auto-sync</p>
                <p class="text-xs text-text-tertiary">Automatically sync at intervals</p>
              </div>
              <button
                :class="[
                  'relative w-11 h-6 rounded-full transition-colors',
                  settings.autoSync ? 'bg-accent-primary' : 'bg-surface-tertiary'
                ]"
                @click="settings.autoSync = !settings.autoSync"
              >
                <span
                  :class="[
                    'absolute top-1 left-1 w-4 h-4 rounded-full bg-white transition-transform',
                    settings.autoSync ? 'translate-x-5' : 'translate-x-0'
                  ]"
                />
              </button>
            </div>

            <div>
              <label class="block text-sm font-medium text-text-primary mb-1.5">
                Sync interval (minutes)
              </label>
              <input
                v-model.number="settings.syncInterval"
                type="number"
                min="1"
                max="60"
                class="w-full px-4 py-2 text-sm bg-surface-secondary border border-border rounded-lg text-text-primary focus:outline-none focus:ring-2 focus:ring-accent-primary/50 focus:border-accent-primary"
              />
            </div>

            <div>
              <label class="block text-sm font-medium text-text-primary mb-1.5">
                Conflict resolution
              </label>
              <select
                v-model="settings.conflictResolution"
                class="w-full px-4 py-2 text-sm bg-surface-secondary border border-border rounded-lg text-text-primary focus:outline-none focus:ring-2 focus:ring-accent-primary/50 focus:border-accent-primary"
              >
                <option v-for="opt in conflictOptions" :key="opt.value" :value="opt.value">
                  {{ opt.label }}
                </option>
              </select>
            </div>
          </div>

          <div class="mt-6 flex justify-end gap-3">
            <RekaButton variant="secondary" @click="showSettings = false">
              Cancel
            </RekaButton>
            <RekaButton variant="primary" @click="saveSettings">
              Save
            </RekaButton>
          </div>

          <DialogRootClose class="absolute top-4 right-4 p-2 rounded-lg text-text-tertiary hover:text-text-primary hover:bg-surface-tertiary transition-colors">
            <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </DialogRootClose>
        </DialogContent>
      </DialogPortal>
    </DialogRoot>
  </div>
</template>
