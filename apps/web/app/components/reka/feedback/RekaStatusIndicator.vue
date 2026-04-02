<script setup lang="ts">
interface Props {
  status: 'online' | 'offline' | 'away' | 'busy' | 'unknown'
  size?: 'sm' | 'md' | 'lg'
  pulse?: boolean
  label?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  size: 'md',
  pulse: true,
  label: false,
})

const statusConfig = {
  online: { color: '#10b981', label: 'Online' },
  offline: { color: '#6b7280', label: 'Offline' },
  away: { color: '#f59e0b', label: 'Away' },
  busy: { color: '#ef4444', label: 'Busy' },
  unknown: { color: '#9ca3af', label: 'Unknown' },
}

const sizeStyles = {
  sm: 'h-2 w-2',
  md: 'h-2.5 w-2.5',
  lg: 'h-3 w-3',
}

const currentStatus = computed(() => statusConfig[props.status])
</script>

<template>
  <span class="inline-flex items-center gap-2">
    <span class="relative flex">
      <span
        :class="[
          'rounded-full',
          sizeStyles[size],
        ]"
        :style="{ backgroundColor: currentStatus.color }"
      />
      <span
        v-if="pulse && status === 'online'"
        :class="[
          'absolute inline-flex h-full w-full rounded-full opacity-75 motion-safe:animate-ping',
          sizeStyles[size],
        ]"
        :style="{ backgroundColor: currentStatus.color }"
      />
    </span>
    <span
      v-if="label"
      class="text-sm text-gray-600 dark:text-gray-400"
    >
      {{ currentStatus.label }}
    </span>
  </span>
</template>
