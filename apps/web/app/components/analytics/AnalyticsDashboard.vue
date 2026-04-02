<script setup lang="ts">
import { ref, computed, onMounted, watch } from 'vue'
import { TabsRoot, TabsList, TabsTrigger, TabsContent } from 'reka-ui'
import StatCard from './StatCard.vue'
import UsageChart from './UsageChart.vue'
import CostChart from './CostChart.vue'
import AnalyticsFilters from './AnalyticsFilters.vue'
import MetricsGrid from './MetricsGrid.vue'
import RekaCard from '../reka/layout/RekaCard.vue'

interface UsagePoint {
  date: string
  messages: number
  tokens: number
}

interface CostPoint {
  date: string
  cost: number
  provider?: string
}

interface StatItem {
  label: string
  value: string
  meta?: string
  accent?: boolean
  trend?: 'up' | 'down' | 'neutral'
  trendValue?: string
}

interface MetricItem {
  label: string
  value: number
  unit?: string
  target?: number
  color?: string
}

const props = withDefaults(defineProps<{
  initialTimeRange?: string
}>(), {
  initialTimeRange: '7d'
})

const emit = defineEmits<{
  refresh: []
}>()

// State
const timeRange = ref(props.initialTimeRange)
const isLoading = ref(false)
const activeTab = ref('overview')

// Mock data - in production, this would come from API calls
const stats = ref<StatItem[]>([
  { label: 'Total Sessions', value: '1,234', meta: '156 active', trend: 'up', trendValue: '+12%' },
  { label: 'Total Messages', value: '45.2K', meta: '36.7 per session', trend: 'up', trendValue: '+8%' },
  { label: 'Total Cost', value: '$892.45', meta: 'Est. $2.4K/month', accent: true, trend: 'down', trendValue: '-5%' },
  { label: 'Avg. Latency', value: '245ms', meta: 'P95: 420ms', trend: 'neutral', trendValue: '0%' },
])

const usageData = ref<UsagePoint[]>([
  { date: '2024-03-25', messages: 1200, tokens: 45000 },
  { date: '2024-03-26', messages: 1350, tokens: 52000 },
  { date: '2024-03-27', messages: 1100, tokens: 41000 },
  { date: '2024-03-28', messages: 1600, tokens: 58000 },
  { date: '2024-03-29', messages: 1450, tokens: 54000 },
  { date: '2024-03-30', messages: 1800, tokens: 67000 },
  { date: '2024-03-31', messages: 1650, tokens: 61000 },
])

const costData = ref<CostPoint[]>([
  { date: '2024-03-25', cost: 12.50, provider: 'anthropic' },
  { date: '2024-03-25', cost: 8.30, provider: 'openai' },
  { date: '2024-03-26', cost: 15.20, provider: 'anthropic' },
  { date: '2024-03-26', cost: 9.10, provider: 'openai' },
  { date: '2024-03-27', cost: 11.80, provider: 'anthropic' },
  { date: '2024-03-27', cost: 7.50, provider: 'openai' },
  { date: '2024-03-28', cost: 18.40, provider: 'anthropic' },
  { date: '2024-03-28', cost: 11.20, provider: 'openai' },
  { date: '2024-03-29', cost: 16.80, provider: 'anthropic' },
  { date: '2024-03-29', cost: 10.50, provider: 'openai' },
  { date: '2024-03-30', cost: 21.20, provider: 'anthropic' },
  { date: '2024-03-30', cost: 13.80, provider: 'openai' },
  { date: '2024-03-31', cost: 19.60, provider: 'anthropic' },
  { date: '2024-03-31', cost: 12.40, provider: 'openai' },
])

const metrics = ref<MetricItem[]>([
  { label: 'Token Efficiency', value: 87, unit: '%', target: 90, color: '#10b981' },
  { label: 'Cache Hit Rate', value: 64, unit: '%', target: 75, color: '#3b82f6' },
  { label: 'Success Rate', value: 98.5, unit: '%', target: 99, color: '#a78bfa' },
  { label: 'Provider Uptime', value: 99.9, unit: '%', target: 99.5, color: '#06b6d4' },
])

const providerStats = ref([
  { name: 'anthropic', displayName: 'Anthropic', requests: 3420, cost: 145.20, errorRate: 0.02 },
  { name: 'openai', displayName: 'OpenAI', requests: 2890, cost: 98.50, errorRate: 0.015 },
  { name: 'ollama', displayName: 'Ollama', requests: 1200, cost: 0, errorRate: 0.05 },
])

const modelStats = ref([
  { name: 'claude-3-5-sonnet', tokens: 125000, cost: 85.20, requests: 1200 },
  { name: 'gpt-4o', tokens: 98000, cost: 62.40, requests: 890 },
  { name: 'claude-3-haiku', tokens: 45000, cost: 12.80, requests: 650 },
  { name: 'llama3.1', tokens: 32000, cost: 0, requests: 420 },
])

