<script setup lang="ts">
interface Props {
  heading?: string
}

defineProps<Props>()
</script>

<template>
  <div v-bind="$attrs">
    <div v-if="heading" class="px-3 py-2 text-xs font-semibold uppercase tracking-wide text-[var(--text-tertiary)]">
      {{ heading }}
    </div>
    <slot />
  </div>
</template>
