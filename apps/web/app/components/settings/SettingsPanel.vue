<!--
  SettingsPanel.vue - Main settings panel for mRoute Web
  Redesigned with modern enterprise glassmorphism aesthetics
  Now with real configuration persistence and provider testing
  Dark theme: bg #0a0a0f, glass rgba(17,17,25,0.6), cyan accent #06b6d4
-->
<script setup lang="ts">
import { ref, computed, onMounted, watch } from 'vue'
import { TabsRoot, TabsList, TabsTrigger, TabsContent } from 'reka-ui'
import {
  DialogRoot,
  DialogContent,
  DialogTitle,
} from 'reka-ui'
import RekaCard from '../reka/layout/RekaCard.vue'
import SettingsEditor from './SettingsEditor.vue'
import ConfigDiff from './ConfigDiff.vue'
import SettingsImportExport from './SettingsImportExport.vue'
import type {
  SettingCategory,
  SettingSchema,
  Settings,
  SettingsChange,
  SettingsValidationError,
} from '~/types/settings'

type SettingsCategories = Array<{
  id: SettingCategory
  label: string
  description: string
  icon: string
}>

interface SettingsSchemaResponse {
  success: boolean
  data?: {
    categories: SettingsCategories
    settings: SettingSchema[]
  }
  error?: string
}

interface SettingsResponse {
  success: boolean
  data?: Settings
  validation?: {
    errors: SettingsValidationError[]
  }
  error?: string
}

interface ProviderTestResponse {
  success: boolean
  data?: {
    connected: boolean
    message: string
  }
  error?: string
}

interface DetectCliResponse {
  success: boolean
  data?: {
    path: string
  }
  error?: string
}

interface ValidateSettingsResponse {
  success: boolean
  data?: {
    valid: boolean
    errors: SettingsValidationError[]
  }
  error?: string
}

// State
const settings = ref<Settings | null>(null)
const modifiedSettings = ref<Partial<Settings>>({})
const errors = ref<SettingsValidationError[]>([])
const activeCategory = ref<SettingCategory>('general')
const saving = ref(false)
const resetting = ref(false)
const importing = ref(false)
const testingProvider = ref<string | null>(null)
const detectingCli = ref<string | null>(null)
const testResults = ref<Record<string, { success: boolean; message: string }>>({})
const showImportDialog = ref(false)
const showResetDialog = ref(false)
const loading = ref(false)
const theme = ref('dark')

// Categories
const categories = ref<Array<{
  id: SettingCategory
  label: string
  description: string
  icon: string
}>>([])

// Schema
const schema = ref<SettingSchema[]>([])

// Load settings on mount
onMounted(async () => {
  await loadSettings()
})

async function loadSettings() {
  loading.value = true
  try {
    // Load categories and schema
    const schemaResult = await fetch('/api/settings/schema')
    if (!schemaResult.ok) {
      throw new Error(`Failed to load settings schema: ${schemaResult.status}`)
    }
    const schemaResponse = await schemaResult.json() as SettingsSchemaResponse
    if (schemaResponse.success && schemaResponse.data) {
      categories.value = schemaResponse.data.categories
      schema.value = schemaResponse.data.settings
    }

    // Load current settings
    const settingsResult = await fetch('/api/settings')
    if (!settingsResult.ok) {
      throw new Error(`Failed to load settings: ${settingsResult.status}`)
    }
    const response = await settingsResult.json() as SettingsResponse
    if (response.success && response.data) {
      settings.value = response.data
      // Apply initial theme
      applyTheme(response.data.general?.theme || 'dark')
    }
  } catch (error) {
    console.error('Failed to load settings:', error)
  } finally {
    loading.value = false
  }
}

// Apply theme immediately
function applyTheme(newTheme: string) {
  theme.value = newTheme
  const root = document.documentElement

  if (newTheme === 'system') {
    const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches
    root.classList.toggle('dark', prefersDark)
  } else {
    root.classList.toggle('dark', newTheme === 'dark')
  }

  // Store in localStorage for other components
  localStorage.setItem('mroute-theme', newTheme)
}

