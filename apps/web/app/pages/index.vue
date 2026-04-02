<template>
  <div class="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-5 sm:px-6 lg:px-8">
    <section class="rounded-lg border border-white/10 bg-slate-950/75 p-5 shadow-glass backdrop-blur-xl sm:p-6">
      <div class="flex flex-col gap-5 xl:flex-row xl:items-end xl:justify-between">
        <div class="space-y-2">
          <div class="inline-flex items-center gap-2 rounded-full border border-cyan-500/20 bg-cyan-500/10 px-3 py-1 text-xs font-medium text-cyan-200">
            <span class="h-2 w-2 rounded-full bg-cyan-300 shadow-[0_0_10px_rgba(34,211,238,0.8)]" />
            Gateway operations
          </div>
          <div>
            <h1 class="text-3xl font-semibold tracking-tight text-white sm:text-4xl">Dashboard</h1>
            <p class="mt-2 max-w-3xl text-sm leading-relaxed text-slate-300 sm:text-base">
              Monitor routing activity, provider health, and system resources from a single dark-mode control surface.
            </p>
          </div>
        </div>

        <div class="flex flex-col gap-3 sm:flex-row sm:items-center">
          <button
            class="inline-flex h-11 items-center justify-center gap-2 rounded-md border border-white/10 bg-white/5 px-4 text-sm font-medium text-slate-100 transition-all duration-300 hover:border-cyan-500/20 hover:bg-white/7 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 disabled:cursor-not-allowed disabled:opacity-60"
            :disabled="dashboardRefreshing"
            @click="refreshDashboard"
          >
            <Icon icon="refresh" :size="15" :class-name="dashboardRefreshing ? 'animate-spin' : ''" />
            Refresh
          </button>

          <NuxtLink
            to="/chat"
            class="inline-flex h-11 items-center justify-center gap-2 rounded-md border border-cyan-500/25 bg-gradient-to-r from-cyan-500/18 to-sky-500/18 px-4 text-sm font-medium text-cyan-100 transition-all duration-300 hover:from-cyan-500/28 hover:to-sky-500/28 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500"
          >
            <Icon icon="chatBubble" :size="15" />
            New chat
          </NuxtLink>
        </div>
      </div>

      <div class="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          v-for="stat in statItems"
          :key="stat.title"
          :title="stat.title"
          :value="stat.value"
          :description="stat.description"
          :icon-name="stat.icon"
          :change="stat.change"
          :change-label="stat.changeLabel"
          :trend="stat.trend"
          :loading="stat.loading"
        />
      </div>
    </section>

    <section class="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <NuxtLink
        v-for="action in quickActions"
        :key="action.to"
        :to="action.to"
        class="group overflow-hidden rounded-lg border border-white/10 bg-slate-950/70 p-4 shadow-glass backdrop-blur-xl transition-all duration-300 hover:-translate-y-0.5 hover:border-cyan-500/20 hover:bg-slate-950/85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500"
      >
        <div class="flex items-start justify-between gap-4">
          <div>
            <p class="text-sm font-medium text-white">{{ action.label }}</p>
            <p class="mt-1 text-sm text-slate-400">{{ action.description }}</p>
          </div>
          <div
            :class="[
              'flex h-11 w-11 items-center justify-center rounded-lg border transition-transform duration-300 group-hover:scale-105',
              action.tone,
            ]"
          >
            <Icon :icon="action.icon" :size="18" />
          </div>
        </div>
      </NuxtLink>
    </section>

    <div class="grid gap-6 xl:grid-cols-[minmax(0,1.5fr)_380px]">
      <section class="min-w-0">
        <ActivityFeed
          title="Recent Activity"
          :activities="activities"
          :loading="activitiesLoading"
          :error="activitiesError"
          :show-live-indicator="true"
          :show-filters="true"
          :show-refresh="true"
          @refresh="loadActivities"
          @filter-change="handleFilterChange"
        />
      </section>

      <section class="overflow-hidden rounded-lg border border-white/10 bg-slate-950/75 shadow-glass backdrop-blur-xl">
        <div class="flex items-start justify-between gap-4 border-b border-white/10 p-5">
          <div class="space-y-2">
            <div class="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs text-slate-300">
              <span class="h-2 w-2 rounded-full" :class="systemStatus?.healthy ? 'bg-emerald-400' : 'bg-rose-400'" />
              {{ healthStatus }}
            </div>
            <div>
              <h2 class="text-lg font-semibold text-white">System Status</h2>
              <p class="mt-1 text-sm text-slate-400">{{ healthMessage }}</p>
            </div>
          </div>

          <button
            class="inline-flex h-10 items-center justify-center gap-2 rounded-md border border-white/10 bg-white/5 px-3 text-sm font-medium text-slate-200 transition-all duration-300 hover:border-cyan-500/20 hover:bg-white/7 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 disabled:cursor-not-allowed disabled:opacity-60"
            :disabled="systemLoading"
            @click="loadSystemStatus"
          >
            <Icon icon="refresh" :size="14" :class-name="systemLoading ? 'animate-spin' : ''" />
            Refresh
          </button>
        </div>

        <div class="space-y-5 p-5">
          <AsyncState
            v-if="systemLoading && !systemStatus"
            state="loading"
            compact
            title="Loading system status"
            description="Checking provider health, platform services, and resource usage."
            :loading-rows="3"
          />

          <AsyncState
            v-else-if="systemError && !systemStatus"
            state="error"
            compact
            title="System checks unavailable"
            :description="systemError"
            action-label="Retry"
            @action="loadSystemStatus"
          />

          <template v-else-if="systemStatus">
            <div
              v-if="systemError"
              class="rounded-lg border border-amber-500/25 bg-amber-500/10 p-3 text-sm text-amber-100"
              role="alert"
            >
              {{ systemError }}
            </div>

            <div class="space-y-4">
              <div
                v-for="resource in resourceRows"
                :key="resource.label"
                class="rounded-lg border border-white/8 bg-white/4 p-4"
              >
                <div class="flex items-center justify-between gap-3">
                  <div class="flex items-center gap-2 text-sm font-medium text-white">
                    <Icon :icon="resource.icon" :size="14" class-name="text-cyan-300" />
                    {{ resource.label }}
                  </div>
                  <span class="text-sm text-slate-300">{{ resource.value }}</span>
                </div>
                <div class="mt-3 h-2 overflow-hidden rounded-full bg-slate-900/80">
                  <div
                    class="h-full rounded-full transition-all duration-300"
                    :class="resource.tone"
                    :style="{ width: `${Math.min(resource.percent, 100)}%` }"
                  />
                </div>
                <p v-if="resource.detail" class="mt-2 text-xs text-slate-500">{{ resource.detail }}</p>
              </div>
            </div>

            <div class="grid gap-3 sm:grid-cols-3">
              <div
                v-for="service in serviceChecks"
                :key="service.label"
                class="rounded-lg border border-white/8 bg-slate-950/70 p-4"
              >
                <div class="flex items-center justify-between gap-3">
                  <span class="text-sm font-medium text-white">{{ service.label }}</span>
                  <span
                    :class="[
                      'inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium uppercase tracking-[0.16em]',
                      service.healthy
                        ? 'border-emerald-500/20 bg-emerald-500/10 text-emerald-200'
                        : 'border-rose-500/20 bg-rose-500/10 text-rose-200',
                    ]"
                  >
                    <span class="h-1.5 w-1.5 rounded-full" :class="service.healthy ? 'bg-emerald-400' : 'bg-rose-400'" />
                    {{ service.healthy ? 'Healthy' : 'Issue' }}
                  </span>
                </div>
                <p class="mt-3 text-sm text-slate-300">{{ service.detail }}</p>
              </div>
            </div>

            <div class="space-y-3">
              <div class="flex items-center justify-between gap-3">
                <h3 class="text-sm font-semibold uppercase tracking-[0.18em] text-slate-400">Providers</h3>
                <span class="text-xs text-slate-500">{{ providerStatus.length }} tracked</span>
              </div>

              <AsyncState
                v-if="providerStatus.length === 0"
                state="empty"
                compact
                title="No provider checks yet"
                description="Provider health details will appear after the next successful system probe."
              />

              <div v-else class="space-y-2">
                <div
                  v-for="provider in providerStatus"
                  :key="provider.name"
                  class="flex items-start justify-between gap-3 rounded-lg border border-white/8 bg-white/4 p-3 transition-all duration-300 hover:border-cyan-500/15 hover:bg-white/6"
                >
                  <div class="min-w-0">
                    <div class="flex items-center gap-2">
                      <span class="h-2 w-2 rounded-full" :class="provider.healthy ? 'bg-emerald-400' : 'bg-rose-400'" />
                      <p class="truncate text-sm font-medium text-white">{{ provider.name }}</p>
                    </div>
                    <p class="mt-1 text-xs leading-relaxed text-slate-400">
                      {{ provider.error || `${provider.modelsAvailable || 0} models visible` }}
                    </p>
                  </div>
                  <div class="text-right">
                    <p class="text-sm font-medium text-white">{{ provider.latency ? `${provider.latency}ms` : 'Pending' }}</p>
                    <p class="mt-1 text-xs text-slate-500">{{ provider.lastChecked ? formatRelativeTime(provider.lastChecked) : 'Waiting' }}</p>
                  </div>
                </div>
              </div>
            </div>
          </template>
        </div>

        <div class="flex items-center justify-between gap-3 border-t border-white/10 px-5 py-4 text-xs text-slate-400">
          <span>Auto-refresh every 30 seconds</span>
          <span>{{ lastUpdatedText }}</span>
        </div>
      </section>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import ActivityFeed from '../components/activity/ActivityFeed.vue'
