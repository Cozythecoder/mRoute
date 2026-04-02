<!--
  NotificationSettings.vue - Notification preferences panel for mRoute Web
  Redesigned with modern enterprise glassmorphism aesthetics
  Dark theme: bg #0a0a0f, glass rgba(17,17,25,0.6), cyan accent #06b6d4
-->
<template>
  <div class="space-y-6 p-6">
    <div class="flex items-center justify-between">
      <div>
        <h2 class="text-xl font-semibold text-[var(--text-primary)]">Notification Settings</h2>
        <p class="text-sm text-[var(--text-secondary)]">Customize how you receive notifications</p>
      </div>
    </div>

    <div class="max-h-[60vh] space-y-6 overflow-y-auto pr-2">
      <!-- Browser Notifications -->
      <div class="rounded-xl border border-[var(--border)] bg-[var(--surface-secondary)]/50 p-4">
        <h3 class="mb-4 text-sm font-semibold uppercase tracking-wider text-[var(--text-primary)]">Browser Notifications</h3>

        <div class="space-y-4">
          <label class="flex cursor-pointer items-center justify-between">
            <div>
              <p class="font-medium text-[var(--text-primary)]">Enable browser notifications</p>
              <p class="text-xs text-[var(--text-secondary)]">Show native browser notifications when you receive alerts</p>
            </div>
            <input
              v-model="localSettings.browserNotifications"
              type="checkbox"
              class="h-5 w-5 rounded border-[var(--border)] bg-[var(--surface-tertiary)] text-cyan-500 focus:ring-cyan-500/20"
              @change="updateSetting('browserNotifications', localSettings.browserNotifications)"
            />
          </label>

          <div v-if="localSettings.browserNotifications" class="pl-4">
            <button
              class="rounded-lg bg-cyan-500/10 px-3 py-1.5 text-xs font-medium text-cyan-400 transition-all hover:bg-cyan-500/20 border border-cyan-500/20"
              :disabled="browserPermission === 'granted'"
              @click="requestPermission"
            >
              {{ browserPermission === 'granted' ? 'Permission granted' : 'Request permission' }}
            </button>
          </div>
        </div>
      </div>

      <!-- Sound -->
      <div class="rounded-xl border border-[var(--border)] bg-[var(--surface-secondary)]/50 p-4">
        <h3 class="mb-4 text-sm font-semibold uppercase tracking-wider text-[var(--text-primary)]">Sound</h3>

        <label class="flex cursor-pointer items-center justify-between">
          <div>
            <p class="font-medium text-[var(--text-primary)]">Enable notification sounds</p>
            <p class="text-xs text-[var(--text-secondary)]">Play a sound for high priority notifications</p>
          </div>
          <input
            v-model="localSettings.soundEnabled"
            type="checkbox"
            class="h-5 w-5 rounded border-[var(--border)] bg-[var(--surface-tertiary)] text-cyan-500 focus:ring-cyan-500/20"
            @change="updateSetting('soundEnabled', localSettings.soundEnabled)"
          />
        </label>
      </div>

      <!-- Priority Settings -->
      <div class="rounded-xl border border-[var(--border)] bg-[var(--surface-secondary)]/50 p-4">
        <h3 class="mb-2 text-sm font-semibold uppercase tracking-wider text-[var(--text-primary)]">Priority Levels</h3>
        <p class="mb-4 text-xs text-[var(--text-secondary)]">Choose which priority levels to show notifications for</p>

        <div class="space-y-3">
          <label class="flex cursor-pointer items-center justify-between">
            <div class="flex items-center gap-2">
              <span class="h-2 w-2 rounded-full bg-gray-400" />
              <span class="text-sm text-[var(--text-primary)]">Low priority</span>
            </div>
            <input
              v-model="localSettings.showLowPriority"
              type="checkbox"
              class="h-4 w-4 rounded border-[var(--border)] bg-[var(--surface-tertiary)] text-cyan-500 focus:ring-cyan-500/20"
              @change="updateSetting('showLowPriority', localSettings.showLowPriority)"
            />
          </label>

          <label class="flex cursor-pointer items-center justify-between">
            <div class="flex items-center gap-2">
              <span class="h-2 w-2 rounded-full bg-blue-400" />
              <span class="text-sm text-[var(--text-primary)]">Normal priority</span>
            </div>
            <input
              v-model="localSettings.showNormalPriority"
              type="checkbox"
              class="h-4 w-4 rounded border-[var(--border)] bg-[var(--surface-tertiary)] text-cyan-500 focus:ring-cyan-500/20"
              @change="updateSetting('showNormalPriority', localSettings.showNormalPriority)"
            />
          </label>

          <label class="flex cursor-pointer items-center justify-between">
            <div class="flex items-center gap-2">
              <span class="h-2 w-2 rounded-full bg-amber-400" />
              <span class="text-sm text-[var(--text-primary)]">High priority</span>
            </div>
            <input
              v-model="localSettings.showHighPriority"
              type="checkbox"
              class="h-4 w-4 rounded border-[var(--border)] bg-[var(--surface-tertiary)] text-cyan-500 focus:ring-cyan-500/20"
              @change="updateSetting('showHighPriority', localSettings.showHighPriority)"
            />
          </label>

          <label class="flex cursor-pointer items-center justify-between">
            <div class="flex items-center gap-2">
              <span class="h-2 w-2 rounded-full bg-red-400 animate-pulse" />
              <span class="text-sm text-[var(--text-primary)]">Urgent priority</span>
            </div>
            <input
              v-model="localSettings.showUrgentPriority"
              type="checkbox"
              class="h-4 w-4 rounded border-[var(--border)] bg-[var(--surface-tertiary)] text-cyan-500 focus:ring-cyan-500/20"
              @change="updateSetting('showUrgentPriority', localSettings.showUrgentPriority)"
            />
          </label>
        </div>
      </div>

      <!-- Notification Types -->
      <div class="rounded-xl border border-[var(--border)] bg-[var(--surface-secondary)]/50 p-4">
        <h3 class="mb-2 text-sm font-semibold uppercase tracking-wider text-[var(--text-primary)]">Notification Types</h3>
        <p class="mb-4 text-xs text-[var(--text-secondary)]">Customize settings for each notification type</p>

        <div class="space-y-2">
          <div
            v-for="(typeSettings, type) in localSettings.typeSettings"
            :key="type"
            class="overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--surface-primary)]"
          >
            <button
              class="flex w-full items-center justify-between p-3 transition-colors hover:bg-[var(--surface-secondary)]"
              @click="toggleTypeExpanded(type)"
            >
              <div class="flex items-center gap-2">
                <UIcon :name="iconForType(type as NotificationType)" class="h-4 w-4 text-[var(--text-secondary)]" />
                <span class="text-sm font-medium text-[var(--text-primary)]">{{ formatTypeName(type) }}</span>
              </div>
              <UIcon
                :name="expandedTypes.has(type) ? 'i-heroicons-chevron-down' : 'i-heroicons-chevron-right'"
                class="h-4 w-4 text-[var(--text-tertiary)] transition-transform"
              />
            </button>

            <div v-if="expandedTypes.has(type)" class="border-t border-[var(--border)] p-3">
              <div class="space-y-3">
                <label class="flex cursor-pointer items-center justify-between">
                  <span class="text-sm text-[var(--text-secondary)]">Enabled</span>
                  <input
                    type="checkbox"
                    :checked="typeSettings.enabled"
                    class="h-4 w-4 rounded border-[var(--border)] bg-[var(--surface-tertiary)] text-cyan-500 focus:ring-cyan-500/20"
                    @change="updateTypeSetting(type, 'enabled', ($event.target as HTMLInputElement).checked)"
                  />
                </label>

                <label class="flex cursor-pointer items-center justify-between">
                  <span class="text-sm text-[var(--text-secondary)]">Browser notifications</span>
                  <input
                    type="checkbox"
                    :checked="typeSettings.browser"
                    :disabled="!typeSettings.enabled"
                    class="h-4 w-4 rounded border-[var(--border)] bg-[var(--surface-tertiary)] text-cyan-500 focus:ring-cyan-500/20 disabled:opacity-50"
                    @change="updateTypeSetting(type, 'browser', ($event.target as HTMLInputElement).checked)"
                  />
                </label>

                <label class="flex cursor-pointer items-center justify-between">
                  <span class="text-sm text-[var(--text-secondary)]">Sound</span>
                  <input
                    type="checkbox"
                    :checked="typeSettings.sound"
                    :disabled="!typeSettings.enabled"
                    class="h-4 w-4 rounded border-[var(--border)] bg-[var(--surface-tertiary)] text-cyan-500 focus:ring-cyan-500/20 disabled:opacity-50"
                    @change="updateTypeSetting(type, 'sound', ($event.target as HTMLInputElement).checked)"
                  />
                </label>

                <div>
                  <label class="mb-1.5 block text-sm text-[var(--text-secondary)]">Minimum priority</label>
                  <select
                    :value="typeSettings.minPriority"
                    :disabled="!typeSettings.enabled"
                    class="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-tertiary)] px-3 py-1.5 text-sm text-[var(--text-primary)] disabled:opacity-50"
                    @change="updateTypeSetting(type, 'minPriority', ($event.target as HTMLSelectElement).value)"
                  >
                    <option v-for="opt in priorityOptions" :key="opt.value" :value="opt.value">
                      {{ opt.label }}
                    </option>
                  </select>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Retention -->
      <div class="rounded-xl border border-[var(--border)] bg-[var(--surface-secondary)]/50 p-4">
        <h3 class="mb-4 text-sm font-semibold uppercase tracking-wider text-[var(--text-primary)]">Retention</h3>

        <div>
          <label class="mb-1.5 block text-sm text-[var(--text-primary)]">Keep notifications for</label>
          <div class="flex items-center gap-2">
            <input
              v-model.number="localSettings.retentionDays"
              type="number"
              min="1"
              max="365"
              class="w-24 rounded-lg border border-[var(--border)] bg-[var(--surface-secondary)] px-3 py-1.5 text-sm text-[var(--text-primary)] focus:border-cyan-500/50 focus:outline-none focus:ring-1 focus:ring-cyan-500/20"
              @change="updateSetting('retentionDays', localSettings.retentionDays)"
            />
            <span class="text-sm text-[var(--text-secondary)]">days</span>
          </div>
          <p class="mt-1 text-xs text-[var(--text-tertiary)]">Number of days to retain notification history</p>
        </div>
      </div>
    </div>

    <!-- Footer -->
    <div class="flex justify-end gap-2 border-t border-[var(--border)] pt-4">
      <button
        class="rounded-lg border border-[var(--border)] bg-transparent px-4 py-2 text-sm font-medium text-[var(--text-secondary)] transition-all hover:bg-[var(--surface-secondary)] hover:text-[var(--text-primary)]"
        @click="$emit('update:modelValue', false)"
      >
        Cancel
      </button>
      <button
        class="rounded-lg bg-cyan-500 px-4 py-2 text-sm font-medium text-white transition-all hover:bg-cyan-400 hover:shadow-lg hover:shadow-cyan-500/25"
        @click="saveSettings"
      >
        Save Changes
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import type {
  NotificationSettings,
  NotificationType,
  NotificationTypeSettings,
  NotificationPriority,
} from '@mroute/core'
import { DEFAULT_NOTIFICATION_SETTINGS } from '@mroute/core'

