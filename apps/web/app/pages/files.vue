<script setup lang="ts">
import FileBrowser from '../components/files/FileBrowser.vue'

definePageMeta({
  layout: 'default',
})
</script>

<template>
  <div class="mx-auto max-w-7xl space-y-6 p-6">
    <header class="rounded-2xl border border-white/10 bg-slate-950/70 p-6 shadow-glass backdrop-blur-xl">
      <p class="text-xs font-semibold uppercase tracking-[0.24em] text-cyan-300/80">Files</p>
      <h1 class="mt-2 text-3xl font-semibold text-white">Workspace file management</h1>
      <p class="mt-2 max-w-3xl text-sm text-slate-400">Browse the real workspace tree, open and edit files, manage directories, inspect git state, and save changes back to disk.</p>
    </header>

    <div class="min-h-[75vh]">
      <FileBrowser class="h-[75vh]" />
    </div>
  </div>
</template>