// Test provider connection
async function testProviderConnection(provider: string) {
  if (!settings.value) return

  testingProvider.value = provider
  testResults.value[`${provider}.apiKey`] = null as any

  try {
    const providerSettings = settings.value.providers[provider]
    if (!providerSettings) {
      testResults.value[`${provider}.apiKey`] = {
        success: false,
        message: 'Provider not configured',
      }
      return
    }

    // Check for modified API key first
    const apiKey = (modifiedSettings.value.providers?.[provider]?.apiKey as string)
      || providerSettings.apiKey
      || ''

    const baseUrl = (modifiedSettings.value.providers?.[provider]?.baseUrl as string)
      || providerSettings.baseUrl

    if (!apiKey && provider !== 'ollama') {
      testResults.value[`${provider}.apiKey`] = {
        success: false,
        message: 'API key is required',
      }
      return
    }

    const result = await fetch('/api/settings/test-provider', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        provider,
        apiKey,
        baseUrl,
      }),
    })
    if (!result.ok) {
      throw new Error(`Provider test failed: ${result.status}`)
    }
    const response = await result.json() as ProviderTestResponse

    if (response.success && response.data) {
      testResults.value[`${provider}.apiKey`] = {
        success: response.data.connected,
        message: response.data.message,
      }
    } else {
      testResults.value[`${provider}.apiKey`] = {
        success: false,
        message: response.error || 'Connection test failed',
      }
    }
  } catch (error) {
    testResults.value[`${provider}.apiKey`] = {
      success: false,
      message: error instanceof Error ? error.message : 'Connection test failed',
    }
  } finally {
    testingProvider.value = null
  }
}

// Auto-detect CLI path
async function detectCliPath(cliName: string, settingKey: string) {
  detectingCli.value = cliName

  try {
    const result = await fetch('/api/settings/detect-cli', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ cli: cliName }),
    })
    if (!result.ok) {
      throw new Error(`CLI detection failed: ${result.status}`)
    }
    const response = await result.json() as DetectCliResponse

    if (response.success && response.data?.path) {
      // Update the setting with detected path
      updateSetting(settingKey, response.data.path)
    } else {
      console.error(`Failed to detect ${cliName}:`, response.error)
    }
  } catch (error) {
    console.error(`Error detecting ${cliName}:`, error)
  } finally {
    detectingCli.value = null
  }
}

// Computed
const currentCategory = computed(() =>
  categories.value.find(c => c.id === activeCategory.value)
)

const currentCategorySettings = computed(() =>
  schema.value.filter((s: SettingSchema) => s.category === activeCategory.value)
)

const hasChanges = computed(() =>
  Object.keys(modifiedSettings.value).length > 0
)

const hasErrors = computed(() => errors.value.length > 0)

const pendingChanges = computed<SettingsChange[]>(() => {
  if (!settings.value) return []

  return Object.entries(modifiedSettings.value).map(([key, value]) => {
    const oldValue = getNestedValue(settings.value!, key)
    return {
      key,
      oldValue,
      newValue: value,
      timestamp: Date.now(),
    }
  })
})

// Get nested value from object
function getNestedValue<T>(obj: T, path: string): unknown {
  const parts = path.split('.')
  let current: unknown = obj

  for (const part of parts) {
    if (current === null || current === undefined || typeof current !== 'object') {
      return undefined
    }
    current = (current as Record<string, unknown>)[part]
  }

  return current
}

// Set nested value in object
function setNestedValue<T>(obj: T, path: string, value: unknown): T {
  const parts = path.split('.')
  const result = JSON.parse(JSON.stringify(obj)) as T
  let current: unknown = result

  for (let i = 0; i < parts.length - 1; i++) {
    const part = parts[i]!
    if (!(part in (current as Record<string, unknown>))) {
      (current as Record<string, unknown>)[part] = {}
    }
    current = (current as Record<string, unknown>)[part]
  }

  const lastPart = parts[parts.length - 1]!
  ;(current as Record<string, unknown>)[lastPart] = value

  return result
}

// Get setting value (from modified or original)
function getSettingValue(key: string): unknown {
  if (modifiedSettings.value && key in modifiedSettings.value) {
    return getNestedValue(modifiedSettings.value, key)
  }
  return settings.value ? getNestedValue(settings.value, key) : undefined
}

// Check if setting is modified
function isModified(key: string): boolean {
  return key in modifiedSettings.value
}

// Get error for setting
function getSettingError(key: string): string | undefined {
  return errors.value.find((e: SettingsValidationError) => e.key === key)?.message
}

// Get category setting count
function getCategorySettingCount(category: SettingCategory): number {
  return schema.value.filter((s: SettingSchema) => s.category === category).length
}

