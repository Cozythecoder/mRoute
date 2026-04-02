<script setup lang="ts">
import {
  ProgressIndicator,
  ProgressRoot,
} from 'reka-ui'

interface Props {
  value?: number
  max?: number
  variant?: 'default' | 'info' | 'success' | 'warning' | 'error'
  size?: 'sm' | 'md' | 'lg'
  indeterminate?: boolean
  label?: boolean
  showValue?: boolean
  formatValue?: (value: number, max: number) => string
}

const props = withDefaults(defineProps<Props>(), {
  value: 0,
  max: 100,
  variant: 'default',
  size: 'md',
  indeterminate: false,
  label: false,
  showValue: true,
})

const progressValue = computed(() => {
  if (props.indeterminate) return undefined
  return (props.value / props.max) * 100
})

const percentage = computed(() => {
  if (props.indeterminate) return ''
  const percent = Math.round((props.value / props.max) * 100)
  return props.formatValue
    ? props.formatValue(props.value, props.max)
    : `${percent}%`
})

const variantStyles: Record<string, string> = {
  default: 'bg-gray-500',
  info: 'bg-[#06b6d4]',
  success: 'bg-[#10b981]',
  warning: 'bg-[#f59e0b]',
  error: 'bg-[#ef4444]',
}

const sizeStyles = {
  sm: 'h-1.5',
  md: 'h-2',
  lg: 'h-3',
}

const sizeLabelStyles = {
  sm: 'text-xs',
  md: 'text-sm',
  lg: 'text-base',
}
</script>

<template>
  <div class="w-full">
    <div
      v-if="label"
      class="flex justify-between mb-1"
    >
      <span
        :class="[
          'text-gray-600 dark:text-gray-400',
          sizeLabelStyles[size],
        ]"
      >
        <slot>Progress</slot>
      </span>
      <span
        v-if="showValue && !indeterminate"
        :class="[
          'text-gray-600 dark:text-gray-400 font-medium',
          sizeLabelStyles[size],
        ]"
      >
        {{ percentage }}
      </span>
    </div>

    <ProgressRoot
      :class="[
        'relative overflow-hidden rounded-full bg-gray-200 dark:bg-gray-700',
        sizeStyles[size],
      ]"
      :value="progressValue"
    >
      <ProgressIndicator
        v-if="!indeterminate"
        :class="[
          'h-full w-full rounded-full transition-all duration-300 ease-out',
          variantStyles[variant],
        ]"
        :style="{ transform: `translateX(-${100 - (progressValue || 0)}%)` }"
      />
      <div
        v-else
        :class="[
          'absolute inset-0 rounded-full motion-safe:animate-indeterminate',
          variantStyles[variant],
        ]"
      />
    </ProgressRoot>
  </div>
</template>

<style scoped>
@keyframes indeterminate {
  0% {
    transform: translateX(-100%) scaleX(0.3);
  }
  50% {
    transform: translateX(0%) scaleX(0.5);
  }
  100% {
    transform: translateX(100%) scaleX(0.3);
  }
}

.animate-indeterminate {
  animation: indeterminate 2s ease-in-out infinite;
}
</style>