// Tabs configuration
const tabs = [
  { id: 'overview', label: 'Overview', icon: 'ChartBar' },
  { id: 'usage', label: 'Usage', icon: 'TrendingUp' },
  { id: 'costs', label: 'Costs', icon: 'CurrencyDollar' },
  { id: 'providers', label: 'Providers', icon: 'Server' },
]

// Handlers
const handleTimeRangeChange = (value: string) => {
  timeRange.value = value
  refreshData()
}

const refreshData = async () => {
  isLoading.value = true
  // Simulate API call
  await new Promise(resolve => setTimeout(resolve, 500))
  emit('refresh')
  isLoading.value = false
}

const getProviderIcon = (name: string): string => {
  const icons: Record<string, string> = {
    anthropic: 'Sparkles',
    openai: 'Bolt',
    ollama: 'Server',
    bedrock: 'Cloud',
    vertex: 'GlobeAlt',
  }
  return icons[name] || 'CpuChip'
}

const getErrorRateClass = (rate: number): string => {
  if (rate > 0.1) return 'text-status-error'
  if (rate > 0.05) return 'text-status-warning'
  return 'text-status-success'
}

const formatCurrency = (num: number): string => {
  return `$${num.toFixed(2)}`
}

const formatNumber = (num: number): string => {
  if (num >= 1000000) return `${(num / 1000000).toFixed(1)}M`
  if (num >= 1000) return `${(num / 1000).toFixed(1)}K`
  return num.toString()
}

onMounted(() => {
  refreshData()
})

watch(timeRange, () => {
  refreshData()
})
</script>

