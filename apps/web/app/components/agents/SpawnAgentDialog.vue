<script setup lang="ts">
import { ref, watch, computed } from 'vue'
import {
  DialogRoot,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
  AccordionRoot,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
  Separator
} from 'reka-ui'
import RekaCard from '../reka/layout/RekaCard.vue'
import RekaButton from '../reka/RekaButton.vue'
import RekaInput from '../reka/RekaInput.vue'
import RekaSelect from '../reka/RekaSelect.vue'
import RekaSlider from '../reka/form/RekaSlider.vue'
import Icon from '../ui/Icon.vue'

export interface SpawnConfig {
  name: string
  type: 'coder' | 'reviewer' | 'architect' | 'tester' | 'debugger' | 'custom'
  mode: 'sync' | 'async' | 'background'
  prompt: string
  parentId?: string
  worktree: {
    enabled: boolean
    name?: string
    baseBranch?: string
    preserve: boolean
  }
  tokenBudget: {
    promptTokens: number
    completionTokens: number
    totalTokens: number
  }
  provider?: string
  model?: string
  timeoutMs: number
}

interface Props {
  open: boolean
  parentId?: string
}

const props = defineProps<Props>()

const emit = defineEmits<{
  'update:open': [value: boolean]
  spawn: [config: SpawnConfig]
}>()

const isOpen = computed({
  get: () => props.open,
  set: (value) => emit('update:open', value)
})

const agentTypes = [
  { value: 'coder' as const, label: 'Coder', description: 'Writes and edits code', icon: 'M10 20l4-16m4 4l4 4-4 4M6 16l-4-4 4-4', color: 'bg-accent-primary/10 text-accent-primary' },
  { value: 'reviewer' as const, label: 'Reviewer', description: 'Reviews code quality', icon: 'M15 12a3 3 0 11-6 0 3 3 0 016 0z M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z', color: 'bg-accent-secondary/10 text-accent-secondary' },
  { value: 'architect' as const, label: 'Architect', description: 'Designs systems', icon: 'M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4', color: 'bg-status-success/10 text-status-success' },
  { value: 'tester' as const, label: 'Tester', description: 'Creates and runs tests', icon: 'M19.428 15.428a2 2 0 00-1.022-.547l-2.387-.477a6 6 0 00-3.86.517l-.318.158a6 6 0 01-3.86.517L6.05 15.21a2 2 0 00-1.806.547M8 4h8l-1 1v5.172a2 2 0 00.586 1.414l5 5c1.26 1.26.367 3.414-1.415 3.414H4.828c-1.782 0-2.674-2.154-1.414-3.414l5-5A2 2 0 009 10.172V5L8 4z', color: 'bg-status-warning/10 text-status-warning' },
  { value: 'debugger' as const, label: 'Debugger', description: 'Fixes bugs', icon: 'M10 20l4-16m4 4l4 4-4 4M6 16l-4-4 4-4M12 6l-4 4 4 4', color: 'bg-status-error/10 text-status-error' },
  { value: 'custom' as const, label: 'Custom', description: 'Custom agent', icon: 'M5 3v4M3 5h4M6 17v4m-2-2h4m5-16l2.286 6.857L21 12l-5.714 2.143L13 21l-2.286-6.857L5 12l5.714-2.143L13 3z', color: 'bg-surface-tertiary text-text-secondary' }
]

const executionModes = [
  { value: 'sync' as const, label: 'Sync', description: 'Wait for completion' },
  { value: 'async' as const, label: 'Async', description: 'Run with monitoring' },
  { value: 'background' as const, label: 'Background', description: 'Run detached' }
]

const providers = ['anthropic', 'openai', 'google', 'cohere', 'ollama']

const form = ref<SpawnConfig>({
  name: '',
  type: 'custom',
  mode: 'async',
  prompt: '',
  parentId: props.parentId,
  worktree: {
    enabled: false,
    name: '',
    baseBranch: 'main',
    preserve: false
  },
  tokenBudget: {
    promptTokens: 8000,
    completionTokens: 4000,
    totalTokens: 12000
  },
  timeoutMs: 300000
})

