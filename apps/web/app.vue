<template>
  <div class="min-h-screen bg-background dark">
    <NuxtLayout>
      <NuxtPage />
    </NuxtLayout>
  </div>
</template>

<script setup lang="ts">
useHead({
  title: 'mRoute - Multi-Provider Gateway',
  meta: [
    { name: 'description', content: 'Multi-provider LLM Routing Gateway' }
  ],
  htmlAttrs: {
    class: 'dark',
  }
})
</script>

<style>
html {
  @apply dark;
}
</style>
