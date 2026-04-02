<script setup lang="ts">
import {
  DialogRoot,
  DialogOverlay as DialogRootOverlay,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogClose as DialogRootClose
} from 'reka-ui'
import { useSlots } from 'vue'

interface Props {
  title?: string
  description?: string
  size?: 'sm' | 'md' | 'lg' | 'xl' | 'full'
  preventClose?: boolean
  showClose?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  title: '',
  description: '',
  size: 'md',
  preventClose: false,
  showClose: true
})

const open = defineModel<boolean>('open', { default: false })
const slots = useSlots()

function handleEscapeKeyDown(event: KeyboardEvent) {
  if (props.preventClose) {
    event.preventDefault()
  }
}

function handlePointerDownOutside(event: Event) {
  if (props.preventClose) {
    event.preventDefault()
  }
}
</script>

<template>
  <DialogRoot v-model:open="open">
    <!-- Backdrop -->
    <DialogRootOverlay class="fixed inset-0 z-40 bg-slate-950/80 backdrop-blur-sm animate-fade-in" />

    <!-- Modal Content -->
    <DialogContent
      :class="[
        'fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-50',
        'flex flex-col',
        'bg-slate-900/95 backdrop-blur-xl',
        'border border-white/10',
        'shadow-2xl shadow-black/50',
        'rounded-xl',
        'max-h-[calc(100vh-2rem)] max-w-[calc(100vw-2rem)]',
        'animate-scale-in',
        'focus:outline-none'
      ]"
      :style="{
        width: size === 'sm' ? '400px' :
               size === 'md' ? '500px' :
               size === 'lg' ? '600px' :
               size === 'xl' ? '800px' :
               'calc(100vw - 2rem)',
        height: size === 'full' ? 'calc(100vh - 2rem)' : 'auto'
      }"
      @escape-key-down="handleEscapeKeyDown"
      @pointer-down-outside="handlePointerDownOutside"
    >
      <!-- Header -->
      <div class="flex items-center justify-between gap-4 px-6 py-4 border-b border-white/[0.06] shrink-0">
        <div class="flex-1 min-w-0">
          <DialogTitle
            v-if="title"
            class="text-lg font-semibold text-slate-100"
          >
            {{ title }}
          </DialogTitle>
          <slot name="header" />
        </div>

        <!-- Close button -->
        <DialogRootClose v-if="showClose && !preventClose" as-child>
          <button
            class="flex items-center justify-center w-8 h-8 rounded-lg shrink-0
                   text-slate-500 hover:text-slate-200 hover:bg-white/[0.05]
                   transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-cyan-500/30"
            aria-label="Close"
          >
            <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </DialogRootClose>
      </div>

      <!-- Description -->
      <DialogDescription
        v-if="description"
        class="px-6 py-3 text-sm text-slate-400 border-b border-white/[0.06]"
      >
        {{ description }}
      </DialogDescription>

      <!-- Body -->
      <div class="flex-1 overflow-auto p-6 min-h-0">
        <slot />
      </div>

      <!-- Footer -->
      <div
        v-if="slots.footer"
        class="flex items-center justify-end gap-3 px-6 py-4 border-t border-white/[0.06] bg-white/[0.02] rounded-b-xl shrink-0"
      >
        <slot name="footer" />
      </div>
    </DialogContent>
  </DialogRoot>
</template>

<style scoped>
@keyframes fade-in {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}

@keyframes scale-in {
  from {
    opacity: 0;
    transform: translate(-50%, -50%) scale(0.96);
  }
  to {
    opacity: 1;
    transform: translate(-50%, -50%) scale(1);
  }
}

.animate-fade-in {
  animation: fade-in 0.2s ease-out;
}

.animate-scale-in {
  animation: scale-in 0.2s cubic-bezier(0.16, 1, 0.3, 1);
}
</style>