const spawning = ref(false)
const error = ref('')
const advancedOpen = ref('')

const isValid = computed(() => {
  return form.value.prompt.trim().length > 0
})

const tokenPercentage = computed(() => {
  return Math.min(100, (form.value.tokenBudget.totalTokens / 20000) * 100)
})

watch(() => props.parentId, (newVal) => {
  form.value.parentId = newVal
}, { immediate: true })

function close() {
  isOpen.value = false
  error.value = ''
}

function resetForm() {
  form.value = {
    name: '',
    type: 'custom',
    mode: 'async',
    prompt: '',
    parentId: props.parentId,
    worktree: {
      enabled: false,
      name: '',
      baseBranch: 'main',
      preserve: false
    },
    tokenBudget: {
      promptTokens: 8000,
      completionTokens: 4000,
      totalTokens: 12000
    },
    timeoutMs: 300000
  }
}

async function spawn() {
  if (!isValid.value) return

  spawning.value = true
  error.value = ''

  try {
    const result = await fetch('/api/agents/spawn', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: form.value.name || undefined,
        type: form.value.type,
        mode: form.value.mode,
        prompt: form.value.prompt,
        parentId: form.value.parentId,
        worktree: form.value.worktree.enabled ? {
          enabled: true,
          name: form.value.worktree.name || undefined,
          baseBranch: form.value.worktree.baseBranch || undefined,
          preserve: form.value.worktree.preserve
        } : undefined,
        tokenBudget: form.value.tokenBudget,
        provider: form.value.provider,
        model: form.value.model,
        timeoutMs: form.value.timeoutMs
      })
    })

    const response = await result.json() as Record<string, unknown>

    emit('spawn', { ...form.value, ...response })
    close()
    resetForm()
  } catch (err: any) {
    error.value = err.message || 'Failed to spawn agent'
  } finally {
    spawning.value = false
  }
}
</script>

