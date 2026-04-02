<script setup lang="ts">
import Card from '~/components/ui/Card.vue'
import Badge from '~/components/ui/Badge.vue'
import Icon from '~/components/ui/Icon.vue'
import ProviderStatusBadge from './ProviderStatusBadge.vue'

interface Model {
  id: string
  name: string
  contextLength: number
  pricing?: {
    promptCostPer1k: number
    completionCostPer1k: number
  }
}

interface Props {
  name: string
  displayName: string
  status: 'online' | 'offline' | 'idle'
  models: Model[]
  latency: number
  uptime: number
  totalRequests: number
  connectionMode?: 'api' | 'cli' | 'hybrid'
  baseUrl?: string
  lastTested?: Date
}

withDefaults(defineProps<Props>(), {
  connectionMode: 'api',
  baseUrl: '',
  uptime: 99.8,
  totalRequests: 0
})

const formatNumber = (num: number): string => {
  if (num >= 1000000) return `${(num / 1000000).toFixed(1)}M`
  if (num >= 1000) return `${(num / 1000).toFixed(1)}K`
  return num.toString()
}

const formatLatency = (ms: number): string => {
  if (ms < 100) return `${ms}ms`
  if (ms < 1000) return `${ms}ms`
  return `${(ms / 1000).toFixed(1)}s`
}

const formatCurrency = (val: number): string => {
  return `$${val.toFixed(4)}`
}
</script>

<template>
  <Card className="space-y-6">
    <div class="flex items-start justify-between">
      <div class="flex items-center gap-4">
        <div
          class="flex h-12 w-12 items-center justify-center rounded-xl"
          :style="`background: rgba(6, 182, 212, 0.12)`"
        >
          <Icon icon="server" :size="24" color="#06b6d4" />
        </div>
        <div>
          <h3 class="text-xl font-semibold text-text-primary">
            {{ displayName }}
          </h3>
          <p class="text-sm text-text-tertiary mt-0.5">
            {{ name }} · {{ connectionMode.toUpperCase() }} connection
          </p>
        </div>
      </div>
      <ProviderStatusBadge :status="status" showLabel />
    </div>

    <hr class="border-border" />

    <!-- Metrics Grid -->
    <div class="grid grid-cols-4 gap-4">
      <div class="p-3 rounded-lg bg-surface-secondary">
        <p class="text-xs text-text-tertiary mb-1">Latency</p>
        <p class="text-lg font-semibold text-text-primary">{{ formatLatency(latency) }}</p>
      </div>
      <div class="p-3 rounded-lg bg-surface-secondary">
        <p class="text-xs text-text-tertiary mb-1">Uptime</p>
        <p class="text-lg font-semibold text-status-success">{{ uptime }}%</p>
      </div>
      <div class="p-3 rounded-lg bg-surface-secondary">
        <p class="text-xs text-text-tertiary mb-1">Models</p>
        <p class="text-lg font-semibold text-text-primary">{{ models.length }}</p>
      </div>
      <div class="p-3 rounded-lg bg-surface-secondary">
        <p class="text-xs text-text-tertiary mb-1">Requests</p>
        <p class="text-lg font-semibold text-text-primary">{{ formatNumber(totalRequests) }}</p>
      </div>
    </div>

    <!-- Configuration -->
    <div v-if="baseUrl" class="space-y-2">
      <h4 class="text-sm font-medium text-text-primary">Configuration</h4>
      <div class="p-3 rounded-lg bg-surface-secondary font-mono text-xs text-text-secondary">
        {{ baseUrl }}
      </div>
    </div>

    <!-- Last Tested -->
    <div v-if="lastTested" class="flex items-center gap-2 text-xs text-text-tertiary">
      <Icon icon="clock" :size="14" />
      <span>Last tested: {{ lastTested.toLocaleString() }}</span>
    </div>

    <!-- Models List -->
    <div class="space-y-3">
      <div class="flex items-center justify-between">
        <h4 class="text-sm font-medium text-text-primary">Available Models</h4>
        <Badge variant="neutral">
          {{ models.length }} total
        </Badge>
      </div>

      <div class="space-y-2 max-h-64 overflow-y-auto scrollbar-thin pr-1">
        <div
          v-for="model in models"
          :key="model.id"
          class="flex items-center justify-between p-3 rounded-lg bg-surface-secondary hover:bg-surface-tertiary transition-colors"
        >
          <div class="min-w-0 flex-1">
            <p class="text-sm font-medium text-text-primary truncate">{{ model.name }}</p>
            <p class="text-xs text-text-tertiary">
              {{ formatNumber(model.contextLength) }} context
            </p>
          </div>
          <div v-if="model.pricing" class="text-right text-xs text-text-tertiary">
            <p>{{ formatCurrency(model.pricing.promptCostPer1k) }} / 1K tokens</p>
          </div>
        </div>
      </div>
    </div>
  </Card>
</template>
