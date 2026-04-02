<script setup lang="ts">
/**
 * BridgeStatus - Display bridge connection status using Reka UI
 */
import RekaCard from '@/components/reka/layout/RekaCard.vue'
import RekaBadge from '@/components/reka/feedback/RekaBadge.vue'
import RekaAlert from '@/components/reka/feedback/RekaAlert.vue'

type BridgeState = 'idle' | 'connecting' | 'connected' | 'reconnecting' | 'failed' | 'stopped'

interface Props {
  state: BridgeState
  bridgeId?: string
  environmentId?: string
  activeSessions: number
  maxSessions: number
  error?: string
  lastActivity?: number
}

const props = defineProps<Props>()

const stateConfig = {
  idle: { variant: 'neutral' as const, icon: 'i-lucide-pause-circle', label: 'Idle' },
  connecting: { variant: 'warning' as const, icon: 'i-lucide-loader-2', label: 'Connecting...' },
  connected: { variant: 'success' as const, icon: 'i-lucide-check-circle', label: 'Connected' },
  reconnecting: { variant: 'warning' as const, icon: 'i-lucide-refresh-cw', label: 'Reconnecting...' },
  failed: { variant: 'error' as const, icon: 'i-lucide-x-circle', label: 'Failed' },
  stopped: { variant: 'neutral' as const, icon: 'i-lucide-stop-circle', label: 'Stopped' },
} as const

const currentState = computed(() => stateConfig[props.state])

const formattedLastActivity = computed(() => {
  if (!props.lastActivity) return null
  return new Date(props.lastActivity).toLocaleTimeString()
})

const sessionPercentage = computed(() =>
  Math.round((props.activeSessions / props.maxSessions) * 100)
)

const capacityColor = computed(() => {
  if (props.activeSessions >= props.maxSessions) return 'bg-status-error'
  if (sessionPercentage.value >= 75) return 'bg-status-warning'
  return 'bg-accent-primary'
})
</script>

<template>
  <div class="space-y-5">
    <!-- Status Badge -->
    <div class="flex items-center gap-3">
      <div :class="[
        currentState.icon,
        'h-6 w-6',
        {
          'text-text-tertiary': currentState.variant === 'neutral',
          'text-status-warning': currentState.variant === 'warning',
          'text-status-success': currentState.variant === 'success',
          'text-status-error': currentState.variant === 'error',
        }
      ]" />
      <RekaBadge
        :variant="currentState.variant"
        :label="currentState.label"
        size="lg"
      />
    </div>

    <!-- Error Message -->
    <RekaAlert
      v-if="error"
      variant="error"
      :title="error"
    />

    <!-- Bridge Info Grid -->
    <div class="grid grid-cols-2 gap-4">
      <RekaCard variant="outlined" padding="sm">
        <div class="space-y-1">
          <span class="text-xs text-text-tertiary uppercase tracking-wider">Bridge ID</span>
          <code class="block font-mono text-xs text-text-secondary truncate">
            {{ bridgeId || 'N/A' }}
          </code>
        </div>
      </RekaCard>

      <RekaCard variant="outlined" padding="sm">
        <div class="space-y-1">
          <span class="text-xs text-text-tertiary uppercase tracking-wider">Environment</span>
          <code class="block font-mono text-xs text-text-secondary truncate">
            {{ environmentId || 'N/A' }}
          </code>
        </div>
      </RekaCard>

      <RekaCard variant="outlined" padding="sm">
        <div class="space-y-1">
          <span class="text-xs text-text-tertiary uppercase tracking-wider">Active Sessions</span>
          <span class="block font-medium text-text-primary">
            {{ activeSessions }} / {{ maxSessions }}
          </span>
        </div>
      </RekaCard>

      <RekaCard variant="outlined" padding="sm">
        <div class="space-y-1">
          <span class="text-xs text-text-tertiary uppercase tracking-wider">Last Activity</span>
          <span class="block text-text-secondary">
            {{ formattedLastActivity || 'Never' }}
          </span>
        </div>
      </RekaCard>
    </div>

    <!-- Session Capacity -->
    <div class="space-y-2">
      <div class="flex justify-between text-sm">
        <span class="text-text-tertiary">Session Capacity</span>
        <span class="font-medium" :class="{
          'text-status-error': activeSessions >= maxSessions,
          'text-status-warning': sessionPercentage >= 75 && activeSessions < maxSessions,
          'text-text-primary': sessionPercentage < 75,
        }">{{ sessionPercentage }}%</span>
      </div>
      <div class="h-2 bg-surface-tertiary rounded-full overflow-hidden">
        <div
          class="h-full transition-all duration-500 rounded-full"
          :class="capacityColor"
          :style="{ width: `${Math.min(sessionPercentage, 100)}%` }"
        />
      </div>
    </div>
  </div>
</template>
