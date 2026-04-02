<script setup lang="ts">
import AsyncState from '~/components/ui/AsyncState.vue'
import ProviderCard from './ProviderCard.vue'

interface Provider {
  name: string
  displayName: string
  status: 'online' | 'offline' | 'idle' | 'connecting'
  models: number
  latency: number | string
  connectionMode?: 'api' | 'cli' | 'hybrid'
  capabilities?: {
    streaming?: boolean
    toolCalling?: boolean
    vision?: boolean
    audio?: boolean
  }
  healthScore?: number
  lastUsed?: string
}

interface Props {
  providers: Provider[]
  loading?: boolean
  selectedProvider?: string | null
  emptyTitle?: string
  emptyDescription?: string
}

withDefaults(defineProps<Props>(), {
  loading: false,
  selectedProvider: null,
  emptyTitle: 'No providers configured',
  emptyDescription: 'Add your first AI provider to start routing requests through mRoute.',
})

const emit = defineEmits<{
  select: [provider: Provider]
  details: [provider: Provider]
  test: [provider: Provider]
  settings: [provider: Provider]
  add: []
}>()
</script>

<template>
  <div class="space-y-6">
    <div
      v-if="loading"
      class="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3"
      aria-live="polite"
      aria-busy="true"
    >
      <div
        v-for="i in 6"
        :key="i"
        class="overflow-hidden rounded-lg border border-white/10 bg-slate-950/70 p-5 backdrop-blur-xl"
      >
        <div class="mb-5 flex items-start gap-4">
          <div class="h-12 w-12 rounded-lg bg-slate-800/90" />
          <div class="flex-1 space-y-2">
            <div class="h-4 w-1/2 rounded-full bg-slate-800/90" />
            <div class="h-3 w-2/5 rounded-full bg-slate-900/80" />
          </div>
        </div>
        <div class="grid gap-3 sm:grid-cols-3">
          <div v-for="j in 3" :key="j" class="h-18 rounded-lg bg-slate-900/75" />
        </div>
        <div class="mt-5 flex gap-2">
          <div class="h-10 flex-1 rounded-md bg-slate-800/90" />
          <div class="h-10 w-28 rounded-md bg-slate-800/90" />
        </div>
      </div>
    </div>

    <AsyncState
      v-else-if="providers.length === 0"
      state="empty"
      :title="emptyTitle"
      :description="emptyDescription"
      action-label="Add provider"
      @action="emit('add')"
    />

    <div
      v-else
      class="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3"
    >
      <ProviderCard
        v-for="provider in providers"
        :key="provider.name"
        v-bind="provider"
        :selected="selectedProvider === provider.name"
        @click="emit('select', provider)"
        @details="emit('details', provider)"
        @test="emit('test', provider)"
        @settings="emit('settings', provider)"
      />
    </div>
  </div>
</template>
