<script setup lang="ts">
import { ref, computed } from 'vue'
import {
  DialogRoot,
  DialogTrigger,
  DialogPortal,
  DialogOverlay,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogClose
} from 'reka-ui'
import RekaCard from '../reka/layout/RekaCard.vue'
import RekaSwitch from '../reka/form/RekaSwitch.vue'
import type { Settings } from '~/types/settings'

interface Props {
  modelValue?: boolean
  mode: 'import' | 'export'
}

const props = withDefaults(defineProps<Props>(), {
  modelValue: false
})

const emit = defineEmits<{
  (e: 'update:modelValue', value: boolean): void
  (e: 'success', settings: Settings): void
  (e: 'close'): void
}>()

const isOpen = computed({
  get: () => props.modelValue || (props.mode === 'export' ? isExportOpen.value : false),
  set: (value) => {
    if (props.mode === 'import') {
      emit('update:modelValue', value)
    } else {
      isExportOpen.value = value
    }
    if (!value) {
      emit('close')
    }
  }
})

const isExportOpen = ref(false)
const importText = ref('')
const importOverwrite = ref(false)
const importing = ref(false)
const exporting = ref(false)
const error = ref('')

// Handle file upload
const fileInput = ref<HTMLInputElement | null>(null)

function triggerFileUpload() {
  fileInput.value?.click()
}

async function handleFileUpload(event: Event) {
  const target = event.target as HTMLInputElement
  const file = target.files?.[0]
  if (!file) return

  try {
    const text = await file.text()
    importText.value = text
    error.value = ''
  } catch (e) {
    error.value = 'Failed to read file'
  }
}

// Import settings
async function importSettings() {
  if (!importText.value.trim()) {
    error.value = 'Please enter or upload settings JSON'
    return
  }

  importing.value = true
  error.value = ''

  try {
    let parsedSettings: Record<string, unknown>
    try {
      parsedSettings = JSON.parse(importText.value)
    } catch {
      throw new Error('Invalid JSON format')
    }

    const response = await $fetch('/api/settings/import', {
      method: 'POST',
      body: {
        settings: parsedSettings,
        overwrite: importOverwrite.value,
      },
    }) as { success: boolean; data?: Settings; error?: string }

    if (response.success && response.data) {
      emit('success', response.data)
      importText.value = ''
      importOverwrite.value = false
    } else {
      error.value = response.error || 'Import failed'
    }
  } catch (e) {
    error.value = e instanceof Error ? e.message : 'Import failed'
  } finally {
    importing.value = false
  }
}

// Export settings
async function exportSettings() {
  exporting.value = true
  try {
    const response = await $fetch('/api/settings/export') as { success: boolean; data?: unknown; error?: string }
    if (response.success && response.data) {
      const blob = new Blob([JSON.stringify(response.data, null, 2)], {
        type: 'application/json',
      })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = 'mroute-settings.json'
      a.click()
      URL.revokeObjectURL(url)
    } else {
      console.error('Failed to export settings:', response.error)
    }
  } catch (e) {
    console.error('Failed to export settings:', e)
  } finally {
    exporting.value = false
  }
}

function closeDialog() {
  isOpen.value = false
  error.value = ''
  importText.value = ''
}
</script>

<template>
  <DialogRoot v-model:open="isOpen">
    <!-- Export Trigger Button -->
    <DialogRootTrigger v-if="props.mode === 'export'" as-child>
      <button
        type="button"
        class="btn-ghost w-full justify-start text-sm"
        :disabled="exporting"
        @click="exportSettings"
      >
        <svg v-if="exporting" class="h-4 w-4 animate-spin" fill="none" viewBox="0 0 24 24">
          <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
          <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
        </svg>
        <svg v-else class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
        </svg>
        Export
      </button>
    </DialogRootTrigger>

    <!-- Import Dialog Content -->
    <DialogRootPortal v-if="props.mode === 'import'">
      <DialogRootOverlay
        class="fixed inset-0 z-50 bg-surface-primary/80 backdrop-blur-sm data-[state=open]:animate-fadeIn data-[state=closed]:animate-fadeOut"
      />
      <DialogContent
        class="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-50 w-full max-w-lg p-6 bg-surface-secondary border border-border rounded-xl shadow-2xl data-[state=open]:animate-scale-in"
      >
        <DialogTitle class="text-lg font-semibold text-text-primary mb-2 flex items-center gap-2">
          <svg class="h-5 w-5 text-accent-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
          </svg>
          Import Settings
        </DialogTitle>

        <DialogDescription class="text-sm text-text-secondary mb-4">
          Paste your settings JSON below or upload a file to import your mRoute configuration.
        </DialogDescription>

        <div class="space-y-4">
          <!-- File Upload -->
          <div>
            <input
              ref="fileInput"
              type="file"
              accept=".json"
              class="hidden"
              @change="handleFileUpload"
            />
            <button
              type="button"
              class="btn-secondary w-full"
              @click="triggerFileUpload"
            >
              <svg class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13" />
              </svg>
              Choose File
            </button>
          </div>

          <!-- JSON Text Area -->
          <div>
            <label class="block text-sm font-medium text-text-primary mb-1.5">
              Settings JSON
            </label>
            <textarea
              v-model="importText"
              :rows="10"
              placeholder="Paste settings JSON here..."
              class="input-base font-mono text-sm resize-none"
              :class="{ 'border-status-error': error }"
            />
            <p v-if="error" class="mt-1.5 text-sm text-status-error">
              {{ error }}
            </p>
          </div>

          <!-- Overwrite Option -->
          <div class="flex items-center gap-3">
            <RekaSwitch
              v-model="importOverwrite"
            />
            <div>
              <label class="text-sm font-medium text-text-primary cursor-pointer" @click="importOverwrite = !importOverwrite">
                Overwrite existing settings
              </label>
              <p class="text-xs text-text-secondary">
                Merge with existing settings by default
              </p>
            </div>
          </div>
        </div>

        <!-- Footer Actions -->
        <div class="mt-6 flex justify-end gap-3">
          <button
            type="button"
            class="btn-secondary"
            @click="closeDialog"
          >
            Cancel
          </button>
          <button
            type="button"
            class="btn-primary"
            :disabled="!importText || importing"
            @click="importSettings"
          >
            <svg v-if="importing" class="h-4 w-4 animate-spin" fill="none" viewBox="0 0 24 24">
              <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
              <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
            </svg>
            <svg v-else class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
            </svg>
            Import
          </button>
        </div>

        <!-- Close Button -->
        <DialogRootClose
          class="absolute top-4 right-4 p-2 rounded-lg text-text-tertiary hover:text-text-primary hover:bg-surface-tertiary transition-colors"
          @click="closeDialog"
        >
          <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
          </svg>
        </DialogRootClose>
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>