import StatCard from '../components/dashboard/StatCard.vue'
import AsyncState from '../components/ui/AsyncState.vue'
import Icon from '../components/ui/Icon.vue'
import { formatRelativeTime, getUserFriendlyError } from '../utils/helpers'
import type { SystemActivity, ActivityType } from '~/types/activity'

definePageMeta({
  layout: 'default',
})

interface ProviderHealth {
  name: string
  healthy: boolean
  latency?: number
  error?: string
  lastChecked: string
  modelsAvailable?: number
}

interface SystemStatusResponse {
  timestamp: string
  healthy: boolean
  checks: {
    database: { healthy: boolean; latency: number; error?: string }
    api: { healthy: boolean; latency: number; error?: string }
    cli: { healthy: boolean; version?: string; error?: string }
  }
  resources: {
    cpu: { usage: number; cores: number }
    memory: { used: number; total: number; percentage: number }
    disk: { used: number; total: number; percentage: number }
  }
  providers: ProviderHealth[]
}

type StatTrend = 'up' | 'down' | 'neutral'

const activities = ref<SystemActivity[]>([])
const activitiesLoading = ref(false)
const activitiesError = ref<string | null>(null)
const currentFilter = ref<ActivityType | 'all'>('all')

const systemStatus = ref<SystemStatusResponse | null>(null)
const systemLoading = ref(false)
const systemError = ref<string | null>(null)
const lastUpdated = ref<number>(0)

