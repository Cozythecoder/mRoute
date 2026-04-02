<script setup lang="ts">
import { Separator } from 'reka-ui'
import RekaCard from '../reka/layout/RekaCard.vue'
import RekaButton from '../reka/RekaButton.vue'
import RekaBadge from '../reka/feedback/RekaBadge.vue'
import Icon from '../ui/Icon.vue'

export interface AgentStatsData {
  totalAgents: number
  runningAgents: number
  completedAgents: number
  failedAgents: number
  totalTokens: number
  totalMessages: number
  averageResponseTime?: number
  uptime?: number
}

interface Props {
  stats: AgentStatsData
  loading?: boolean
}

withDefaults(defineProps<Props>(), {
  loading: false
})

const statCards = [
  {
    key: 'totalAgents' as const,
    label: 'Total Agents',
    icon: 'M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z',
    color: 'bg-accent-primary/10 text-accent-primary'
  },
  {
    key: 'runningAgents' as const,
    label: 'Running',
    icon: 'M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z M21 12a9 9 0 11-18 0 9 9 0 0118 0z',
    color: 'bg-status-success/10 text-status-success'
  },
  {
    key: 'completedAgents' as const,
    label: 'Completed',
    icon: 'M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z',
    color: 'bg-accent-secondary/10 text-accent-secondary'
  },
  {
    key: 'failedAgents' as const,
    label: 'Failed',
    icon: 'M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z',
    color: 'bg-status-error/10 text-status-error'
  }
]

const tokenStats = [
  {
    key: 'totalTokens' as const,
    label: 'Total Tokens',
    icon: 'M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z',
    format: (val: number) => val >= 1000 ? `${(val / 1000).toFixed(1)}k` : val.toString()
  },
  {
    key: 'totalMessages' as const,
    label: 'Messages',
    icon: 'M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z',
    format: (val: number) => val.toString()
  }
]

function formatUptime(seconds?: number): string {
  if (!seconds) return 'N/A'
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  if (hours > 0) {
    return `${hours}h ${minutes}m`
  }
  return `${minutes}m`
}

function formatResponseTime(ms?: number): string {
  if (!ms) return 'N/A'
  if (ms < 1000) {
    return `${ms.toFixed(0)}ms`
  }
  return `${(ms / 1000).toFixed(1)}s`
}
</script>

