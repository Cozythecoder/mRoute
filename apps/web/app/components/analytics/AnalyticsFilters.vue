<script setup lang="ts">
import { computed } from 'vue'
import {
  SelectRoot,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SelectPortal,
} from 'reka-ui'

interface Props {
  timeRange: string
  loading?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  loading: false,
})

const emit = defineEmits<{
  'update:timeRange': [value: string]
  refresh: []
}>()

// Time range options
const timeRangeOptions = [
  { value: '24h', label: 'Last 24 Hours' },
  { value: '7d', label: 'Last 7 Days' },
  { value: '30d', label: 'Last 30 Days' },
  { value: '90d', label: 'Last 90 Days' },
]

// Provider filter options
const providerOptions = [
  { value: 'all', label: 'All Providers' },
  { value: 'anthropic', label: 'Anthropic' },
  { value: 'openai', label: 'OpenAI' },
  { value: 'ollama', label: 'Ollama' },
]

// Model filter options
const modelOptions = [
  { value: 'all', label: 'All Models' },
  { value: 'claude', label: 'Claude Models' },
  { value: 'gpt', label: 'GPT Models' },
  { value: 'local', label: 'Local Models' },
]

const selectedProvider = ref('all')
const selectedModel = ref('all')

const handleTimeRangeChange = (value: string) => {
  emit('update:timeRange', value)
}

const handleRefresh = () => {
  emit('refresh')
}

const openTimeRange = ref(false)
const openProvider = ref(false)
const openModel = ref(false)
</script>

<script lang="ts">
import { ref } from 'vue'
</script>

<template>
  <div class="analytics-filters">
    <div class="filters-row">
      <!-- Time Range Select -->
      <div class="filter-group">
        <label class="filter-label">Time Range</label>
        <SelectRoot
          :model-value="timeRange"
          @update:model-value="handleTimeRangeChange"
        >
          <SelectTrigger
            class="filter-select"
            :class="{ 'filter-select--open': openTimeRange }"
          >
            <SelectValue class="select-value">
              {{ timeRangeOptions.find(o => o.value === timeRange)?.label }}
            </SelectValue>
            <svg
              class="select-chevron"
              :class="{ 'select-chevron--open': openTimeRange }"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7" />
            </svg>
          </SelectTrigger>
          <SelectPortal>
            <SelectContent class="filter-select-content" position="popper" :side-offset="4">
              <div class="select-items">
                <SelectItem
                  v-for="option in timeRangeOptions"
                  :key="option.value"
                  :value="option.value"
                  class="select-item"
                >
                  <span class="item-label">{{ option.label }}</span>
                  <span v-if="timeRange === option.value" class="item-check">
                    <svg class="check-icon" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
                    </svg>
                  </span>
                </SelectItem>
              </div>
            </SelectContent>
          </SelectPortal>
        </SelectRoot>
      </div>

      <!-- Provider Select -->
      <div class="filter-group">
        <label class="filter-label">Provider</label>
        <SelectRoot v-model="selectedProvider">
          <SelectTrigger class="filter-select">
            <SelectValue class="select-value">
              {{ providerOptions.find(o => o.value === selectedProvider)?.label }}
            </SelectValue>
            <svg class="select-chevron" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7" />
            </svg>
          </SelectTrigger>
          <SelectPortal>
            <SelectContent class="filter-select-content" position="popper" :side-offset="4">
              <div class="select-items">
                <SelectItem
                  v-for="option in providerOptions"
                  :key="option.value"
                  :value="option.value"
                  class="select-item"
                >
                  <span class="item-label">{{ option.label }}</span>
                  <span v-if="selectedProvider === option.value" class="item-check">
                    <svg class="check-icon" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
                    </svg>
                  </span>
                </SelectItem>
              </div>
            </SelectContent>
          </SelectPortal>
        </SelectRoot>
      </div>

      <!-- Model Select -->
      <div class="filter-group">
        <label class="filter-label">Model</label>
        <SelectRoot v-model="selectedModel">
          <SelectTrigger class="filter-select">
            <SelectValue class="select-value">
              {{ modelOptions.find(o => o.value === selectedModel)?.label }}
            </SelectValue>
            <svg class="select-chevron" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7" />
            </svg>
          </SelectTrigger>
          <SelectPortal>
            <SelectContent class="filter-select-content" position="popper" :side-offset="4">
              <div class="select-items">
                <SelectItem
                  v-for="option in modelOptions"
                  :key="option.value"
                  :value="option.value"
                  class="select-item"
                >
                  <span class="item-label">{{ option.label }}</span>
                  <span v-if="selectedModel === option.value" class="item-check">
                    <svg class="check-icon" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
                    </svg>
                  </span>
                </SelectItem>
              </div>
            </SelectContent>
          </SelectPortal>
        </SelectRoot>
      </div>

      <!-- Refresh Button -->
      <button
        class="refresh-btn"
        :disabled="loading"
        @click="handleRefresh"
      >
        <svg
          class="refresh-icon"
          :class="{ 'refresh-icon--spinning': loading }"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
        </svg>
        <span class="refresh-text">Refresh</span>
      </button>
    </div>
  </div>
