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
  size?: 'sm' | 'md' | 'lg' | 'xl' | 'full'
}

const props = withDefaults(defineProps<Props>(), {
  size: 'md'
})

const emit = defineEmits<{
  open: []
  close: []
}>()

const sizeClasses = {
  sm: 'max-w-sm',
  md: 'max-w-md',
  lg: 'max-w-lg',
  xl: 'max-w-xl',
  full: 'max-w-[90vw]'
}

const handleOpen = () => emit('open')
const handleClose = () => emit('close')
</script>

<template>
  <DialogRoot @open-change="(open) => open ? handleOpen() : handleClose()">
    <DialogRootTrigger as-child>
      <slot name="trigger" />
    </DialogTrigger>

    <DialogRootPortal>
      <DialogRootOverlay
        class="fixed inset-0 z-50 bg-surface-primary/80 backdrop-blur-sm data-[state=open]:animate-fadeIn data-[state=closed]:animate-fadeOut"
      />
      <DialogContent
        :class="[
          'fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-50',
          'w-full p-6',
          'bg-surface-secondary border border-border rounded-xl shadow-2xl',
          'data-[state=open]:animate-zoomIn data-[state=closed]:animate-zoomOut',
          'focus:outline-none',
          sizeClasses[size]
        ]"
      >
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

        <DialogRootClose
          v-if="$slots.close"
          as-child
          class="absolute top-4 right-4"
        >
          <slot name="close" />
        </DialogRootClose>

        <DialogRootClose
          v-else
          class="absolute top-4 right-4 p-2 rounded-lg text-text-tertiary hover:text-text-primary hover:bg-surface-tertiary transition-colors"
        >
          <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
          </svg>
        </DialogRootClose>

        <div v-if="$slots.footer" class="mt-6 flex justify-end gap-3">
          <slot name="footer" />
        </div>
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>