interface Props {
  modelValue: boolean
  settings: NotificationSettings | null
}

const props = defineProps<Props>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  update: [settings: NotificationSettings]
}>()

const localSettings = ref<NotificationSettings>(
  props.settings ? { ...props.settings } : { ...DEFAULT_NOTIFICATION_SETTINGS }
)

const expandedTypes = ref<Set<string>>(new Set())
const browserPermission = ref<NotificationPermission>('default')
const saving = ref(false)

const priorityOptions = [
  { value: 'low', label: 'Low' },
  { value: 'normal', label: 'Normal' },
  { value: 'high', label: 'High' },
  { value: 'urgent', label: 'Urgent' },
]

// Watch for settings changes
watch(
  () => props.settings,
  (newSettings) => {
    if (newSettings) {
      localSettings.value = { ...newSettings }
    }
  },
  { deep: true }
)

// Check browser notification permission on mount
watch(
  () => props.modelValue,
  (open) => {
    if (open && typeof window !== 'undefined' && 'Notification' in window) {
      browserPermission.value = Notification.permission
    }
  }
)

function updateSetting<K extends keyof NotificationSettings>(
  key: K,
  value: NotificationSettings[K]
) {
  localSettings.value = {
    ...localSettings.value,
    [key]: value,
  }
}