async function loadActivities() {
  activitiesLoading.value = true
  activitiesError.value = null

  try {
    const queryParams = new URLSearchParams()
    queryParams.set('limit', '20')

    if (currentFilter.value !== 'all') {
      queryParams.set('types', currentFilter.value)
    }

    const data = await $fetch<{ activities: SystemActivity[]; total: number }>(
      `/api/activity?${queryParams.toString()}`
    )

    activities.value = data.activities
  } catch (err) {
    activitiesError.value = getUserFriendlyError(
      err,
      'Recent activity could not be loaded right now. Retry in a moment.'
    )
    console.error('[Dashboard] Failed to load activities:', err)
  } finally {
    activitiesLoading.value = false
  }
}

function handleFilterChange(filter: ActivityType | 'all') {
  currentFilter.value = filter
  loadActivities()
}

async function loadSystemStatus() {
  systemLoading.value = true
  systemError.value = null

  try {
    const data = await $fetch<SystemStatusResponse>('/api/system/status')
    systemStatus.value = data
    lastUpdated.value = Date.now()
  } catch (err) {
    systemError.value = getUserFriendlyError(
      err,
      'System health checks are unavailable. The latest snapshot is still shown if it was loaded earlier.'
    )
    console.error('[Dashboard] Failed to load system status:', err)
  } finally {
    systemLoading.value = false
  }
}

