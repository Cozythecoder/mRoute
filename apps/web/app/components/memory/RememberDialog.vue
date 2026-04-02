<script setup lang="ts">
import { ref, computed, watch } from 'vue'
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
import RekaButton from '../reka/RekaButton.vue'
import RekaSelect from '../reka/RekaSelect.vue'
import type { MemoryType, MemorySource } from '@mroute/core'

interface Props {
  modelValue: boolean
  sessionId?: string
  projectPath?: string
  suggestedContent?: string
  contextMessages?: Array<{ role: string; content: string }>
}

const props = defineProps<Props>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  saved: [memory: unknown]
}>()

const isOpen = computed({
  get: () => props.modelValue,
  set: (value) => emit('update:modelValue', value)
})

const saving = ref(false)
const extracting = ref(false)

const form = ref({
  content: '',
  type: 'user' as MemoryType,
  source: 'durable' as MemorySource,
  tagsInput: '',
  promoteToMagicDoc: true
})

const typeOptions = [
  { value: 'user', label: 'User Preference', description: 'Personal preferences and choices' },
  { value: 'feedback', label: 'Feedback', description: 'Corrections and suggestions' },
  { value: 'project', label: 'Project Info', description: 'Architecture, patterns, decisions' },
  { value: 'reference', label: 'Reference', description: 'Links, docs, resources' },
  { value: 'manual', label: 'Manual', description: 'Other important info' }
]

const sourceOptions = [
  { value: 'session', label: 'Session' },
  { value: 'durable', label: 'Durable' },
  { value: 'team', label: 'Team' }
]

const parsedTags = computed(() => {
  return form.value.tagsInput
    .split(',')
    .map(t => t.trim())
    .filter(t => t.length > 0)
})

const typeColors: Record<MemoryType, { bg: string; border: string; icon: string }> = {
  user: { bg: 'bg-blue-500/10', border: 'border-blue-500/20', icon: 'M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z' },
  feedback: { bg: 'bg-green-500/10', border: 'border-green-500/20', icon: 'M14 10h4.764a2 2 0 011.789 2.894l-3.5 7A2 2 0 0115.263 21h-4.017c-.163 0-.326-.02-.485-.06L7 20m7-10V5a2 2 0 00-2-2h-.095c-.5 0-.905.405-.905.905 0 .714-.211 1.412-.608 2.006L7 11v9m7-10h-2M7 20H5a2 2 0 01-2-2v-6a2 2 0 012-2h2.5' },
  project: { bg: 'bg-violet-500/10', border: 'border-violet-500/20', icon: 'M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10' },
  reference: { bg: 'bg-amber-500/10', border: 'border-amber-500/20', icon: 'M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253' },
  auto: { bg: 'bg-slate-500/10', border: 'border-slate-500/20', icon: 'M13 10V3L4 14h7v7l9-11h-7z' },
  manual: { bg: 'bg-rose-500/10', border: 'border-rose-500/20', icon: 'M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z' }
}

const typeInfo = computed(() => typeColors[form.value.type])

const useSuggestion = () => {
  if (props.suggestedContent) {
    form.value.content = props.suggestedContent
  }
}

const extractFromContext = async () => {
  if (!props.contextMessages || props.contextMessages.length === 0) return

  extracting.value = true
  try {
    const response = await fetch('/api/memory/extract', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sessionId: props.sessionId || 'manual-' + Date.now(),
        messages: props.contextMessages,
        projectPath: props.projectPath,
        autoExtract: true
      })
    })

    if (response.ok) {
      const data = await response.json()
      if (data.extracted && data.extracted.length > 0) {
        const extraction = data.extracted[0]
        form.value.content = extraction.content
        form.value.type = extraction.type
        form.value.tagsInput = extraction.tags?.join(', ') || ''
      }
    }
  } catch (error) {
    console.error('Failed to extract:', error)
  } finally {
    extracting.value = false
  }
}

