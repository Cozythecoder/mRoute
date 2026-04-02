<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import ActivityFeed from '../components/activity/ActivityFeed.vue'
import type { SystemActivity } from '~/types/activity'

definePageMeta({
  layout: 'default',
})

type RangeKey = '24h' | '7d' | '30d'

const selectedRange = ref<RangeKey>('24h')
const loading = ref(false)
const error = ref<string | null>(null)
const providers = ref<Array<{ name: string; available: boolean; configured: boolean; latency?: number }>>([])
const models = ref<Array<{ provider: string; modelId: string; name: string }>>([])
const conversations = ref<Array<{ id: string; updatedAt: number; messages: Array<unknown> }>>([])
const activityStats = ref<{
  total: number
  byStatus: Record<string, number>
  byType: Record<string, number>
} | null>(null)
const recentActivities = ref<SystemActivity[]>([])
const recentErrors = ref<SystemActivity[]>([])
const memoryStats = ref<{ totalMemories: number; avgImportance: number } | null>(null)
const systemStatus = ref<{
  resources: {
    cpu: { usage: number }
    memory: { percentage: number }
  }
} | null>(null)

const rangeQuery = computed(() => {
  if (selectedRange.value === '24h') return 'hours=24'
  if (selectedRange.value === '7d') return 'days=7'
  return 'days=30'
})

const flattenedConversationCount = computed(() => conversations.value.length)
const flattenedMessageCount = computed(() =>
  conversations.value.reduce((total, conversation) => total + conversation.messages.length, 0),
)
const successRate = computed(() => {
  if (!activityStats.value?.total) return '100%'
  const success = activityStats.value.byStatus.success || 0
  return `${Math.round((success / activityStats.value.total) * 100)}%`
})
const modelBreakdown = computed(() => {
  const grouped = new Map<string, number>()
  for (const model of models.value) {
    grouped.set(model.provider, (grouped.get(model.provider) || 0) + 1)
  }
  return [...grouped.entries()].map(([provider, count]) => ({ provider, count }))
})

async function loadAnalytics() {
  loading.value = true
  error.value = null

  try {
    const [
      providersResponse,
      modelsResponse,
      conversationsResponse,
      activityStatsResponse,
      activitiesResponse,
      errorsResponse,
      memoryResponse,
      systemResponse,
    ] = await Promise.all([
      $fetch<{ providers: Array<{ name: string; available: boolean; configured: boolean; latency?: number }> }>('/api/providers'),
      $fetch<{ models: Array<{ provider: string; modelId: string; name: string }> }>('/api/models'),
      $fetch<{
        success: boolean
        data?: {
          today: Array<{ id: string; updatedAt: number; messages: Array<unknown> }>
          yesterday: Array<{ id: string; updatedAt: number; messages: Array<unknown> }>
          previous7Days: Array<{ id: string; updatedAt: number; messages: Array<unknown> }>
          older: Array<{ id: string; updatedAt: number; messages: Array<unknown> }>
        }
      }>('/api/chat/conversations'),
      $fetch<{ stats: { total: number; byStatus: Record<string, number>; byType: Record<string, number> } }>(`/api/activity/stats?${rangeQuery.value}`),
      $fetch<{ activities: SystemActivity[] }>(`/api/activity?limit=20`),
      $fetch<{ activities: SystemActivity[] }>(`/api/activity?limit=10&status=error`),
      $fetch<{ stats: { totalMemories: number; avgImportance: number } }>('/api/memory/stats'),
      $fetch<{ resources: { cpu: { usage: number }; memory: { percentage: number } } }>('/api/system/status'),
    ])

    providers.value = providersResponse.providers || []
    models.value = modelsResponse.models || []

    const groupedConversations = conversationsResponse.data
    conversations.value = groupedConversations
      ? [
          ...groupedConversations.today,
          ...groupedConversations.yesterday,
          ...groupedConversations.previous7Days,
          ...groupedConversations.older,
        ]
      : []

    activityStats.value = activityStatsResponse.stats
    recentActivities.value = activitiesResponse.activities || []
    recentErrors.value = errorsResponse.activities || []
    memoryStats.value = memoryResponse.stats
    systemStatus.value = systemResponse
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Failed to load analytics'
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  loadAnalytics()
})
</script>

