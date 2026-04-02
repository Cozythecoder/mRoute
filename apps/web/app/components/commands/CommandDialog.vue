<!--
  CommandDialog.vue - Command execution dialog
  Redesigned with modern enterprise glassmorphism aesthetics
  Dark theme: bg #0a0a0f, glass rgba(17,17,25,0.6), cyan accent #06b6d4
-->
<script setup lang="ts">
import type { CommandDefinition, CommandExecutionResponse } from '@mroute/core'
import type { Component } from 'vue'
import {
  DialogRoot,
  DialogContent,
  DialogTitle,
} from 'reka-ui'

const props = defineProps<{
  modelValue: boolean
  command: CommandDefinition | null
  sessionId?: string
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', value: boolean): void
  (e: 'executed', result: CommandExecutionResponse): void
}>()

const argValues = reactive<Record<string, unknown>>({})
const executing = ref(false)
const error = ref('')
const result = ref<CommandExecutionResponse | null>(null)

// Reset form when command changes
watch(() => props.command, (cmd) => {
  if (cmd) {
    // Set default values
    for (const arg of cmd.arguments || []) {
      argValues[arg.name] = arg.default
    }
    error.value = ''
    result.value = null
  }
}, { immediate: true })

async function executeCommand() {
  if (!props.command) return

  executing.value = true
  error.value = ''

  try {
    const response = await fetch('/api/commands/execute', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        command: props.command.name,
        arguments: { ...argValues },
        sessionId: props.sessionId
      })
    })
    if (!response.ok) {
      throw new Error(`Command execution failed: ${response.status}`)
    }
    const data = await response.json() as CommandExecutionResponse

    result.value = data
    emit('executed', data)
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Command execution failed'
    error.value = message
  } finally {
    executing.value = false
  }
}

function getInputType(argType: string): string {
  switch (argType) {
    case 'number': return 'number'
    case 'boolean': return 'checkbox'
    default: return 'text'
  }
}

function close() {
  emit('update:modelValue', false)
}

// Component mapping for local-jsx commands
const componentMap: Record<string, Component> = {
  // These would be imported and registered
  // SessionSelector: () => import('./SessionSelector.vue'),
  // AgentManager: () => import('./AgentManager.vue'),
  // TaskManager: () => import('./TaskManager.vue'),
  // etc.
}

const DynamicComponent = computed(() => {
  if (props.command?.type === 'local-jsx' && props.command.component) {
    return componentMap[props.command.component]
  }
  return null
})
</script>