// Update a setting
function updateSetting(key: string, value: unknown) {
  modifiedSettings.value = setNestedValue(modifiedSettings.value, key, value)

  // Clear error for this key
  errors.value = errors.value.filter((e: SettingsValidationError) => e.key !== key)

  // Apply theme immediately if changed
  if (key === 'general.theme') {
    applyTheme(value as string)
  }

  // Auto-save if enabled
  if (settings.value?.general?.autoSave && !saving.value) {
    debouncedSave()
  }
}

// Debounced save for auto-save
let saveTimeout: ReturnType<typeof setTimeout> | null = null
function debouncedSave() {
  if (saveTimeout) {
    clearTimeout(saveTimeout)
  }
  saveTimeout = setTimeout(() => {
    if (hasChanges.value && !hasErrors.value) {
      saveSettings()
    }
  }, 1000)
}

// Revert a specific change
function revertChange(key: string) {
  const parts = key.split('.')
  const newModified = { ...modifiedSettings.value }
  let current: Record<string, unknown> = newModified

  for (let i = 0; i < parts.length - 1; i++) {
    const part = parts[i]!
    if (!current[part]) return
    current = current[part] as Record<string, unknown>
  }

  delete current[parts[parts.length - 1]!]
  modifiedSettings.value = newModified

  // Revert theme if it was changed
  if (key === 'general.theme' && settings.value) {
    applyTheme(settings.value.general.theme)
  }
}

function resetChanges() {
  modifiedSettings.value = {}
  errors.value = []
}

// Validate before saving
async function validateSettings(): Promise<boolean> {
  if (!settings.value) return false

  // Create merged settings for validation
  const merged = JSON.parse(JSON.stringify(settings.value))
  for (const [key, value] of Object.entries(modifiedSettings.value)) {
    const parts = key.split('.')
    let current: Record<string, unknown> = merged
    for (let i = 0; i < parts.length - 1; i++) {
      const part = parts[i]!
      if (!(part in current)) {
        current[part] = {}
      }
      current = current[part] as Record<string, unknown>
    }
    current[parts[parts.length - 1]!] = value
  }

  try {
    const result = await fetch('/api/settings/validate', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(merged),
    })
    if (!result.ok) {
      throw new Error(`Settings validation failed: ${result.status}`)
    }
    const response = await result.json() as ValidateSettingsResponse

    if (!response.success || !response.data?.valid) {
      errors.value = response.data?.errors || [{ key: 'general', message: response.error || 'Validation failed' }]
      return false
    }

    errors.value = []
    return true
  } catch (error) {
    console.error('Validation error:', error)
    return true // Proceed on validation error
  }
}

// Save settings
async function saveSettings() {
  if (!hasChanges.value || hasErrors.value) return

  // Validate first
  const valid = await validateSettings()
  if (!valid) {
    return
  }

  saving.value = true
  try {
    const result = await fetch('/api/settings', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(modifiedSettings.value),
    })
    if (!result.ok) {
      throw new Error(`Failed to save settings: ${result.status}`)
    }
    const response = await result.json() as SettingsResponse

    if (response.success && response.data) {
      settings.value = response.data
      modifiedSettings.value = {}
      errors.value = []

      // Apply any settings that need immediate effect
      applyTheme(response.data.general?.theme || 'dark')
    } else {
      if (response.validation && response.validation.errors) {
        errors.value = response.validation.errors
      }
    }
  } catch (error) {
    console.error('Failed to save settings:', error)
  } finally {
    saving.value = false
  }
}

// Reset to defaults
async function resetToDefaults() {
  resetting.value = true
  try {
    const result = await fetch('/api/settings/reset', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ confirm: true }),
    })
    if (!result.ok) {
      throw new Error(`Failed to reset settings: ${result.status}`)
    }
    const response = await result.json() as SettingsResponse

    if (response.success && response.data) {
      settings.value = response.data
      modifiedSettings.value = {}
      showResetDialog.value = false

      // Apply reset theme
      applyTheme(response.data.general?.theme || 'dark')
    }
  } catch (error) {
    console.error('Failed to reset settings:', error)
  } finally {
    resetting.value = false
  }
}

// Handle import dialog close
function handleImportClose() {
  showImportDialog.value = false
}

// Handle import success
function handleImportSuccess(newSettings: Settings) {
  settings.value = newSettings
  modifiedSettings.value = {}
  showImportDialog.value = false

  // Apply imported theme
  applyTheme(newSettings.general?.theme || 'dark')
}

// Handle test button click from SettingsEditor
function handleTestConnection(key: string) {
  const match = key.match(/providers\.(\w+)\.apiKey/)
  if (match) {
    testProviderConnection(match[1]!)
  }
}

