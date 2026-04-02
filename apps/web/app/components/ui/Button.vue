<template>
  <button
    :class="[
      'inline-flex items-center justify-center gap-2',
      'font-medium',
      'rounded-md',
      'min-h-10',
      'transition-all duration-300 ease-out',
      'active:scale-[0.98]',
      'focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950',
      sizeClasses[size],
      variantClasses[variant],
      disabled && 'opacity-50 cursor-not-allowed pointer-events-none',
      loading && 'relative text-transparent',
      className
    ]"
    :disabled="disabled || loading"
    :type="type"
    :aria-busy="loading"
    @click="$emit('click')"
  >
    <!-- Loading spinner -->
    <span
      v-if="loading"
      class="absolute inset-0 flex items-center justify-center"
    >
      <UIcon name="i-heroicons-arrow-path" class="w-5 h-5 animate-spin" :class="loadingIconClasses[variant]" />
    </span>

    <UIcon
      v-if="iconLeft && !loading"
      :name="iconLeft"
      :class="['w-5 h-5', iconClasses[variant]]"
    />
    <slot />
    <UIcon
      v-if="iconRight && !loading"
      :name="iconRight"
      :class="['w-5 h-5', iconClasses[variant]]"
    />
  </button>
</template>

<script setup lang="ts">
interface Props {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'glass' | 'glow'
  size?: 'sm' | 'md' | 'lg' | 'icon'
  disabled?: boolean
  loading?: boolean
  type?: 'button' | 'submit' | 'reset'
  className?: string
  iconLeft?: string
  iconRight?: string
}

withDefaults(defineProps<Props>(), {
  variant: 'primary',
  size: 'md',
  disabled: false,
  loading: false,
  type: 'button',
  className: '',
  iconLeft: '',
  iconRight: '',
})

defineEmits<{
  click: []
}>()

const sizeClasses = {
  sm: 'px-3 py-1.5 text-sm',
  md: 'px-4 py-2.5 text-sm',
  lg: 'px-6 py-3 text-base',
  icon: 'p-2.5',
}

const variantClasses = {
  primary: 'bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white border border-cyan-500/30 shadow-cyan hover:shadow-glow focus:ring-cyan-500',
  secondary: 'bg-surface-secondary/80 backdrop-blur-sm hover:bg-surface/90 text-text-primary border border-white/10 hover:border-white/20 focus:ring-slate-500',
  ghost: 'bg-transparent hover:bg-white/5 text-text-secondary hover:text-text-primary border border-transparent focus:ring-slate-500',
  danger: 'bg-gradient-to-r from-rose-600 to-red-600 hover:from-rose-500 hover:to-red-500 text-white border border-rose-500/30 shadow-rose hover:shadow-glow-red focus:ring-rose-500',
  glass: 'bg-white/5 backdrop-blur-md hover:bg-white/10 text-text-primary border border-white/10 hover:border-white/20 hover:shadow-glass focus:ring-cyan-500',
  glow: 'bg-cyan-500/20 backdrop-blur-md hover:bg-cyan-500/30 text-cyan-400 border border-cyan-500/40 hover:shadow-glow focus:ring-cyan-500',
}

const iconClasses = {
  primary: 'text-white/90',
  secondary: 'text-text-secondary group-hover:text-text-primary',
  ghost: 'text-text-tertiary group-hover:text-text-secondary',
  danger: 'text-white/90',
  glass: 'text-text-secondary',
  glow: 'text-cyan-400',
}

const loadingIconClasses = {
  primary: 'text-white',
  secondary: 'text-text-primary',
  ghost: 'text-text-secondary',
  danger: 'text-white',
  glass: 'text-text-primary',
  glow: 'text-cyan-400',
}
</script>