<template>
  <div class="analytics-dashboard">
    <!-- Header Section -->
    <div class="dashboard-header">
      <div class="header-content">
        <h1 class="header-title">Analytics</h1>
        <p class="header-subtitle">Track usage, costs, and performance metrics across all providers</p>
      </div>
      <AnalyticsFilters
        :time-range="timeRange"
        :loading="isLoading"
        @update:time-range="handleTimeRangeChange"
        @refresh="refreshData"
      />
    </div>

    <!-- Stats Overview -->
    <div class="stats-section">
      <StatCard
        v-for="stat in stats"
        :key="stat.label"
        :label="stat.label"
        :value="stat.value"
        :meta="stat.meta"
        :accent="stat.accent"
        :trend="stat.trend"
        :trend-value="stat.trendValue"
      />
    </div>

    <!-- Main Content Tabs -->
    <TabsRoot v-model="activeTab" class="dashboard-tabs" default-value="overview">
      <TabsList class="tabs-list">
        <TabsTrigger
          v-for="tab in tabs"
          :key="tab.id"
          :value="tab.id"
          class="tab-trigger"
        >
          <span class="tab-label">{{ tab.label }}</span>
        </TabsTrigger>
      </TabsList>

      <!-- Overview Tab -->
      <TabsContent value="overview" class="tab-content">
        <div class="overview-grid">
          <RekaCard variant="elevated" class="chart-card">
            <template #header>
              <div class="card-header">
                <div>
                  <h3 class="card-title">Usage Trends</h3>
                  <p class="card-description">Messages and tokens over time</p>
                </div>
              </div>
            </template>
            <UsageChart :data="usageData" :loading="isLoading" />
          </RekaCard>

          <RekaCard variant="elevated" class="chart-card">
            <template #header>
              <div class="card-header">
                <div>
                  <h3 class="card-title">Cost Analysis</h3>
                  <p class="card-description">Cost breakdown by provider</p>
                </div>
              </div>
            </template>
            <CostChart :data="costData" :loading="isLoading" />
          </RekaCard>
        </div>

        <MetricsGrid :metrics="metrics" />
      </TabsContent>

      <!-- Usage Tab -->
      <TabsContent value="usage" class="tab-content">
        <RekaCard variant="elevated">
          <template #header>
            <div class="card-header">
              <div>
                <h3 class="card-title">Detailed Usage</h3>
                <p class="card-description">Comprehensive usage statistics</p>
              </div>
            </div>
          </template>
          <UsageChart :data="usageData" :loading="isLoading" :full-width="true" />

          <div class="usage-breakdown">
            <h4 class="breakdown-title">Usage by Provider</h4>
            <div class="provider-list">
              <div
                v-for="provider in providerStats"
                :key="provider.name"
                class="provider-item"
              >
                <div class="provider-info">
                  <span class="provider-name">{{ provider.displayName }}</span>
                  <span class="provider-requests">{{ formatNumber(provider.requests) }} requests</span>
                </div>
                <div class="provider-bar-container">
                  <div
                    class="provider-bar"
                    :style="{
                      width: `${(provider.requests / 7510) * 100}%`,
                      backgroundColor: provider.name === 'anthropic' ? '#3b82f6' : provider.name === 'openai' ? '#10b981' : '#6b7280'
                    }"
                  />
                </div>
              </div>
            </div>
          </div>
        </RekaCard>
      </TabsContent>

      <!-- Costs Tab -->
      <TabsContent value="costs" class="tab-content">
        <RekaCard variant="elevated">
          <template #header>
            <div class="card-header">
              <div>
                <h3 class="card-title">Cost Breakdown</h3>
                <p class="card-description">Detailed cost analysis by provider and time period</p>
              </div>
            </div>
          </template>
          <CostChart :data="costData" :loading="isLoading" :full-width="true" />

          <div class="cost-summary">
            <div class="cost-stat">
              <span class="cost-label">Total Spend</span>
              <span class="cost-value">$243.70</span>
            </div>
            <div class="cost-stat">
              <span class="cost-label">Average Daily</span>
              <span class="cost-value">$34.81</span>
            </div>
            <div class="cost-stat">
              <span class="cost-label">Projected Monthly</span>
              <span class="cost-value accent">$1,044.30</span>
            </div>
          </div>
        </RekaCard>
      </TabsContent>

      <!-- Providers Tab -->
      <TabsContent value="providers" class="tab-content">
        <div class="providers-grid">
          <RekaCard
            v-for="provider in providerStats"
            :key="provider.name"
            variant="elevated"
            class="provider-card"
          >
            <template #header>
              <div class="provider-card-header">
                <div class="provider-icon" :class="`icon-${provider.name}`">
                  <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path
                      v-if="provider.name === 'anthropic'"
                      stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                      d="M5 3v4M3 5h4M6 17v4m-2-2h4m5-16l2.286 6.857L21 12l-5.714 2.143L13 21l-2.286-6.857L5 12l5.714-2.143L13 3z"
                    />
                    <path
                      v-else-if="provider.name === 'openai'"
                      stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                      d="M13 10V3L4 14h7v7l9-11h-7z"
                    />
                    <path
                      v-else
                      stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                      d="M5 12h14M12 5l7 7-7 7"
                    />
                  </svg>
                </div>
                <div class="provider-title-group">
                  <h3 class="provider-title">{{ provider.displayName }}</h3>
                  <span class="provider-status online">Online</span>
                </div>
              </div>
            </template>

            <div class="provider-metrics">
              <div class="provider-metric">
                <span class="metric-label">Requests</span>
                <span class="metric-value">{{ formatNumber(provider.requests) }}</span>
              </div>
              <div class="provider-metric">
                <span class="metric-label">Cost</span>
                <span class="metric-value">{{ formatCurrency(provider.cost) }}</span>
              </div>
              <div class="provider-metric">
                <span class="metric-label">Error Rate</span>
                <span class="metric-value" :class="getErrorRateClass(provider.errorRate)">
                  {{ (provider.errorRate * 100).toFixed(1) }}%
                </span>
              </div>
            </div>
          </RekaCard>

          <RekaCard variant="outlined" class="add-provider-card">
            <div class="add-provider-content">
              <div class="add-icon">
                <svg class="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4" />
                </svg>
              </div>
              <span class="add-text">Add Provider</span>
            </div>
          </RekaCard>
        </div>
      </TabsContent>
    </TabsRoot>
  </div>
</template>

<style scoped>
.analytics-dashboard {
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
  padding: 1.5rem;
  max-width: 1400px;
  margin: 0 auto;
}

.dashboard-header {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

@media (min-width: 768px) {
  .dashboard-header {
    flex-direction: row;
    justify-content: space-between;
    align-items: flex-start;
  }
}

.header-content {
  flex: 1;
}

.header-title {
  font-size: 1.875rem;
  font-weight: 700;
  color: var(--text-primary);
  margin: 0;
  letter-spacing: -0.02em;
}

.header-subtitle {
  color: var(--text-tertiary);
  margin: 0.25rem 0 0;
  font-size: 0.875rem;
}

.stats-section {
  display: grid;
  grid-template-columns: repeat(1, 1fr);
  gap: 1rem;
}

@media (min-width: 640px) {
  .stats-section {
    grid-template-columns: repeat(2, 1fr);
  }
}

@media (min-width: 1024px) {
  .stats-section {
    grid-template-columns: repeat(4, 1fr);
  }
}

.dashboard-tabs {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.tabs-list {
  display: flex;
  gap: 0.25rem;
  padding: 0.25rem;
  background: var(--surface-secondary);
  border-radius: 0.5rem;
  width: fit-content;
}

.tab-trigger {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.5rem 1rem;
  font-size: 0.875rem;
  font-weight: 500;
  color: var(--text-secondary);
  background: transparent;
  border: none;
  cursor: pointer;
  transition: all 0.2s ease-in-out;
  border-radius: 0.375rem;
}

.tab-trigger:hover {
  color: var(--text-primary);
}

.tab-trigger[data-state="active"] {
  color: var(--text-primary);
  background: var(--accent-primary);
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.2);
}

.tab-content {
  outline: none;
}

.tab-content[data-state="inactive"] {
  display: none;
}

.overview-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 1.5rem;
  margin-bottom: 1.5rem;
}

