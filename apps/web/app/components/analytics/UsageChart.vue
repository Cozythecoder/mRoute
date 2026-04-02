<script setup lang="ts">
import { computed } from 'vue'

interface UsagePoint {
  date: string
  messages: number
  tokens: number
}

interface Props {
  data: UsagePoint[]
  loading?: boolean
  fullWidth?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  loading: false,
  fullWidth: false,
})

const chartWidth = 800
const chartHeight = 280
const padding = { top: 20, right: 30, bottom: 40, left: 50 }

const chartData = computed(() => props.data || [])

const maxMessages = computed(() => {
  if (chartData.value.length === 0) return 1
  return Math.max(...chartData.value.map(d => d.messages), 1)
})

const maxTokens = computed(() => {
  if (chartData.value.length === 0) return 1
  return Math.max(...chartData.value.map(d => d.tokens / 100), 1)
})

const maxValue = computed(() => Math.max(maxMessages.value, maxTokens.value))

const innerWidth = chartWidth - padding.left - padding.right
const innerHeight = chartHeight - padding.top - padding.bottom

function getX(index: number): number {
  if (chartData.value.length <= 1) return padding.left + innerWidth / 2
  const step = innerWidth / (chartData.value.length - 1)
  return padding.left + index * step
}

function getY(value: number): number {
  const normalized = value / maxValue.value
  return padding.top + innerHeight - (normalized * innerHeight)
}

const messagesPoints = computed(() => {
  if (chartData.value.length === 0) return []
  return chartData.value.map((d, i) => ({
    x: getX(i),
    y: getY(d.messages),
    value: d.messages,
  }))
})

const tokensPoints = computed(() => {
  if (chartData.value.length === 0) return []
  return chartData.value.map((d, i) => ({
    x: getX(i),
    y: getY(d.tokens / 100),
    value: d.tokens,
  }))
})

const messagesPath = computed(() => {
  if (messagesPoints.value.length === 0) return ''
  return messagesPoints.value
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`)
    .join(' ')
})

const messagesAreaPath = computed(() => {
  if (messagesPoints.value.length === 0) return ''
  const line = messagesPoints.value
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`)
    .join(' ')
  const lastX = messagesPoints.value[messagesPoints.value.length - 1].x
  const firstX = messagesPoints.value[0].x
  const bottomY = padding.top + innerHeight
  return `${line} L ${lastX} ${bottomY} L ${firstX} ${bottomY} Z`
})

const tokensPath = computed(() => {
  if (tokensPoints.value.length === 0) return ''
  return tokensPoints.value
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`)
    .join(' ')
})

const tokensAreaPath = computed(() => {
  if (tokensPoints.value.length === 0) return ''
  const line = tokensPoints.value
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`)
    .join(' ')
  const lastX = tokensPoints.value[tokensPoints.value.length - 1].x
  const firstX = tokensPoints.value[0].x
  const bottomY = padding.top + innerHeight
  return `${line} L ${lastX} ${bottomY} L ${firstX} ${bottomY} Z`
})

const yAxisLabels = computed(() => {
  const steps = 5
  return Array.from({ length: steps + 1 }, (_, i) => {
    const value = Math.round((maxValue.value / steps) * i)
    const y = padding.top + innerHeight - (i / steps) * innerHeight
    return { value, y }
  })
})

