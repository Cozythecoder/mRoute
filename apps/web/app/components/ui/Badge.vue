<template>
  <span
    :class="[
      'inline-flex items-center',
      'px-2.5 py-0.5',
      'text-xs font-medium',
      'rounded-full',
      'backdrop-blur-sm',
      variantClasses[variant],
      sizeClasses[size],
      className
    ]"
  >
    <span
      v-if="showDot"
      :class="[
        'w-1.5 h-1.5 rounded-full mr-1.5',
        dotColorClasses[variant],
        pulse && 'animate-pulse'
      ]"
    />
    <UIcon
      v-if="icon"
      :name="icon"
      :class="['w-3.5 h-3.5 mr-1', iconColorClasses[variant]]"
    />
    <slot />
  </span>
</template>

<script setup lang="ts">
interface Props {
  variant?: 'success' | 'warning' | 'error' | 'info' | 'neutral' | 'primary' | 'accent'
  size?: 'sm' | 'md' | 'lg'
  showDot?: boolean
  pulse?: boolean
  icon?: string
  className?: string
}

withDefaults(defineProps<Props>(), {
  variant: 'neutral',
  size: 'md',
  showDot: false,
  pulse: false,
  icon: '',
  className: '',
})

const variantClasses = {
  success: 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 shadow-[0_0_8px_rgba(16,185,129,0.15)]',
  warning: 'bg-amber-500/15 text-amber-400 border border-amber-500/30 shadow-[0_0_8px_rgba(245,158,11,0.15)]',
  error: 'bg-rose-500/15 text-rose-400 border border-rose-500/30 shadow-[0_0_8px_rgba(244,63,94,0.15)]',
  info: 'bg-cyan-500/15 text-cyan-400 border border-cyan-500/30 shadow-[0_0_8px_rgba(6,182,212,0.15)]',
  primary: 'bg-cyan-500/15 text-cyan-400 border border-cyan-500/30 shadow-[0_0_8px_rgba(6,182,212,0.15)]',
  accent: 'bg-violet-500/15 text-violet-400 border border-violet-500/30 shadow-[0_0_8px_rgba(139,92,246,0.15)]',
  neutral: 'bg-white/5 text-slate-400 border border-white/10',
}

const dotColorClasses = {
  success: 'bg-emerald-400 shadow-[0_0_6px_rgba(16,185,129,0.6)]',
  warning: 'bg-amber-400 shadow-[0_0_6px_rgba(245,158,11,0.6)]',
  error: 'bg-rose-400 shadow-[0_0_6px_rgba(244,63,94,0.6)]',
  info: 'bg-cyan-400 shadow-[0_0_6px_rgba(6,182,212,0.6)]',
  primary: 'bg-cyan-400 shadow-[0_0_6px_rgba(6,182,212,0.6)]',
  accent: 'bg-violet-400 shadow-[0_0_6px_rgba(139,92,246,0.6)]',
  neutral: 'bg-slate-400',
}

const iconColorClasses = {
  success: 'text-emerald-400',
  warning: 'text-amber-400',
  error: 'text-rose-400',
  info: 'text-cyan-400',
  primary: 'text-cyan-400',
  accent: 'text-violet-400',
  neutral: 'text-slate-400',
}

const sizeClasses = {
  sm: 'text-[10px] px-2 py-0.5',
  md: 'text-xs px-2.5 py-0.5',
  lg: 'text-sm px-3 py-1',
}
</script>
