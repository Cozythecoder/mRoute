<template>
  <Card
    hoverable
    :class-name="[
      'h-full',
      selected && 'border-cyan-500/35 shadow-[0_0_0_1px_rgba(6,182,212,0.28),0_20px_60px_-40px_rgba(6,182,212,0.55)]',
    ].filter(Boolean).join(' ')"
  >
    <div v-if="loading" class="space-y-4" aria-busy="true" aria-live="polite">
      <div class="space-y-2">
        <div class="h-5 w-2/3 rounded-full bg-slate-800/90" />
        <div class="h-4 w-1/3 rounded-full bg-slate-900/80" />
      </div>
      <div class="h-10 rounded-lg bg-slate-900/75" />
      <div class="grid grid-cols-2 gap-3">
        <div v-for="index in 2" :key="index" class="h-14 rounded-lg bg-slate-900/75" />
      </div>
      <div class="h-10 rounded-md bg-slate-800/90" />
    </div>

    <div v-else class="space-y-4">
      <div class="space-y-2">
        <div class="flex items-center justify-between gap-3">
          <h3 class="truncate text-lg font-semibold tracking-tight text-white">{{ name }}</h3>
          <span class="rounded-full border border-cyan-500/20 bg-cyan-500/10 px-2.5 py-1 text-xs font-medium text-cyan-200">
            {{ provider }}
          </span>
        </div>
        <p v-if="description" class="line-clamp-2 text-sm leading-relaxed text-slate-300">
          {{ description }}
        </p>
      </div>

      <div class="grid gap-3 sm:grid-cols-2">
        <div class="rounded-lg border border-white/8 bg-white/4 p-3">
          <span class="text-xs text-slate-400">Capability score</span>
          <div class="mt-1 flex items-center gap-2 text-sm font-semibold text-white">
            <Icon icon="sparkles" :size="14" class-name="text-cyan-300" />
            {{ rating }}
          </div>
        </div>
        <div class="rounded-lg border border-white/8 bg-white/4 p-3">
          <span class="text-xs text-slate-400">Starting price</span>
          <div class="mt-1 flex items-center gap-2 text-sm font-semibold text-white">
            <Icon icon="zap" :size="14" class-name="text-emerald-300" />
            {{ price }}
          </div>
        </div>
      </div>

      <div v-if="capabilities.length > 0" class="flex flex-wrap gap-2">
        <span
          v-for="capability in capabilities"
          :key="capability"
          class="rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-xs text-slate-300"
        >
          {{ capability }}
        </span>
      </div>

      <Button variant="secondary" class-name="w-full">
        View Details
      </Button>
    </div>
  </Card>
</template>

<script setup lang="ts">
import Button from '~/components/ui/Button.vue'
import Card from '~/components/ui/Card.vue'
import Icon from '~/components/ui/Icon.vue'

interface Props {
  name: string
  provider: string
  rating: string
  price: string
  description?: string
  capabilities?: string[]
  loading?: boolean
  selected?: boolean
}

withDefaults(defineProps<Props>(), {
  description: '',
  capabilities: () => [],
  loading: false,
  selected: false,
})
</script>
