<script setup lang="ts">
import RekaLabel from './RekaLabel.vue'

interface Props {
  label?: string
  error?: string
  help?: string
  required?: boolean
  disabled?: boolean
}

defineProps<Props>()
</script>

<template>
  <div class="space-y-1.5">
    <div class="flex items-center justify-between gap-2">
      <RekaLabel
        v-if="label"
        :required="required"
        :disabled="disabled"
      >
        {{ label }}
      </RekaLabel>
      <slot name="label-extra" />
    </div>

    <div :class="disabled && 'opacity-50'">
      <slot />
    </div>

    <p v-if="error" class="text-sm text-status-error">
      {{ error }}
    </p>
    <p v-else-if="help" class="text-sm text-text-tertiary">
      {{ help }}
    </p>
  </div>
</template>
