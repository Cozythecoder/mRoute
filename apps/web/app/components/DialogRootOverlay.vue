<script setup lang="ts">
import { DialogOverlay } from 'reka-ui'
</script>

<template>
  <DialogOverlay v-bind="$attrs">
    <slot />
  </DialogOverlay>
</template>
