<script setup lang="ts">
import { computed, ref } from 'vue'
import Card from '~/components/ui/Card.vue'
import Badge from '~/components/ui/Badge.vue'
import Icon from '~/components/ui/Icon.vue'
import StatusIndicator from '~/components/ui/StatusIndicator.vue'
import AsyncState from '~/components/ui/AsyncState.vue'
import ModelBrowser from './ModelBrowser.vue'
import type { Model } from './ModelBrowser.vue'

interface Props {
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
  selected?: boolean
  healthScore?: number
  lastUsed?: string
  modelList?: Model[]
  modelsLoading?: boolean
  modelsError?: string | null
  lastModelUpdate?: string
}

const props = withDefaults(defineProps<Props>(), {
  connectionMode: 'api',
  capabilities: () => ({}),
  selected: false,
  healthScore: 98,
  lastUsed: 'Never',
  modelList: () => [],
  modelsLoading: false,
  modelsError: null,
  lastModelUpdate: '',
})

const emit = defineEmits<{
  click: []
  details: []
  test: []
  settings: []
  refreshModels: []
  selectModel: [model: Model]
  favoriteModel: [model: Model, isFavorite: boolean]
  setDefaultModel: [model: Model]
}>()

const showModels = ref(false)

const parsedLatency = computed(() => {
  if (typeof props.latency === 'number') return props.latency
  const parsed = Number.parseInt(props.latency.replace(/[^\d]/g, ''), 10)
  return Number.isNaN(parsed) ? 0 : parsed
})

const statusDisplay = computed(() => {
  const displays = {
    online: {
      label: 'Operational',
      variant: 'success' as const,
      indicator: 'online' as const,
      accent: 'from-emerald-500/40 to-emerald-400/10',
    },
    offline: {
      label: 'Offline',
      variant: 'error' as const,
      indicator: 'offline' as const,
      accent: 'from-rose-500/40 to-rose-400/10',
    },
    idle: {
      label: 'Standby',
      variant: 'warning' as const,
      indicator: 'idle' as const,
      accent: 'from-amber-500/35 to-amber-300/10',
    },
    connecting: {
      label: 'Connecting',
      variant: 'warning' as const,
      indicator: 'pending' as const,
      accent: 'from-cyan-500/35 to-blue-400/10',
    },
  }

  return displays[props.status] || displays.offline
})

const modeVariant = computed(() => {
  const variants = {
    api: 'primary',
    cli: 'neutral',
    hybrid: 'warning',
  } as const

  return variants[props.connectionMode] || 'neutral'
})

const capabilityItems = computed(() => {
  const capabilities = [
    { key: 'streaming', label: 'Streaming', icon: 'activity', enabled: props.capabilities.streaming, tone: 'text-cyan-300' },
    { key: 'toolCalling', label: 'Tools', icon: 'wrench', enabled: props.capabilities.toolCalling, tone: 'text-emerald-300' },
    { key: 'vision', label: 'Vision', icon: 'eye', enabled: props.capabilities.vision, tone: 'text-violet-300' },
    { key: 'audio', label: 'Audio', icon: 'mic', enabled: props.capabilities.audio, tone: 'text-amber-300' },
  ]

  return capabilities.filter(capability => capability.enabled)
})

const healthTone = computed(() => {
  if (props.healthScore >= 90) return 'text-emerald-300'
  if (props.healthScore >= 70) return 'text-amber-300'
  return 'text-rose-300'
})

const canExpandModels = computed(() => {
  return props.modelList.length > 0 || props.modelsLoading || !!props.modelsError
})

const expandLabel = computed(() => {
  if (props.modelsLoading && props.modelList.length === 0) return 'Loading models'
  if (showModels.value) return 'Hide models'
  if (props.modelList.length === 0) return 'Review models'
  return `View ${props.models} models`
})

