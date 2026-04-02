<script setup lang="ts">
import MemoryPanel from '../components/memory/MemoryPanel.vue'

definePageMeta({
  layout: 'default',
})
</script>

<template>
  <div class="mx-auto max-w-7xl space-y-6 p-6">
    <header class="rounded-2xl border border-white/10 bg-slate-950/70 p-6 shadow-glass backdrop-blur-xl">
      <p class="text-xs font-semibold uppercase tracking-[0.24em] text-cyan-300/80">Memory</p>
      <h1 class="mt-2 text-3xl font-semibold text-white">Durable memory search</h1>
      <p class="mt-2 max-w-3xl text-sm text-slate-400">Search session and durable memory, create new entries, inspect memory statistics, and promote items into long-term storage.</p>
    </header>

    <MemoryPanel />
  </div>
</template>
