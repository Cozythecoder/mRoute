<script setup lang="ts">
import { computed } from 'vue'

interface MetricItem {
  label: string
  value: number
  unit?: string
  target?: number
  color?: string
}

interface Props {
  metrics: MetricItem[]
  loading?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  loading: false,
})

const processedMetrics = computed(() => {
  return props.metrics.map(metric => {
    const percentage = metric.target
      ? Math.min((metric.value / metric.target) * 100, 100)
      : metric.value

    const status = metric.target
      ? metric.value >= metric.target
        ? 'success'
        : metric.value >= metric.target * 0.8
          ? 'warning'
          : 'danger'
      : 'neutral'

    return {
      ...metric,
      percentage,
      status,
      displayValue: metric.unit === '%'
        ? `${metric.value.toFixed(metric.value % 1 === 0 ? 0 : 1)}%`
        : metric.value.toLocaleString(),
    }
  })
})

const getStatusColor = (status: string) => {
  switch (status) {
    case 'success':
      return 'var(--status-success)'
    case 'warning':
      return 'var(--status-warning)'
    case 'danger':
      return 'var(--status-error)'
    default:
      return 'var(--accent-primary)'
  }
}

const getStatusIcon = (status: string) => {
  switch (status) {
    case 'success':
      return 'M5 13l4 4L19 7'
    case 'warning':
      return 'M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z'
    case 'danger':
      return 'M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z'
    default:
      return 'M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z'
  }
}
</script>

<template>
  <div class="metrics-grid">
    <div
      v-for="metric in processedMetrics"
      :key="metric.label"
      class="metric-card"
      :class="{ 'metric-card--loading': loading }"
    >
      <div class="metric-header">
        <span class="metric-label">{{ metric.label }}</span>
        <div
          class="metric-status"
          :style="{ color: getStatusColor(metric.status) }"
        >
          <svg class="status-icon" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" :d="getStatusIcon(metric.status)" />
          </svg>
        </div>
      </div>

      <div class="metric-value-section">
        <span class="metric-value" :style="{ color: metric.color || 'var(--text-primary)' }">
          {{ metric.displayValue }}
        </span>
        <span v-if="metric.target" class="metric-target">
          / {{ metric.target }}{{ metric.unit }}
        </span>
      </div>

      <!-- Circular Progress for percentage-based metrics -->
      <div v-if="metric.target" class="metric-progress">
        <svg class="progress-ring" viewBox="0 0 100 100">
          <!-- Background circle -->
          <circle
            class="progress-ring-bg"
            cx="50"
            cy="50"
            r="42"
          />
          <!-- Progress circle -->
          <circle
            class="progress-ring-fill"
            cx="50"
            cy="50"
            r="42"
            :stroke="metric.color || 'var(--accent-primary)'"
            :stroke-dasharray="`${metric.percentage * 2.64} 264`"
            :class="{ 'progress-ring-fill--animated': !loading }"
          />
        </svg>
        <span class="progress-text">{{ Math.round(metric.percentage) }}%</span>
      </div>

      <!-- Bar Progress for non-target metrics -->
      <div v-else class="metric-bar">
        <div class="metric-bar-bg">
          <div
            class="metric-bar-fill"
            :style="{
              width: `${metric.value}%`,
              backgroundColor: metric.color || 'var(--accent-primary)'
            }"
          />
        </div>
      </div>
    </div>

    <!-- Loading overlay -->
    <div v-if="loading" class="metrics-loading">
      <div class="loading-spinner" />
    </div>
  </div>
</template>

<style scoped>
.metrics-grid {
  display: grid;
  grid-template-columns: repeat(1, 1fr);
  gap: 1rem;
  position: relative;
}

@media (min-width: 640px) {
  .metrics-grid {
    grid-template-columns: repeat(2, 1fr);
  }
}

@media (min-width: 1024px) {
  .metrics-grid {
    grid-template-columns: repeat(4, 1fr);
  }
}

.metric-card {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  padding: 1.25rem;
  background: var(--surface-primary);
  border: 1px solid var(--border);
  border-radius: 0.75rem;
  transition: all 0.2s ease-in-out;
}

.metric-card:hover {
  border-color: var(--text-tertiary);
  transform: translateY(-1px);
}

.metric-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.metric-label {
  font-size: 0.875rem;
  font-weight: 500;
  color: var(--text-tertiary);
}

.metric-status {
  display: flex;
  align-items: center;
}

.status-icon {
  width: 18px;
  height: 18px;
}

.metric-value-section {
  display: flex;
  align-items: baseline;
  gap: 0.5rem;
}

.metric-value {
  font-size: 1.5rem;
  font-weight: 700;
  line-height: 1.2;
  letter-spacing: -0.02em;
}

.metric-target {
  font-size: 0.875rem;
  color: var(--text-tertiary);
}

/* Circular Progress */
.metric-progress {
  position: relative;
  width: 80px;
  height: 80px;
  margin: 0 auto;
}

.progress-ring {
  width: 100%;
  height: 100%;
  transform: rotate(-90deg);
}

.progress-ring-bg {
  fill: none;
  stroke: var(--surface-secondary);
  stroke-width: 8;
}

.progress-ring-fill {
  fill: none;
  stroke-width: 8;
  stroke-linecap: round;
  transition: stroke-dasharray 0.8s ease;
}

.progress-ring-fill--animated {
  animation: progressGrow 1s ease-out forwards;
}

.progress-text {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  font-size: 0.875rem;
  font-weight: 600;
  color: var(--text-primary);
}

/* Bar Progress */
.metric-bar {
  margin-top: 0.5rem;
}

.metric-bar-bg {
  height: 6px;
  background: var(--surface-secondary);
  border-radius: 3px;
  overflow: hidden;
}

.metric-bar-fill {
  height: 100%;
  border-radius: 3px;
  transition: width 0.8s ease;
  animation: barGrow 1s ease-out forwards;
}

@keyframes progressGrow {
  from {
    stroke-dasharray: 0 264;
  }
}

@keyframes barGrow {
  from {
    width: 0;
  }
}

.metrics-loading {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(15, 23, 42, 0.8);
  border-radius: 0.75rem;
  backdrop-filter: blur(2px);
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
</style>
