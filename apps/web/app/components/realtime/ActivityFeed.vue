<template>
  <div class="activity-feed">
    <div class="feed-header">
      <div class="feed-title">
        <UIcon name="i-heroicons-bolt" class="h-5 w-5 text-cyan-400" />
        <h3 class="text-sm font-semibold text-white sm:text-base">Real-time Activity</h3>
        <UBadge
          :color="connectionStatusColor"
          :variant="isConnected ? 'solid' : 'subtle'"
          size="xs"
        >
          {{ connectionStatusText }}
        </UBadge>
      </div>

      <div class="feed-actions">
        <UTooltip text="Clear feed">
          <UButton
            icon="i-heroicons-trash"
            color="neutral"
            variant="ghost"
            size="xs"
            :disabled="activities.length === 0"
            @click="clearActivities"
          />
        </UTooltip>
        <UButton
          :icon="isConnected ? 'i-heroicons-signal' : 'i-heroicons-signal-slash'"
          :color="isConnected ? 'success' : 'error'"
          variant="ghost"
          size="xs"
          @click="toggleConnection"
        >
          {{ isConnected ? 'Connected' : 'Reconnect' }}
        </UButton>
      </div>
    </div>

    <div class="activity-list">
      <div
        v-if="showConnectionLoading"
        class="loading-state"
        aria-live="polite"
        aria-busy="true"
      >
        <div v-for="i in 3" :key="i" class="loading-card">
          <div class="loading-icon" />
          <div class="loading-copy">
            <div class="loading-line loading-line--short" />
            <div class="loading-line" />
          </div>
        </div>
      </div>

      <AsyncState
        v-else-if="showConnectionError"
        state="error"
        compact
        title="Realtime feed is offline"
        :description="connectionDescription"
        action-label="Reconnect"
        @action="realtime.connect"
      />

      <AsyncState
        v-else-if="activities.length === 0"
        state="empty"
        compact
        title="Waiting for live events"
        description="Provider, workflow, and agent updates will stream into this panel as soon as the gateway starts emitting activity."
      />

      <TransitionGroup v-else name="activity" tag="div" class="activity-items">
        <article
          v-for="activity in sortedActivities"
          :key="activity.id"
          class="activity-item"
        >
          <div class="activity-item__icon">
            <UIcon
              :name="getActivityIcon(activity)"
              class="h-5 w-5"
              :class="getActivityIconClass(activity)"
            />
          </div>

          <div class="activity-item__content">
            <div class="activity-item__header">
              <span class="activity-item__title">{{ activity.title }}</span>
              <span class="activity-item__time">{{ formatTime(activity.timestamp) }}</span>
            </div>

            <p class="activity-item__description">{{ activity.description }}</p>

            <div v-if="activity.progress" class="activity-item__progress">
              <UProgress
                :value="activity.progress.current"
                :max="activity.progress.total"
                size="xs"
                color="primary"
              />
              <span class="activity-item__meta">
                {{ activity.progress.current }} / {{ activity.progress.total }}
              </span>
            </div>

            <div v-if="activity.tokens" class="activity-item__tokens">
              <UIcon name="i-heroicons-bolt" class="h-3 w-3" />
              <span>{{ activity.tokens.total.toLocaleString() }} tokens</span>
            </div>
          </div>

          <div v-if="activity.agentId" class="activity-item__action">
            <UButton
              icon="i-heroicons-eye"
              color="neutral"
              variant="ghost"
              size="xs"
              @click="viewAgent(activity.agentId)"
            />
          </div>
        </article>
      </TransitionGroup>
    </div>

    <div class="feed-footer">
      <span>{{ activities.length }} activities</span>
      <span v-if="currentTransport">via {{ currentTransport }}</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import AsyncState from '~/components/ui/AsyncState.vue'
import { getUserFriendlyError, formatRelativeTime } from '../../utils/helpers'
import { useRealtimeAgents } from '../../composables/useRealtimeAgents'

interface Activity {
  id: string
  type: string
  title: string
  description: string
  timestamp: number
  agentId?: string
  progress?: { current: number; total: number }
  tokens?: { total: number }
}

const props = defineProps<{
  maxActivities?: number
}>()

const router = useRouter()
const activities = ref<Activity[]>([])
const maxActivities = computed(() => props.maxActivities ?? 50)

const realtime = useRealtimeAgents({ autoConnect: true })
const { isConnected, isReconnecting, currentTransport, connectionState } = realtime

const connectionStatusColor = computed(() => {
  if (isConnected.value) return 'success'
  if (isReconnecting.value) return 'warning'
  return 'error'
})

const connectionStatusText = computed(() => {
  if (isConnected.value) return 'Live'
  if (isReconnecting.value) return 'Reconnecting...'
  return 'Offline'
})

const sortedActivities = computed(() => {
  return [...activities.value].sort((a, b) => b.timestamp - a.timestamp)
})

const showConnectionLoading = computed(() => {
  return activities.value.length === 0 && (connectionState.value.status === 'connecting' || isReconnecting.value)
})

const showConnectionError = computed(() => {
  return activities.value.length === 0 && !showConnectionLoading.value && !isConnected.value
})

const connectionDescription = computed(() => {
  return getUserFriendlyError(
    connectionState.value.lastError,
    'The live event stream is unavailable right now. You can still retry without leaving the page.'
  )
})

realtime.onAgentStatus((event) => {
  addActivity({
    id: `status-${event.agentId}-${Date.now()}`,
    type: 'agent:status',
    title: `Agent ${event.status}`,
    description: `Agent ${event.agentId.slice(0, 8)} changed status to ${event.status}`,
    timestamp: Date.now(),
    agentId: event.agentId,
  })
})

