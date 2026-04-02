<script setup lang="ts">
import { onMounted, ref } from 'vue'
import ProviderPanel from '../components/providers/ProviderPanel.vue'

definePageMeta({
  layout: 'default',
})

const loading = ref(false)
const summary = ref({
  total: 0,
  available: 0,
  configured: 0,
})

async function loadSummary() {
  loading.value = true

  try {
    const response = await $fetch<{
      count: number
      available: number
      configured: number
    }>('/api/providers')

    summary.value = {
      total: response.count,
      available: response.available,
      configured: response.configured,
    }
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  loadSummary()
})
</script>

<template>
  <div class="mx-auto max-w-7xl space-y-6 p-6">
    <header class="flex flex-col gap-4 rounded-2xl border border-white/10 bg-slate-950/70 p-6 shadow-glass backdrop-blur-xl md:flex-row md:items-center md:justify-between">
      <div>
        <p class="text-xs font-semibold uppercase tracking-[0.24em] text-cyan-300/80">Providers</p>
        <h1 class="mt-2 text-3xl font-semibold text-white">Provider connectivity</h1>
        <p class="mt-2 text-sm text-slate-400">Manage configured providers, inspect health, and run live connection tests.</p>
      </div>

      <UButton
        color="primary"
        variant="soft"
        icon="i-heroicons-arrow-path"
        :loading="loading"
        @click="loadSummary"
      >
        Refresh summary
      </UButton>
    </header>

    <div class="grid gap-4 md:grid-cols-3">
      <UCard>
        <div class="text-sm text-slate-400">Configured providers</div>
        <div class="mt-2 text-3xl font-semibold text-white">{{ summary.configured }}</div>
      </UCard>

      <UCard>
        <div class="text-sm text-slate-400">Healthy providers</div>
        <div class="mt-2 text-3xl font-semibold text-emerald-300">{{ summary.available }}</div>
      </UCard>

      <UCard>
        <div class="text-sm text-slate-400">Catalog entries</div>
        <div class="mt-2 text-3xl font-semibold text-cyan-200">{{ summary.total }}</div>
      </UCard>
    </div>

    <ProviderPanel />
  </div>
</template>
