<script setup lang="ts">
import { computed } from 'vue'

interface Props {
  label: string
  value: string
  meta?: string
  accent?: boolean
  trend?: 'up' | 'down' | 'neutral'
  trendValue?: string
  loading?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  meta: '',
  accent: false,
  trend: 'neutral',
  trendValue: '',
  loading: false,
})

const trendClasses = computed(() => {
  switch (props.trend) {
    case 'up':
      return 'border-emerald-500/20 bg-emerald-500/10 text-emerald-200'
    case 'down':
      return 'border-rose-500/20 bg-rose-500/10 text-rose-200'
    default:
      return 'border-white/10 bg-white/5 text-slate-300'
  }
})

const trendIcon = computed(() => {
  switch (props.trend) {
    case 'up':
      return 'M5 10l7-7m0 0l7 7m-7-7v18'
    case 'down':
      return 'M19 14l-7 7m0 0l-7-7m7 7V3'
    default:
      return 'M20 12H4'
  }
})
</script>

<template>
  <div
    class="relative overflow-hidden rounded-lg border border-white/10 bg-slate-950/75 p-5 shadow-glass backdrop-blur-xl transition-all duration-300"
    :class="{
      'hover:-translate-y-0.5 hover:border-cyan-500/20 hover:bg-slate-950/85': !accent && !loading,
      'border-cyan-500/20 bg-gradient-to-br from-cyan-500/10 via-slate-950/90 to-sky-500/5 shadow-[0_24px_60px_-40px_rgba(6,182,212,0.65)]': accent && !loading,
    }"
  >
    <div class="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-cyan-400/35 to-transparent" />

    <div
      v-if="loading"
      class="space-y-4"
      aria-busy="true"
      aria-live="polite"
      role="status"
    >
      <div class="flex items-center justify-between gap-3">
        <div class="h-3 w-24 rounded-full bg-slate-800/85" />
        <div class="h-6 w-16 rounded-full bg-slate-900/75" />
      </div>
      <div class="h-9 w-28 rounded-full bg-slate-900/80" />
      <div class="h-3 w-40 rounded-full bg-slate-900/60" />
    </div>

    <template v-else>
      <div class="flex items-start justify-between gap-3">
        <span class="text-xs font-medium uppercase tracking-[0.18em] text-slate-500">{{ label }}</span>
        <div
          v-if="trendValue"
          class="inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-semibold"
          :class="trendClasses"
        >
          <svg
            class="h-3 w-3"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              stroke-linecap="round"
              stroke-linejoin="round"
              stroke-width="2"
              :d="trendIcon"
            />
          </svg>
          <span>{{ trendValue }}</span>
        </div>
      </div>

      <div class="mt-4 flex items-baseline gap-2">
        <span
          class="text-3xl font-semibold tracking-tight"
          :class="accent
            ? 'bg-gradient-to-r from-cyan-300 to-sky-300 bg-clip-text text-transparent'
            : 'text-white'"
        >
          {{ value }}
        </span>
      </div>

      <p v-if="meta" class="mt-2 text-sm text-slate-400">
        {{ meta }}
      </p>
    </template>
  </div>
</template>
