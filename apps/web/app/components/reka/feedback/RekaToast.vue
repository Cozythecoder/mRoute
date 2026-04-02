<script setup lang="ts">
import {
  ToastAction,
  ToastClose,
  ToastDescription,
  ToastProvider,
  ToastRoot,
  ToastTitle,
  ToastViewport,
} from 'reka-ui'

export type ToastVariant = 'info' | 'success' | 'warning' | 'error'

export interface ToastProps {
  id: string
  title?: string
  description?: string
  variant?: ToastVariant
  duration?: number
  action?: {
    label: string
    onClick: () => void
  }
}

const props = withDefaults(defineProps<ToastProps>(), {
  variant: 'info',
  duration: 5000
})

const variantStyles: Record<ToastVariant, string> = {
  info: 'bg-slate-900/95 border-cyan-500/30 shadow-[0_0_30px_rgba(6,182,212,0.15)]',
  success: 'bg-slate-900/95 border-emerald-500/30 shadow-[0_0_30px_rgba(52,211,153,0.15)]',
  warning: 'bg-slate-900/95 border-amber-500/30 shadow-[0_0_30px_rgba(251,191,36,0.15)]',
  error: 'bg-slate-900/95 border-red-500/30 shadow-[0_0_30px_rgba(248,113,113,0.15)]'
}

const iconStyles: Record<ToastVariant, string> = {
  info: 'text-cyan-400',
  success: 'text-emerald-400',
  warning: 'text-amber-400',
  error: 'text-red-400'
}

const progressBarColors: Record<ToastVariant, string> = {
  info: 'bg-cyan-500',
  success: 'bg-emerald-500',
  warning: 'bg-amber-500',
  error: 'bg-red-500'
}

const iconPaths: Record<ToastVariant, string> = {
  info: 'M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z',
  success: 'M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z',
  warning: 'M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z',
  error: 'M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z'
}
</script>

<template>
  <ToastRoot
    :class="[
      'pointer-events-auto flex items-start gap-3 rounded-lg border p-4 backdrop-blur-xl relative overflow-hidden',
      'animate-slide-in-right',
      variantStyles[variant]
    ]"
    :duration="duration"
  >
    <!-- Progress bar -->
    <div
      :class="[
        'absolute bottom-0 left-0 h-0.5',
        progressBarColors[variant]
      ]"
      :style="{
        width: '100%',
        animation: `shrink ${duration}ms linear forwards`
      }"
    />

    <!-- Icon -->
    <div
      :class="[
        'h-5 w-5 shrink-0 mt-0.5',
        iconStyles[variant]
      ]"
    >
      <svg fill="none" stroke="currentColor" viewBox="0 0 24 24" stroke-width="2">
        <path stroke-linecap="round" stroke-linejoin="round" :d="iconPaths[variant]" />
      </svg>
    </div>

    <!-- Content -->
    <div class="flex-1 min-w-0 mr-2">
      <ToastTitle
        v-if="title"
        class="text-sm font-semibold text-slate-100"
      >
        {{ title }}
      </ToastTitle>
      <ToastDescription
        v-if="description"
        :class="['text-sm text-slate-400', title && 'mt-0.5']"
      >
        {{ description }}
      </ToastDescription>
    </div>

    <!-- Actions -->
    <div class="flex items-center gap-2 shrink-0">
      <ToastAction
        v-if="action"
        alt-text="Action"
        as-child
        @click="action.onClick"
      >
        <button
          class="text-xs font-medium text-cyan-400 hover:text-cyan-300
                 px-2 py-1 rounded transition-colors duration-200
                 hover:bg-cyan-500/10"
        >
          {{ action.label }}
        </button>
      </ToastAction>

      <ToastClose
        as-child
        class="rounded p-1.5 text-slate-500 hover:text-slate-300 hover:bg-white/5 transition-all duration-200"
      >
        <button aria-label="Close">
          <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </ToastClose>
    </div>
  </ToastRoot>
</template>

<script lang="ts">
// ToastProvider export for wrapping the app
export { ToastProvider, ToastViewport }
</script>

<style scoped>
@keyframes slide-in-right {
  from {
    transform: translateX(100%);
    opacity: 0;
  }
  to {
    transform: translateX(0);
    opacity: 1;
  }
}

@keyframes shrink {
  from {
    width: 100%;
  }
  to {
    width: 0%;
  }
}

.animate-slide-in-right {
  animation: slide-in-right 0.3s cubic-bezier(0.16, 1, 0.3, 1);
}
</style>
