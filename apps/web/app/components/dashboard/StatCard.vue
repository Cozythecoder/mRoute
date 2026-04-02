<template>
  <Card class-name="h-full overflow-hidden" body-class="relative">
    <div class="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-cyan-400/40 to-transparent" />

    <div
      v-if="loading"
      class="space-y-4"
      aria-busy="true"
      aria-live="polite"
      role="status"
    >
      <div class="flex items-start justify-between gap-4">
        <div class="min-w-0 flex-1 space-y-3">
          <div class="h-3 w-24 rounded-full bg-slate-800/80" />
          <div class="h-9 w-32 rounded-full bg-slate-900/80" />
          <div class="h-3 w-40 rounded-full bg-slate-900/65" />
        </div>
        <div class="h-12 w-12 rounded-lg border border-white/10 bg-white/5" />
      </div>

      <div class="flex items-center gap-2">
        <div class="h-6 w-20 rounded-full bg-slate-900/80" />
        <div class="h-3 w-28 rounded-full bg-slate-900/60" />
      </div>
    </div>

    <div v-else class="flex items-start justify-between gap-4">
      <div class="min-w-0 flex-1">
        <p class="text-xs font-medium uppercase tracking-[0.18em] text-slate-500">
          {{ title }}
        </p>
        <h3 class="mt-3 text-3xl font-semibold tracking-tight text-white">
          {{ value }}
        </h3>
        <p v-if="description" class="mt-2 text-sm text-slate-400">
          {{ description }}
        </p>

        <div
          v-if="change !== undefined"
          class="mt-4 flex flex-wrap items-center gap-2"
        >
          <span
            :class="[
              'inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium',
              trendToneClass,
            ]"
          >
            <Icon :icon="trendIcon" :size="12" />
            {{ formattedChange }}
          </span>
          <span v-if="changeLabel" class="text-xs text-slate-500">
            {{ changeLabel }}
          </span>
        </div>
      </div>

      <div
        v-if="icon || iconName"
        class="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-lg border border-cyan-500/15 bg-gradient-to-br from-cyan-500/12 to-sky-500/8 text-cyan-200 shadow-[0_16px_40px_-28px_rgba(6,182,212,0.7)]"
      >
        <component
          :is="icon"
          v-if="icon && typeof icon === 'object'"
          class="h-5 w-5"
        />
        <Icon
          v-else-if="iconName"
          :icon="iconName"
          :size="18"
        />
        <Icon
          v-else
          icon="activity"
          :size="18"
        />
      </div>
    </div>
  </Card>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import Card from '../ui/Card.vue'
import Icon from '../ui/Icon.vue'

interface Props {
  title: string
  value: string | number
  description?: string
  icon?: object | null
  iconName?: string
  change?: string | number
  changeLabel?: string
  trend?: 'up' | 'down' | 'neutral'
  loading?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  description: '',
  icon: null,
  iconName: '',
  change: undefined,
  changeLabel: 'from the previous check',
  trend: 'neutral',
  loading: false,
})

const formattedChange = computed(() => {
  if (props.change === undefined) return ''

  const value = String(props.change)
  if (!value) return ''
  if (value.startsWith('+') || value.startsWith('-')) return value
  if (props.trend === 'neutral') return value

  return `${props.trend === 'down' ? '-' : '+'}${value}`
})

const trendToneClass = computed(() => {
  const classes: Record<string, string> = {
    up: 'border-emerald-500/20 bg-emerald-500/10 text-emerald-200',
    down: 'border-rose-500/20 bg-rose-500/10 text-rose-200',
    neutral: 'border-white/10 bg-white/5 text-slate-300',
  }

  return classes[props.trend]
})

const trendIcon = computed(() => {
  const icons: Record<string, string> = {
    up: 'arrowUp',
    down: 'arrowDown',
    neutral: 'activity',
  }

  return icons[props.trend]
})
</script>
