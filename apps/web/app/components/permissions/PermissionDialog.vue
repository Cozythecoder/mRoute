<script setup lang="ts">
import {
  DialogRoot,
  DialogTrigger,
  DialogPortal,
  DialogOverlay,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogClose,
} from 'reka-ui'
import { computed, ref, watch } from 'vue'
import type { PermissionRequest } from '@mroute/core'
import RekaButton from '../reka/RekaButton.vue'

interface Props {
  modelValue: boolean
  approvalId?: string
  request?: PermissionRequest
  preventClose?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  modelValue: false,
  preventClose: false,
})

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  approve: [data: { approvalId: string; applyToSession: boolean; createRule: boolean }]
  deny: [data: { approvalId: string; applyToSession: boolean }]
}>()

const isOpen = computed({
  get: () => props.modelValue,
  set: (value) => emit('update:modelValue', value),
})

const applyToSession = ref(false)
const createRule = ref(false)

const hasArguments = computed(() => {
  return props.request?.arguments && Object.keys(props.request.arguments).length > 0
})

const formattedArguments = computed(() => {
  if (!props.request?.arguments) return '{}'
  return JSON.stringify(props.request.arguments, null, 2)
})

function onApprove() {
  if (!props.approvalId) return

  emit('approve', {
    approvalId: props.approvalId,
    applyToSession: applyToSession.value,
    createRule: createRule.value,
  })

  // Reset state
  applyToSession.value = false
  createRule.value = false
  isOpen.value = false
}

function onDeny() {
  if (!props.approvalId) return

  emit('deny', {
    approvalId: props.approvalId,
    applyToSession: applyToSession.value,
  })

  // Reset state
  applyToSession.value = false
  createRule.value = false
  isOpen.value = false
}

// Reset state when dialog opens
watch(() => props.modelValue, (newValue) => {
  if (newValue) {
    applyToSession.value = false
    createRule.value = false
  }
})
</script>

<template>
  <DialogRoot :open="isOpen" @update:open="(open) => isOpen = open">
    <DialogRootPortal>
      <DialogRootOverlay
        class="fixed inset-0 z-50 bg-surface-primary/80 backdrop-blur-sm data-[state=open]:animate-fadeIn data-[state=closed]:animate-fadeOut"
      />
      <DialogContent
        class="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-50 w-full max-w-lg p-6 bg-surface-secondary border border-border rounded-xl shadow-2xl data-[state=open]:animate-zoomIn data-[state=closed]:animate-zoomOut focus:outline-none"
      >
        <!-- Header -->
        <div class="flex items-center gap-3 mb-4">
          <div class="rounded-full bg-status-warning/10 p-2">
            <svg class="h-6 w-6 text-status-warning" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
          </div>
          <div>
            <DialogTitle class="text-lg font-semibold text-text-primary">
              Permission Required
            </DialogTitle>
            <p class="text-sm text-text-secondary">{{ request?.tool }}</p>
          </div>
        </div>

        <DialogDescription v-if="request" class="text-sm text-text-secondary mb-4">
          {{ request.description }}
        </DialogDescription>

        <div v-if="request" class="space-y-4">
          <!-- Context Info -->
          <div v-if="request.context" class="rounded-lg bg-surface-tertiary p-3 text-xs space-y-1">
            <div v-if="request.context.cwd" class="flex gap-2">
              <span class="text-text-tertiary">Directory:</span>
              <span class="font-mono text-text-secondary">{{ request.context.cwd }}</span>
            </div>
            <div v-if="request.context.file" class="flex gap-2">
              <span class="text-text-tertiary">File:</span>
              <span class="font-mono text-text-secondary">{{ request.context.file }}</span>
            </div>
            <div v-if="request.context.line" class="flex gap-2">
              <span class="text-text-tertiary">Line:</span>
              <span class="font-mono text-text-secondary">{{ request.context.line }}</span>
            </div>
          </div>

          <!-- Arguments -->
          <div v-if="hasArguments" class="space-y-2">
            <span class="text-xs font-medium text-text-tertiary">Arguments:</span>
            <pre class="max-h-32 overflow-auto rounded-lg bg-background p-2 text-xs text-text-secondary">{{ formattedArguments }}</pre>
          </div>

          <!-- Options -->
          <div class="space-y-3 rounded-lg bg-surface-tertiary/50 p-3">
            <label class="flex items-center gap-2 cursor-pointer">
              <input
                v-model="applyToSession"
                type="checkbox"
                class="rounded border-border bg-surface-secondary text-accent-primary focus:ring-accent-primary/50"
              />
              <span class="text-sm text-text-secondary">Apply to this session (remember my choice)</span>
            </label>

            <label v-if="request?.tool" class="flex items-center gap-2 cursor-pointer">
              <input
                v-model="createRule"
                type="checkbox"
                class="rounded border-border bg-surface-secondary text-accent-primary focus:ring-accent-primary/50"
              />
              <span class="text-sm text-text-secondary">Create rule for {{ request.tool }}</span>
            </label>
          </div>
        </div>

        <!-- Footer -->
        <div class="flex justify-end gap-2 mt-6">
          <RekaButton variant="secondary" @click="onDeny">
            Deny
          </RekaButton>
          <RekaButton variant="primary" class="bg-status-warning hover:bg-status-warning/90 text-surface-primary" @click="onApprove">
            <svg class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
            </svg>
            Approve
          </RekaButton>
        </div>

        <DialogRootClose
          class="absolute top-4 right-4 p-2 rounded-lg text-text-tertiary hover:text-text-primary hover:bg-surface-tertiary transition-colors"
        >
          <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
          </svg>
        </DialogRootClose>
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>
