<!--
  NotificationPanel.vue - Notification list panel for mRoute Web
  Redesigned with modern enterprise glassmorphism aesthetics
  Dark theme: bg #0a0a0f, glass rgba(17,17,25,0.6), cyan accent #06b6d4
-->
<template>
  <div class="notification-panel flex h-full flex-col overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface-primary)]">
    <!-- Glass Header -->
    <div class="relative overflow-hidden bg-gradient-to-br from-[var(--surface-secondary)] to-[var(--surface-primary)] p-4">
      <div class="absolute -right-8 -top-8 h-32 w-32 rounded-full bg-cyan-500/10 blur-3xl" />

      <div class="relative flex items-center justify-between">
        <div class="flex items-center gap-3">
          <div class="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-500/20 to-purple-500/10 border border-cyan-500/20">
            <UIcon name="i-heroicons-bell" class="h-5 w-5 text-cyan-400" />
          </div>
          <div>
            <h2 class="text-lg font-semibold text-[var(--text-primary)]">Notifications</h2>
            <p class="text-xs text-[var(--text-secondary)]">{{ unreadCount }} unread</p>
          </div>
        </div>

        <div class="flex items-center gap-2">
          <button
            v-if="unreadCount > 0"
            class="flex items-center gap-1.5 rounded-lg bg-cyan-500/10 px-2.5 py-1.5 text-xs font-medium text-cyan-400 transition-all hover:bg-cyan-500/20 border border-cyan-500/20"
            :disabled="loading"
            @click="markAllAsRead"
          >
            <UIcon name="i-heroicons-check" class="h-3.5 w-3.5" />
            Mark all read
          </button>
          <button
            class="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-tertiary)] hover:text-[var(--text-primary)]"
            @click="showSettings = true"
          >
            <UIcon name="i-heroicons-cog-6-tooth" class="h-4 w-4" />
          </button>
          <button
            class="flex h-8 w-8 items-center justify-center rounded-lg text-red-400 transition-colors hover:bg-red-500/10"
            :disabled="notifications.length === 0"
            @click="confirmClearAll"
          >
            <UIcon name="i-heroicons-trash" class="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>

    <!-- Filter Tabs -->
    <div class="border-b border-[var(--border)] bg-[var(--surface-secondary)]/50 px-4 py-2">
      <div class="flex gap-1">
        <button
          v-for="filter in filters"
          :key="filter.value"
          class="flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-all"
          :class="activeFilter === filter.value ? 'bg-cyan-500/10 text-cyan-400 border border-cyan-500/20' : 'text-[var(--text-secondary)] hover:bg-[var(--surface-tertiary)] hover:text-[var(--text-primary)]'"
          @click="activeFilter = filter.value"
        >
          {{ filter.label }}
          <span v-if="filter.count" class="rounded-full bg-[var(--surface-tertiary)] px-1.5 py-0.5 text-[10px]">
            {{ filter.count }}
          </span>
        </button>
      </div>
    </div>

    <!-- Content -->
    <div class="flex-1 overflow-y-auto p-4">
      <!-- Loading state -->
      <div v-if="loading" class="flex h-64 flex-col items-center justify-center">
        <div class="relative h-8 w-8">
          <div class="absolute inset-0 rounded-full bg-cyan-500/20 blur-lg" />
          <UIcon name="i-heroicons-arrow-path" class="h-8 w-8 animate-spin text-cyan-400" />
        </div>
        <p class="mt-3 text-sm text-[var(--text-secondary)]">Loading notifications...</p>
      </div>

      <!-- Empty state -->
      <div v-else-if="filteredNotifications.length === 0" class="flex h-64 flex-col items-center justify-center">
        <div class="flex h-12 w-12 items-center justify-center rounded-xl bg-[var(--surface-tertiary)]">
          <UIcon name="i-heroicons-bell-slash" class="h-6 w-6 text-[var(--text-tertiary)]" />
        </div>
        <p class="mt-3 text-sm text-[var(--text-secondary)]">
          {{ activeFilter === 'unread' ? 'No unread notifications' : 'Your notification history is empty' }}
        </p>
      </div>

      <!-- Notification list -->
      <div v-else class="space-y-4">
        <div
          v-for="[date, items] in groupedNotifications"
          :key="date"
          class="space-y-2"
        >
          <h3 class="sticky top-0 z-10 bg-[var(--surface-primary)] py-2 text-xs font-semibold uppercase tracking-wider text-[var(--text-tertiary)]">
            {{ date }}
          </h3>

          <div class="space-y-2">
            <div
              v-for="notification in items"
              :key="notification.id"
              class="group relative overflow-hidden rounded-xl border p-3 transition-all cursor-pointer"
              :class="[
                notification.status === 'unread'
                  ? 'border-cyan-500/30 bg-cyan-500/5'
                  : 'border-[var(--border)] bg-[var(--surface-secondary)] hover:border-cyan-500/30',
                notification.status === 'dismissed' && 'opacity-50'
              ]"
              @click="handleNotificationClick(notification)"
            >
              <!-- Glow effect for unread -->
              <div v-if="notification.status === 'unread'" class="absolute inset-0 bg-gradient-to-r from-cyan-500/5 to-transparent" />

              <div class="relative flex items-start gap-3">
                <!-- Icon -->
                <div
                  class="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg"
                  :class="typeBgClass(notification.type)"
                >
                  <UIcon :name="iconForType(notification.type)" class="h-4 w-4" :class="typeTextClass(notification.type)" />
                </div>

                <!-- Content -->
                <div class="min-w-0 flex-1">
                  <div class="flex items-start justify-between gap-2">
                    <div>
                      <div class="flex items-center gap-2">
                        <p class="font-medium text-[var(--text-primary)]">{{ notification.title }}</p>
                        <span
                          v-if="notification.priority !== 'normal'"
                          class="rounded-full px-1.5 py-0.5 text-[10px] font-medium uppercase"
                          :class="priorityClass(notification.priority)"
                        >
                          {{ notification.priority }}
                        </span>
                      </div>
                      <p class="mt-0.5 text-sm text-[var(--text-secondary)]">{{ notification.message }}</p>

                      <!-- Metadata -->
                      <div v-if="hasMetadata(notification)" class="mt-2 flex flex-wrap gap-1">
                        <span v-if="notification.metadata?.provider" class="inline-flex items-center gap-1 rounded-md bg-[var(--surface-tertiary)] px-2 py-0.5 text-[10px] text-[var(--text-tertiary)]">
                          <UIcon name="i-heroicons-server" class="h-3 w-3" />
                          {{ notification.metadata.provider }}
                        </span>
                        <span v-if="notification.metadata?.mcpServerName" class="inline-flex items-center gap-1 rounded-md bg-[var(--surface-tertiary)] px-2 py-0.5 text-[10px] text-[var(--text-tertiary)]">
                          <UIcon name="i-heroicons-plug" class="h-3 w-3" />
                          {{ notification.metadata.mcpServerName }}
                        </span>
                        <span v-if="notification.metadata?.teammateName" class="inline-flex items-center gap-1 rounded-md bg-[var(--surface-tertiary)] px-2 py-0.5 text-[10px] text-[var(--text-tertiary)]">
                          <UIcon name="i-heroicons-user" class="h-3 w-3" />
                          {{ notification.metadata.teammateName }}
                        </span>
                      </div>

                      <!-- Actions -->
                      <div v-if="notification.actions?.length" class="mt-2 flex flex-wrap gap-2">
                        <button
                          v-for="action in notification.actions"
                          :key="action.id"
                          class="rounded-md bg-cyan-500/10 px-2.5 py-1 text-xs font-medium text-cyan-400 transition-all hover:bg-cyan-500/20 border border-cyan-500/20"
                          :class="{ 'bg-cyan-500 text-white hover:bg-cyan-400': action.primary }"
                          @click.stop="handleAction(notification, action)"
                        >
                          {{ action.label }}
                        </button>
                      </div>
                    </div>

                    <!-- Time & Actions -->
                    <div class="flex flex-shrink-0 flex-col items-end gap-1">
                      <span class="text-xs text-[var(--text-tertiary)]">{{ formatTime(notification.timestamp) }}</span>
                      <div class="flex gap-1 opacity-0 transition-opacity group-hover:opacity-100">
                        <button
                          v-if="notification.status === 'unread'"
                          class="rounded-md p-1 text-[var(--text-tertiary)] transition-colors hover:bg-[var(--surface-tertiary)] hover:text-[var(--text-primary)]"
                          title="Mark as read"
                          @click.stop="markRead(notification.id)"
                        >
                          <UIcon name="i-heroicons-check" class="h-3.5 w-3.5" />
                        </button>
                        <button
                          class="rounded-md p-1 text-red-400 transition-colors hover:bg-red-500/10"
                          title="Dismiss"
                          @click.stop="dismiss(notification.id)"
                        >
                          <UIcon name="i-heroicons-x-mark" class="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Settings Modal -->
    <DialogRoot :open="showSettings" @update:open="showSettings = $event">
      <DialogContent class="max-w-lg border border-[var(--border)] bg-[var(--surface-primary)] p-0">
        <NotificationSettings
          v-model="showSettings"
          :settings="settings"
          @update="updateSettings"
        />
      </DialogContent>
    </DialogRoot>

    <!-- Confirm Clear Modal -->
    <DialogRoot :open="showClearConfirm" @update:open="showClearConfirm = $event">
      <DialogContent class="max-w-sm border border-[var(--border)] bg-[var(--surface-primary)] p-6">
        <div class="flex items-center gap-3">
          <div class="flex h-10 w-10 items-center justify-center rounded-xl bg-red-500/10">
            <UIcon name="i-heroicons-exclamation-triangle" class="h-5 w-5 text-red-400" />
          </div>
          <div>
            <DialogTitle class="text-lg font-semibold text-[var(--text-primary)]">Clear all notifications?</DialogTitle>
            <p class="text-sm text-[var(--text-secondary)]">This will permanently delete all {{ notifications.length }} notifications.</p>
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
            class="rounded-lg bg-red-500 px-4 py-2 text-sm font-medium text-white transition-all hover:bg-red-400 hover:shadow-lg hover:shadow-red-500/25"
            @click="clearAllConfirmed"
          >
            Clear all
          </button>
        </div>
      </DialogContent>
    </DialogRoot>
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import type { Notification, NotificationStatus, NotificationType, NotificationPriority } from '@mroute/core'
import { useNotifications } from '../../composables/useNotifications.composable'
import {
  DialogRoot,
  DialogContent,
  DialogTitle,
} from 'reka-ui'
import NotificationSettings from './NotificationSettings.vue'

