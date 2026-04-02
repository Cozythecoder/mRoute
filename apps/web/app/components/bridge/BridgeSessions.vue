<script setup lang="ts">
/**
 * BridgeSessions - List and manage bridge sessions using Reka UI
 */
import RekaCard from '@/components/reka/layout/RekaCard.vue'
import RekaBadge from '@/components/reka/feedback/RekaBadge.vue'
import RekaButton from '@/components/reka/RekaButton.vue'
import RekaDialog from '@/components/reka/overlay/RekaDialog.vue'

interface BridgeSession {
  id: string
  status: 'active' | 'completed' | 'failed' | 'interrupted'
  startTime: number
  endTime?: number
  activities: Array<{ type: string; summary: string }>
  currentActivity: { summary: string } | null
}

interface Props {
  sessions: BridgeSession[]
  loading?: boolean
}

const props = defineProps<Props>()

const emit = defineEmits<{
  (e: 'kill', sessionId: string, force: boolean): void
  (e: 'refresh'): void
}>()

const activeSessions = computed(() =>
  props.sessions.filter(s => s.status === 'active')
)

const completedSessions = computed(() =>
  props.sessions.filter(s => s.status !== 'active').slice(-5)
)

function formatDuration(startTime: number, endTime?: number): string {
  const end = endTime || Date.now()
  const duration = end - startTime
  const seconds = Math.floor(duration / 1000)
  const minutes = Math.floor(seconds / 60)
  const hours = Math.floor(minutes / 60)

  if (hours > 0) {
    return `${hours}h ${minutes % 60}m`
  } else if (minutes > 0) {
    return `${minutes}m ${seconds % 60}s`
  } else {
    return `${seconds}s`
  }
}

function getStatusVariant(status: BridgeSession['status']) {
  switch (status) {
    case 'active': return 'success' as const
    case 'completed': return 'info' as const
    case 'interrupted': return 'warning' as const
    case 'failed': return 'error' as const
    default: return 'neutral' as const
  }
}

function getStatusIcon(status: BridgeSession['status']) {
  switch (status) {
    case 'active': return 'i-lucide-bolt'
    case 'completed': return 'i-lucide-check'
    case 'interrupted': return 'i-lucide-alert-triangle'
    case 'failed': return 'i-lucide-x'
    default: return 'i-lucide-help-circle'
  }
}

const showKillDialog = ref(false)
const killSessionId = ref<string | null>(null)
const killForce = ref(false)

function confirmKill(sessionId: string) {
  killSessionId.value = sessionId
  killForce.value = false
  showKillDialog.value = true
}

function executeKill() {
  if (killSessionId.value) {
    emit('kill', killSessionId.value, killForce.value)
    showKillDialog.value = false
    killSessionId.value = null
  }
}
</script>