<template>
  <DialogRoot v-model:open="isOpen">
    <DialogContent class="max-w-2xl max-h-[90vh] overflow-y-auto bg-surface-primary border-border">
      <div class="border-b border-border pb-4">
        <div class="flex items-center justify-between">
          <div class="flex items-center gap-3">
            <div class="w-10 h-10 rounded-lg bg-accent-primary/10 flex items-center justify-center">
              <svg class="w-5 h-5 text-accent-primary" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 10V3L4 14h7v7l9-11h-7z" />
              </svg>
            </div>
            <div>
              <DialogTitle class="text-xl font-semibold text-text-primary">Spawn New Agent</DialogTitle>
              <DialogDescription class="text-sm text-text-tertiary mt-0.5">
                Create and configure a new AI agent
              </DialogDescription>
            </div>
          </div>
        </div>
      </div>

      <form @submit.prevent="spawn" class="py-4 space-y-6">
        <!-- Basic Info -->
        <div class="grid gap-4 sm:grid-cols-2">
          <div class="space-y-2">
            <label class="text-sm font-medium text-text-primary">Agent Name</label>
            <input
              v-model="form.name"
              type="text"
              placeholder="my-coder-agent"
              class="input-base"
            />
            <p class="text-xs text-text-tertiary">Optional - auto-generated if empty</p>
          </div>

          <div class="space-y-2">
            <label class="text-sm font-medium text-text-primary">Agent Type <span class="text-status-error">*</span></label>
            <select v-model="form.type" class="input-base">
              <option v-for="type in agentTypes" :key="type.value" :value="type.value">
                {{ type.label }}
              </option>
            </select>
          </div>
        </div>

        <!-- Type Selection Cards -->
        <div class="grid grid-cols-2 sm:grid-cols-3 gap-2">
          <button
            v-for="type in agentTypes"
            :key="type.value"
            type="button"
            :class="[
              'p-3 rounded-lg border text-left transition-all',
              form.type === type.value
                ? 'border-accent-primary bg-accent-primary/10'
                : 'border-border bg-surface-secondary hover:border-text-tertiary'
            ]"
            @click="form.type = type.value"
          >
            <div
              class="w-8 h-8 rounded-lg flex items-center justify-center mb-2"
              :class="type.color"
            >
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" :d="type.icon" />
              </svg>
            </div>
            <p class="text-sm font-medium text-text-primary">{{ type.label }}</p>
            <p class="text-xs text-text-tertiary">{{ type.description }}</p>
          </button>
        </div>

        <!-- Execution Mode -->
        <div class="space-y-3">
          <label class="text-sm font-medium text-text-primary">Execution Mode <span class="text-status-error">*</span></label>
          <div class="grid grid-cols-3 gap-2">
            <button
              v-for="mode in executionModes"
              :key="mode.value"
              type="button"
              :class="[
                'p-3 rounded-lg border text-left transition-all',
                form.mode === mode.value
                  ? 'border-accent-primary bg-accent-primary/10'
                  : 'border-border bg-surface-secondary hover:border-text-tertiary'
              ]"
              @click="form.mode = mode.value"
            >
              <p class="text-sm font-medium text-text-primary">{{ mode.label }}</p>
              <p class="text-xs text-text-tertiary">{{ mode.description }}</p>
            </button>
          </div>
        </div>

        <!-- Prompt -->
        <div class="space-y-2">
          <label class="text-sm font-medium text-text-primary">
            Task / Prompt <span class="text-status-error">*</span>
          </label>
          <textarea
            v-model="form.prompt"
            rows="4"
            placeholder="Describe the task for this agent..."
            class="input-base resize-none"
            required
          />
        </div>

        <!-- Error Message -->
        <div
          v-if="error"
          class="flex items-center gap-2 p-3 rounded-lg bg-status-error/10 border border-status-error/20 text-status-error text-sm"
        >
          <svg class="w-5 h-5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          {{ error }}
        </div>

        <!-- Advanced Options -->
        <AccordionRoot v-model="advancedOpen" type="single" collapsible class="border border-border rounded-lg">
          <AccordionItem value="advanced" class="border-0">
            <AccordionTrigger class="px-4 py-3 hover:no-underline hover:bg-surface-secondary rounded-lg">
              <div class="flex items-center gap-2 text-text-primary">
                <svg class="w-4 h-4 text-text-tertiary" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                </svg>
                <span class="text-sm font-medium">Advanced Options</span>
              </div>
            </AccordionTrigger>
            <AccordionContent class="px-4 pb-4 space-y-4">
              <!-- Worktree Isolation -->
              <RekaCard variant="default" padding="none" class="bg-surface-secondary border-border">
                <template #header>
                  <div class="flex items-center gap-2 p-3 pb-2">
                    <svg class="w-4 h-4 text-text-tertiary" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z" />
                    </svg>
                    <span class="text-sm font-medium text-text-primary">Worktree Isolation</span>
                  </div>
                </template>
                <div class="p-3 pt-0 space-y-3">
                  <label class="flex items-center gap-2 cursor-pointer">
                    <input v-model="form.worktree.enabled" type="checkbox" class="rounded border-border bg-surface-tertiary text-accent-primary focus:ring-accent-primary" />
                    <span class="text-sm text-text-secondary">Enable worktree isolation</span>
                  </label>

                  <div v-if="form.worktree.enabled" class="grid gap-3 sm:grid-cols-2">
                    <div class="space-y-1">
                      <label class="text-xs text-text-tertiary">Worktree Name</label>
                      <input v-model="form.worktree.name" type="text" placeholder="auto-generated" class="input-base text-sm" />
                    </div>
                    <div class="space-y-1">
                      <label class="text-xs text-text-tertiary">Base Branch</label>
                      <input v-model="form.worktree.baseBranch" type="text" placeholder="main" class="input-base text-sm" />
                    </div>
                    <label class="flex items-center gap-2 cursor-pointer sm:col-span-2">
                      <input v-model="form.worktree.preserve" type="checkbox" class="rounded border-border bg-surface-tertiary text-accent-primary focus:ring-accent-primary" />
                      <span class="text-sm text-text-secondary">Preserve worktree after completion</span>
                    </label>
                  </div>
                </div>
              </RekaCard>

              <Separator class="bg-border" />

              <!-- Token Budget -->
              <RekaCard variant="default" padding="none" class="bg-surface-secondary border-border">
                <template #header>
                  <div class="flex items-center gap-2 p-3 pb-2">
                    <svg class="w-4 h-4 text-text-tertiary" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                    <span class="text-sm font-medium text-text-primary">Token Budget</span>
                  </div>
                </template>
                <div class="p-3 pt-0 space-y-3">
                  <div class="grid gap-3 sm:grid-cols-3">
                    <div class="space-y-1">
                      <label class="text-xs text-text-tertiary">Prompt Tokens</label>
                      <input v-model.number="form.tokenBudget.promptTokens" type="number" min="1000" step="1000" class="input-base text-sm" />
                    </div>
                    <div class="space-y-1">
                      <label class="text-xs text-text-tertiary">Completion Tokens</label>
                      <input v-model.number="form.tokenBudget.completionTokens" type="number" min="1000" step="1000" class="input-base text-sm" />
                    </div>
                    <div class="space-y-1">
                      <label class="text-xs text-text-tertiary">Total Tokens</label>
                      <input v-model.number="form.tokenBudget.totalTokens" type="number" min="2000" step="1000" class="input-base text-sm" />
                    </div>
                  </div>
                  <div class="h-2 bg-surface-tertiary rounded-full overflow-hidden">
                    <div
                      class="h-full rounded-full bg-accent-primary transition-all"
                      :style="{ width: `${tokenPercentage}%` }"
                    />
                  </div>
                  <p class="text-xs text-text-tertiary">{{ tokenPercentage.toFixed(0) }}% of 20k limit</p>
                </div>
              </RekaCard>

              <Separator class="bg-border" />

              <!-- Provider & Model -->
              <div class="grid gap-3 sm:grid-cols-2">
                <div class="space-y-1">
                  <label class="text-xs text-text-tertiary">Provider</label>
                  <select v-model="form.provider" class="input-base text-sm">
                    <option value="">Default</option>
                    <option v-for="provider in providers" :key="provider" :value="provider">
                      {{ provider }}
                    </option>
                  </select>
                </div>
                <div class="space-y-1">
                  <label class="text-xs text-text-tertiary">Model</label>
                  <input v-model="form.model" type="text" placeholder="Provider default" class="input-base text-sm" />
                </div>
              </div>

              <!-- Timeout -->
              <div class="space-y-1">
                <label class="text-xs text-text-tertiary">Timeout (ms)</label>
                <input v-model.number="form.timeoutMs" type="number" min="1000" step="1000" placeholder="300000" class="input-base text-sm" />
                <p class="text-xs text-text-tertiary">Default: 5 minutes (300000ms)</p>
              </div>

              <!-- Parent ID -->
              <div v-if="parentId" class="space-y-1">
                <label class="text-xs text-text-tertiary">Parent Agent</label>
                <input :value="parentId" type="text" disabled class="input-base text-sm opacity-50" />
                <p class="text-xs text-text-tertiary">This agent will be spawned as a teammate</p>
              </div>
            </AccordionContent>
          </AccordionItem>
        </AccordionRoot>
      </form>

      <div class="border-t border-border pt-4">
        <div class="flex items-center justify-end gap-2 w-full">
          <button type="button" class="btn-secondary" @click="close">
            Cancel
          </button>
          <button
            type="submit"
            class="btn-primary"
            :disabled="!isValid || spawning"
            @click="spawn"
          >
            <span v-if="spawning" class="animate-spin">
              <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24">
                <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
              </svg>
            </span>
            <span v-else>
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 10V3L4 14h7v7l9-11h-7z" />
              </svg>
            </span>
            Spawn Agent
          </button>
        </div>
      </div>
    </DialogContent>
  </DialogRoot>
</template>