<template>
  <div class="mx-auto max-w-7xl space-y-6 p-6">
    <header class="flex flex-col gap-4 rounded-2xl border border-white/10 bg-slate-950/70 p-6 shadow-glass backdrop-blur-xl md:flex-row md:items-center md:justify-between">
      <div>
        <p class="text-xs font-semibold uppercase tracking-[0.24em] text-cyan-300/80">Analytics</p>
        <h1 class="mt-2 text-3xl font-semibold text-white">Operational metrics</h1>
        <p class="mt-2 max-w-3xl text-sm text-slate-400">Review real activity volumes, provider availability, conversation counts, memory totals, and recent failures.</p>
      </div>

      <div class="flex flex-wrap items-center gap-3">
        <div class="flex items-center rounded-full border border-white/10 bg-slate-950/60 p-1">
          <button
            v-for="range in ['24h', '7d', '30d']"
            :key="range"
            class="rounded-full px-4 py-2 text-sm transition-colors"
            :class="selectedRange === range ? 'bg-cyan-500/20 text-cyan-100' : 'text-slate-400 hover:text-white'"
            @click="selectedRange = range as RangeKey; loadAnalytics()"
          >
            {{ range }}
          </button>
        </div>

        <UButton color="neutral" variant="soft" icon="i-heroicons-arrow-path" :loading="loading" @click="loadAnalytics">
          Refresh
        </UButton>
      </div>
    </header>

    <UAlert
      v-if="error"
      color="error"
      variant="soft"
      icon="i-heroicons-exclamation-triangle"
      :title="error"
    />

    <div class="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
      <UCard>
        <div class="text-sm text-slate-400">Tracked activity</div>
        <div class="mt-2 text-3xl font-semibold text-white">{{ activityStats?.total || 0 }}</div>
      </UCard>
      <UCard>
        <div class="text-sm text-slate-400">Success rate</div>
        <div class="mt-2 text-3xl font-semibold text-emerald-300">{{ successRate }}</div>
      </UCard>
      <UCard>
        <div class="text-sm text-slate-400">Conversations / messages</div>
        <div class="mt-2 text-3xl font-semibold text-cyan-200">{{ flattenedConversationCount }}</div>
        <div class="mt-1 text-xs text-slate-500">{{ flattenedMessageCount }} messages</div>
      </UCard>
      <UCard>
        <div class="text-sm text-slate-400">Memory entries</div>
        <div class="mt-2 text-3xl font-semibold text-violet-200">{{ memoryStats?.totalMemories || 0 }}</div>
      </UCard>
    </div>

    <div class="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
      <UCard>
        <template #header>
          <span class="font-semibold text-white">Provider health</span>
        </template>

        <div class="space-y-3">
          <div
            v-for="provider in providers"
            :key="provider.name"
            class="flex items-center justify-between rounded-xl border border-white/10 bg-slate-950/60 px-4 py-3"
          >
            <div>
              <div class="font-medium text-white">{{ provider.name }}</div>
              <div class="mt-1 text-xs text-slate-400">{{ modelBreakdown.find(item => item.provider === provider.name)?.count || 0 }} models</div>
            </div>
            <div class="text-right">
              <div :class="provider.available ? 'text-emerald-300' : 'text-amber-200'" class="text-sm font-medium">
                {{ provider.available ? 'Healthy' : provider.configured ? 'Configured' : 'Unavailable' }}
              </div>
              <div class="mt-1 text-xs text-slate-500">{{ provider.latency ? `${provider.latency}ms` : 'No latency sample' }}</div>
            </div>
          </div>
        </div>
      </UCard>

      <UCard>
        <template #header>
          <span class="font-semibold text-white">Runtime</span>
        </template>

        <div class="space-y-4 text-sm text-slate-300">
          <div>
            <div class="flex items-center justify-between">
              <span>CPU</span>
              <span class="font-medium text-white">{{ systemStatus?.resources.cpu.usage.toFixed(1) || '0.0' }}%</span>
            </div>
            <UProgress :value="systemStatus?.resources.cpu.usage || 0" class="mt-2" />
          </div>

          <div>
            <div class="flex items-center justify-between">
              <span>Memory</span>
              <span class="font-medium text-white">{{ systemStatus?.resources.memory.percentage.toFixed(1) || '0.0' }}%</span>
            </div>
            <UProgress :value="systemStatus?.resources.memory.percentage || 0" class="mt-2" />
          </div>
        </div>
      </UCard>
    </div>

    <div class="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
      <UCard>
        <ActivityFeed
          title="Recent activity"
          :activities="recentActivities"
          :loading="loading"
          :show-filters="false"
          :show-refresh="false"
          :show-live-indicator="false"
        />
      </UCard>

      <UCard>
        <template #header>
          <span class="font-semibold text-white">Recent errors</span>
        </template>

        <div v-if="recentErrors.length === 0" class="text-sm text-slate-400">
          No error events were recorded in the selected range.
        </div>

        <div v-else class="space-y-3">
          <div
            v-for="item in recentErrors"
            :key="item.id"
            class="rounded-xl border border-red-500/20 bg-red-500/10 p-3"
          >
            <div class="text-sm font-medium text-red-200">{{ item.message }}</div>
            <div class="mt-2 text-xs text-red-100/70">{{ new Date(item.timestamp).toLocaleString() }}</div>
          </div>
        </div>
      </UCard>
    </div>
  </div>
</template>
