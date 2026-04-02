<script setup lang="ts">
interface Props {
  value?: string
}

defineProps<Props>()

const emit = defineEmits<{
  select: []
}>()

function handleSelect() {
  emit('select')
}

function handleKeydown(event: KeyboardEvent) {
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault()
    handleSelect()
  }
}
</script>

<template>
  <div
    v-bind="$attrs"
    tabindex="0"
    role="button"
    @click="handleSelect"
    @keydown="handleKeydown"
  >
    <slot />
  </div>
</template>