// Use the notifications composable
const {
  notifications,
  unreadCount,
  settings,
  loading,
  markAsRead,
  markAllAsRead,
  dismiss,
  updateSettings,
  clearAll,
  fetchNotifications,
} = useNotifications({ autoRefresh: true })

const activeFilter = ref<'all' | 'unread' | 'read'>('all')
const showSettings = ref(false)
const showClearConfirm = ref(false)

const filters = computed(() => [
  { value: 'all' as const, label: 'All', count: notifications.value.length },
  { value: 'unread' as const, label: 'Unread', count: unreadCount.value },
  { value: 'read' as const, label: 'Read', count: notifications.value.filter((n) => n.status === 'read').length },
])

const filteredNotifications = computed(() => {
  switch (activeFilter.value) {
    case 'unread':
      return notifications.value.filter((n) => n.status === 'unread')
    case 'read':
      return notifications.value.filter((n) => n.status === 'read')
    default:
      return notifications.value.filter((n) => n.status !== 'dismissed')
  }
})

const groupedNotifications = computed(() => {
  const today = new Date().toDateString()
  const yesterday = new Date(Date.now() - 86400000).toDateString()

  const groups = new Map<string, Notification[]>()

  for (const notification of filteredNotifications.value) {
    const date = notification.timestamp.toDateString()
    let key: string

    if (date === today) {
      key = 'Today'
    } else if (date === yesterday) {
      key = 'Yesterday'
    } else {
      key = notification.timestamp.toLocaleDateString(undefined, {
        weekday: 'long',
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      })
    }

    if (!groups.has(key)) {
      groups.set(key, [])
    }
    groups.get(key)!.push(notification)
  }

  return Array.from(groups.entries())
})

