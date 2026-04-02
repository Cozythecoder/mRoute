<script setup lang="ts">
export type BadgeVariant =
  | 'cyan'
  | 'blue'
  | 'emerald'
  | 'amber'
  | 'red'
  | 'purple'
  | 'neutral'
  | 'primary'
  | 'secondary'
  | 'success'
  | 'warning'
  | 'error'
  | 'info'
  | 'danger'
  | 'accent'

interface Props {
  label?: string
  variant?: BadgeVariant
  size?: 'xs' | 'sm' | 'md' | 'lg'
  dot?: boolean
  removable?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  variant: 'cyan',
  size: 'md',
  dot: false,
  removable: false
})

const emit = defineEmits<{
  remove: []
}>()

const handleRemove = () => {
  emit('remove')
}

const variantStyles: Record<BadgeVariant, string> = {
  cyan: 'bg-cyan-500/10 text-cyan-400 border-cyan-500/20 shadow-[0_0_10px_rgba(6,182,212,0.1)]',
  blue: 'bg-blue-500/10 text-blue-400 border-blue-500/20 shadow-[0_0_10px_rgba(59,130,246,0.1)]',
  emerald: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20 shadow-[0_0_10px_rgba(52,211,153,0.1)]',
  amber: 'bg-amber-500/10 text-amber-400 border-amber-500/20 shadow-[0_0_10px_rgba(251,191,36,0.1)]',
  red: 'bg-red-500/10 text-red-400 border-red-500/20 shadow-[0_0_10px_rgba(248,113,113,0.1)]',
  purple: 'bg-purple-500/10 text-purple-400 border-purple-500/20 shadow-[0_0_10px_rgba(168,85,247,0.1)]',
  neutral: 'bg-white/5 text-slate-400 border-white/10',
  primary: 'bg-cyan-500/10 text-cyan-400 border-cyan-500/20 shadow-[0_0_10px_rgba(6,182,212,0.1)]',
  secondary: 'bg-purple-500/10 text-purple-400 border-purple-500/20 shadow-[0_0_10px_rgba(168,85,247,0.1)]',
  success: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20 shadow-[0_0_10px_rgba(52,211,153,0.1)]',
  warning: 'bg-amber-500/10 text-amber-400 border-amber-500/20 shadow-[0_0_10px_rgba(251,191,36,0.1)]',
  error: 'bg-red-500/10 text-red-400 border-red-500/20 shadow-[0_0_10px_rgba(248,113,113,0.1)]',
  info: 'bg-blue-500/10 text-blue-400 border-blue-500/20 shadow-[0_0_10px_rgba(59,130,246,0.1)]',
  danger: 'bg-red-500/10 text-red-400 border-red-500/20 shadow-[0_0_10px_rgba(248,113,113,0.1)]',
  accent: 'bg-cyan-500/10 text-cyan-400 border-cyan-500/20 shadow-[0_0_10px_rgba(6,182,212,0.1)]'
}

const dotColors: Record<BadgeVariant, string> = {
  cyan: 'bg-cyan-400 shadow-[0_0_6px_rgba(6,182,212,0.6)]',
  blue: 'bg-blue-400 shadow-[0_0_6px_rgba(59,130,246,0.6)]',
  emerald: 'bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.6)]',
  amber: 'bg-amber-400 shadow-[0_0_6px_rgba(251,191,36,0.6)]',
  red: 'bg-red-400 shadow-[0_0_6px_rgba(248,113,113,0.6)]',
  purple: 'bg-purple-400 shadow-[0_0_6px_rgba(168,85,247,0.6)]',
  neutral: 'bg-slate-400',
  primary: 'bg-cyan-400 shadow-[0_0_6px_rgba(6,182,212,0.6)]',
  secondary: 'bg-purple-400 shadow-[0_0_6px_rgba(168,85,247,0.6)]',
  success: 'bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.6)]',
  warning: 'bg-amber-400 shadow-[0_0_6px_rgba(251,191,36,0.6)]',
  error: 'bg-red-400 shadow-[0_0_6px_rgba(248,113,113,0.6)]',
  info: 'bg-blue-400 shadow-[0_0_6px_rgba(59,130,246,0.6)]',
  danger: 'bg-red-400 shadow-[0_0_6px_rgba(248,113,113,0.6)]',
  accent: 'bg-cyan-400 shadow-[0_0_6px_rgba(6,182,212,0.6)]'
}

const sizeStyles = {
  xs: 'text-[10px] px-1.5 py-0.5 gap-1',
  sm: 'text-xs px-2 py-0.5 gap-1',
  md: 'text-xs px-2.5 py-1 gap-1.5',
  lg: 'text-sm px-3 py-1.5 gap-2'
}

const dotSizes = {
  xs: 'h-1 w-1',
  sm: 'h-1 w-1',
  md: 'h-1.5 w-1.5',
  lg: 'h-2 w-2'
}
</script>

<template>
  <span
    :class="[
      'inline-flex items-center rounded-full border font-medium backdrop-blur-sm transition-all duration-200',
      variantStyles[variant],
      sizeStyles[size]
    ]"
  >
    <!-- Status dot -->
    <span
      v-if="dot"
      :class="[
        'rounded-full',
        dotColors[variant],
        dotSizes[size]
      ]"
    />

    <!-- Label / Content -->
    <slot>
      {{ label }}
    </slot>

    <!-- Remove button -->
    <button
      v-if="removable"
      type="button"
      :class="[
        'ml-0.5 -mr-0.5 rounded-full transition-all duration-150 flex items-center justify-center',
        'hover:bg-black/20 hover:scale-110',
        'active:scale-95',
        size === 'sm' && 'h-3.5 w-3.5',
        size === 'md' && 'h-4 w-4'
      ]"
      aria-label="Remove"
      @click="handleRemove"
    >
      <svg
        class="w-3 h-3"
        fill="none"
        stroke="currentColor"
        viewBox="0 0 24 24"
        stroke-width="2"
      >
        <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
      </svg>
    </button>
  </span>
</template>