async function refreshDashboard() {
  await Promise.allSettled([loadActivities(), loadSystemStatus()])
}

const providerStatus = computed(() => systemStatus.value?.providers || [])
const healthyProviders = computed(() => providerStatus.value.filter((provider) => provider.healthy).length)

const activitySuccessRate = computed(() => {
  if (!activities.value.length) return '—'
  const success = activities.value.filter((activity) => activity.status === 'success').length
  return `${Math.round((success / activities.value.length) * 100)}%`
})

const healthStatus = computed(() => {
  if (!systemStatus.value && systemLoading.value) return 'Checking'
  if (!systemStatus.value) return 'Unknown'
  return systemStatus.value.healthy ? 'Healthy' : 'Attention needed'
})

const healthMessage = computed(() => {
  if (systemLoading.value && !systemStatus.value) {
    return 'Collecting live resource and provider health data.'
  }

  if (!systemStatus.value) {
    return 'No system snapshot available yet.'
  }

  return systemStatus.value.healthy
    ? 'All core services are reachable and routing capacity is available.'
    : 'Some services or providers require attention before routing can recover fully.'
})

const lastUpdatedText = computed(() => {
  if (!lastUpdated.value) return 'Waiting for first update'
  return `Updated ${formatRelativeTime(lastUpdated.value)}`
})

const dashboardRefreshing = computed(() => activitiesLoading.value || systemLoading.value)

const statItems = computed<Array<{
  title: string
  value: string | number
  description: string
  icon: string
  change: string
  changeLabel: string
  trend: StatTrend
  loading: boolean
}>>(() => [
  {
    title: 'Providers',
    value: providerStatus.value.length || 0,
    description: 'Connected endpoints',
    icon: 'server',
    change: `${healthyProviders.value}/${providerStatus.value.length || 0}`,
    changeLabel: 'healthy providers',
    trend: healthyProviders.value === providerStatus.value.length && providerStatus.value.length > 0 ? 'up' : 'neutral',
    loading: systemLoading.value && !systemStatus.value,
  },
  {
    title: 'Recent Activity',
    value: activities.value.length || 0,
    description: currentFilter.value === 'all' ? 'Latest routing events' : `Filtered by ${currentFilter.value.replace('_', ' ')}`,
    icon: 'activity',
    change: currentFilter.value === 'all' ? 'live' : 'filtered',
    changeLabel: 'feed mode',
    trend: currentFilter.value === 'all' ? 'up' : 'neutral',
    loading: activitiesLoading.value && activities.value.length === 0,
  },
  {
    title: 'Success Rate',
    value: activitySuccessRate.value,
    description: 'Across loaded activity rows',
    icon: 'checkCircle',
    change: activities.value.length ? `${activities.value.length} events` : 'awaiting events',
    changeLabel: 'calculation source',
    trend: activities.value.length && Number.parseInt(activitySuccessRate.value, 10) >= 95 ? 'up' : 'neutral',
    loading: activitiesLoading.value && activities.value.length === 0,
  },
  {
    title: 'CPU Usage',
    value: systemStatus.value ? `${Math.round(systemStatus.value.resources.cpu.usage)}%` : '—',
    description: systemStatus.value ? `${systemStatus.value.resources.cpu.cores} cores available` : 'Processor load',
    icon: 'cpu',
    change: systemStatus.value ? `${systemStatus.value.resources.memory.percentage.toFixed(0)}% mem` : 'pending',
    changeLabel: 'paired resource load',
    trend: systemStatus.value && systemStatus.value.resources.cpu.usage > 80 ? 'down' : 'neutral',
    loading: systemLoading.value && !systemStatus.value,
  },
])

