<script setup lang="ts">
import {
  RadioGroupItem,
  RadioGroupRoot,
  type RadioGroupRootEmits,
  type RadioGroupRootProps,
} from 'reka-ui'
import { useVModel } from '@vueuse/core'
import RekaLabel from './RekaLabel.vue'

interface Option {
  value: string
  label: string
  disabled?: boolean
}

interface Props extends RadioGroupRootProps {
  options: Option[]
  orientation?: 'horizontal' | 'vertical'
}

const props = withDefaults(defineProps<Props>(), {
  orientation: 'vertical',
})

const emit = defineEmits<RadioGroupRootEmits>()

const modelValue = useVModel(props, 'modelValue', emit, {
  passive: true,
  defaultValue: props.defaultValue,
})
</script>

<template>
  <RadioGroupRoot
    v-model="modelValue"
    :disabled="disabled"
    :required="required"
    :name="name"
    :orientation="orientation"
    :loop="loop"
    :as-child="asChild"
    :class="[
      'flex gap-3',
      orientation === 'horizontal' ? 'flex-row flex-wrap' : 'flex-col',
    ]"
  >
    <div
      v-for="option in options"
      :key="option.value"
      class="flex items-center gap-2.5"
    >
      <RadioGroupItem
        :value="option.value"
        :disabled="disabled || option.disabled"
        :class="[
          'flex h-5 w-5 appearance-none items-center justify-center rounded-full',
          'bg-surface-secondary border border-border',
          'transition-all duration-200',
          'hover:border-text-tertiary',
          'focus:outline-none focus:ring-2 focus:ring-accent-primary/50',
          'data-[state=checked]:border-accent-primary data-[state=checked]:border-[5px]',
          'disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:border-border',
        ]"
      >
        <span class="sr-only">{{ option.label }}</span>
      </RadioGroupItem>

      <RekaLabel
        :for="option.value"
        :disabled="disabled || option.disabled"
        class="cursor-pointer select-none"
      >
        {{ option.label }}
      </RekaLabel>
    </div>
  </RadioGroupRoot>
</template>