realtime.onAgentOutput((event) => {
  if (event.output.type === 'system' || event.output.type === 'error') {
    addActivity({
      id: `output-${event.agentId}-${event.output.sequence}`,
      type: 'agent:output',
      title: event.output.type === 'error' ? 'Agent error' : 'Agent update',
      description: event.output.content.slice(0, 100),
      timestamp: event.output.timestamp,
      agentId: event.agentId,
    })
  }
})

realtime.onWorkflowStatus((event) => {
  addActivity({
    id: `workflow-${event.agentId || event.workflowId}-${Date.now()}`,
    type: 'workflow:status',
    title: `Workflow ${event.status}`,
    description: `Workflow ${event.status}`,
    timestamp: Date.now(),
    agentId: event.agentId,
    progress: event.progress,
  })
})

realtime.onJobProgress((event) => {
  addActivity({
    id: `progress-${event.agentId}-${Date.now()}`,
    type: 'job:progress',
    title: 'Job progress',
    description: `Job update: ${event.type}`,
    timestamp: Date.now(),
    agentId: event.agentId,
    tokens: event.usage ? { total: event.usage.totalTokens } : undefined,
  })
})

realtime.onActivity((event) => {
  addActivity({
    id: `activity-${event.agentId || Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    type: event.type,
    title: event.name || 'New activity',
    description: event.message || `Activity: ${event.type}`,
    timestamp: Date.now(),
    agentId: event.agentId,
  })
})

function addActivity(activity: Activity) {
  activities.value.unshift(activity)

  if (activities.value.length > maxActivities.value) {
    activities.value = activities.value.slice(0, maxActivities.value)
  }
}

function clearActivities() {
  activities.value = []
}

function toggleConnection() {
  if (isConnected.value) {
    realtime.disconnect()
  } else {
    realtime.connect()
  }
}

function viewAgent(agentId: string) {
  router.push(`/agents/${agentId}`)
}

function getActivityIcon(activity: Activity): string {
  const icons: Record<string, string> = {
    'agent:status': 'i-heroicons-user-circle',
    'agent:output': 'i-heroicons-terminal',
    'workflow:status': 'i-heroicons-arrow-path',
    'job:progress': 'i-heroicons-chart-bar',
    'agent:spawned': 'i-heroicons-plus-circle',
    'agent:completed': 'i-heroicons-check-circle',
    'agent:failed': 'i-heroicons-x-circle',
  }
  return icons[activity.type] || 'i-heroicons-information-circle'
}

function getActivityIconClass(activity: Activity): string {
  const classes: Record<string, string> = {
    'agent:status': 'text-cyan-400',
    'agent:output': 'text-slate-400',
    'workflow:status': 'text-violet-400',
    'job:progress': 'text-emerald-400',
    'agent:spawned': 'text-emerald-400',
    'agent:completed': 'text-emerald-300',
    'agent:failed': 'text-rose-400',
  }
  return classes[activity.type] || 'text-slate-400'
}

function formatTime(timestamp: number): string {
  return formatRelativeTime(timestamp)
}
</script>

<style scoped>
@reference "tailwindcss";

.activity-feed {
  @apply overflow-hidden rounded-lg border border-white/10 bg-slate-950/70 backdrop-blur-xl;
}

.feed-header {
  @apply flex flex-col gap-3 border-b border-white/10 p-4 sm:flex-row sm:items-center sm:justify-between;
}

.feed-title {
  @apply flex items-center gap-2;
}

.feed-actions {
  @apply flex items-center gap-2 self-end sm:self-auto;
}

.activity-list {
  @apply max-h-96 overflow-y-auto p-3;
}

.loading-state {
  @apply grid gap-3;
}

.loading-card {
  @apply flex items-start gap-3 rounded-lg border border-white/8 bg-white/4 p-4;
}

.loading-icon,
.loading-line {
  @apply relative overflow-hidden bg-slate-800/90;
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

.loading-icon {
  @apply h-9 w-9 flex-shrink-0 rounded-lg;
}

.loading-copy {
  @apply flex-1 space-y-2;
}

.loading-line {
  @apply h-3 rounded-full;
}

.loading-line--short {
  @apply w-1/3;
}

.activity-items {
  @apply flex flex-col gap-2;
}

.activity-item {
  @apply flex items-start gap-3 rounded-lg border border-white/6 bg-slate-900/60 p-3 transition-all duration-300 hover:border-cyan-500/20 hover:bg-slate-900/80;
}

.activity-item__icon {
  @apply flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-lg border border-white/8 bg-white/5;
}

.activity-item__content {
  @apply min-w-0 flex-1;
}

.activity-item__header {
  @apply flex flex-wrap items-center gap-2;
}

.activity-item__title {
  @apply text-sm font-medium text-white;
}

.activity-item__time,
.activity-item__meta {
  @apply text-xs text-slate-400;
}

.activity-item__description {
  @apply mt-1 text-sm text-slate-300;
}

.activity-item__progress {
  @apply mt-3 space-y-1;
}

.activity-item__tokens {
  @apply mt-3 flex items-center gap-2 text-xs text-slate-400;
}

.activity-item__action {
  @apply flex-shrink-0;
}

.feed-footer {
  @apply flex items-center justify-between border-t border-white/10 px-4 py-3 text-xs text-slate-400;
}

.activity-enter-active,
.activity-leave-active {
  @apply transition-all duration-300;
}

.activity-enter-from,
.activity-leave-to {
  @apply translate-y-2 opacity-0;
}

.activity-move {
  @apply transition-transform duration-300;
}

@keyframes shimmer {
  100% {
    transform: translateX(100%);
  }
}
</style>
