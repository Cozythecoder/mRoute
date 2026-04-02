<template>
  <div class="inline-flex items-center gap-2">
    <!-- Status dot with glass container -->
    <span
      :class="[
        'relative inline-flex items-center justify-center',
        'backdrop-blur-sm',
        sizeClasses[size],
        container && containerClasses[container]
      ]"
    >
      <!-- Pulse animation ring -->
      <span
        v-if="pulse"
        :class="[
          'absolute inset-0 rounded-full opacity-60 animate-ping',
          'backdrop-blur-sm',
          pingColorClasses[status]
        ]"
      />
      <!-- Status dot -->
      <span
        :class="[
          'relative rounded-full',
          'shadow-lg',
          dotSizeClasses[size],
          dotColorClasses[status],
          glow && glowClasses[status]
        ]"
      />
    </span>

    <!-- Label -->
    <span
      v-if="label || statusLabel"
      :class="[
        'text-sm font-medium',
        labelColorClasses[status],
        labelClass
      ]"
    >
      {{ label || statusLabel }}
    </span>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'

interface Props {
  status: 'online' | 'offline' | 'idle' | 'active' | 'inactive' | 'pending' | 'success' | 'error' | 'warning'
  size?: 'sm' | 'md' | 'lg'
  pulse?: boolean
  glow?: boolean
  label?: string
  container?: 'circle' | 'square' | 'glass'
  labelClass?: string
}

const props = withDefaults(defineProps<Props>(), {
  size: 'md',
  pulse: false,
  glow: false,
  label: '',
  container: undefined,
  labelClass: '',
})

const statusLabel = computed(() => {
  const labels: Record<string, string> = {
    online: 'Online',
    offline: 'Offline',
    idle: 'Idle',
    active: 'Active',
    inactive: 'Inactive',
    pending: 'Pending',
    success: 'Success',
    error: 'Error',
    warning: 'Warning',
  }
  return labels[props.status]
})

const containerClasses = {
  circle: 'w-8 h-8 rounded-full bg-white/5 border border-white/10',
  square: 'w-8 h-8 rounded-lg bg-white/5 border border-white/10',
  glass: 'w-8 h-8 rounded-xl bg-surface-glass/70 backdrop-blur-md border border-white/10 shadow-glass',
}

const sizeClasses = {
  sm: 'h-5 w-5',
  md: 'h-6 w-6',
  lg: 'h-8 w-8',
}

const dotSizeClasses = {
  sm: 'h-2 w-2',
  md: 'h-2.5 w-2.5',
  lg: 'h-3 w-3',
}

const dotColorClasses = {
  online: 'bg-emerald-400',
  offline: 'bg-slate-400',
  idle: 'bg-amber-400',
  active: 'bg-cyan-400',
  inactive: 'bg-slate-400',
  pending: 'bg-blue-400',
  success: 'bg-emerald-400',
  error: 'bg-rose-400',
  warning: 'bg-amber-400',
}

const pingColorClasses = {
  online: 'bg-emerald-400/50',
  offline: 'bg-slate-400/30',
  idle: 'bg-amber-400/50',
  active: 'bg-cyan-400/50',
  inactive: 'bg-slate-400/30',
  pending: 'bg-blue-400/50',
  success: 'bg-emerald-400/50',
  error: 'bg-rose-400/50',
  warning: 'bg-amber-400/50',
}

const glowClasses = {
  online: 'shadow-[0_0_8px_rgba(52,211,153,0.8)]',
  offline: 'shadow-[0_0_8px_rgba(148,163,184,0.4)]',
  idle: 'shadow-[0_0_8px_rgba(251,191,36,0.8)]',
  active: 'shadow-[0_0_8px_rgba(34,211,238,0.8)]',
  inactive: 'shadow-[0_0_8px_rgba(148,163,184,0.4)]',
  pending: 'shadow-[0_0_8px_rgba(96,165,250,0.8)]',
  success: 'shadow-[0_0_8px_rgba(52,211,153,0.8)]',
  error: 'shadow-[0_0_8px_rgba(251,113,133,0.8)]',
  warning: 'shadow-[0_0_8px_rgba(251,191,36,0.8)]',
}

const labelColorClasses = {
  online: 'text-emerald-400',
  offline: 'text-slate-400',
  idle: 'text-amber-400',
  active: 'text-cyan-400',
  inactive: 'text-slate-400',
  pending: 'text-blue-400',
  success: 'text-emerald-400',
  error: 'text-rose-400',
  warning: 'text-amber-400',
}
</script>
