<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'

definePageMeta({
  layout: 'default',
})

const toast = useToast()
const fileInput = ref<HTMLInputElement | null>(null)
const loading = ref(false)
const saving = ref(false)
const resetting = ref(false)
const testingProvider = ref<string | null>(null)
const validationErrors = ref<Array<{ key: string; message: string }>>([])
const providerResults = ref<Record<string, string>>({})
const models = ref<Array<{ provider: string; modelId: string; name: string }>>([])
const settings = ref<Record<string, any> | null>(null)
const draft = ref<Record<string, any> | null>(null)

const canSave = computed(() => {
  return draft.value && !saving.value && JSON.stringify(draft.value) !== JSON.stringify(settings.value)
})

const defaultModelOptions = computed(() => {
  const provider = draft.value?.general?.defaultProvider
  return models.value.filter((model) => model.provider === provider)
})

function cloneSettings<T>(value: T): T {
  return JSON.parse(JSON.stringify(value))
}

async function loadSettings() {
  loading.value = true

  try {
    const [settingsResponse, modelsResponse] = await Promise.all([
      $fetch<{ success: boolean; data?: Record<string, any>; error?: string }>('/api/settings'),
      $fetch<{ models: Array<{ provider: string; modelId: string; name: string }> }>('/api/models'),
    ])

    if (!settingsResponse.success || !settingsResponse.data) {
      throw new Error(settingsResponse.error || 'Failed to load settings')
    }

    settings.value = settingsResponse.data
    draft.value = cloneSettings(settingsResponse.data)
    models.value = modelsResponse.models || []
    validationErrors.value = []
  } catch (err) {
    toast.add({
      title: 'Settings load failed',
      description: err instanceof Error ? err.message : 'Unable to load settings.',
      color: 'error',
    })
  } finally {
    loading.value = false
  }
}

function resetDraft() {
  if (!settings.value) return
  draft.value = cloneSettings(settings.value)
  validationErrors.value = []
  providerResults.value = {}
}

async function validateDraft() {
  if (!draft.value) return false

  const response = await $fetch<{
    success: boolean
    data?: {
      valid: boolean
      errors: Array<{ key: string; message: string }>
    }
  }>('/api/settings/validate', {
    method: 'POST',
    body: draft.value,
  })

  validationErrors.value = response.data?.errors || []
  return response.data?.valid !== false
}

async function saveSettings() {
  if (!draft.value) return
  saving.value = true

  try {
    const isValid = await validateDraft()
    if (!isValid) {
      return
    }

    const response = await $fetch<{ success: boolean; data?: Record<string, any>; error?: string }>('/api/settings', {
      method: 'POST',
      body: draft.value,
    })

    if (!response.success || !response.data) {
      throw new Error(response.error || 'Settings save failed')
    }

    settings.value = response.data
    draft.value = cloneSettings(response.data)
    toast.add({
      title: 'Settings saved',
      color: 'success',
    })
  } catch (err) {
    toast.add({
      title: 'Save failed',
      description: err instanceof Error ? err.message : 'Unable to save settings.',
      color: 'error',
    })
  } finally {
    saving.value = false
  }
}

async function resetToDefaults() {
  resetting.value = true

  try {
    const response = await $fetch<{ success: boolean; data?: Record<string, any>; error?: string }>('/api/settings/reset', {
      method: 'POST',
      body: { confirm: true },
    })

    if (!response.success || !response.data) {
      throw new Error(response.error || 'Settings reset failed')
    }

    settings.value = response.data
    draft.value = cloneSettings(response.data)
    validationErrors.value = []
    providerResults.value = {}
    toast.add({
      title: 'Settings reset',
      color: 'success',
    })
  } catch (err) {
    toast.add({
      title: 'Reset failed',
      description: err instanceof Error ? err.message : 'Unable to reset settings.',
      color: 'error',
    })
  } finally {
    resetting.value = false
  }
}

async function testProvider(providerName: string) {
  if (!draft.value?.providers?.[providerName]) return

  testingProvider.value = providerName

  try {
    const config = draft.value.providers[providerName]
    const response = await $fetch<{
      success: boolean
      data?: { connected: boolean; message: string }
      error?: string
    }>('/api/settings/test-provider', {
      method: 'POST',
      body: {
        provider: providerName,
        apiKey: config.apiKey,
        baseUrl: config.baseUrl,
      },
    })

    providerResults.value[providerName] = response.data?.message || response.error || 'No result'
  } finally {
    testingProvider.value = null
  }
}