const xAxisLabels = computed(() => {
  if (chartData.value.length === 0) return []
  const count = Math.min(chartData.value.length, 7)
  const step = Math.ceil(chartData.value.length / count)
  return chartData.value
    .filter((_, i) => i % step === 0 || i === chartData.value.length - 1)
    .map((d, i) => ({
      x: getX(i * step),
      label: new Date(d.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
    }))
})

const totalMessages = computed(() => {
  return chartData.value.reduce((sum, d) => sum + d.messages, 0)
})

const totalTokens = computed(() => {
  return chartData.value.reduce((sum, d) => sum + d.tokens, 0)
})
</script>

<template>
  <div class="usage-chart" :class="{ 'usage-chart--full-width': fullWidth }">
    <!-- Chart Header Stats -->
    <div v-if="!loading && chartData.length > 0" class="chart-stats">
      <div class="chart-stat">
        <span class="stat-icon messages">M</span>
        <div class="stat-info">
          <span class="stat-value">{{ totalMessages.toLocaleString() }}</span>
          <span class="stat-label">Total Messages</span>
        </div>
      </div>
      <div class="chart-stat">
        <span class="stat-icon tokens">T</span>
        <div class="stat-info">
          <span class="stat-value">{{ (totalTokens / 1000).toFixed(1) }}K</span>
          <span class="stat-label">Total Tokens</span>
        </div>
      </div>
      <div class="chart-stat">
        <span class="stat-icon avg">~</span>
        <div class="stat-info">
          <span class="stat-value">{{ Math.round(totalTokens / totalMessages).toLocaleString() }}</span>
          <span class="stat-label">Avg Tokens/Message</span>
        </div>
      </div>
    </div>

    <!-- Loading State -->
    <div v-if="loading" class="chart-loading">
      <div class="loading-spinner" />
      <span class="loading-text">Loading usage data...</span>
    </div>

    <!-- Empty State -->
    <div v-else-if="chartData.length === 0" class="chart-empty">
      <svg class="empty-icon" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
      </svg>
      <p class="empty-title">No usage data available</p>
      <p class="empty-subtitle">Data will appear once you start making requests</p>
    </div>

    <!-- Chart -->
    <div v-else class="chart-container">
      <svg :viewBox="`0 0 ${chartWidth} ${chartHeight}`" class="chart-svg" preserveAspectRatio="xMidYMid meet">
        <!-- Grid lines -->
        <g class="grid">
          <line
            v-for="i in 6"
            :key="`grid-${i}`"
            :x1="padding.left"
            :y1="padding.top + (i * innerHeight / 6)"
            :x2="chartWidth - padding.right"
            :y2="padding.top + (i * innerHeight / 6)"
            stroke="var(--border)"
            stroke-width="1"
            stroke-dasharray="4,4"
          />
        </g>

        <!-- Y Axis labels -->
        <g class="y-labels">
          <text
            v-for="label in yAxisLabels"
            :key="`y-${label.value}`"
            :x="padding.left - 10"
            :y="label.y + 4"
            text-anchor="end"
            fill="var(--text-tertiary)"
            font-size="11"
          >
            {{ label.value }}
          </text>
        </g>

        <!-- X Axis labels -->
        <g class="x-labels">
          <text
            v-for="(point, i) in xAxisLabels"
            :key="`x-${i}`"
            :x="point.x"
            :y="chartHeight - 10"
            text-anchor="middle"
            fill="var(--text-tertiary)"
            font-size="11"
          >
            {{ point.label }}
          </text>
        </g>

        <!-- Messages area and line -->
        <defs>
          <linearGradient id="messagesGradient" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#3b82f6" stop-opacity="0.4" />
            <stop offset="100%" stop-color="#3b82f6" stop-opacity="0" />
          </linearGradient>
          <linearGradient id="tokensGradient" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#10b981" stop-opacity="0.4" />
            <stop offset="100%" stop-color="#10b981" stop-opacity="0" />
          </linearGradient>
        </defs>

        <path
          :d="messagesAreaPath"
          fill="url(#messagesGradient)"
          class="area-path"
        />
        <path
          :d="messagesPath"
          fill="none"
          stroke="#3b82f6"
          stroke-width="2.5"
          stroke-linecap="round"
          stroke-linejoin="round"
          class="line-path"
        />

        <!-- Tokens area and line -->
        <path
          :d="tokensAreaPath"
          fill="url(#tokensGradient)"
          class="area-path"
        />
        <path
          :d="tokensPath"
          fill="none"
          stroke="#10b981"
          stroke-width="2.5"
          stroke-linecap="round"
          stroke-linejoin="round"
          class="line-path"
        />

        <!-- Data points -->
        <g class="data-points">
          <circle
            v-for="(point, i) in messagesPoints"
            :key="`msg-point-${i}`"
            :cx="point.x"
            :cy="point.y"
            r="4"
            fill="#3b82f6"
            class="data-point"
          />
          <circle
            v-for="(point, i) in tokensPoints"
            :key="`tok-point-${i}`"
            :cx="point.x"
            :cy="point.y"
            r="4"
            fill="#10b981"
            class="data-point"
          />
        </g>
      </svg>

      <!-- Legend -->
      <div class="chart-legend">
        <div class="legend-item">
          <div class="legend-color messages" />
          <span class="legend-label">Messages</span>
        </div>
        <div class="legend-item">
          <div class="legend-color tokens" />
          <span class="legend-label">Tokens (÷100)</span>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.usage-chart {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.usage-chart--full-width {
  width: 100%;
}

.chart-stats {
  display: flex;
  gap: 1.5rem;
  margin-bottom: 0.5rem;
  flex-wrap: wrap;
}

.chart-stat {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}

.stat-icon {
  width: 36px;
  height: 36px;
  border-radius: 0.5rem;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 0.875rem;
  font-weight: 600;
  color: white;
}

.stat-icon.messages {
  background: linear-gradient(135deg, #3b82f6, #60a5fa);
}

.stat-icon.tokens {
  background: linear-gradient(135deg, #10b981, #34d399);
}

.stat-icon.avg {
  background: linear-gradient(135deg, #a78bfa, #c4b5fd);
}

.stat-info {
  display: flex;
  flex-direction: column;
}

.stat-value {
  font-size: 1.125rem;
  font-weight: 600;
  color: var(--text-primary);
  line-height: 1.2;
}

.stat-label {
  font-size: 0.75rem;
  color: var(--text-tertiary);
}

.chart-loading {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.75rem;
  min-height: 280px;
  color: var(--text-tertiary);
}

.loading-spinner {
  width: 32px;
  height: 32px;
  border: 3px solid var(--surface-tertiary);
  border-top-color: var(--accent-primary);
  border-radius: 50%;
  animation: spin 1s linear infinite;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

.loading-text {
  font-size: 0.875rem;
}

.chart-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.75rem;
  min-height: 280px;
  color: var(--text-tertiary);
}

.empty-icon {
  width: 48px;
  height: 48px;
  opacity: 0.5;
}

.empty-title {
  font-size: 1rem;
  font-weight: 500;
  color: var(--text-secondary);
  margin: 0;
}

.empty-subtitle {
  font-size: 0.875rem;
  color: var(--text-tertiary);
  margin: 0;
}

.chart-container {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.chart-svg {
  width: 100%;
  height: 280px;
  overflow: visible;
}

.grid line {
  opacity: 0.5;
}

.data-point {
  transition: r 0.2s ease;
  cursor: pointer;
}

.data-point:hover {
  r: 6;
}

.line-path {
  transition: all 0.3s ease;
}

.area-path {
  transition: all 0.3s ease;
}

.chart-legend {
  display: flex;
  justify-content: center;
  gap: 1.5rem;
  padding-top: 0.5rem;
}

.legend-item {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.legend-color {
  width: 12px;
  height: 12px;
  border-radius: 2px;
}

.legend-color.messages {
  background: #3b82f6;
}

.legend-color.tokens {
  background: #10b981;
}

.legend-label {
  font-size: 0.875rem;
  color: var(--text-secondary);
}
</style>