function iconForType(type: NotificationType): string {
  const icons: Record<NotificationType, string> = {
    info: 'i-heroicons-information-circle',
    success: 'i-heroicons-check-circle',
    warning: 'i-heroicons-exclamation-triangle',
    error: 'i-heroicons-x-circle',
    startup: 'i-heroicons-rocket-launch',
    mcp_status: 'i-heroicons-plug',
    fast_mode: 'i-heroicons-bolt',
    rate_limit: 'i-heroicons-clock',
    auto_mode: 'i-heroicons-cog-6-tooth',
    lsp_init: 'i-heroicons-code-bracket',
    ide_status: 'i-heroicons-computer-desktop',
    plugin_status: 'i-heroicons-puzzle-piece',
    teammate_shutdown: 'i-heroicons-user-minus',
    deprecation: 'i-heroicons-exclamation-circle',
  }
  return icons[type] || 'i-heroicons-information-circle'
}

function typeBgClass(type: NotificationType): string {
  const classes: Record<NotificationType, string> = {
    info: 'bg-cyan-500/10',
    success: 'bg-green-500/10',
    warning: 'bg-amber-500/10',
    error: 'bg-red-500/10',
    startup: 'bg-purple-500/10',
    mcp_status: 'bg-blue-500/10',
    fast_mode: 'bg-yellow-500/10',
    rate_limit: 'bg-orange-500/10',
    auto_mode: 'bg-indigo-500/10',
    lsp_init: 'bg-pink-500/10',
    ide_status: 'bg-teal-500/10',
    plugin_status: 'bg-cyan-500/10',
    teammate_shutdown: 'bg-rose-500/10',
    deprecation: 'bg-amber-500/10',
  }
  return classes[type] || 'bg-cyan-500/10'
}

