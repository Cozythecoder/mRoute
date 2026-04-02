<script setup lang="ts">
import {
  SwitchRoot,
  SwitchThumb,
  type SwitchRootEmits,
  type SwitchRootProps,
} from 'reka-ui'
import { useVModel } from '@vueuse/core'

interface Props extends SwitchRootProps {}

const props = defineProps<Props>()
const emit = defineEmits<SwitchRootEmits>()

const modelValue = useVModel(props, 'modelValue', emit, {
  passive: true,
  defaultValue: props.defaultValue,
})
</script>

<template>
  <SwitchRoot
    v-model="modelValue"
    :disabled="disabled"
    :required="required"
    :name="name"
    :value="value"
    :as-child="asChild"
    :class="[
      'relative flex h-6 w-11 cursor-pointer rounded-full',
      'transition-colors duration-200',
      'bg-surface-tertiary border border-border',
      'data-[state=checked]:bg-accent-primary data-[state=checked]:border-accent-primary',
      'focus:outline-none focus:ring-2 focus:ring-accent-primary/50',
      'disabled:opacity-50 disabled:cursor-not-allowed',
    ]"
  >
    <SwitchThumb
      :class="[
        'block h-4 w-4 rounded-full bg-white shadow-sm',
        'transition-transform duration-200 will-change-transform',
        'translate-x-1 data-[state=checked]:translate-x-6',
      ]"
    />
  </SwitchRoot>
</template>
