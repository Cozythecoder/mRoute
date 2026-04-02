<script setup lang="ts">
import { CheckboxIndicator, CheckboxRoot, type CheckboxRootEmits, type CheckboxRootProps } from 'reka-ui'
import { useVModel } from '@vueuse/core'

interface Props extends CheckboxRootProps {
  indeterminate?: boolean
}

const props = defineProps<Props>()
const emit = defineEmits<CheckboxRootEmits>()

const modelValue = useVModel(props, 'modelValue', emit, {
  passive: true,
  defaultValue: props.defaultValue,
})
</script>

<template>
  <CheckboxRoot
    v-model="modelValue"
    :disabled="disabled"
    :required="required"
    :name="name"
    :value="value"
    :indeterminate="indeterminate"
    :as-child="asChild"
    :class="[
      'flex h-5 w-5 appearance-none items-center justify-center rounded-md',
      'bg-surface-secondary border border-border',
      'transition-all duration-200',
      'hover:border-text-tertiary',
      'focus:outline-none focus:ring-2 focus:ring-accent-primary/50',
      'data-[state=checked]:bg-accent-primary data-[state=checked]:border-accent-primary',
      'data-[state=indeterminate]:bg-accent-primary data-[state=indeterminate]:border-accent-primary',
      'disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:border-border',
    ]"
  >
    <CheckboxIndicator
      :class="[
        'flex items-center justify-center text-surface-primary',
        'transition-transform duration-200',
        'data-[state=checked]:scale-100 data-[state=unchecked]:scale-0',
      ]"
    >
      <svg
        v-if="!indeterminate || modelValue === true"
        class="h-3.5 w-3.5"
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
        stroke-width="3"
      >
        <path
          stroke-linecap="round"
          stroke-linejoin="round"
          d="M5 13l4 4L19 7"
        />
      </svg>
      <svg
        v-else
        class="h-3.5 w-3.5"
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
        stroke-width="3"
      >
        <path
          stroke-linecap="round"
          stroke-linejoin="round"
          d="M5 12h14"
        />
      </svg>
    </CheckboxIndicator>
  </CheckboxRoot>
</template>