@media (min-width: 1024px) {
  .overview-grid {
    grid-template-columns: repeat(2, 1fr);
  }
}

.chart-card {
  min-height: 400px;
}

.card-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
}

.card-title {
  font-size: 1.125rem;
  font-weight: 600;
  color: var(--text-primary);
  margin: 0;
}

.card-description {
  font-size: 0.875rem;
  color: var(--text-tertiary);
  margin: 0.25rem 0 0;
}

.usage-breakdown {
  margin-top: 1.5rem;
  padding-top: 1.5rem;
  border-top: 1px solid var(--border);
}

.breakdown-title {
  font-size: 1rem;
  font-weight: 600;
  color: var(--text-primary);
  margin: 0 0 1rem;
}

.provider-list {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.provider-item {
  display: flex;
  align-items: center;
  gap: 1rem;
}

.provider-info {
  display: flex;
  flex-direction: column;
  min-width: 120px;
}

.provider-name {
  font-size: 0.875rem;
  font-weight: 500;
  color: var(--text-primary);
}

.provider-requests {
  font-size: 0.75rem;
  color: var(--text-tertiary);
}

.provider-bar-container {
  flex: 1;
  height: 8px;
  background: var(--surface-secondary);
  border-radius: 4px;
  overflow: hidden;
}

.provider-bar {
  height: 100%;
  border-radius: 4px;
  transition: width 0.5s ease;
}

.cost-summary {
  display: flex;
  gap: 2rem;
  margin-top: 1.5rem;
  padding-top: 1.5rem;
  border-top: 1px solid var(--border);
}

.cost-stat {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.cost-label {
  font-size: 0.75rem;
  color: var(--text-tertiary);
  text-transform: uppercase;
  letter-spacing: 0.05em;
}

.cost-value {
  font-size: 1.25rem;
  font-weight: 600;
  color: var(--text-primary);
}

.cost-value.accent {
  color: var(--accent-primary);
}

.providers-grid {
  display: grid;
  grid-template-columns: repeat(1, 1fr);
  gap: 1rem;
}

@media (min-width: 640px) {
  .providers-grid {
    grid-template-columns: repeat(2, 1fr);
  }
}

@media (min-width: 1024px) {
  .providers-grid {
    grid-template-columns: repeat(3, 1fr);
  }
}

.provider-card {
  transition: all 0.2s ease;
}

.provider-card:hover {
  transform: translateY(-2px);
  box-shadow: 0 10px 15px -3px rgba(0, 0, 0, 0.3);
}

.provider-card-header {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}

.provider-icon {
  width: 40px;
  height: 40px;
  border-radius: 0.5rem;
  display: flex;
  align-items: center;
  justify-content: center;
  color: white;
}

.icon-anthropic {
  background: linear-gradient(135deg, #3b82f6, #8b5cf6);
}

.icon-openai {
  background: linear-gradient(135deg, #10b981, #06b6d4);
}

.icon-ollama {
  background: linear-gradient(135deg, #6b7280, #9ca3af);
}

.provider-title-group {
  display: flex;
  flex-direction: column;
}

.provider-title {
  font-size: 1rem;
  font-weight: 600;
  color: var(--text-primary);
  margin: 0;
}

.provider-status {
  font-size: 0.75rem;
  display: flex;
  align-items: center;
  gap: 0.25rem;
}

.provider-status.online::before {
  content: '';
  width: 6px;
  height: 6px;
  background: var(--status-success);
  border-radius: 50%;
}

.provider-status.online {
  color: var(--status-success);
}

.provider-metrics {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 1rem;
  margin-top: 1rem;
}

.provider-metric {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.metric-label {
  font-size: 0.75rem;
  color: var(--text-tertiary);
}

.metric-value {
  font-size: 0.875rem;
  font-weight: 600;
  color: var(--text-primary);
}

.add-provider-card {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 160px;
  cursor: pointer;
  transition: all 0.2s ease;
}

.add-provider-card:hover {
  border-color: var(--accent-primary);
  background: rgba(6, 182, 212, 0.05);
}

.add-provider-content {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.5rem;
  color: var(--text-tertiary);
}

.add-icon {
  width: 48px;
  height: 48px;
  border-radius: 50%;
  background: var(--surface-secondary);
  display: flex;
  align-items: center;
  justify-content: center;
}

.add-text {
  font-size: 0.875rem;
  font-weight: 500;
}
</style>
