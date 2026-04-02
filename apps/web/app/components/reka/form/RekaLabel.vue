<script setup lang="ts">
import { Label, type LabelProps } from 'reka-ui'

interface Props extends LabelProps {
  required?: boolean
  disabled?: boolean
}

const props = defineProps<Props>()
</script>

<template>
  <Label
    v-bind="props"
    :class="[
      'text-sm font-medium transition-colors duration-200',
      disabled ? 'text-text-tertiary cursor-not-allowed' : 'text-text-primary',
    ]"
  >
    <slot />
    <span v-if="required" class="ml-1 text-status-error">*</span>
  </Label>
</template>