function typeTextClass(type: NotificationType): string {
  const classes: Record<NotificationType, string> = {
    info: 'text-cyan-400',
    success: 'text-green-400',
    warning: 'text-amber-400',
    error: 'text-red-400',
    startup: 'text-purple-400',
    mcp_status: 'text-blue-400',
    fast_mode: 'text-yellow-400',
    rate_limit: 'text-orange-400',
    auto_mode: 'text-indigo-400',
    lsp_init: 'text-pink-400',
    ide_status: 'text-teal-400',
    plugin_status: 'text-cyan-400',
    teammate_shutdown: 'text-rose-400',
    deprecation: 'text-amber-400',
  }
  return classes[type] || 'text-cyan-400'
}

function priorityClass(priority: NotificationPriority): string {
  const classes: Record<NotificationPriority, string> = {
    low: 'bg-gray-500/10 text-gray-400',
    normal: '',
    high: 'bg-amber-500/10 text-amber-400',
    urgent: 'bg-red-500/10 text-red-400 animate-pulse',
  }
  return classes[priority] || ''
}

function formatTime(date: Date): string {
  const now = new Date()
  const diff = now.getTime() - date.getTime()

  if (diff < 60000) {
    return 'Just now'
  } else if (diff < 3600000) {
    const minutes = Math.floor(diff / 60000)
    return `${minutes}m ago`
  } else if (diff < 86400000) {
    const hours = Math.floor(diff / 3600000)
    return `${hours}h ago`
  } else {
    return date.toLocaleDateString()
  }
}

function hasMetadata(notification: Notification): boolean {
  if (!notification.metadata) return false
  return !!(
    notification.metadata.provider ||
    notification.metadata.mcpServerName ||
    notification.metadata.teammateName
  )
}

async function markRead(id: string) {
  await markAsRead(id)
}

async function handleNotificationClick(notification: Notification) {
  if (notification.status === 'unread') {
    await markAsRead(notification.id)
  }
}

function handleAction(notification: Notification, action: { id: string; type: string; url?: string; command?: string }) {
  if (action.type === 'link' && action.url) {
    window.open(action.url, '_blank')
  } else if (action.type === 'dismiss') {
    dismiss(notification.id)
  }
}

function confirmClearAll() {
  showClearConfirm.value = true
}

async function clearAllConfirmed() {
  await clearAll()
  showClearConfirm.value = false
}

// Initial fetch
fetchNotifications()
</script>