function updateTypeSetting(
  type: string,
  key: keyof NotificationTypeSettings,
  value: unknown
) {
  localSettings.value = {
    ...localSettings.value,
    typeSettings: {
      ...localSettings.value.typeSettings,
      [type]: {
        ...localSettings.value.typeSettings[type as NotificationType],
        [key]: value,
      },
    },
  }
}

function toggleTypeExpanded(type: string) {
  if (expandedTypes.value.has(type)) {
    expandedTypes.value.delete(type)
  } else {
    expandedTypes.value.add(type)
  }
}

async function requestPermission() {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return
  }

  const permission = await Notification.requestPermission()
  browserPermission.value = permission
}

async function saveSettings() {
  saving.value = true
  try {
    emit('update', localSettings.value)
    emit('update:modelValue', false)
  } finally {
    saving.value = false
  }
}

function iconForType(type: NotificationType): string {
  const icons: Record<NotificationType, string> = {
    startup: 'i-heroicons-rocket',
    mcp_status: 'i-heroicons-plug',
    fast_mode: 'i-heroicons-bolt',
    rate_limit: 'i-heroicons-clock',
    auto_mode: 'i-heroicons-cog-6-tooth',
    lsp_init: 'i-heroicons-code-bracket',
    ide_status: 'i-heroicons-computer-desktop',
    plugin_status: 'i-heroicons-puzzle-piece',
    teammate_shutdown: 'i-heroicons-user-minus',
    deprecation: 'i-heroicons-exclamation-triangle',
    info: 'i-heroicons-information-circle',
    warning: 'i-heroicons-exclamation-triangle',
    error: 'i-heroicons-x-circle',
    success: 'i-heroicons-check-circle',
  }
  return icons[type] || 'i-heroicons-bell'
}

function formatTypeName(type: string): string {
  return type
    .split('_')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ')
}
</script>
