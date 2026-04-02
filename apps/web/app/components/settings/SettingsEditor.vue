<!--
  SettingsEditor.vue - Individual setting editor component with enhanced features
  Supports provider connection testing and CLI path auto-detection
  Dark theme: bg #0a0a0f, glass rgba(17,17,25,0.6), cyan accent #06b6d4
-->
<script setup lang="ts">
import { ref, computed } from 'vue'
import RekaCard from '../reka/layout/RekaCard.vue'
import type { SettingSchema, SettingType } from '~/types/settings'

const props = defineProps<{
  schema: SettingSchema
  value: unknown
  modified?: boolean
  error?: string
  testing?: boolean
  detecting?: boolean
}>()

const emit = defineEmits<{
  (e: 'update', value: unknown): void
  (e: 'test' | 'detect'): void
}>()

const showPassword = ref(false)
const testResult = ref<{ success: boolean; message: string } | null>(null)

// Computed options for select/multiselect
const selectOptions = computed(() => {
  if (!props.schema.options) return []
  return props.schema.options.map((o: { value: string; label: string }) => ({
    value: o.value,
    label: o.label,
  }))
})

// Check if this is an API key field
const isApiKey = computed(() =>
  props.schema.key.includes('apiKey') || props.schema.type === 'password'
)

// Check if this is a CLI path field
const isCliPath = computed(() =>
  props.schema.key.includes('cli') ||
  props.schema.key.includes('path') ||
  props.schema.label?.toLowerCase().includes('path')
)

// Get provider name from key (e.g., "providers.anthropic.apiKey" -> "anthropic")
const providerName = computed(() => {
  const match = props.schema.key.match(/providers\.(\w+)\.apiKey/)
  return match ? match[1] : null
})

// Get CLI name from key
const cliName = computed(() => {
  const key = props.schema.key.toLowerCase()
  if (key.includes('claude')) return 'claude'
  if (key.includes('codex')) return 'codex'
  if (key.includes('ollama')) return 'ollama'
  return null
})

// Show test button for provider API keys
const showTestButton = computed(() =>
  isApiKey.value && providerName.value && ['anthropic', 'openai', 'ollama', 'gemini'].includes(providerName.value)
)

// Show auto-detect button for CLI paths
const showDetectButton = computed(() => isCliPath.value && cliName.value)

// Format default value for display
function formatDefault(value: unknown, type: SettingType): string {
  if (value === undefined || value === null) return 'None'
  if (type === 'boolean') return value ? 'true' : 'false'
  if (type === 'array') return `${(value as unknown[]).length} items`
  if (type === 'object') return '{...}'
  return String(value)
}

// Format object for editing
function formatObject(value: unknown): string {
  if (!value) return ''
  try {
    return JSON.stringify(value, null, 2)
  } catch {
    return ''
  }
}

// Parse object from string
function parseObject(value: string): Record<string, unknown> | null {
  try {
    return JSON.parse(value)
  } catch {
    return null
  }
}

// Update array item
function updateArrayItem(index: number, newValue: string) {
  const current = (props.value as string[] || []).slice()
  current[index] = newValue
  emit('update', current)
}

// Remove array item
function removeArrayItem(index: number) {
  const current = (props.value as string[] || []).slice()
  current.splice(index, 1)
  emit('update', current)
}

// Add array item
function addArrayItem() {
  const current = (props.value as string[] || []).slice()
  current.push('')
  emit('update', current)
}

// Get input type for schema type
function getInputType(type: SettingType): string {
  switch (type) {
    case 'number':
      return 'number'
    case 'password':
      return showPassword.value ? 'text' : 'password'
    default:
      return 'text'
  }
}

// Handle number input
function handleNumberUpdate(value: string | number) {
  const num = typeof value === 'string' ? parseFloat(value) : value
  if (!isNaN(num)) {
    emit('update', num)
  }
}

// Handle test connection
function handleTest() {
  testResult.value = null
  emit('test')
}

// Handle auto-detect
function handleDetect() {
  emit('detect')
}
</script>

