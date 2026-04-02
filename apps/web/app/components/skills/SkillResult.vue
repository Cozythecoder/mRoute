<!--
  SkillResult.vue - Skill execution result display
  Redesigned with modern enterprise glassmorphism aesthetics
  Dark theme: bg #0a0a0f, glass rgba(17,17,25,0.6), cyan accent #06b6d4
-->
<script setup lang="ts">
import { ref, computed } from 'vue'

interface SkillExecutionResult {
  success: boolean
  skillName: string
  output?: string
  error?: string
  duration: number
  toolsUsed?: string[]
}

const props = defineProps<{
  result: SkillExecutionResult | null
}>()

const emit = defineEmits<{
  close: []
}>()

const isOpen = computed({
  get: () => !!props.result,
  set: (value) => {
    if (!value) emit('close')
  },
})

const isSuccess = computed(() => props.result?.success ?? false)

const outputLines = computed(() => {
  if (!props.result?.output) return []
  return props.result.output.split('\n').filter(line => line.trim())
})
</script>

<template>
  <Dialog :open="isOpen" @update:open="isOpen = $event">
    <DialogContent class="max-w-lg border border-[var(--border)] bg-[var(--surface-primary)] p-0 max-h-[80vh] overflow-hidden">
      <div class="p-6 overflow-y-auto">
        <div v-if="result" class="space-y-6">
          <!-- Result Header -->
          <div
            class="flex items-center gap-4 rounded-xl p-4 border"
            :class="isSuccess ? 'bg-green-500/5 border-green-500/20' : 'bg-red-500/5 border-red-500/20'"
          >
            <div
              class="flex h-12 w-12 items-center justify-center rounded-xl"
              :class="isSuccess ? 'bg-green-500/10' : 'bg-red-500/10'"
            >
              <UIcon
                :name="isSuccess ? 'i-lucide-check-circle' : 'i-lucide-x-circle'"
                class="h-6 w-6"
                :class="isSuccess ? 'text-green-400' : 'text-red-400'"
              />
            </div>
            <div>
              <p class="font-semibold text-lg" :class="isSuccess ? 'text-green-400' : 'text-red-400'">
                {{ isSuccess ? 'Success' : 'Failed' }}
              </p>
              <p class="text-sm text-[var(--text-tertiary)]">{{ result.duration }}ms</p>
            </div>
          </div>

          <!-- Output -->
          <div v-if="result.output && outputLines.length > 0">
            <h4 class="mb-3 flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
              <UIcon name="i-lucide-terminal" class="h-4 w-4 text-[var(--text-tertiary)]" />
              Output
            </h4>
            <div class="rounded-xl border border-[var(--border)] bg-[var(--surface-secondary)] overflow-hidden">
              <pre class="p-4 font-mono text-sm text-[var(--text-secondary)] max-h-64 overflow-y-auto">{{ result.output }}</pre>
            </div>
          </div>

          <!-- Error -->
          <div v-if="result.error">
            <h4 class="mb-3 flex items-center gap-2 text-sm font-semibold text-red-400">
              <UIcon name="i-lucide-alert-triangle" class="h-4 w-4" />
              Error
            </h4>
            <div class="rounded-xl border border-red-500/20 bg-red-500/5 p-4">
              <p class="font-mono text-sm text-red-300 whitespace-pre-wrap">{{ result.error }}</p>
            </div>
          </div>

          <!-- Tools Used -->
          <div v-if="result.toolsUsed && result.toolsUsed.length > 0">
            <h4 class="mb-3 flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
              <UIcon name="i-lucide-tool" class="h-4 w-4 text-[var(--text-tertiary)]" />
              Tools Used
            </h4>
            <div class="flex flex-wrap gap-2">
              <span
                v-for="tool in result.toolsUsed"
                :key="tool"
                class="rounded-full bg-[var(--surface-tertiary)] px-3 py-1 text-xs text-[var(--text-secondary)]"
              >
                {{ tool }}
              </span>
            </div>
          </div>
        </div>
      </div>

      <!-- Footer -->
      <div class="border-t border-[var(--border)] bg-[var(--surface-secondary)]/50 p-4">
        <div class="flex justify-end gap-2">
          <button
            class="rounded-lg border border-[var(--border)] bg-transparent px-4 py-2 text-sm font-medium text-[var(--text-secondary)] transition-all hover:bg-[var(--surface-secondary)] hover:text-[var(--text-primary)]"
            @click="emit('close')"
          >
            Close
          </button>
          <button
            v-if="!isSuccess"
            class="flex items-center gap-1.5 rounded-lg bg-cyan-500/10 px-4 py-2 text-sm font-medium text-cyan-400 transition-all hover:bg-cyan-500/20 border border-cyan-500/20"
            @click="emit('close')"
          >
            <UIcon name="i-lucide-rotate-ccw" class="h-4 w-4" />
            Try Again
          </button>
        </div>
      </div>
    </DialogContent>
  </Dialog>
</template>
