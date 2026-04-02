<script setup lang="ts">
import { ref, computed } from 'vue'
import { Primitive, type PrimitiveProps } from 'reka-ui'
import Icon from '~/components/ui/Icon.vue'

interface Props extends PrimitiveProps {
  provider: string
  variant?: 'primary' | 'secondary' | 'ghost'
  size?: 'sm' | 'md'
  disabled?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  variant: 'secondary',
  size: 'md',
  as: 'button'
})

const emit = defineEmits<{
  test: [result: { success: boolean; latency?: number; error?: string }]
}>()

const testing = ref(false)
const lastResult = ref<{ success: boolean; latency?: number; error?: string } | null>(null)

const buttonClasses = computed(() => {
  const base = 'inline-flex items-center justify-center gap-1.5 font-medium transition-all duration-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-accent-primary/50 disabled:opacity-50 disabled:cursor-not-allowed'

  const variants = {
    primary: 'bg-accent-primary text-surface-primary hover:bg-accent-primary/90',
    secondary: 'bg-surface-secondary text-text-primary border border-border hover:bg-surface-tertiary',
    ghost: 'bg-transparent text-text-secondary hover:text-text-primary hover:bg-surface-secondary'
  }

  const sizes = {
    sm: 'px-2.5 py-1 text-xs',
    md: 'px-3 py-1.5 text-sm'
  }

  return [base, variants[props.variant], sizes[props.size]]
})

const statusIcon = computed(() => {
  if (!lastResult.value) return null
  return lastResult.value.success ? 'success' : 'error'
})

const statusColor = computed(() => {
  if (!lastResult.value) return 'currentColor'
  return lastResult.value.success ? '#10b981' : '#ef4444'
})

async function handleTest() {
  if (testing.value || props.disabled) return

  testing.value = true
  lastResult.value = null

  try {
    const response = await $fetch(`/api/providers/${props.provider}/test`, {
      method: 'POST'
    }) as { success: boolean; latency?: number; error?: string }

    lastResult.value = response
    emit('test', response)
  } catch (err) {
    const errorResult = {
      success: false,
      error: err instanceof Error ? err.message : 'Test failed'
    }
    lastResult.value = errorResult
    emit('test', errorResult)
  } finally {
    testing.value = false

    // Clear result after 3 seconds
    setTimeout(() => {
      lastResult.value = null
    }, 3000)
  }
}
</script>

<template>
  <Primitive
    :as="as"
    :as-child="asChild"
    :class="buttonClasses"
    :disabled="disabled || testing"
    @click="handleTest"
  >
    <span v-if="testing" class="animate-spin">
      <Icon icon="refresh" :size="size === 'sm' ? 12 : 14" />
    </span>
    <span v-else-if="lastResult">
      <Icon :icon="statusIcon || 'check'" :size="size === 'sm' ? 12 : 14" :color="statusColor" />
    </span>
    <span v-else>
      <Icon icon="check" :size="size === 'sm' ? 12 : 14" />
    </span>
    <span v-if="testing">Testing...</span>
    <span v-else-if="lastResult?.success && lastResult.latency">{{ lastResult.latency }}ms</span>
    <span v-else>Test</span>
  </Primitive>
</template>