const quickActions = [
  {
    to: '/providers',
    label: 'Browse providers',
    description: 'Review availability, latency, and model coverage.',
    icon: 'server',
    tone: 'border-cyan-500/20 bg-cyan-500/10 text-cyan-200',
  },
  {
    to: '/models',
    label: 'Explore models',
    description: 'Compare pricing, context windows, and capabilities.',
    icon: 'sparkles',
    tone: 'border-sky-500/20 bg-sky-500/10 text-sky-200',
  },
  {
    to: '/chat',
    label: 'Start chat',
    description: 'Open the routed chat experience with live streaming.',
    icon: 'chatBubble',
    tone: 'border-emerald-500/20 bg-emerald-500/10 text-emerald-200',
  },
  {
    to: '/agents',
    label: 'Manage agents',
    description: 'Inspect spawned workers and current execution load.',
    icon: 'users',
    tone: 'border-violet-500/20 bg-violet-500/10 text-violet-200',
  },
]

const resourceRows = computed(() => {
  if (!systemStatus.value) return []

  const resources = systemStatus.value.resources

  return [
    {
      label: 'CPU',
      icon: 'cpu',
      value: `${resources.cpu.usage.toFixed(1)}%`,
      percent: resources.cpu.usage,
      detail: `${resources.cpu.cores} cores available to the gateway`,
      tone: resources.cpu.usage > 90
        ? 'bg-rose-500'
        : resources.cpu.usage > 70
          ? 'bg-amber-400'
          : 'bg-emerald-400',
    },
    {
      label: 'Memory',
      icon: 'memory',
      value: `${resources.memory.percentage.toFixed(1)}%`,
      percent: resources.memory.percentage,
      detail: `${(resources.memory.used / 1024 / 1024 / 1024).toFixed(1)} GB of ${(resources.memory.total / 1024 / 1024 / 1024).toFixed(1)} GB used`,
      tone: resources.memory.percentage > 90
        ? 'bg-rose-500'
        : resources.memory.percentage > 80
          ? 'bg-amber-400'
          : 'bg-cyan-400',
    },
    {
      label: 'Disk',
      icon: 'chart',
      value: `${resources.disk.percentage.toFixed(1)}%`,
      percent: resources.disk.percentage,
      detail: `${(resources.disk.used / 1024 / 1024 / 1024).toFixed(1)} GB of ${(resources.disk.total / 1024 / 1024 / 1024).toFixed(1)} GB used`,
      tone: resources.disk.percentage > 90
        ? 'bg-rose-500'
        : resources.disk.percentage > 80
          ? 'bg-amber-400'
          : 'bg-sky-400',
    },
  ]
})

const serviceChecks = computed(() => {
  if (!systemStatus.value) return []

  const checks = systemStatus.value.checks

  return [
    {
      label: 'Database',
      healthy: checks.database.healthy,
      detail: checks.database.error || `${checks.database.latency}ms response time`,
    },
    {
      label: 'API',
      healthy: checks.api.healthy,
      detail: checks.api.error || `${checks.api.latency}ms response time`,
    },
    {
      label: 'CLI',
      healthy: checks.cli.healthy,
      detail: checks.cli.error || (checks.cli.version ? `Version ${checks.cli.version}` : 'CLI available'),
    },
  ]
})

let refreshInterval: ReturnType<typeof setInterval> | null = null

onMounted(() => {
  refreshDashboard()

  refreshInterval = setInterval(() => {
    refreshDashboard()
  }, 30000)
})

onUnmounted(() => {
  if (refreshInterval) {
    clearInterval(refreshInterval)
  }
})
</script>