<template>
  <RekaCard
    :class="[
      'settings-editor transition-all duration-200',
      modified ? 'border-cyan-500/30 bg-cyan-500/5' : '',
      error ? 'border-red-500/30 bg-red-500/5' : ''
    ]"
    variant="outlined"
    padding="md"
    radius="md"
  >
    <div class="flex items-start justify-between gap-4">
      <!-- Label and Description -->
      <div class="flex-1 min-w-0">
        <div class="flex items-center gap-2 flex-wrap">
          <span class="font-medium text-[var(--text-primary)]">{{ schema.label }}</span>
          <span
            v-if="modified"
            class="rounded-full bg-cyan-500/10 px-2 py-0.5 text-xs font-medium text-cyan-400 border border-cyan-500/20"
          >
            Modified
          </span>
          <span
            v-if="schema.required"
            class="rounded-full bg-red-500/10 px-2 py-0.5 text-xs font-medium text-red-400 border border-red-500/20"
          >
            Required
          </span>
        </div>
        <p class="mt-1 text-sm text-[var(--text-secondary)]">{{ schema.description }}</p>

        <!-- Environment Variable -->
        <p
          v-if="schema.envVar"
          class="mt-1 text-xs text-[var(--text-tertiary)]"
        >
          Env: <code class="rounded bg-[var(--surface-tertiary)] px-1.5 py-0.5 text-cyan-400">{{ schema.envVar }}</code>
        </p>

        <!-- Error Message -->
        <p
          v-if="error"
          class="mt-1 text-xs text-red-400"
        >
          {{ error }}
        </p>
      </div>

      <!-- Input Control -->
      <div class="w-72 flex-shrink-0 space-y-2">
        <!-- Boolean -->
        <div v-if="schema.type === 'boolean'" class="flex items-center justify-end">
          <label class="relative inline-flex cursor-pointer items-center">
            <input
              type="checkbox"
              :checked="Boolean(value)"
              class="peer sr-only"
              @change="emit('update', ($event.target as HTMLInputElement).checked)"
            />
            <div class="h-6 w-11 rounded-full bg-[var(--surface-tertiary)] peer-checked:bg-cyan-500 peer-focus:ring-2 peer-focus:ring-cyan-500/20 transition-all"></div>
            <div class="absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white transition-transform peer-checked:translate-x-5"></div>
          </label>
        </div>

        <!-- Number -->
        <input
          v-else-if="schema.type === 'number'"
          type="number"
          :value="String(value ?? schema.default ?? 0)"
          :min="schema.min"
          :max="schema.max"
          :step="schema.step"
          class="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-secondary)] px-3 py-2 text-sm text-[var(--text-primary)] transition-all focus:border-cyan-500/50 focus:outline-none focus:ring-1 focus:ring-cyan-500/20"
          @input="handleNumberUpdate(($event.target as HTMLInputElement).value)"
        />

        <!-- Password / API Key -->
        <div v-else-if="schema.type === 'password' || isApiKey" class="relative">
          <input
            :type="showPassword ? 'text' : 'password'"
            :value="String(value ?? '')"
            :placeholder="schema.placeholder || 'Enter API key'"
            class="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-secondary)] px-3 py-2 pr-20 text-sm text-[var(--text-primary)] transition-all focus:border-cyan-500/50 focus:outline-none focus:ring-1 focus:ring-cyan-500/20"
            @input="emit('update', ($event.target as HTMLInputElement).value)"
          />
          <div class="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
            <button
              v-if="showTestButton"
              type="button"
              :disabled="testing || !value"
              class="rounded p-1 text-cyan-400 hover:bg-cyan-500/10 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              :title="`Test ${providerName} connection`"
              @click="handleTest"
            >
              <UIcon v-if="testing" name="i-heroicons-arrow-path" class="h-4 w-4 animate-spin" />
              <UIcon v-else name="i-heroicons-signal" class="h-4 w-4" />
            </button>
            <button
              type="button"
              class="rounded p-1 text-[var(--text-tertiary)] hover:text-[var(--text-primary)] transition-colors"
              @click="showPassword = !showPassword"
            >
              <UIcon :name="showPassword ? 'i-heroicons-eye-slash' : 'i-heroicons-eye'" class="h-4 w-4" />
            </button>
          </div>
        </div>

        <!-- CLI Path with Auto-detect -->
        <div v-else-if="showDetectButton" class="relative">
          <input
            type="text"
            :value="String(value ?? '')"
            :placeholder="schema.placeholder || `Path to ${cliName} CLI`"
            class="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-secondary)] px-3 py-2 pr-10 text-sm text-[var(--text-primary)] transition-all focus:border-cyan-500/50 focus:outline-none focus:ring-1 focus:ring-cyan-500/20"
            @input="emit('update', ($event.target as HTMLInputElement).value)"
          />
          <button
            type="button"
            :disabled="detecting"
            class="absolute right-3 top-1/2 -translate-y-1/2 text-cyan-400 hover:bg-cyan-500/10 rounded p-1 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            :title="`Auto-detect ${cliName} path`"
            @click="handleDetect"
          >
            <UIcon v-if="detecting" name="i-heroicons-arrow-path" class="h-4 w-4 animate-spin" />
            <UIcon v-else name="i-heroicons-magnifying-glass" class="h-4 w-4" />
          </button>
        </div>

        <!-- Select -->
        <select
          v-else-if="schema.type === 'select' && schema.options"
          :value="String(value ?? schema.default ?? '')"
          class="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-secondary)] px-3 py-2 text-sm text-[var(--text-primary)] transition-all focus:border-cyan-500/50 focus:outline-none focus:ring-1 focus:ring-cyan-500/20"
          @change="emit('update', ($event.target as HTMLSelectElement).value)"
        >
          <option v-for="opt in selectOptions" :key="opt.value" :value="opt.value">
            {{ opt.label }}
          </option>
        </select>

        <!-- Multiselect -->
        <div v-else-if="schema.type === 'multiselect' && schema.options" class="space-y-2">
          <label
            v-for="option in schema.options"
            :key="option.value"
            class="flex cursor-pointer items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface-secondary)] p-2 transition-all hover:border-cyan-500/30"
          >
            <input
              type="checkbox"
              :checked="((value as string[]) || []).includes(option.value)"
              class="h-4 w-4 rounded border-[var(--border)] bg-[var(--surface-tertiary)] text-cyan-500 focus:ring-cyan-500/20"
              @change="emit('update', ($event.target as HTMLInputElement).checked
                ? [...((value as string[]) || []), option.value]
                : ((value as string[]) || []).filter(v => v !== option.value))"
            />
            <span class="text-sm text-[var(--text-secondary)]">{{ option.label }}</span>
          </label>
        </div>

        <!-- Array (string list) -->
        <div v-else-if="schema.type === 'array'" class="space-y-2">
          <div
            v-for="(item, index) in (value as string[] || [])"
            :key="index"
            class="flex items-center gap-2"
          >
            <input
              :value="item"
              class="flex-1 rounded-lg border border-[var(--border)] bg-[var(--surface-secondary)] px-3 py-1.5 text-sm text-[var(--text-primary)] transition-all focus:border-cyan-500/50 focus:outline-none focus:ring-1 focus:ring-cyan-500/20"
              @input="updateArrayItem(index, ($event.target as HTMLInputElement).value)"
            />
            <button
              type="button"
              class="rounded-lg p-1.5 text-red-400 transition-colors hover:bg-red-500/10"
              @click="removeArrayItem(index)"
            >
              <UIcon name="i-heroicons-x-mark" class="h-4 w-4" />
            </button>
          </div>
          <button
            type="button"
            class="flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-[var(--border)] bg-[var(--surface-secondary)]/50 py-2 text-sm text-[var(--text-secondary)] transition-all hover:border-cyan-500/30 hover:text-[var(--text-primary)]"
            @click="addArrayItem"
          >
            <UIcon name="i-heroicons-plus" class="h-4 w-4" />
            Add Item
          </button>
        </div>

        <!-- Object (JSON) -->
        <div v-else-if="schema.type === 'object'">
          <textarea
            :value="formatObject(value)"
            :rows="4"
            placeholder="JSON object"
            class="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-secondary)] px-3 py-2 font-mono text-sm text-[var(--text-primary)] transition-all focus:border-cyan-500/50 focus:outline-none focus:ring-1 focus:ring-cyan-500/20"
            @input="emit('update', parseObject(($event.target as HTMLTextAreaElement).value))"
          />
        </div>

        <!-- String (default) -->
        <input
          v-else
          type="text"
          :value="String(value ?? schema.default ?? '')"
          :placeholder="schema.placeholder"
          class="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-secondary)] px-3 py-2 text-sm text-[var(--text-primary)] transition-all focus:border-cyan-500/50 focus:outline-none focus:ring-1 focus:ring-cyan-500/20"
          @input="emit('update', ($event.target as HTMLInputElement).value)"
        />

        <!-- Test Result -->
        <div
          v-if="testResult || $attrs['data-test-result']"
          class="text-xs rounded-lg px-3 py-2"
          :class="($attrs['data-test-result'] as any)?.success
            ? 'bg-green-500/10 text-green-400 border border-green-500/20'
            : 'bg-red-500/10 text-red-400 border border-red-500/20'"
        >
          <div class="flex items-center gap-1.5">
            <UIcon
              :name="($attrs['data-test-result'] as any)?.success ? 'i-heroicons-check-circle' : 'i-heroicons-exclamation-circle'"
              class="h-4 w-4"
            />
            {{ ($attrs['data-test-result'] as any)?.message || testResult?.message }}
          </div>
        </div>
      </div>
    </div>

    <!-- Default Value -->
    <p
      v-if="schema.default !== undefined && !modified"
      class="mt-2 text-xs text-[var(--text-tertiary)]"
    >
      Default: {{ formatDefault(schema.default, schema.type) }}
    </p>

    <!-- Validation Info -->
    <div
      v-if="schema.validation || schema.min !== undefined || schema.max !== undefined"
      class="mt-2 flex flex-wrap gap-2"
    >
      <span
        v-if="schema.min !== undefined"
        class="rounded-full bg-[var(--surface-tertiary)] px-2 py-0.5 text-xs text-[var(--text-tertiary)]"
      >
        Min: {{ schema.min }}
      </span>
      <span
        v-if="schema.max !== undefined"
        class="rounded-full bg-[var(--surface-tertiary)] px-2 py-0.5 text-xs text-[var(--text-tertiary)]"
      >
        Max: {{ schema.max }}
      </span>
      <span
        v-if="schema.validation?.minLength"
        class="rounded-full bg-[var(--surface-tertiary)] px-2 py-0.5 text-xs text-[var(--text-tertiary)]"
      >
        Min length: {{ schema.validation.minLength }}
      </span>
      <span
        v-if="schema.validation?.maxLength"
        class="rounded-full bg-[var(--surface-tertiary)] px-2 py-0.5 text-xs text-[var(--text-tertiary)]"
      >
        Max length: {{ schema.validation.maxLength }}
      </span>
    </div>
  </RekaCard>
</template>

<style scoped>
.settings-editor :deep(.reka-card__body) {
  padding: 1rem 1.25rem;
}
</style>