const providerIconTone = computed(() => {
  const provider = props.name.toLowerCase()

  if (provider.includes('anthropic')) return 'from-orange-500/25 to-orange-400/10 text-orange-200 border-orange-500/20'
  if (provider.includes('openai')) return 'from-emerald-500/25 to-emerald-400/10 text-emerald-200 border-emerald-500/20'
  if (provider.includes('google')) return 'from-blue-500/25 to-blue-400/10 text-blue-200 border-blue-500/20'
  if (provider.includes('ollama')) return 'from-violet-500/25 to-violet-400/10 text-violet-200 border-violet-500/20'
  if (provider.includes('azure')) return 'from-sky-500/25 to-sky-400/10 text-sky-200 border-sky-500/20'
  if (provider.includes('groq')) return 'from-amber-500/25 to-amber-400/10 text-amber-200 border-amber-500/20'

  return 'from-slate-500/20 to-slate-400/10 text-slate-200 border-white/10'
})

const lastModelUpdatedText = computed(() => {
  if (!props.lastModelUpdate) return 'Model list updates on demand.'
  return `Model list updated ${props.lastModelUpdate}.`
})

function formatLatency(value: number) {
  if (!value) return 'Pending'
  if (value < 1000) return `${value}ms`
  return `${(value / 1000).toFixed(1)}s`
}

function handleToggleModels() {
  if (!canExpandModels.value) return
  showModels.value = !showModels.value
}

function handleKeydown(event: KeyboardEvent) {
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault()
    emit('click')
  }
}
</script>

