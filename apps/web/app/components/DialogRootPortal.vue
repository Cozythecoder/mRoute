<script setup lang="ts">
import { DialogPortal } from 'reka-ui'
</script>

<template>
  <DialogPortal v-bind="$attrs">
    <slot />
  </DialogPortal>
</template>
