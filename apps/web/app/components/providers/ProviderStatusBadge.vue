<script setup lang="ts">
import Badge from '~/components/ui/Badge.vue'

interface Props {
  status: 'online' | 'offline' | 'idle' | 'error'
  showLabel?: boolean
  size?: 'sm' | 'md'
}

withDefaults(defineProps<Props>(), {
  showLabel: false,
  size: 'md'
})

const statusConfig: Record<string, { variant: 'success' | 'warning' | 'error' | 'neutral'; label: string; dotColor: string }> = {
  online: {
    variant: 'success',
    label: 'Online',
    dotColor: '#10b981'
  },
  offline: {
    variant: 'error',
    label: 'Offline',
    dotColor: '#ef4444'
  },
  idle: {
    variant: 'warning',
    label: 'Idle',
    dotColor: '#f59e0b'
  },
  error: {
    variant: 'error',
    label: 'Error',
    dotColor: '#ef4444'
  }
}
</script>

<template>
  <div class="flex items-center gap-2">
    <span
      :class="[
        'relative inline-flex rounded-full',
        size === 'sm' ? 'w-2 h-2' : 'w-2.5 h-2.5'
      ]"
    >
      <span
        class="absolute inline-flex h-full w-full rounded-full opacity-75 animate-ping"
        :style="`background-color: ${statusConfig[status]?.dotColor || '#94a3b8'}`"
        v-if="status === 'online'"
      />
      <span
        class="relative inline-flex rounded-full"
        :class="size === 'sm' ? 'w-2 h-2' : 'w-2.5 h-2.5'"
        :style="`background-color: ${statusConfig[status]?.dotColor || '#94a3b8'}`"
      />
    </span>

    <Badge
      v-if="showLabel"
      :variant="statusConfig[status]?.variant || 'neutral'"
    >
      {{ statusConfig[status]?.label || status }}
    </Badge>
  </div>
</template>
