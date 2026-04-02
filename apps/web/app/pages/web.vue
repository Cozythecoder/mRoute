<script setup lang="ts">
import { ref } from 'vue'
import WebSearchPanel from '../components/web/WebSearchPanel.vue'
import WebFetchDialog, { type FetchResult } from '../components/web/WebFetchDialog.vue'

definePageMeta({
  layout: 'default',
})

const showFetchDialog = ref(false)
const lastFetch = ref<FetchResult | null>(null)
</script>

<template>
  <div class="mx-auto max-w-7xl space-y-6 p-6">
    <header class="flex flex-col gap-4 rounded-2xl border border-white/10 bg-slate-950/70 p-6 shadow-glass backdrop-blur-xl md:flex-row md:items-center md:justify-between">
      <div>
        <p class="text-xs font-semibold uppercase tracking-[0.24em] text-cyan-300/80">Web Search</p>
        <h1 class="mt-2 text-3xl font-semibold text-white">Search the web with live citations</h1>
        <p class="mt-2 max-w-3xl text-sm text-slate-400">Run Anthropic-backed web search queries and fetch approved URLs for full-content review.</p>
      </div>

      <div class="flex items-center gap-3">
        <UButton
          color="neutral"
          variant="soft"
          icon="i-heroicons-globe-alt"
          @click="showFetchDialog = true"
        >
          Fetch URL
        </UButton>
      </div>
    </header>

    <div class="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
      <WebSearchPanel class="min-h-[70vh]" />

      <UCard>
        <template #header>
          <div class="flex items-center gap-2">
            <UIcon name="i-heroicons-document-magnifying-glass" class="h-5 w-5 text-cyan-300" />
            <span class="font-semibold text-white">Last fetched page</span>
          </div>
        </template>

        <div v-if="lastFetch" class="space-y-3 text-sm text-slate-300">
          <div>
            <div class="font-medium text-white">{{ lastFetch.title }}</div>
            <div class="mt-1 break-all text-xs text-slate-400">{{ lastFetch.finalUrl }}</div>
          </div>
          <div class="rounded-lg border border-white/10 bg-slate-950/60 p-3 text-xs text-slate-400">
            {{ lastFetch.content.slice(0, 500) }}<span v-if="lastFetch.content.length > 500">…</span>
          </div>
        </div>

        <div v-else class="text-sm text-slate-400">
          Open the fetch dialog to retrieve content from an approved host.
        </div>
      </UCard>
    </div>

    <WebFetchDialog
      v-model="showFetchDialog"
      @fetch="lastFetch = $event"
    />
  </div>
</template>