<template>
  <DialogRoot :open="modelValue" @update:open="emit('update:modelValue', $event)">
    <DialogContent class="max-w-lg border border-[var(--border)] bg-[var(--surface-primary)] p-0">
      <div v-if="command" class="p-6">
        <!-- Header -->
        <div class="mb-6 flex items-start justify-between">
          <div class="flex items-start gap-3">
            <div class="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-500/20 to-purple-500/10 border border-cyan-500/20">
              <UIcon
                :name="command.type === 'prompt'
                  ? 'i-heroicons-chat-bubble-left-right'
                  : command.type === 'local-jsx'
                    ? 'i-heroicons-window'
                    : 'i-heroicons-cog-6-tooth'"
                class="h-5 w-5 text-cyan-400"
              />
            </div>
            <div>
              <DialogTitle class="text-lg font-semibold text-[var(--text-primary)]">{{ command.name }}</DialogTitle>
              <p class="text-sm text-[var(--text-secondary)]">{{ command.description }}</p>
            </div>
          </div>
          <button
            class="rounded-lg p-2 text-[var(--text-tertiary)] transition-colors hover:bg-[var(--surface-tertiary)] hover:text-[var(--text-primary)]"
            @click="close"
          >
            <UIcon name="i-heroicons-x-mark" class="h-4 w-4" />
          </button>
        </div>

        <!-- Arguments Form -->
        <div v-if="command.arguments?.length" class="mb-6 space-y-4">
          <div
            v-for="arg in command.arguments"
            :key="arg.name"
          >
            <label class="mb-1.5 block text-sm font-medium text-[var(--text-primary)]">
              {{ arg.name }}
              <span v-if="arg.required" class="text-red-400">*</span>
            </label>
            <p v-if="arg.description" class="mb-2 text-xs text-[var(--text-secondary)]">{{ arg.description }}</p>

            <!-- Enum/Choices -->
            <select
              v-if="arg.choices"
              v-model="argValues[arg.name]"
              class="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-secondary)] px-3 py-2 text-sm text-[var(--text-primary)] transition-all focus:border-cyan-500/50 focus:outline-none focus:ring-1 focus:ring-cyan-500/20"
            >
              <option value="">Select {{ arg.name }}</option>
              <option v-for="choice in arg.choices" :key="choice" :value="choice">
                {{ choice }}
              </option>
            </select>

            <!-- Boolean -->
            <label v-else-if="arg.type === 'boolean'" class="relative inline-flex cursor-pointer items-center">
              <input
                v-model="argValues[arg.name]"
                type="checkbox"
                class="peer sr-only"
              />
              <div class="h-6 w-11 rounded-full bg-[var(--surface-tertiary)] peer-checked:bg-cyan-500 peer-focus:ring-2 peer-focus:ring-cyan-500/20 transition-all"></div>
              <div class="absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white transition-transform peer-checked:translate-x-5"></div>
            </label>

            <!-- Number -->
            <input
              v-else-if="arg.type === 'number'"
              v-model.number="argValues[arg.name]"
              type="number"
              class="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-secondary)] px-3 py-2 text-sm text-[var(--text-primary)] transition-all focus:border-cyan-500/50 focus:outline-none focus:ring-1 focus:ring-cyan-500/20"
            />

            <!-- String/Text -->
            <input
              v-else
              v-model="argValues[arg.name]"
              type="text"
              :placeholder="arg.default ? String(arg.default) : undefined"
              class="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-secondary)] px-3 py-2 text-sm text-[var(--text-primary)] transition-all focus:border-cyan-500/50 focus:outline-none focus:ring-1 focus:ring-cyan-500/20"
            />
          </div>
        </div>

        <!-- Examples -->
        <div v-if="command.examples?.length" class="mb-6">
          <p class="mb-2 text-xs font-semibold uppercase tracking-wider text-[var(--text-tertiary)]">Examples</p>
          <div class="space-y-1">
            <code
              v-for="example in command.examples"
              :key="example"
              class="block rounded-lg bg-[var(--surface-secondary)] px-3 py-1.5 font-mono text-xs text-[var(--text-secondary)]"
            >
              {{ example }}
            </code>
          </div>
        </div>

        <!-- Error -->
        <div
          v-if="error"
          class="mb-4 flex items-start gap-2 rounded-lg border border-red-500/30 bg-red-500/10 p-3"
        >
          <UIcon name="i-heroicons-exclamation-triangle" class="h-5 w-5 flex-shrink-0 text-red-400" />
          <p class="text-sm text-red-200">{{ error }}</p>
        </div>

        <!-- Result -->
        <div v-if="result" class="mb-6 space-y-4">
          <div class="flex items-start gap-2 rounded-lg border border-green-500/30 bg-green-500/10 p-3">
            <UIcon name="i-heroicons-check-circle" class="h-5 w-5 flex-shrink-0 text-green-400" />
            <p class="text-sm text-green-200">Command executed successfully</p>
          </div>

          <!-- Prompt result -->
          <div v-if="result.type === 'prompt' && result.content" class="rounded-lg border border-[var(--border)] bg-[var(--surface-secondary)] p-3">
            <p class="mb-1 text-xs font-semibold uppercase tracking-wider text-[var(--text-tertiary)]">Response</p>
            <p class="text-sm text-[var(--text-secondary)] whitespace-pre-wrap">{{ result.content }}</p>
          </div>

          <!-- Local result -->
          <div v-else-if="result.type === 'local' && result.data" class="rounded-lg border border-[var(--border)] bg-[var(--surface-secondary)] p-3">
            <p class="mb-1 text-xs font-semibold uppercase tracking-wider text-[var(--text-tertiary)]">Result</p>
            <pre class="font-mono text-xs text-[var(--text-secondary)] overflow-x-auto">{{ JSON.stringify(result.data, null, 2) }}</pre>
          </div>

          <!-- Local-JSX component state -->
          <div v-else-if="result.type === 'local-jsx' && result.componentState && typeof result.componentState.props === 'object' && result.componentState.props !== null" class="rounded-lg border border-[var(--border)] bg-[var(--surface-secondary)] p-3">
            <component
              :is="DynamicComponent"
              v-if="DynamicComponent"
              v-bind="result.componentState.props as Record<string, unknown>"
            />
            <div v-else class="text-center text-[var(--text-secondary)]">
              <UIcon name="i-heroicons-window" class="mx-auto mb-2 h-8 w-8" />
              <p class="text-sm">Component: {{ result.componentState.component }}</p>
              <pre class="mt-2 rounded bg-[var(--surface-tertiary)] p-2 text-left font-mono text-xs">{{ JSON.stringify(result.componentState.props, null, 2) }}</pre>
            </div>
          </div>
        </div>

        <!-- Footer Actions -->
        <div class="flex justify-end gap-2">
          <button
            class="rounded-lg border border-[var(--border)] bg-transparent px-4 py-2 text-sm font-medium text-[var(--text-secondary)] transition-all hover:bg-[var(--surface-secondary)] hover:text-[var(--text-primary)]"
            @click="close"
          >
            Cancel
          </button>
          <button
            class="flex items-center gap-1.5 rounded-lg bg-cyan-500 px-4 py-2 text-sm font-medium text-white transition-all hover:bg-cyan-400 hover:shadow-lg hover:shadow-cyan-500/25 disabled:cursor-not-allowed disabled:opacity-50"
            :disabled="executing"
            @click="executeCommand"
          >
            <UIcon v-if="executing" name="i-heroicons-arrow-path" class="h-4 w-4 animate-spin" />
            <span>{{ executing ? 'Executing...' : 'Execute' }}</span>
          </button>
        </div>
      </div>
    </DialogContent>
  </DialogRoot>
</template>