// Handle auto-detect button click from SettingsEditor
function handleAutoDetect(key: string) {
  const cliMatch = key.match(/path\.(\w+)/i) || key.match(/(\w+)\.path/i)
  if (cliMatch) {
    detectCliPath(cliMatch[1]!.toLowerCase(), key)
  }
}

// Watch for system theme changes when in system mode
if (typeof window !== 'undefined') {
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', (e) => {
    if (theme.value === 'system') {
      document.documentElement.classList.toggle('dark', e.matches)
    }
  })
}
</script>

<template>
  <div class="settings-panel h-full">
    <RekaCard variant="elevated" padding="none" class="h-full">
      <template #header>
        <div class="relative overflow-hidden">
          <!-- Decorative glow -->
          <div class="absolute -right-8 -top-8 h-32 w-32 rounded-full bg-cyan-500/10 blur-3xl" />

          <div class="relative flex items-center justify-between p-4">
            <div class="flex items-center gap-3">
              <div class="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-500/20 to-purple-500/10 border border-cyan-500/20">
                <UIcon name="i-heroicons-cog-6-tooth" class="h-5 w-5 text-cyan-400" />
              </div>
              <div>
                <h2 class="text-xl font-semibold text-[var(--text-primary)]">Settings</h2>
                <p class="text-xs text-[var(--text-secondary)]">
                  <span v-if="loading">Loading...</span>
                  <span v-else-if="hasChanges">{{ pendingChanges.length }} pending change{{ pendingChanges.length === 1 ? '' : 's' }}</span>
                  <span v-else>Customize your mRoute experience</span>
                </p>
              </div>
            </div>
            <div class="flex items-center gap-2">
              <button
                v-if="hasChanges"
                class="flex items-center gap-1.5 rounded-lg bg-red-500/10 px-3 py-2 text-sm font-medium text-red-400 transition-all hover:bg-red-500/20 border border-red-500/20"
                @click="resetChanges"
              >
                <UIcon name="i-heroicons-arrow-path" class="h-4 w-4" />
                Reset
              </button>
              <button
                class="flex items-center gap-1.5 rounded-lg bg-cyan-500 px-3 py-2 text-sm font-medium text-white transition-all hover:bg-cyan-400 hover:shadow-lg hover:shadow-cyan-500/25 disabled:cursor-not-allowed disabled:opacity-50"
                :disabled="!hasChanges || hasErrors || saving"
                @click="saveSettings"
              >
                <UIcon v-if="saving" name="i-heroicons-arrow-path" class="h-4 w-4 animate-spin" />
                <UIcon v-else name="i-heroicons-check" class="h-4 w-4" />
                Save Changes
              </button>
            </div>
          </div>
        </div>
      </template>

      <div class="grid h-full gap-0 lg:grid-cols-4">
        <!-- Category Navigation -->
        <div class="border-r border-[var(--border)] bg-[var(--surface-secondary)]/30 p-4">
          <TabsRoot
            v-model="activeCategory"
            orientation="vertical"
            class="flex flex-col gap-1"
          >
            <TabsList class="flex flex-col gap-1">
              <TabsTrigger
                v-for="cat in categories"
                :key="cat.id"
                :value="cat.id"
                class="group flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left transition-all duration-200"
                :class="[
                  activeCategory === cat.id
                    ? 'bg-cyan-500/10 text-cyan-400 border border-cyan-500/20'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--surface-tertiary)] hover:text-[var(--text-primary)]'
                ]"
              >
                <UIcon :name="cat.icon" class="h-5 w-5 flex-shrink-0 transition-colors" :class="activeCategory === cat.id ? 'text-cyan-400' : 'text-[var(--text-tertiary)] group-hover:text-[var(--text-primary)]'" />
                <div class="min-w-0 flex-1">
                  <div class="font-medium text-sm">{{ cat.label }}</div>
                  <div class="text-xs opacity-70">
                    {{ getCategorySettingCount(cat.id) }} settings
                  </div>
                </div>
              </TabsTrigger>
            </TabsList>
          </TabsRoot>

          <!-- Quick Actions -->
          <div class="mt-6 space-y-2 border-t border-[var(--border)] pt-4">
            <button
              class="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-[var(--text-secondary)] transition-all hover:bg-[var(--surface-tertiary)] hover:text-[var(--text-primary)]"
              @click="showImportDialog = true"
            >
              <UIcon name="i-heroicons-arrow-up-tray" class="h-4 w-4" />
              Import
            </button>
            <SettingsImportExport
              v-model="showImportDialog"
              mode="import"
              @success="handleImportSuccess"
              @close="handleImportClose"
            />
            <SettingsImportExport mode="export" />
            <button
              class="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-red-400 transition-all hover:bg-red-500/10"
              @click="showResetDialog = true"
            >
              <UIcon name="i-heroicons-trash" class="h-4 w-4" />
              Reset to Defaults
            </button>
          </div>
        </div>

        <!-- Settings Content -->
        <div class="lg:col-span-3 overflow-auto p-6">
          <div class="space-y-6">
            <!-- Category Header -->
            <div class="border-b border-[var(--border)] pb-4">
              <h3 class="text-lg font-medium text-[var(--text-primary)]">{{ currentCategory?.label }}</h3>
              <p class="text-sm text-[var(--text-secondary)]">{{ currentCategory?.description }}</p>
            </div>

            <!-- Validation Errors Summary -->
            <div
              v-if="hasErrors"
              class="rounded-lg border border-red-500/30 bg-red-500/10 p-4"
            >
              <div class="flex items-center gap-2 text-red-400">
                <UIcon name="i-heroicons-exclamation-triangle" class="h-5 w-5" />
                <span class="font-medium">Please fix the following errors:</span>
              </div>
              <ul class="mt-2 space-y-1 text-sm text-red-400">
                <li v-for="err in errors" :key="err.key" class="flex items-center gap-2">
                  <span class="h-1 w-1 rounded-full bg-red-400" />
                  <span class="font-medium">{{ err.key }}:</span> {{ err.message }}
                </li>
              </ul>
            </div>

            <!-- Settings Grid -->
            <div class="space-y-4">
              <SettingsEditor
                v-for="setting in currentCategorySettings"
                :key="setting.key"
                :schema="setting"
                :value="getSettingValue(setting.key)"
                :modified="isModified(setting.key)"
                :error="getSettingError(setting.key)"
                :testing="testingProvider === (setting.key.match(/providers\.(\w+)\.apiKey/)?.[1])"
                :detecting="detectingCli !== null"
                :data-test-result="testResults[setting.key]"
                @update="(value) => updateSetting(setting.key, value)"
                @test="handleTestConnection(setting.key)"
                @detect="handleAutoDetect(setting.key)"
              />
            </div>
          </div>
        </div>
      </div>

      <!-- Diff Panel (shown when there are changes) -->
      <template v-if="hasChanges" #footer>
        <div class="w-full border-t border-[var(--border)] bg-[var(--surface-secondary)]/30 p-4">
          <ConfigDiff
            :changes="pendingChanges"
            @revert="revertChange"
          />
        </div>
      </template>
    </RekaCard>

    <!-- Reset Confirmation Dialog -->
    <DialogRoot :open="showResetDialog" @update:open="showResetDialog = $event">
      <DialogContent class="max-w-sm border border-[var(--border)] bg-[var(--surface-primary)] p-6">
        <div class="flex items-center gap-3">
          <div class="flex h-10 w-10 items-center justify-center rounded-xl bg-red-500/10">
            <UIcon name="i-heroicons-exclamation-triangle" class="h-5 w-5 text-red-400" />
          </div>
          <div>
            <DialogTitle class="text-lg font-semibold text-[var(--text-primary)]">Reset Settings</DialogTitle>
            <p class="text-sm text-[var(--text-secondary)]">This will reset all settings to their default values. This action cannot be undone.</p>
          </div>
        </div>
        <div class="mt-4 flex justify-end gap-2">
          <button
            class="rounded-lg border border-[var(--border)] bg-transparent px-4 py-2 text-sm font-medium text-[var(--text-secondary)] transition-all hover:bg-[var(--surface-secondary)] hover:text-[var(--text-primary)]"
            @click="showResetDialog = false"
          >
            Cancel
          </button>
          <button
            class="flex items-center gap-1.5 rounded-lg bg-red-500 px-4 py-2 text-sm font-medium text-white transition-all hover:bg-red-400 hover:shadow-lg hover:shadow-red-500/25"
            :disabled="resetting"
            @click="resetToDefaults"
          >
            <UIcon v-if="resetting" name="i-heroicons-arrow-path" class="h-4 w-4 animate-spin" />
            Reset
          </button>
        </div>
      </DialogContent>
    </DialogRoot>
  </div>
</template>

<style scoped>
.settings-panel {
  min-height: 0;
}
</style>