async function exportSettings() {
  try {
    const response = await $fetch<{ success: boolean; data?: Record<string, any>; error?: string }>('/api/settings/export')
    if (!response.success || !response.data) {
      throw new Error(response.error || 'Export failed')
    }

    const blob = new Blob([JSON.stringify(response.data, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'mroute-settings.json'
    link.click()
    URL.revokeObjectURL(url)
  } catch (err) {
    toast.add({
      title: 'Export failed',
      description: err instanceof Error ? err.message : 'Unable to export settings.',
      color: 'error',
    })
  }
}

async function importSettings(file: File) {
  const text = await file.text()
  const parsed = JSON.parse(text)

  const response = await $fetch<{ success: boolean; data?: Record<string, any>; error?: string }>('/api/settings/import', {
    method: 'POST',
    body: {
      settings: parsed,
      overwrite: true,
    },
  })

  if (!response.success || !response.data) {
    throw new Error(response.error || 'Import failed')
  }

  settings.value = response.data
  draft.value = cloneSettings(response.data)
  validationErrors.value = []
}

async function handleImport(event: Event) {
  const target = event.target as HTMLInputElement
  const file = target.files?.[0]
  if (!file) return

  try {
    await importSettings(file)
    toast.add({
      title: 'Settings imported',
      color: 'success',
    })
  } catch (err) {
    toast.add({
      title: 'Import failed',
      description: err instanceof Error ? err.message : 'Unable to import settings.',
      color: 'error',
    })
  } finally {
    target.value = ''
  }
}

onMounted(() => {
  loadSettings()
})
</script>

<template>
  <div class="mx-auto max-w-7xl space-y-6 p-6">
    <header class="flex flex-col gap-4 rounded-2xl border border-white/10 bg-slate-950/70 p-6 shadow-glass backdrop-blur-xl md:flex-row md:items-center md:justify-between">
      <div>
        <p class="text-xs font-semibold uppercase tracking-[0.24em] text-cyan-300/80">Settings</p>
        <h1 class="mt-2 text-3xl font-semibold text-white">Gateway configuration</h1>
        <p class="mt-2 max-w-3xl text-sm text-slate-400">Load, edit, validate, save, import, export, and test the real mRoute settings file.</p>
      </div>

      <div class="flex flex-wrap items-center gap-3">
        <input ref="fileInput" type="file" accept=".json" class="hidden" @change="handleImport">
        <UButton color="neutral" variant="soft" icon="i-heroicons-arrow-up-tray" @click="fileInput?.click()">
          Import
        </UButton>
        <UButton color="neutral" variant="soft" icon="i-heroicons-arrow-down-tray" @click="exportSettings">
          Export
        </UButton>
        <UButton color="neutral" variant="soft" icon="i-heroicons-arrow-uturn-left" :disabled="!canSave" @click="resetDraft">
          Discard
        </UButton>
        <UButton color="primary" icon="i-heroicons-check" :loading="saving" :disabled="!canSave" @click="saveSettings">
          Save
        </UButton>
      </div>
    </header>

    <UAlert
      v-if="validationErrors.length > 0"
      color="error"
      variant="soft"
      icon="i-heroicons-exclamation-triangle"
      title="Validation issues"
      :description="validationErrors.map(item => `${item.key}: ${item.message}`).join(' | ')"
    />

    <div v-if="loading || !draft" class="flex min-h-[40vh] items-center justify-center">
      <UIcon name="i-heroicons-arrow-path" class="h-6 w-6 animate-spin text-cyan-300" />
    </div>

    <div v-else class="space-y-6">
      <div class="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div class="space-y-6">
          <UCard>
            <template #header>
              <span class="font-semibold text-white">General</span>
            </template>

            <div class="grid gap-4 md:grid-cols-2">
              <label class="space-y-2 text-sm text-slate-300">
                <span>Theme</span>
                <select v-model="draft.general.theme" class="h-11 w-full rounded-md border border-white/10 bg-slate-950 px-3 text-white">
                  <option value="dark">Dark</option>
                  <option value="light">Light</option>
                  <option value="system">System</option>
                </select>
              </label>

              <label class="space-y-2 text-sm text-slate-300">
                <span>Default provider</span>
                <select v-model="draft.general.defaultProvider" class="h-11 w-full rounded-md border border-white/10 bg-slate-950 px-3 text-white">
                  <option v-for="providerName in Object.keys(draft.providers || {})" :key="providerName" :value="providerName">
                    {{ providerName }}
                  </option>
                </select>
              </label>

              <label class="space-y-2 text-sm text-slate-300">
                <span>Default model</span>
                <select v-model="draft.general.defaultModel" class="h-11 w-full rounded-md border border-white/10 bg-slate-950 px-3 text-white">
                  <option v-for="model in defaultModelOptions" :key="model.modelId" :value="model.modelId">
                    {{ model.name }}
                  </option>
                </select>
              </label>

              <label class="space-y-2 text-sm text-slate-300">
                <span>Language</span>
                <input v-model="draft.general.language" class="h-11 w-full rounded-md border border-white/10 bg-slate-950 px-3 text-white">
              </label>

              <label class="space-y-2 text-sm text-slate-300">
                <span>Timezone</span>
                <input v-model="draft.general.timezone" class="h-11 w-full rounded-md border border-white/10 bg-slate-950 px-3 text-white">
              </label>

              <label class="flex items-center gap-3 rounded-md border border-white/10 bg-slate-950/60 px-3 py-3 text-sm text-slate-300">
                <input v-model="draft.general.autoSave" type="checkbox" class="h-4 w-4 rounded border-white/10 bg-slate-950 text-cyan-500">
                Auto-save changes
              </label>
            </div>
          </UCard>

          <UCard>
            <template #header>
              <span class="font-semibold text-white">Model defaults</span>
            </template>

            <div class="grid gap-4 md:grid-cols-3">
              <label class="space-y-2 text-sm text-slate-300">
                <span>Temperature</span>
                <input v-model.number="draft.models.temperature" type="number" min="0" max="2" step="0.1" class="h-11 w-full rounded-md border border-white/10 bg-slate-950 px-3 text-white">
              </label>

              <label class="space-y-2 text-sm text-slate-300">
                <span>Max tokens</span>
                <input v-model.number="draft.models.maxTokens" type="number" min="1" class="h-11 w-full rounded-md border border-white/10 bg-slate-950 px-3 text-white">
              </label>

              <label class="space-y-2 text-sm text-slate-300">
                <span>Top P</span>
                <input v-model.number="draft.models.topP" type="number" min="0" max="1" step="0.05" class="h-11 w-full rounded-md border border-white/10 bg-slate-950 px-3 text-white">
              </label>
            </div>
          </UCard>

          <UCard>
            <template #header>
              <div class="flex items-center justify-between">
                <span class="font-semibold text-white">Providers</span>
                <UButton color="error" variant="soft" icon="i-heroicons-arrow-path" :loading="resetting" @click="resetToDefaults">
                  Reset to defaults
                </UButton>
              </div>
            </template>

            <div class="space-y-4">
              <div
                v-for="(providerConfig, providerName) in draft.providers"
                :key="providerName"
                class="rounded-xl border border-white/10 bg-slate-950/60 p-4"
              >
                <div class="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                  <div class="space-y-1">
                    <div class="text-base font-medium text-white">{{ providerName }}</div>
                    <label class="flex items-center gap-3 text-sm text-slate-300">
                      <input v-model="providerConfig.enabled" type="checkbox" class="h-4 w-4 rounded border-white/10 bg-slate-950 text-cyan-500">
                      Enabled
                    </label>
                  </div>

                  <div class="flex w-full flex-col gap-3 lg:max-w-3xl">
                    <input
                      v-model="providerConfig.apiKey"
                      type="password"
                      class="h-11 rounded-md border border-white/10 bg-slate-950 px-3 text-sm text-white"
                      :placeholder="`${providerName} API key`"
                    >
                    <input
                      v-model="providerConfig.baseUrl"
                      class="h-11 rounded-md border border-white/10 bg-slate-950 px-3 text-sm text-white"
                      placeholder="Base URL (optional)"
                    >
                    <div class="flex items-center justify-between gap-3">
                      <div class="text-xs text-slate-400">{{ providerResults[providerName] || 'Run a connection test to verify credentials.' }}</div>
                      <UButton
                        color="primary"
                        variant="soft"
                        size="sm"
                        icon="i-heroicons-bolt"
                        :loading="testingProvider === providerName"
                        @click="testProvider(String(providerName))"
                      >
                        Test
                      </UButton>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </UCard>
        </div>

        <div class="space-y-6">
          <UCard>
            <template #header>
              <span class="font-semibold text-white">Save state</span>
            </template>

            <div class="space-y-3 text-sm text-slate-300">
              <div class="flex items-center justify-between">
                <span>Unsaved changes</span>
                <span class="font-medium text-white">{{ canSave ? 'Yes' : 'No' }}</span>
              </div>
              <div class="flex items-center justify-between">
                <span>Providers configured</span>
                <span class="font-medium text-white">{{ Object.keys(draft.providers || {}).length }}</span>
              </div>
              <div class="flex items-center justify-between">
                <span>Available models</span>
                <span class="font-medium text-white">{{ models.length }}</span>
              </div>
            </div>
          </UCard>

          <UCard>
            <template #header>
              <span class="font-semibold text-white">Current defaults</span>
            </template>

            <div class="space-y-2 text-sm text-slate-300">
              <div class="flex items-center justify-between">
                <span>Provider</span>
                <span class="font-medium text-white">{{ draft.general.defaultProvider }}</span>
              </div>
              <div class="flex items-center justify-between">
                <span>Model</span>
                <span class="max-w-[180px] truncate font-medium text-white">{{ draft.general.defaultModel }}</span>
              </div>
              <div class="flex items-center justify-between">
                <span>Theme</span>
                <span class="font-medium text-white">{{ draft.general.theme }}</span>
              </div>
            </div>
          </UCard>
        </div>
      </div>
    </div>
  </div>
</template>
