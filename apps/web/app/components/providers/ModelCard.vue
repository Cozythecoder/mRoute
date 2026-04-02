<script setup lang="ts">
import { computed } from 'vue'
import Card from '~/components/ui/Card.vue'
import Icon from '~/components/ui/Icon.vue'

interface Props {
  id: string
  name: string
  provider: string
  description?: string
  contextLength: number
  maxOutputTokens?: number
  supportedFeatures: string[]
  pricing?: {
    promptCostPer1k: number
    completionCostPer1k: number
  }
  selected?: boolean
  loading?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  description: '',
  maxOutputTokens: 0,
  selected: false,
  loading: false,
})

const emit = defineEmits<{
  click: []
}>()

const featureLabels: Record<string, string> = {
  streaming: 'Streaming',
  'tool-calling': 'Tools',
  vision: 'Vision',
  audio: 'Audio',
  chat: 'Chat',
  code: 'Code',
}

const featureIcons: Record<string, string> = {
  streaming: 'activity',
  'tool-calling': 'wrench',
  vision: 'eye',
  audio: 'mic',
  chat: 'chatBubble',
  code: 'code',
}

const providerTone = computed(() => {
  const provider = props.provider.toLowerCase()

  if (provider.includes('anthropic')) return 'from-orange-500/25 to-orange-400/10 text-orange-200 border-orange-500/20'
  if (provider.includes('openai')) return 'from-emerald-500/25 to-emerald-400/10 text-emerald-200 border-emerald-500/20'
  if (provider.includes('google')) return 'from-blue-500/25 to-blue-400/10 text-blue-200 border-blue-500/20'
  if (provider.includes('ollama')) return 'from-violet-500/25 to-violet-400/10 text-violet-200 border-violet-500/20'

  return 'from-slate-500/20 to-slate-400/10 text-slate-200 border-white/10'
})

function formatNumber(num: number): string {
  if (num >= 1000000) return `${(num / 1000000).toFixed(1)}M`
  if (num >= 1000) return `${(num / 1000).toFixed(0)}K`
  return num.toString()
}

function formatPrice(value?: number): string {
  if (value === undefined) return 'Custom'
  if (value === 0) return 'Free'
  return `$${value.toFixed(2)}`
}
</script>

<template>
  <Card
    hoverable
    tabindex="0"
    role="button"
    :aria-pressed="selected"
    :class-name="[
      selected && 'border-cyan-500/35 shadow-[0_0_0_1px_rgba(6,182,212,0.28),0_20px_60px_-40px_rgba(6,182,212,0.55)]',
    ].filter(Boolean).join(' ')"
    @click="emit('click')"
  >
    <div v-if="loading" class="space-y-4" aria-busy="true" aria-live="polite">
      <div class="flex items-start gap-3">
        <div class="h-10 w-10 rounded-lg bg-slate-800/90" />
        <div class="flex-1 space-y-2">
          <div class="h-4 w-2/3 rounded-full bg-slate-800/90" />
          <div class="h-3 w-1/3 rounded-full bg-slate-900/80" />
        </div>
      </div>
      <div class="h-10 rounded-lg bg-slate-900/70" />
      <div class="grid grid-cols-2 gap-3">
        <div v-for="index in 2" :key="index" class="h-14 rounded-lg bg-slate-900/75" />
      </div>
      <div class="flex gap-2">
        <div v-for="index in 3" :key="index" class="h-7 flex-1 rounded-full bg-slate-800/90" />
      </div>
    </div>

    <div v-else class="space-y-4">
      <div class="flex items-start gap-3">
        <div
          :class="[
            'flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-lg border bg-gradient-to-br',
            providerTone,
          ]"
        >
          <Icon icon="sparkles" :size="18" />
        </div>

        <div class="min-w-0 flex-1">
          <div class="flex items-start justify-between gap-3">
            <div class="min-w-0">
              <h4 class="truncate text-sm font-semibold text-white sm:text-base">{{ name }}</h4>
              <p class="truncate text-xs text-slate-400">{{ provider }}</p>
            </div>
            <Icon
              v-if="selected"
              icon="checkCircle"
              :size="16"
              class-name="text-cyan-300"
            />
          </div>

          <p v-if="description" class="mt-2 line-clamp-2 text-sm leading-relaxed text-slate-300">
            {{ description }}
          </p>
        </div>
      </div>

      <div class="grid gap-3 sm:grid-cols-2">
        <div class="rounded-lg border border-white/8 bg-white/4 p-3">
          <span class="text-xs text-slate-400">Context</span>
          <div class="mt-1 flex items-center gap-2 text-sm font-medium text-white">
            <Icon icon="layers" :size="13" class-name="text-cyan-300" />
            {{ formatNumber(contextLength) }}
          </div>
        </div>
        <div class="rounded-lg border border-white/8 bg-white/4 p-3">
          <span class="text-xs text-slate-400">Max output</span>
          <div class="mt-1 flex items-center gap-2 text-sm font-medium text-white">
            <Icon icon="activity" :size="13" class-name="text-emerald-300" />
            {{ maxOutputTokens ? formatNumber(maxOutputTokens) : 'Flexible' }}
          </div>
        </div>
      </div>

      <div class="flex flex-wrap gap-2">
        <span
          v-for="feature in supportedFeatures"
          :key="feature"
          class="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-xs text-slate-300"
        >
          <Icon :icon="featureIcons[feature] || 'check'" :size="12" class-name="text-cyan-300" />
          {{ featureLabels[feature] || feature }}
        </span>
      </div>

      <div v-if="pricing" class="grid gap-3 border-t border-white/8 pt-4 sm:grid-cols-2">
        <div class="rounded-lg border border-white/8 bg-slate-950/65 p-3">
          <span class="text-xs text-slate-400">Input</span>
          <div class="mt-1 text-sm font-semibold text-white">
            {{ formatPrice(pricing.promptCostPer1k) }}/1K
          </div>
        </div>
        <div class="rounded-lg border border-white/8 bg-slate-950/65 p-3">
          <span class="text-xs text-slate-400">Output</span>
          <div class="mt-1 text-sm font-semibold text-white">
            {{ formatPrice(pricing.completionCostPer1k) }}/1K
          </div>
        </div>
      </div>
    </div>
  </Card>
</template>
