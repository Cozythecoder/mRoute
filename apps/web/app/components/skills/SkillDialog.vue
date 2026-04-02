<!--
  SkillDialog.vue - Skill execution dialog
  Redesigned with modern enterprise glassmorphism aesthetics
  Dark theme: bg #0a0a0f, glass rgba(17,17,25,0.6), cyan accent #06b6d4
-->
<script setup lang="ts">
import { ref, computed, watch } from 'vue'

interface SkillArgument {
  name: string
  description: string
  type: string
  required: boolean
  default?: unknown
  choices?: string[]
}

interface Skill {
  name: string
  description: string
  category: string
  categoryDisplay: string
  source: string
  sourceDisplay: string
  executionMode: string
  arguments?: SkillArgument[]
  allowedTools?: string[]
}

interface SkillDetailResponse {
  success: boolean
  data: Skill & {
    version: string
    author?: string
    mcpServer?: string
    filePath?: string
    isActive: boolean
    conditions?: Array<{
      type: string
      pattern?: string
      value?: string
    }>
    content?: string
  }
}

const props = defineProps<{
  skillName: string | null
}>()

const emit = defineEmits<{
  close: []
  executed: [result: SkillExecutionResult]
}>()

interface SkillExecutionResult {
  success: boolean
  skillName: string
  output?: string
  error?: string
  duration: number
}

const isOpen = computed({
  get: () => !!props.skillName,
  set: (value) => {
    if (!value) emit('close')
  },
})

const skill = ref<SkillDetailResponse['data'] | null>(null)
const loading = ref(false)
const executing = ref(false)
const error = ref<string | null>(null)

// Form state for arguments
const argValues = ref<Record<string, unknown>>({})

watch(() => props.skillName, async (name) => {
  if (name) {
    await loadSkill(name)
  } else {
    skill.value = null
    argValues.value = {}
  }
}, { immediate: true })

watch(() => skill.value, (newSkill) => {
  if (newSkill?.arguments) {
    // Initialize arg values with defaults
    const initial: Record<string, unknown> = {}
    for (const arg of newSkill.arguments) {
      initial[arg.name] = arg.default ?? ''
    }
    argValues.value = initial
  }
}, { immediate: true })

async function loadSkill(name: string) {
  loading.value = true
  error.value = null

  try {
    const response = await fetch(`/api/skills/${name}`)
    const data: SkillDetailResponse = await response.json()

    if (data.success) {
      skill.value = data.data
    } else {
      error.value = 'Failed to load skill details'
    }
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Unknown error'
  } finally {
    loading.value = false
  }
}

function getInputType(argType: string): string {
  switch (argType) {
    case 'number': return 'number'
    case 'boolean': return 'checkbox'
    default: return 'text'
  }
}

const canExecute = computed(() => {
  if (!skill.value?.arguments) return true

  for (const arg of skill.value.arguments) {
    if (arg.required && !argValues.value[arg.name]) {
      return false
    }
  }
  return true
})

async function executeSkill() {
  if (!skill.value) return

  executing.value = true
  error.value = null

  try {
    const response = await fetch('/api/skills/execute', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: skill.value.name,
        args: argValues.value,
      }),
    })

    const result = await response.json()

    if (result.success) {
      emit('executed', {
        success: result.data.success,
        skillName: skill.value.name,
        output: result.data.output,
        error: result.data.error,
        duration: result.data.duration,
      })
      emit('close')
    } else {
      error.value = result.data?.error || 'Execution failed'
    }
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Execution failed'
  } finally {
    executing.value = false
  }
}
</script>

