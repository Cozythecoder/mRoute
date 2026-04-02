<script setup lang="ts">
import { computed } from 'vue'

interface CostPoint {
  date: string
  cost: number
  provider?: string
}

interface Props {
  data: CostPoint[]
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

// Provider colors
const providerColors: Record<string, string> = {
  anthropic: '#3b82f6',
  openai: '#10b981',
  google: '#f59e0b',
  cohere: '#8b5cf6',
  ollama: '#6b7280',
  local: '#6b7280',
  bedrock: '#ef4444',
  vertex: '#ec4899',
}

// Group data by date
const groupedData = computed(() => {
  const groups = new Map<string, Map<string, number>>()
  chartData.value.forEach(d => {
    if (!groups.has(d.date)) {
      groups.set(d.date, new Map())
    }
    const dateGroup = groups.get(d.date)!
    const provider = d.provider || 'Total'
    dateGroup.set(provider, (dateGroup.get(provider) || 0) + d.cost)
  })
  return groups
})

const dates = computed(() => {
  return Array.from(groupedData.value.keys()).sort()
})

const providers = computed(() => {
  const unique = new Set<string>()
  chartData.value.forEach(d => {
    if (d.provider) unique.add(d.provider)
  })
  if (unique.size === 0) unique.add('Total')
  return Array.from(unique)
})

const maxCost = computed(() => {
  if (dates.value.length === 0) return 1
  let max = 0
  dates.value.forEach(date => {
    const providerCosts = groupedData.value.get(date) || new Map()
    const total = Array.from(providerCosts.values()).reduce((a, b) => a + b, 0)
    max = Math.max(max, total)
  })
  return Math.max(max, 0.01)
})

const innerWidth = chartWidth - padding.left - padding.right
const innerHeight = chartHeight - padding.top - padding.bottom

const barWidth = computed(() => {
  if (dates.value.length === 0) return 30
  const maxBarWidth = 60
  const minBarWidth = 20
  const availableWidth = innerWidth / dates.value.length
  return Math.max(minBarWidth, Math.min(maxBarWidth, availableWidth * 0.7))
})

function getX(index: number): number {
  if (dates.value.length <= 1) return padding.left + innerWidth / 2 - barWidth.value / 2
  const step = innerWidth / dates.value.length
  return padding.left + index * step + (step - barWidth.value) / 2
}

function getY(cost: number): number {
  const normalized = cost / maxCost.value
  return padding.top + innerHeight - (normalized * innerHeight)
}

function getHeight(cost: number): number {
  return (cost / maxCost.value) * innerHeight
}

const bars = computed(() => {
  return dates.value.map((date, i) => {
    const providerCosts = groupedData.value.get(date) || new Map()
    let currentY = padding.top + innerHeight
    const segments = Array.from(providerCosts.entries())
      .sort((a, b) => b[1] - a[1]) // Sort by cost descending
      .map(([provider, cost]) => {
        const height = getHeight(cost)
        const y = currentY - height
        currentY = y
        return {
          provider,
          cost,
          height,
          y,
          color: providerColors[provider] || '#6b7280',
        }
      })

    const totalCost = Array.from(providerCosts.values()).reduce((a, b) => a + b, 0)

    return {
      x: getX(i),
      date,
      segments,
      totalCost,
    }
  })
})

const xAxisLabels = computed(() => {
  if (dates.value.length === 0) return []
  const count = Math.min(dates.value.length, 7)
  const step = Math.ceil(dates.value.length / count)
  return dates.value
    .filter((_, i) => i % step === 0 || i === dates.value.length - 1)
    .map((date, i) => ({
      x: getX(i * step) + barWidth.value / 2,
      label: new Date(date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
    }))
})

const yAxisLabels = computed(() => {
  const steps = 5
  return Array.from({ length: steps + 1 }, (_, i) => {
    const value = (maxCost.value / steps) * i
    const y = padding.top + innerHeight - (i / steps) * innerHeight
    return { value: value.toFixed(2), y }
  })
})

const providerTotals = computed(() => {
  const totals = new Map<string, number>()
  chartData.value.forEach(d => {
    const provider = d.provider || 'Total'
    totals.set(provider, (totals.get(provider) || 0) + d.cost)
  })
  return Array.from(totals.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([provider, cost]) => ({
      provider,
      cost,
      color: providerColors[provider] || '#6b7280',
      percentage: (cost / totalCost.value * 100).toFixed(1),
    }))
})

const totalCost = computed(() => {
  return chartData.value.reduce((sum, d) => sum + d.cost, 0)
})
</script>

<template>
  <div class="cost-chart" :class="{ 'cost-chart--full-width': fullWidth }">
    <!-- Cost Summary -->
    <div v-if="!loading && chartData.length > 0" class="cost-summary">
      <div class="cost-total">
        <span class="total-label">Total Cost</span>
        <span class="total-value">${{ totalCost.toFixed(2) }}</span>
      </div>
    </div>

    <!-- Loading State -->
    <div v-if="loading" class="chart-loading">
      <div class="loading-spinner" />
      <span class="loading-text">Loading cost data...</span>
    </div>

    <!-- Empty State -->
    <div v-else-if="chartData.length === 0" class="chart-empty">
      <svg class="empty-icon" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
      </svg>
      <p class="empty-title">No cost data available</p>
      <p class="empty-subtitle">Cost tracking begins once you start using providers</p>
    </div>

    <!-- Chart -->
    <div v-else class="chart-layout">
      <div class="chart-main">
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
              ${{ label.value }}
            </text>
          </g>

          <!-- Bars -->
          <g class="bars">
            <g v-for="(bar, i) in bars" :key="`bar-${i}`">
              <rect
                v-for="(segment, j) in bar.segments"
                :key="`segment-${i}-${j}`"
                :x="bar.x"
                :y="segment.y"
                :width="barWidth"
                :height="segment.height"
                :fill="segment.color"
                rx="3"
                class="bar-segment"
              />
              <!-- Tooltip for total on hover area -->
              <rect
                :x="bar.x"
                :y="padding.top"
                :width="barWidth"
                :height="innerHeight"
                fill="transparent"
                class="bar-hover-area"
              >
                <title>${{ bar.totalCost.toFixed(2) }} - {{ new Date(bar.date).toLocaleDateString() }}</title>
              </rect>
            </g>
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
        </svg>
      </div>

      <!-- Provider Legend -->
      <div class="provider-legend">
        <h4 class="legend-title">By Provider</h4>
        <div class="legend-items">
          <div
            v-for="provider in providerTotals"
            :key="provider.provider"
            class="legend-item"
          >
            <div class="legend-color" :style="{ backgroundColor: provider.color }" />
            <div class="legend-info">
              <span class="legend-name">{{ provider.provider }}</span>
              <span class="legend-value">${{ provider.cost.toFixed(2) }} ({{ provider.percentage }}%)</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.cost-chart {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.cost-chart--full-width {
  width: 100%;
}

.cost-summary {
  display: flex;
  gap: 1.5rem;
  margin-bottom: 0.5rem;
}

.cost-total {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.total-label {
  font-size: 0.75rem;
  color: var(--text-tertiary);
  text-transform: uppercase;
  letter-spacing: 0.05em;
}

.total-value {
  font-size: 1.5rem;
  font-weight: 700;
  color: var(--text-primary);
  background: linear-gradient(135deg, var(--accent-primary), var(--accent-secondary));
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  background-clip: text;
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

.chart-layout {
  display: flex;
  gap: 1.5rem;
}

.chart-main {
  flex: 1;
  min-width: 0;
}

.chart-svg {
  width: 100%;
  height: 280px;
  overflow: visible;
}

.grid line {
  opacity: 0.5;
}

.bar-segment {
  transition: opacity 0.2s ease;
}

.bar-segment:hover {
  opacity: 0.8;
}

.bar-hover-area {
  cursor: pointer;
}

.provider-legend {
  width: 180px;
  flex-shrink: 0;
  padding-left: 1rem;
  border-left: 1px solid var(--border);
}

.legend-title {
  font-size: 0.875rem;
  font-weight: 600;
  color: var(--text-primary);
  margin: 0 0 1rem;
}

.legend-items {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.legend-item {
  display: flex;
  align-items: flex-start;
  gap: 0.5rem;
}

.legend-color {
  width: 12px;
  height: 12px;
  border-radius: 2px;
  margin-top: 0.25rem;
  flex-shrink: 0;
}

.legend-info {
  display: flex;
  flex-direction: column;
  gap: 0.125rem;
}

.legend-name {
  font-size: 0.875rem;
  font-weight: 500;
  color: var(--text-primary);
  text-transform: capitalize;
}

.legend-value {
  font-size: 0.75rem;
  color: var(--text-tertiary);
}

@media (max-width: 768px) {
  .chart-layout {
    flex-direction: column;
  }

  .provider-legend {
    width: 100%;
    padding-left: 0;
    border-left: none;
    border-top: 1px solid var(--border);
    padding-top: 1rem;
  }

  .legend-items {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 0.5rem;
  }
}
</style>