</template>

<style scoped>
.analytics-filters {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.filters-row {
  display: flex;
  flex-wrap: wrap;
  gap: 1rem;
  align-items: flex-end;
}

.filter-group {
  display: flex;
  flex-direction: column;
  gap: 0.375rem;
  min-width: 140px;
}

.filter-label {
  font-size: 0.75rem;
  font-weight: 500;
  color: var(--text-tertiary);
  text-transform: uppercase;
  letter-spacing: 0.05em;
}

.filter-select {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  width: 160px;
  padding: 0.5rem 0.75rem;
  background: var(--surface-secondary);
  border: 1px solid var(--border);
  border-radius: 0.5rem;
  font-size: 0.875rem;
  color: var(--text-primary);
  cursor: pointer;
  transition: all 0.2s ease;
}

.filter-select:hover {
  border-color: var(--text-tertiary);
}

.filter-select:focus {
  outline: none;
  border-color: var(--accent-primary);
  box-shadow: 0 0 0 2px rgba(6, 182, 212, 0.2);
}

.filter-select--open {
  border-color: var(--accent-primary);
}

.select-value {
  flex: 1;
  text-align: left;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.select-chevron {
  width: 16px;
  height: 16px;
  color: var(--text-tertiary);
  transition: transform 0.2s ease;
  flex-shrink: 0;
}

.select-chevron--open {
  transform: rotate(180deg);
}

.filter-select-content {
  z-index: 50;
  min-width: 160px;
  max-height: 300px;
  overflow: auto;
  border-radius: 0.5rem;
  border: 1px solid var(--border);
  background: var(--surface-primary);
  box-shadow: 0 10px 15px -3px rgba(0, 0, 0, 0.3);
  animation: scaleIn 0.15s ease;
}

.select-items {
  padding: 0.5rem;
}

.select-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  padding: 0.5rem 0.75rem;
  border-radius: 0.375rem;
  font-size: 0.875rem;
  color: var(--text-primary);
  cursor: pointer;
  transition: all 0.15s ease;
}

.select-item:hover {
  background: var(--surface-secondary);
}

.select-item[data-highlighted] {
  background: var(--surface-secondary);
  outline: none;
}

.select-item[data-state="checked"] {
  color: var(--accent-primary);
  background: rgba(6, 182, 212, 0.1);
}

.item-label {
  flex: 1;
}

.item-check {
  display: flex;
  align-items: center;
  color: var(--accent-primary);
}

.check-icon {
  width: 16px;
  height: 16px;
}

.refresh-btn {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.5rem 1rem;
  background: var(--accent-primary);
  color: var(--background);
  border: none;
  border-radius: 0.5rem;
  font-size: 0.875rem;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.2s ease;
  height: fit-content;
}

.refresh-btn:hover:not(:disabled) {
  background: rgba(6, 182, 212, 0.9);
  transform: translateY(-1px);
}

.refresh-btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.refresh-icon {
  width: 16px;
  height: 16px;
}

.refresh-icon--spinning {
  animation: spin 1s linear infinite;
}

.refresh-text {
  font-weight: 500;
}

@keyframes spin {
  from {
    transform: rotate(0deg);
  }
  to {
    transform: rotate(360deg);
  }
}

@keyframes scaleIn {
  from {
    opacity: 0;
    transform: scale(0.95);
  }
  to {
    opacity: 1;
    transform: scale(1);
  }
}

@media (max-width: 640px) {
  .filters-row {
    flex-direction: column;
    align-items: stretch;
  }

  .filter-group {
    width: 100%;
  }

  .filter-select {
    width: 100%;
  }

  .refresh-btn {
    width: 100%;
    justify-content: center;
  }
}
</style>