<template>
  <Dialog :open="isOpen" @update:open="isOpen = $event">
    <DialogContent class="max-w-lg border border-[var(--border)] bg-[var(--surface-primary)] p-0 max-h-[80vh] overflow-hidden">
      <div class="p-6 overflow-y-auto">
        <div v-if="loading" class="flex flex-col items-center justify-center py-12">
          <div class="relative h-8 w-8">
            <div class="absolute inset-0 rounded-full bg-cyan-500/20 blur-lg" />
            <UIcon name="i-lucide-loader-2" class="h-8 w-8 animate-spin text-cyan-400" />
          </div>
          <p class="mt-3 text-sm text-[var(--text-secondary)]">Loading skill details...</p>
        </div>

        <div v-else-if="error" class="flex flex-col items-center justify-center py-12 text-center">
          <div class="flex h-12 w-12 items-center justify-center rounded-xl bg-red-500/10">
            <UIcon name="i-lucide-alert-circle" class="h-6 w-6 text-red-400" />
          </div>
          <p class="mt-3 text-sm text-red-400">{{ error }}</p>
        </div>

        <div v-else-if="skill" class="space-y-6">
          <!-- Header -->
          <div class="flex items-start gap-3">
            <div class="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-500/20 to-purple-500/10 border border-cyan-500/20">
              <UIcon name="i-lucide-wand-2" class="h-5 w-5 text-cyan-400" />
            </div>
            <div>
              <h3 class="text-xl font-semibold text-[var(--text-primary)]">{{ skill.name }}</h3>
              <div class="mt-1 flex items-center gap-2">
                <span class="rounded-full bg-cyan-500/10 px-2 py-0.5 text-xs font-medium text-cyan-400 border border-cyan-500/20">
                  {{ skill.categoryDisplay }}
                </span>
                <span class="rounded-full bg-[var(--surface-tertiary)] px-2 py-0.5 text-xs text-[var(--text-tertiary)]">
                  {{ skill.sourceDisplay }}
                </span>
                <span class="rounded-full bg-[var(--surface-tertiary)] px-2 py-0.5 text-xs text-[var(--text-tertiary)]">
                  {{ skill.executionMode }}
                </span>
              </div>
            </div>
          </div>

          <p class="text-sm text-[var(--text-secondary)]">{{ skill.description }}</p>

          <!-- Arguments -->
          <div v-if="skill.arguments && skill.arguments.length > 0" class="rounded-xl border border-[var(--border)] bg-[var(--surface-secondary)] p-4">
            <h4 class="mb-4 flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
              <UIcon name="i-lucide-sliders" class="h-4 w-4" />
              Arguments
            </h4>

            <div class="space-y-4">
              <div v-for="arg in skill.arguments" :key="arg.name">
                <label class="mb-1.5 block text-sm font-medium text-[var(--text-primary)]">
                  {{ arg.name }}
                  <span v-if="arg.required" class="text-red-400">*</span>
                </label>
                <p v-if="arg.description" class="mb-2 text-xs text-[var(--text-secondary)]">{{ arg.description }}</p>

                <select
                  v-if="arg.choices && arg.choices.length > 0"
                  v-model="argValues[arg.name]"
                  class="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-primary)] px-3 py-2 text-sm text-[var(--text-primary)] transition-all focus:border-cyan-500/50 focus:outline-none focus:ring-1 focus:ring-cyan-500/20"
                >
                  <option value="">Select {{ arg.name }}</option>
                  <option v-for="choice in arg.choices" :key="choice" :value="choice">
                    {{ choice }}
                  </option>
                </select>

                <label v-else-if="arg.type === 'boolean'" class="relative inline-flex cursor-pointer items-center">
                  <input
                    v-model="argValues[arg.name]"
                    type="checkbox"
                    class="peer sr-only"
                  />
                  <div class="h-6 w-11 rounded-full bg-[var(--surface-tertiary)] peer-checked:bg-cyan-500 peer-focus:ring-2 peer-focus:ring-cyan-500/20 transition-all"></div>
                  <div class="absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white transition-transform peer-checked:translate-x-5"></div>
                </label>

                <input
                  v-else-if="arg.type === 'number'"
                  v-model.number="argValues[arg.name]"
                  type="number"
                  :placeholder="arg.default !== undefined ? String(arg.default) : ''"
                  class="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-primary)] px-3 py-2 text-sm text-[var(--text-primary)] transition-all focus:border-cyan-500/50 focus:outline-none focus:ring-1 focus:ring-cyan-500/20"
                />

                <textarea
                  v-else-if="arg.type === 'array'"
                  v-model="argValues[arg.name]"
                  :placeholder="arg.default !== undefined ? String(arg.default) : 'Enter values (one per line)'"
                  :rows="3"
                  class="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-primary)] px-3 py-2 text-sm text-[var(--text-primary)] transition-all focus:border-cyan-500/50 focus:outline-none focus:ring-1 focus:ring-cyan-500/20"
                />

                <input
                  v-else
                  v-model="argValues[arg.name]"
                  type="text"
                  :placeholder="arg.default !== undefined ? String(arg.default) : ''"
                  class="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-primary)] px-3 py-2 text-sm text-[var(--text-primary)] transition-all focus:border-cyan-500/50 focus:outline-none focus:ring-1 focus:ring-cyan-500/20"
                />
              </div>
            </div>
          </div>

          <div v-else class="flex items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-secondary)] p-4 text-green-400">
            <UIcon name="i-lucide-check-circle" class="h-5 w-5" />
            <p class="text-sm">This skill requires no arguments</p>
          </div>

          <!-- Allowed Tools -->
          <div v-if="skill.allowedTools && skill.allowedTools.length > 0" class="rounded-xl border border-[var(--border)] bg-[var(--surface-secondary)] p-4">
            <h4 class="mb-3 flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
              <UIcon name="i-lucide-tool" class="h-4 w-4" />
              Allowed Tools
            </h4>
            <div class="flex flex-wrap gap-2">
              <span
                v-for="tool in skill.allowedTools"
                :key="tool"
                class="rounded-full bg-[var(--surface-tertiary)] px-2 py-0.5 text-xs text-[var(--text-secondary)]"
              >
                {{ tool }}
              </span>
            </div>
          </div>

          <!-- Conditions -->
          <div v-if="skill.conditions && skill.conditions.length > 0" class="rounded-xl border border-[var(--border)] bg-[var(--surface-secondary)] p-4">
            <h4 class="mb-3 flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
              <UIcon name="i-lucide-file-check" class="h-4 w-4" />
              Activation Conditions
            </h4>
            <ul class="space-y-2">
              <li v-for="(condition, idx) in skill.conditions" :key="idx" class="flex items-center gap-2 text-sm text-[var(--text-secondary)]">
                <UIcon name="i-lucide-check" class="h-4 w-4 text-green-400" />
                <span v-if="condition.type === 'path' && condition.pattern">
                  Path matches: <code class="rounded bg-[var(--surface-tertiary)] px-1 py-0.5 text-xs">{{ condition.pattern }}</code>
                </span>
                <span v-else-if="condition.type === 'file'">
                  File exists: <code class="rounded bg-[var(--surface-tertiary)] px-1 py-0.5 text-xs">{{ condition.pattern }}</code>
                </span>
                <span v-else-if="condition.type === 'env' && condition.value">
                  Environment: <code class="rounded bg-[var(--surface-tertiary)] px-1 py-0.5 text-xs">{{ condition.value }}</code>
                </span>
                <span v-else-if="condition.type === 'always'">
                  Always active
                </span>
                <span v-else>
                  {{ condition.type }}: {{ condition.pattern || condition.value }}
                </span>
              </li>
            </ul>
          </div>

          <!-- Footer -->
          <div class="flex justify-end gap-2">
            <button
              class="rounded-lg border border-[var(--border)] bg-transparent px-4 py-2 text-sm font-medium text-[var(--text-secondary)] transition-all hover:bg-[var(--surface-secondary)] hover:text-[var(--text-primary)]"
              @click="emit('close')"
            >
              Cancel
            </button>
            <button
              class="flex items-center gap-1.5 rounded-lg bg-cyan-500 px-4 py-2 text-sm font-medium text-white transition-all hover:bg-cyan-400 hover:shadow-lg hover:shadow-cyan-500/25 disabled:cursor-not-allowed disabled:opacity-50"
              :disabled="executing || !canExecute"
              @click="executeSkill"
            >
              <UIcon v-if="executing" name="i-lucide-loader-2" class="h-4 w-4 animate-spin" />
              <UIcon v-else name="i-lucide-play" class="h-4 w-4" />
              {{ executing ? 'Executing...' : 'Execute' }}
            </button>
          </div>
        </div>
      </div>
    </DialogContent>
  </Dialog>
</template>