const save = async () => {
  if (!form.value.content.trim()) return

  saving.value = true
  try {
    const createResponse = await fetch('/api/memory', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        content: form.value.content,
        type: form.value.type,
        source: form.value.source,
        projectPath: props.projectPath,
        sessionId: props.sessionId,
        tags: parsedTags.value
      })
    })

    if (!createResponse.ok) {
      throw new Error('Failed to create memory')
    }

    const created = await createResponse.json()

    if (form.value.promoteToMagicDoc) {
      await fetch('/api/memory/promote', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          memoryId: created.memory.id,
          projectPath: props.projectPath,
          updateMagicDoc: true
        })
      })
    }

    emit('saved', created.memory)
    close()
  } catch (error) {
    console.error('Failed to save memory:', error)
  } finally {
    saving.value = false
  }
}

const close = () => {
  emit('update:modelValue', false)
  form.value = {
    content: '',
    type: 'user',
    source: 'durable',
    tagsInput: '',
    promoteToMagicDoc: true
  }
}

// Watch for suggested content
watch(() => props.suggestedContent, (newValue) => {
  if (newValue && !form.value.content) {
    form.value.content = newValue
  }
}, { immediate: true })
</script>

<template>
  <DialogRoot v-model:open="isOpen">
    <DialogRootPortal>
      <DialogRootOverlay class="fixed inset-0 z-50 bg-surface-primary/80 backdrop-blur-sm" />
      <DialogContent class="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-50 w-full max-w-lg p-0 bg-surface-secondary border border-border rounded-xl shadow-2xl overflow-hidden focus:outline-none">
        <!-- Header -->
        <div class="flex items-center justify-between px-6 py-4 border-b border-border">
          <div class="flex items-center gap-3">
            <div class="w-10 h-10 rounded-xl bg-accent-primary/10 flex items-center justify-center">
              <svg class="w-5 h-5 text-accent-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
              </svg>
            </div>
            <div>
              <DialogTitle class="text-lg font-semibold text-text-primary">
                Remember
              </DialogTitle>
              <DialogDescription class="text-sm text-text-tertiary">
                Save something important for future reference
              </DialogDescription>
            </div>
          </div>
          <DialogRootClose class="p-2 rounded-lg text-text-tertiary hover:text-text-primary hover:bg-surface-tertiary transition-colors">
            <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </DialogRootClose>
        </div>

        <!-- Body -->
        <div class="px-6 py-4 space-y-4 max-h-[60vh] overflow-y-auto">
          <!-- Suggested Content Alert -->
          <div v-if="suggestedContent" class="rounded-xl bg-accent-primary/5 border border-accent-primary/20 p-4">
            <div class="flex items-center gap-2 mb-2 text-accent-primary">
              <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 3v4M3 5h4M6 17v4m-2-2h4m5-16l2.286 6.857L21 12l-5.714 2.143L13 21l-2.286-6.857L5 12l5.714-2.143L13 3z" />
              </svg>
              <span class="text-sm font-medium">Suggested from conversation</span>
            </div>
            <p class="text-sm text-text-secondary line-clamp-2 mb-3">{{ suggestedContent }}</p>
            <RekaButton variant="secondary" size="sm" @click="useSuggestion">
              Use suggestion
            </RekaButton>
          </div>

          <!-- Content Input -->
          <div>
            <label class="block text-sm font-medium text-text-primary mb-1.5">
              What should I remember? <span class="text-status-error">*</span>
            </label>
            <textarea
              v-model="form.content"
              rows="4"
              placeholder="e.g., User prefers dark mode, Project uses Vue 3 with TypeScript..."
              class="w-full px-4 py-3 text-sm bg-surface-secondary border border-border rounded-lg text-text-primary placeholder:text-text-tertiary focus:outline-none focus:ring-2 focus:ring-accent-primary/50 focus:border-accent-primary resize-none"
              autofocus
            />
          </div>

          <!-- Type & Source -->
          <div class="grid grid-cols-2 gap-4">
            <RekaSelect
              v-model="form.type"
              label="Type"
              :options="typeOptions"
              required
            />
            <RekaSelect
              v-model="form.source"
              label="Source"
              :options="sourceOptions"
            />
          </div>

          <!-- Tags -->
          <div>
            <label class="block text-sm font-medium text-text-primary mb-1.5">
              Tags (comma-separated)
            </label>
            <input
              v-model="form.tagsInput"
              type="text"
              placeholder="e.g., preference, frontend, architecture"
              class="w-full px-4 py-2 text-sm bg-surface-secondary border border-border rounded-lg text-text-primary placeholder:text-text-tertiary focus:outline-none focus:ring-2 focus:ring-accent-primary/50 focus:border-accent-primary"
            />
            <div v-if="parsedTags.length > 0" class="flex flex-wrap gap-1.5 mt-2">
              <span
                v-for="tag in parsedTags"
                :key="tag"
                class="px-2 py-1 text-xs rounded-md bg-surface-tertiary text-text-secondary"
              >
                {{ tag }}
              </span>
            </div>
          </div>

          <!-- Promote to Magic Doc -->
          <div class="flex items-start gap-3 p-3 rounded-lg bg-surface-tertiary/50">
            <input
              id="promote"
              v-model="form.promoteToMagicDoc"
              type="checkbox"
              class="mt-0.5 w-4 h-4 rounded border-border bg-surface-secondary text-accent-primary focus:ring-accent-primary/50"
            />
            <label for="promote" class="flex-1 cursor-pointer">
              <p class="text-sm font-medium text-text-primary">Add to CLAUDE.md (Magic Doc)</p>
              <p class="text-xs text-text-tertiary">This will update the project documentation with this memory</p>
            </label>
          </div>

          <!-- Preview -->
          <div v-if="form.content" class="rounded-xl border border-border bg-surface-primary p-4">
            <p class="text-xs font-medium text-text-secondary mb-2">Preview</p>
            <p class="text-sm text-text-primary mb-3">{{ form.content }}</p>
            <div class="flex items-center gap-2">
              <span :class="['px-2 py-0.5 text-xs rounded-md border flex items-center gap-1', typeInfo.bg, typeInfo.border]">
                <svg class="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" :d="typeInfo.icon" />
                </svg>
                {{ form.type }}
              </span>
              <span class="text-xs text-text-tertiary">•</span>
              <span class="text-xs text-text-tertiary">{{ form.source }}</span>
            </div>
          </div>
        </div>

        <!-- Footer -->
        <div class="flex items-center justify-between px-6 py-4 border-t border-border bg-surface-tertiary/30">
          <RekaButton
            variant="ghost"
            size="sm"
            :loading="extracting"
            :disabled="!contextMessages || contextMessages.length === 0"
            @click="extractFromContext"
          >
            <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19.428 15.428a2 2 0 00-1.022-.547l-2.387-.477a6 6 0 00-3.86.517l-.318.158a6 6 0 01-3.86.517L6.05 15.21a2 2 0 00-1.806.547M8 4h8l-1 1v5.172a2 2 0 00.586 1.414l5 5c1.26 1.26.367 3.414-1.415 3.414H4.828c-1.782 0-2.674-2.154-1.414-3.414l5-5A2 2 0 009 10.172V5L8 4z" />
            </svg>
            Auto-extract
          </RekaButton>

          <div class="flex items-center gap-3">
            <RekaButton variant="secondary" @click="close">
              Cancel
            </RekaButton>
            <RekaButton
              variant="primary"
              :loading="saving"
              :disabled="!form.content.trim()"
              @click="save"
            >
              <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
              </svg>
              Remember
            </RekaButton>
          </div>
        </div>
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>

<style scoped>
.line-clamp-2 {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
</style>