<template>
  <Card
    hoverable
    tabindex="0"
    role="button"
    :aria-pressed="selected"
    :class-name="[
      'group overflow-hidden',
      selected && 'border-cyan-500/40 shadow-[0_0_0_1px_rgba(6,182,212,0.3),0_30px_80px_-50px_rgba(6,182,212,0.55)]',
    ].filter(Boolean).join(' ')"
    @click="emit('click')"
    @keydown="handleKeydown"
  >
    <div class="absolute inset-x-0 top-0 h-px bg-gradient-to-r" :class="statusDisplay.accent" />

    <div class="space-y-5">
      <div class="flex items-start justify-between gap-4">
        <div class="flex min-w-0 items-start gap-4">
          <div
            :class="[
              'flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-lg border bg-gradient-to-br shadow-[0_18px_50px_-28px_rgba(6,182,212,0.55)]',
              providerIconTone,
            ]"
          >
            <Icon icon="server" :size="22" />
          </div>

          <div class="min-w-0 space-y-2">
            <div>
              <h3 class="truncate text-base font-semibold tracking-tight text-white sm:text-lg">
                {{ displayName }}
              </h3>
              <p class="text-sm text-slate-400">
                {{ models }} models available
              </p>
            </div>

            <div class="flex flex-wrap items-center gap-2">
              <Badge :variant="statusDisplay.variant" size="sm" show-dot :pulse="status === 'connecting'">
                {{ statusDisplay.label }}
              </Badge>
              <Badge :variant="modeVariant" size="sm">
                {{ connectionMode.toUpperCase() }}
              </Badge>
            </div>
          </div>
        </div>

        <div class="flex items-center gap-1 opacity-100 transition-opacity duration-300 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
          <button
            class="rounded-md border border-transparent p-2 text-slate-400 transition-all duration-300 hover:border-white/10 hover:bg-white/5 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500"
            title="Provider settings"
            @click.stop="emit('settings')"
          >
            <Icon icon="cog" :size="16" />
          </button>
          <button
            class="rounded-md border border-transparent p-2 text-slate-400 transition-all duration-300 hover:border-white/10 hover:bg-white/5 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500"
            title="Provider details"
            @click.stop="emit('details')"
          >
            <Icon icon="chevronRight" :size="16" />
          </button>
        </div>
      </div>

      <div class="grid gap-3 sm:grid-cols-3">
        <div class="metric-card">
          <span class="metric-label">Latency</span>
          <span class="metric-value">{{ formatLatency(parsedLatency) }}</span>
        </div>
        <div class="metric-card">
          <span class="metric-label">Health</span>
          <span class="metric-value" :class="healthTone">{{ healthScore }}%</span>
        </div>
        <div class="metric-card">
          <span class="metric-label">Last used</span>
          <span class="metric-value truncate">{{ lastUsed }}</span>
        </div>
      </div>

      <div class="flex flex-col gap-3 border-t border-white/8 pt-4">
        <div class="flex flex-wrap items-center gap-2">
          <StatusIndicator
            :status="statusDisplay.indicator"
            glow
            :pulse="status === 'online' || status === 'connecting'"
            :label="statusDisplay.label"
            label-class="text-xs"
          />
          <span class="text-xs text-slate-500">
            {{ parsedLatency ? `${formatLatency(parsedLatency)} median response` : 'Waiting for a successful health check.' }}
          </span>
        </div>

        <div class="flex min-h-8 flex-wrap items-center gap-2">
          <template v-if="capabilityItems.length > 0">
            <span
              v-for="capability in capabilityItems"
              :key="capability.key"
              class="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-xs text-slate-300"
            >
              <Icon :icon="capability.icon" :size="12" :class-name="capability.tone" />
              {{ capability.label }}
            </span>
          </template>
          <span v-else class="text-xs text-slate-500">
            Core chat routing is enabled.
          </span>
        </div>
      </div>

      <div v-if="canExpandModels" class="space-y-4 border-t border-white/8 pt-4">
        <button
          class="flex w-full items-center justify-between rounded-md border border-white/8 bg-white/4 px-4 py-3 text-left text-sm text-slate-300 transition-all duration-300 hover:border-cyan-500/20 hover:bg-white/6 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500"
          :aria-expanded="showModels"
          @click.stop="handleToggleModels"
        >
          <div class="space-y-1">
            <div class="font-medium text-white">{{ expandLabel }}</div>
            <p class="text-xs text-slate-500">{{ lastModelUpdatedText }}</p>
          </div>
          <Icon :icon="showModels ? 'chevronUp' : 'chevronDown'" :size="16" class-name="text-slate-400" />
        </button>

        <div v-if="showModels" class="space-y-3">
          <AsyncState
            v-if="modelsError && modelList.length === 0"
            state="error"
            compact
            title="Model list unavailable"
            :description="modelsError"
            action-label="Reload models"
            @action="emit('refreshModels')"
          />

          <ModelBrowser
            v-else
            :provider="name"
            :provider-display-name="displayName"
            :models="modelList"
            :loading="modelsLoading"
            :error="modelsError"
            :last-updated="lastModelUpdate"
            @refresh="emit('refreshModels')"
            @select="model => emit('selectModel', model)"
            @favorite="(model, isFavorite) => emit('favoriteModel', model, isFavorite)"
            @set-default="model => emit('setDefaultModel', model)"
          />
        </div>
      </div>

      <div class="flex flex-col gap-2 border-t border-white/8 pt-4 sm:flex-row">
        <button
          class="inline-flex flex-1 items-center justify-center gap-2 rounded-md border border-white/10 bg-white/5 px-4 py-2.5 text-sm font-medium text-slate-100 transition-all duration-300 hover:border-cyan-500/25 hover:bg-white/7 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500"
          @click.stop="emit('details')"
        >
          Details
        </button>
        <button
          class="inline-flex items-center justify-center gap-2 rounded-md border border-cyan-500/25 bg-gradient-to-r from-cyan-500/18 to-sky-500/18 px-4 py-2.5 text-sm font-medium text-cyan-100 transition-all duration-300 hover:from-cyan-500/28 hover:to-sky-500/28 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 disabled:cursor-not-allowed disabled:opacity-40"
          :disabled="status === 'offline'"
          @click.stop="emit('test')"
        >
          <Icon icon="activity" :size="15" />
          Test
        </button>
      </div>
    </div>
  </Card>
</template>

<style scoped>
.metric-card {
  display: flex;
  min-height: 4.5rem;
  flex-direction: column;
  justify-content: space-between;
  gap: 0.5rem;
  border-radius: 0.75rem;
  border: 1px solid rgba(255, 255, 255, 0.08);
  background: rgba(255, 255, 255, 0.04);
  padding: 0.875rem;
  transition: transform 300ms ease, border-color 300ms ease, background 300ms ease;
}

.metric-card:hover {
  transform: translateY(-1px);
  border-color: rgba(6, 182, 212, 0.18);
  background: rgba(255, 255, 255, 0.06);
}

.metric-label {
  font-size: 0.75rem;
  color: rgb(148 163 184);
}

.metric-value {
  font-size: 0.95rem;
  font-weight: 600;
  color: white;
}
</style>
