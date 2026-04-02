<script setup lang="ts">
import {
  DialogRoot,
  DialogTrigger,
  DialogPortal,
  DialogOverlay,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogClose
} from 'reka-ui'

interface Props {
  title?: string
  description?: string
  side?: 'top' | 'bottom' | 'left' | 'right'
  size?: 'sm' | 'md' | 'lg' | 'full'
}

const props = withDefaults(defineProps<Props>(), {
  side: 'bottom',
  size: 'md'
})

const emit = defineEmits<{
  open: []
  close: []
}>()

const handleOpen = () => emit('open')
const handleClose = () => emit('close')

const sideClasses = {
  top: 'top-0 left-0 right-0 rounded-b-xl',
  bottom: 'bottom-0 left-0 right-0 rounded-t-xl',
  left: 'left-0 top-0 bottom-0 rounded-r-xl',
  right: 'right-0 top-0 bottom-0 rounded-l-xl'
}

const sizeClasses = {
  sm: { top: 'h-1/4', bottom: 'h-1/4', left: 'w-1/4', right: 'w-1/4' },
  md: { top: 'h-1/3', bottom: 'h-1/3', left: 'w-1/3', right: 'w-1/3' },
  lg: { top: 'h-1/2', bottom: 'h-1/2', left: 'w-1/2', right: 'w-1/2' },
  full: { top: 'h-[90vh]', bottom: 'h-[90vh]', left: 'w-[90vw]', right: 'w-[90vw]' }
}
</script>

<template>
  <DialogRoot @open-change="(open) => open ? handleOpen() : handleClose()">
    <DialogRootTrigger as-child>
      <slot name="trigger" />
    </DialogTrigger>

    <DialogRootPortal>
      <DialogRootOverlay
        class="fixed inset-0 z-50 bg-surface-primary/60 backdrop-blur-sm data-[state=open]:animate-fadeIn data-[state=closed]:animate-fadeOut"
      />
      <DialogContent
        :class="[
          'fixed z-50',
          'bg-surface-secondary border-border shadow-2xl',
          'data-[state=open]:animate-slideIn data-[state=closed]:animate-slideOut',
          'focus:outline-none flex flex-col',
          sideClasses[side],
          sizeClasses[size][side]
        ]"
      >
        <!-- Handle indicator for mobile sheets -->
        <div
          v-if="side === 'bottom' || side === 'top'"
          class="w-12 h-1 bg-border rounded-full mx-auto mt-3 mb-2"
        />

        <div class="p-6 flex-1 overflow-auto">
          <DialogTitle
            v-if="title || $slots.title"
            class="text-lg font-semibold text-text-primary mb-2"
          >
            <slot name="title">{{ title }}</slot>
          </DialogTitle>

          <DialogDescription
            v-if="description || $slots.description"
            class="text-sm text-text-secondary mb-4"
          >
            <slot name="description">{{ description }}</slot>
          </DialogDescription>

          <div class="text-text-primary">
            <slot />
          </div>
        </div>

        <DialogRootClose
          class="absolute top-4 right-4 p-2 rounded-lg text-text-tertiary hover:text-text-primary hover:bg-surface-tertiary transition-colors"
          :class="{ 'top-6': side === 'bottom' || side === 'top' }"
        >
          <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
          </svg>
        </DialogRootClose>

        <div v-if="$slots.footer" class="p-6 pt-0 flex justify-end gap-3 border-t border-border mt-auto">
          <slot name="footer" />
        </div>
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>

<style scoped>
@keyframes slideIn {
  from {
    opacity: 0;
    transform: translateY(100%);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

@keyframes slideOut {
  from {
    opacity: 1;
    transform: translateY(0);
  }
  to {
    opacity: 0;
    transform: translateY(100%);
  }
}

.animate-slideIn {
  animation: slideIn 0.3s cubic-bezier(0.16, 1, 0.3, 1);
}

.animate-slideOut {
  animation: slideOut 0.2s cubic-bezier(0.16, 1, 0.3, 1);
}
</style>
