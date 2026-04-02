<script setup lang="ts">
import { computed } from 'vue'
import RekaBadge from '../reka/feedback/RekaBadge.vue'
import type { BadgeVariant } from '../reka/feedback/RekaBadge.vue'

export type AgentStatus = 'pending' | 'running' | 'paused' | 'completed' | 'failed' | 'killed'

interface Props {
  status: AgentStatus
  showLabel?: boolean
  showPulse?: boolean
  size?: 'sm' | 'md' | 'lg'
}

const props = withDefaults(defineProps<Props>(), {
  showLabel: true,
  showPulse: true,
  size: 'md'
})

const config = computed(() => {
  const configs: Record<AgentStatus, { variant: BadgeVariant; label: string; color: string; bg: string }> = {
    pending: {
      variant: 'warning',
      label: 'Pending',
      color: 'text-status-warning',
      bg: 'bg-status-warning'
    },
    running: {
      variant: 'success',
      label: 'Running',
      color: 'text-status-success',
      bg: 'bg-status-success'
    },
    paused: {
      variant: 'warning',
      label: 'Paused',
      color: 'text-status-warning',
      bg: 'bg-status-warning'
    },
    completed: {
      variant: 'primary',
      label: 'Completed',
      color: 'text-accent-primary',
      bg: 'bg-accent-primary'
    },
    failed: {
      variant: 'error',
      label: 'Failed',
      color: 'text-status-error',
      bg: 'bg-status-error'
    },
    killed: {
      variant: 'neutral',
      label: 'Killed',
      color: 'text-text-tertiary',
      bg: 'bg-text-tertiary'
    }
  }
  return configs[props.status]
})

const sizeClasses = computed(() => {
  const sizes = {
    sm: { dot: 'w-1.5 h-1.5', text: 'text-xs', gap: 'gap-1' },
    md: { dot: 'w-2 h-2', text: 'text-sm', gap: 'gap-1.5' },
    lg: { dot: 'w-2.5 h-2.5', text: 'text-base', gap: 'gap-2' }
  }
  return sizes[props.size]
})

const shouldPulse = computed(() => {
  return props.showPulse && props.status === 'running'
})
</script>

<template>
  <div class="inline-flex items-center" :class="sizeClasses.gap">
    <div
      class="rounded-full"
      :class="[
        sizeClasses.dot,
        config.bg,
        shouldPulse && 'animate-pulse',
        shouldPulse && 'shadow-[0_0_6px_rgba(16,185,129,0.5)]'
      ]"
    />
    <RekaBadge
      v-if="showLabel"
      :variant="config.variant"
      :class="[
        'font-medium border-0',
        config.color,
        'bg-opacity-10',
        sizeClasses.text,
        status === 'pending' && 'bg-status-warning/10',
        status === 'running' && 'bg-status-success/10',
        status === 'paused' && 'bg-status-warning/10',
        status === 'completed' && 'bg-accent-primary/10',
        status === 'failed' && 'bg-status-error/10',
        status === 'killed' && 'bg-surface-tertiary'
      ]"
    >
      {{ config.label }}
    </RekaBadge>
  </div>
</template>