<template>
  <div class="space-y-4">
    <!-- Status Cards Grid -->
    <div class="grid grid-cols-2 lg:grid-cols-4 gap-4">
      <div
        v-for="stat in statCards"
        :key="stat.key"
        class="bg-surface-primary border border-border rounded-lg"
        :class="loading && 'opacity-70'"
      >
        <div class="p-4">
          <div class="flex items-start justify-between">
            <div class="w-10 h-10 rounded-lg flex items-center justify-center" :class="stat.color">
              <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" :d="stat.icon" />
              </svg>
            </div>
            <RekaBadge variant="neutral" class="text-xs">
              {{ stat.label }}
            </RekaBadge>
          </div>
          <div class="mt-3">
            <p class="text-2xl font-bold text-text-primary">
              <span v-if="loading" class="animate-pulse">--</span>
              <span v-else>{{ stats[stat.key] }}</span>
            </p>
          </div>
        </div>
      </div>
    </div>

    <!-- Token & Message Stats -->
    <div class="bg-surface-primary border border-border rounded-lg">
      <div class="p-4 pb-2">
        <div class="flex items-center gap-3">
          <div class="w-10 h-10 rounded-lg bg-accent-primary/10 flex items-center justify-center">
            <svg class="w-5 h-5 text-accent-primary" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
            </svg>
          </div>
          <div>
            <h3 class="text-lg font-semibold text-text-primary">Usage Statistics</h3>
            <p class="text-xs text-text-tertiary">Token and message metrics</p>
          </div>
        </div>
      </div>

      <div class="p-4 pt-2">
        <div class="grid gap-4 sm:grid-cols-2">
          <div
            v-for="tokenStat in tokenStats"
            :key="tokenStat.key"
            class="flex items-center gap-4 p-3 rounded-lg bg-surface-secondary"
          >
            <div class="w-10 h-10 rounded-lg bg-surface-tertiary/50 flex items-center justify-center flex-shrink-0">
              <svg class="w-5 h-5 text-text-tertiary" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" :d="tokenStat.icon" />
              </svg>
            </div>
            <div class="flex-1 min-w-0">
              <p class="text-sm text-text-tertiary">{{ tokenStat.label }}</p>
              <p class="text-xl font-semibold text-text-primary">
                <span v-if="loading" class="animate-pulse">--</span>
                <span v-else>{{ tokenStat.format(stats[tokenStat.key]) }}</span>
              </p>
            </div>
          </div>
        </div>

        <!-- Token Distribution Progress -->
        <div class="mt-4 space-y-2">
          <div class="flex items-center justify-between text-sm">
            <span class="text-text-secondary">Token Distribution</span>
            <span class="text-text-tertiary">{{ tokenStats[0].format(stats.totalTokens) }} total</span>
          </div>
          <div class="h-2 bg-surface-tertiary rounded-full overflow-hidden">
            <div
              class="h-full rounded-full bg-gradient-to-r from-accent-primary to-accent-secondary transition-all"
              :style="{ width: `${Math.min(100, (stats.totalTokens / 100000) * 100)}%` }"
            />
          </div>
          <p class="text-xs text-text-tertiary">
            {{ Math.min(100, (stats.totalTokens / 100000) * 100).toFixed(1) }}% of 100k limit
          </p>
        </div>
      </div>
    </div>

    <!-- Performance Stats -->
    <div v-if="stats.averageResponseTime || stats.uptime" class="bg-surface-primary border border-border rounded-lg">
      <div class="p-4 pb-2">
        <div class="flex items-center gap-3">
          <div class="w-10 h-10 rounded-lg bg-status-success/10 flex items-center justify-center">
            <svg class="w-5 h-5 text-status-success" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 10V3L4 14h7v7l9-11h-7z" />
            </svg>
          </div>
          <div>
            <h3 class="text-lg font-semibold text-text-primary">Performance</h3>
            <p class="text-xs text-text-tertiary">System performance metrics</p>
          </div>
        </div>
      </div>

      <div class="p-4 pt-2">
        <div class="grid gap-4 sm:grid-cols-2">
          <div v-if="stats.averageResponseTime" class="flex items-center gap-4 p-3 rounded-lg bg-surface-secondary">
            <div class="w-10 h-10 rounded-lg bg-surface-tertiary/50 flex items-center justify-center flex-shrink-0">
              <svg class="w-5 h-5 text-text-tertiary" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </div>
            <div class="flex-1 min-w-0">
              <p class="text-sm text-text-tertiary">Avg Response Time</p>
              <p class="text-xl font-semibold text-text-primary">
                <span v-if="loading" class="animate-pulse">--</span>
                <span v-else>{{ formatResponseTime(stats.averageResponseTime) }}</span>
              </p>
            </div>
          </div>

          <div v-if="stats.uptime" class="flex items-center gap-4 p-3 rounded-lg bg-surface-secondary">
            <div class="w-10 h-10 rounded-lg bg-surface-tertiary/50 flex items-center justify-center flex-shrink-0">
              <svg class="w-5 h-5 text-text-tertiary" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </div>
            <div class="flex-1 min-w-0">
              <p class="text-sm text-text-tertiary">System Uptime</p>
              <p class="text-xl font-semibold text-text-primary">
                <span v-if="loading" class="animate-pulse">--</span>
                <span v-else>{{ formatUptime(stats.uptime) }}</span>
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Success Rate -->
    <div class="bg-surface-primary border border-border rounded-lg">
      <div class="p-4">
        <div class="flex items-center justify-between mb-3">
          <div class="flex items-center gap-3">
            <div class="w-8 h-8 rounded-lg bg-status-success/10 flex items-center justify-center">
              <svg class="w-4 h-4 text-status-success" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </div>
            <span class="text-sm font-medium text-text-primary">Success Rate</span>
          </div>
          <span class="text-lg font-bold" :class="stats.failedAgents === 0 ? 'text-status-success' : 'text-status-warning'">
            <span v-if="loading" class="animate-pulse">--%</span>
            <span v-else-if="stats.totalAgents === 0">0%</span>
            <span v-else>{{ (((stats.totalAgents - stats.failedAgents) / stats.totalAgents) * 100).toFixed(1) }}%</span>
          </span>
        </div>

        <div class="h-2 bg-surface-tertiary rounded-full overflow-hidden">
          <div
            class="h-full rounded-full transition-all"
            :class="stats.failedAgents === 0 ? 'bg-status-success' : 'bg-status-warning'"
            :style="{ width: `${stats.totalAgents === 0 ? 0 : ((stats.totalAgents - stats.failedAgents) / stats.totalAgents) * 100}%` }"
          />
        </div>

        <div class="flex items-center gap-4 mt-3 text-xs text-text-tertiary">
          <span class="flex items-center gap-1">
            <div class="w-2 h-2 rounded-full bg-status-success" />
            Success: {{ stats.totalAgents - stats.failedAgents }}
          </span>
          <span class="flex items-center gap-1">
            <div class="w-2 h-2 rounded-full bg-status-error" />
            Failed: {{ stats.failedAgents }}
          </span>
        </div>
      </div>
    </div>
  </div>
</template>