<template>
  <div class="space-y-4">
    <!-- Header -->
    <div class="flex items-center justify-between">
      <div class="flex items-center gap-2">
        <div class="i-lucide-users h-5 w-5 text-text-secondary" />
        <h3 class="text-sm font-semibold text-text-primary">Sessions</h3>
      </div>
      <RekaButton
        variant="ghost"
        size="sm"
        :loading="loading"
        @click="emit('refresh')"
      >
        <div class="i-lucide-refresh-cw h-4 w-4" />
      </RekaButton>
    </div>

    <!-- Active Sessions -->
    <div v-if="activeSessions.length > 0" class="space-y-2">
      <h4 class="text-xs font-medium text-text-tertiary uppercase tracking-wider">
        Active ({{ activeSessions.length }})
      </h4>
      <div class="space-y-2">
        <RekaCard
          v-for="session in activeSessions"
          :key="session.id"
          variant="outlined"
          padding="sm"
          class="border-l-4 border-l-status-success"
        >
          <div class="space-y-3">
            <div class="flex items-center justify-between">
              <div class="flex items-center gap-2">
                <div class="i-lucide-bolt h-4 w-4 text-status-success" />
                <code class="text-xs font-mono text-text-secondary">
                  {{ session.id.slice(0, 8) }}...
                </code>
                <RekaBadge variant="success" label="Active" size="sm" />
              </div>
              <span class="text-xs text-text-tertiary">
                {{ formatDuration(session.startTime) }}
              </span>
            </div>

            <!-- Current Activity -->
            <div v-if="session.currentActivity" class="text-sm">
              <span class="text-text-tertiary">Currently:</span>
              <span class="ml-1 font-medium text-text-primary">
                {{ session.currentActivity.summary }}
              </span>
            </div>

            <!-- Recent Activities -->
            <div v-if="session.activities.length > 0" class="text-xs space-y-1">
              <div
                v-for="(activity, idx) in session.activities.slice(-3)"
                :key="idx"
                class="flex items-center gap-2 text-text-tertiary"
              >
                <div :class="activity.type === 'tool_start' ? 'i-lucide-wrench' : 'i-lucide-message-square'" class="h-3 w-3" />
                <span class="truncate">{{ activity.summary }}</span>
              </div>
            </div>

            <!-- Kill Button -->
            <div class="pt-2">
              <RekaButton
                variant="danger"
                size="sm"
                @click="confirmKill(session.id)"
              >
                <div class="i-lucide-stop-circle h-4 w-4" />
                Stop Session
              </RekaButton>
            </div>
          </div>
        </RekaCard>
      </div>
    </div>

    <!-- Completed Sessions -->
    <div v-if="completedSessions.length > 0" class="space-y-2">
      <h4 class="text-xs font-medium text-text-tertiary uppercase tracking-wider">
        History ({{ completedSessions.length }})
      </h4>
      <div class="space-y-2">
        <RekaCard
          v-for="session in completedSessions"
          :key="session.id"
          variant="outlined"
          padding="sm"
          class="opacity-75"
          :class="`border-l-4 border-l-${getStatusVariant(session.status)}`"
        >
          <div class="flex items-center justify-between">
            <div class="flex items-center gap-2">
              <div :class="[getStatusIcon(session.status), {
                'text-status-success': session.status === 'completed',
                'text-status-error': session.status === 'failed',
                'text-status-warning': session.status === 'interrupted',
              }]" class="h-4 w-4" />
              <code class="text-xs font-mono text-text-secondary">
                {{ session.id.slice(0, 8) }}...
              </code>
              <RekaBadge
                :variant="getStatusVariant(session.status)"
                size="xs"
                :label="session.status"
              />
            </div>
            <span class="text-xs text-text-tertiary">
              {{ session.endTime ? formatDuration(session.startTime, session.endTime) : '?' }}
            </span>
          </div>
        </RekaCard>
      </div>
    </div>

    <!-- Empty State -->
    <div v-if="sessions.length === 0" class="text-center py-8">
      <div class="i-lucide-inbox h-12 w-12 mx-auto mb-3 text-text-tertiary" />
      <p class="text-text-secondary font-medium">No sessions yet</p>
      <p class="text-xs text-text-tertiary mt-1">
        Sessions will appear when you connect from claude.ai
      </p>
    </div>

    <!-- Kill Confirmation Dialog -->
    <RekaDialog
      v-model="showKillDialog"
      title="Stop Session"
      description="Are you sure you want to stop this session?"
      size="sm"
    >
      <template #trigger>
        <span />
      </template>
      <template #footer>
        <div class="flex items-center gap-4 mr-auto">
          <label class="flex items-center gap-2 text-sm text-text-secondary cursor-pointer">
            <input
              v-model="killForce"
              type="checkbox"
              class="rounded border-border bg-surface-secondary text-accent-primary focus:ring-accent-primary"
            />
            Force kill
          </label>
        </div>
        <RekaButton variant="ghost" @click="showKillDialog = false">
          Cancel
        </RekaButton>
        <RekaButton variant="danger" @click="executeKill">
          Stop Session
        </RekaButton>
      </template>
    </RekaDialog>
  </div>
</template>
