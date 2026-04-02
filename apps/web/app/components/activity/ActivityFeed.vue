<template>
  <div class="activity-feed">
    <div class="feed-header">
      <div class="feed-title">
        <slot name="title">
          <h3 class="title-text">{{ title }}</h3>
        </slot>
        <UBadge
          v-if="showLiveIndicator"
          color="success"
          variant="soft"
          size="xs"
          class="live-badge"
        >
          <span class="live-dot" />
          Live
        </UBadge>
      </div>

      <div v-if="showFilters" class="feed-filters">
        <USelect
          v-model="selectedFilter"
          :options="filterOptions"
          size="xs"
          class="filter-select"
        />
        <UButton
          v-if="showRefresh"
          size="xs"
          color="neutral"
          variant="ghost"
          icon="i-heroicons-arrow-path"
          :loading="loading"
          @click="refresh"
        />
      </div>
    </div>

    <div class="feed-content" :class="{ compact }">
      <div
        v-if="loading && activities.length === 0"
        class="loading-state"
        aria-live="polite"
        aria-busy="true"
      >
        <div
          v-for="i in 4"
          :key="i"
          class="loading-card"
        >
          <div class="loading-icon" />
          <div class="loading-copy">
            <div class="loading-line loading-line--short" />
            <div class="loading-line" />
            <div class="loading-line loading-line--medium" />
          </div>
        </div>
      </div>

      <AsyncState
        v-else-if="error"
        state="error"
        compact
        title="Couldn’t load activity"
        :description="error"
        action-label="Retry"
        @action="refresh"
      />

      <AsyncState
        v-else-if="filteredActivities.length === 0"
        state="empty"
        compact
        :title="emptyTitle"
        :description="emptyDescription"
        :action-label="selectedFilter === 'all' ? '' : 'Show all activity'"
        @action="emit('filterChange', 'all')"
      />

      <template v-else>
        <TransitionGroup name="feed-list" tag="div" class="feed-items">
          <ActivityItem
            v-for="activity in filteredActivities"
            :key="activity.id"
            :activity="activity"
            :compact="compact"
            @click="handleItemClick(activity)"
          />
        </TransitionGroup>

        <div v-if="hasMore && showLoadMore" class="load-more">
          <UButton
            size="sm"
            color="neutral"
            variant="ghost"
            :loading="loadingMore"
            @click="loadMore"
          >
            Load more
          </UButton>
        </div>
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import AsyncState from '~/components/ui/AsyncState.vue'
import type { SystemActivity, ActivityType } from '~/types/activity'

interface Props {
  title?: string
  activities: SystemActivity[]
  loading?: boolean
  error?: string | null
  loadingMore?: boolean
  hasMore?: boolean
  showFilters?: boolean
  showLiveIndicator?: boolean
  showRefresh?: boolean
  showLoadMore?: boolean
  compact?: boolean
  filter?: ActivityType | 'all'
}

const props = withDefaults(defineProps<Props>(), {
  title: 'Recent Activity',
  loading: false,
  error: null,
  loadingMore: false,
  hasMore: false,
  showFilters: true,
  showLiveIndicator: true,
  showRefresh: true,
  showLoadMore: false,
  compact: false,
  filter: 'all',
})

const emit = defineEmits<{
  refresh: []
  loadMore: []
  itemClick: [activity: SystemActivity]
  filterChange: [filter: ActivityType | 'all']
}>()

const selectedFilter = computed({
  get: () => props.filter,
  set: (value) => {
    emit('filterChange', value as ActivityType | 'all')
  },
})

const filterOptions = [
  { label: 'All Activity', value: 'all' },
  { label: 'Workflows', value: 'workflow_run' },
  { label: 'Agents', value: 'agent_spawn' },
  { label: 'Providers', value: 'provider_connect' },
  { label: 'Files', value: 'file_edit' },
  { label: 'Chat', value: 'chat_message' },
  { label: 'Tools', value: 'tool_call' },
]

const filteredActivities = computed(() => {
  if (selectedFilter.value === 'all') {
    return props.activities
  }

  if (selectedFilter.value === 'agent_spawn') {
    return props.activities.filter(activity => activity.type.startsWith('agent_'))
  }

  return props.activities.filter(activity => activity.type === selectedFilter.value)
})

const selectedFilterLabel = computed(() => {
  return filterOptions.find(option => option.value === selectedFilter.value)?.label || 'activity'
})

const emptyTitle = computed(() => {
  if (selectedFilter.value === 'all') return 'No activity yet'
  return `No ${selectedFilterLabel.value.toLowerCase()}`
})

const emptyDescription = computed(() => {
  if (selectedFilter.value === 'all') {
    return 'Recent routing, provider, and chat events will appear here once the system starts working.'
  }

  return 'Try another filter or switch back to all activity to review the full timeline.'
})

function refresh() {
  emit('refresh')
}

function loadMore() {
  emit('loadMore')
}

function handleItemClick(activity: SystemActivity) {
  emit('itemClick', activity)
}
</script>

<style scoped>
.activity-feed {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.feed-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  padding: 0 0.5rem;
}

.feed-title {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}

.title-text {
  margin: 0;
  font-size: 1rem;
  font-weight: 600;
  color: white;
}

.live-badge {
  display: flex;
  align-items: center;
  gap: 0.375rem;
}

.live-dot {
  width: 6px;
  height: 6px;
  border-radius: 999px;
  background: #10b981;
  animation: pulse 2s ease-in-out infinite;
}

@keyframes pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.5; }
}

.feed-filters {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.filter-select {
  width: 150px;
}

.feed-content {
  display: flex;
  min-height: 14rem;
  flex-direction: column;
  gap: 0.5rem;
}

.feed-content.compact {
  gap: 0.25rem;
}

.loading-state {
  display: grid;
  gap: 0.75rem;
}

.loading-card {
  display: flex;
  align-items: flex-start;
  gap: 0.875rem;
  overflow: hidden;
  border-radius: 0.75rem;
  border: 1px solid rgba(255, 255, 255, 0.06);
  background: rgba(15, 23, 42, 0.72);
  padding: 1rem;
}

.loading-icon,
.loading-line {
  position: relative;
  overflow: hidden;
  background: rgba(51, 65, 85, 0.82);
}

.loading-icon::after,
.loading-line::after {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(90deg, transparent, rgba(148, 163, 184, 0.18), transparent);
  transform: translateX(-100%);
  animation: shimmer 1.6s ease-in-out infinite;
}

@keyframes shimmer {
  100% {
    transform: translateX(100%);
  }
}

.loading-icon {
  width: 2.5rem;
  height: 2.5rem;
  flex-shrink: 0;
  border-radius: 0.75rem;
}

.loading-copy {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 0.625rem;
}

.loading-line {
  height: 0.75rem;
  border-radius: 999px;
}

.loading-line--short {
  width: 35%;
}

.loading-line--medium {
  width: 72%;
}

.feed-items {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.feed-list-enter-active,
.feed-list-leave-active {
  transition: opacity 300ms ease, transform 300ms ease;
}

.feed-list-enter-from,
.feed-list-leave-to {
  opacity: 0;
  transform: translateY(10px);
}

.feed-list-move {
  transition: transform 300ms ease;
}

@media (max-width: 640px) {
  .feed-header {
    flex-direction: column;
    align-items: stretch;
  }

  .feed-filters {
    justify-content: space-between;
  }

  .filter-select {
    width: auto;
    flex: 1;
  }
}
</style>
