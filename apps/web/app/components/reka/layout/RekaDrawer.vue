<script setup lang="ts">
import { DialogRoot, DialogOverlay, DialogContent, DialogTitle, DialogDescription, DialogClose } from 'reka-ui'
import { computed } from 'vue'

type DrawerSide = 'left' | 'right' | 'top' | 'bottom'

interface Props {
  title?: string
  description?: string
  side?: DrawerSide
  size?: 'sm' | 'md' | 'lg' | 'xl' | 'full'
  showClose?: boolean
  noOverlay?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  title: '',
  description: '',
  side: 'right',
  size: 'md',
  showClose: true,
  noOverlay: false
})

const open = defineModel<boolean>('open', { default: false })

const contentClasses = computed(() => [
  'reka-drawer__content',
  `reka-drawer--${props.side}`,
  `reka-drawer--${props.size}`
])

const animationKeyframes = computed(() => {
  const keyframes: Record<DrawerSide, string> = {
    left: 'slideInLeft',
    right: 'slideInRight',
    top: 'slideInTop',
    bottom: 'slideInBottom'
  }
  return keyframes[props.side]
})
</script>

<template>
  <DialogRoot v-model:open="open">
    <DialogRootOverlay v-if="!noOverlay" class="reka-drawer__overlay" />
    <DialogContent
      :class="contentClasses"
      @escape-key-down="open = false"
      @pointer-down-outside="open = false"
    >
      <div class="reka-drawer__header">
        <DialogTitle v-if="title" class="reka-drawer__title">
          {{ title }}
        </DialogTitle>
        <slot name="header" />
        <DialogRootClose v-if="showClose" as-child>
          <button class="reka-drawer__close" aria-label="Close">
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor">
              <path d="M6.28 5.22a.75.75 0 00-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 101.06 1.06L10 11.06l3.72 3.72a.75.75 0 101.06-1.06L11.06 10l3.72-3.72a.75.75 0 00-1.06-1.06L10 8.94 6.28 5.22z" />
            </svg>
          </button>
        </DialogRootClose>
      </div>

      <DialogDescription v-if="description" class="reka-drawer__description">
        {{ description }}
      </DialogDescription>

      <div class="reka-drawer__body">
        <slot />
      </div>

      <div v-if="$slots.footer" class="reka-drawer__footer">
        <slot name="footer" />
      </div>
    </DialogContent>
  </DialogRoot>
</template>

<style scoped>
.reka-drawer__overlay {
  position: fixed;
  inset: 0;
  background: rgba(2, 6, 23, 0.6);
  backdrop-filter: blur(2px);
  animation: fadeIn 0.2s ease-out;
  z-index: 40;
}

.reka-drawer__content {
  position: fixed;
  background: var(--surface-primary);
  border: 1px solid var(--border);
  box-shadow: -10px 0 40px rgba(0, 0, 0, 0.4);
  display: flex;
  flex-direction: column;
  z-index: 50;
  overflow: hidden;
}

/* Side positioning */
.reka-drawer--left {
  left: 0;
  top: 0;
  bottom: 0;
  border-right: 1px solid var(--border);
  border-top: none;
  border-bottom: none;
  border-left: none;
  border-top-left-radius: 0;
  border-bottom-left-radius: 0;
  border-top-right-radius: 0.75rem;
  border-bottom-right-radius: 0.75rem;
  animation: slideInLeft 0.3s ease-out;
}

.reka-drawer--right {
  right: 0;
  top: 0;
  bottom: 0;
  border-left: 1px solid var(--border);
  border-top: none;
  border-bottom: none;
  border-right: none;
  border-top-right-radius: 0;
  border-bottom-right-radius: 0;
  border-top-left-radius: 0.75rem;
  border-bottom-left-radius: 0.75rem;
  animation: slideInRight 0.3s ease-out;
}

.reka-drawer--top {
  left: 0;
  right: 0;
  top: 0;
  border-bottom: 1px solid var(--border);
  border-top: none;
  border-left: none;
  border-right: none;
  border-top-left-radius: 0;
  border-top-right-radius: 0;
  border-bottom-left-radius: 0.75rem;
  border-bottom-right-radius: 0.75rem;
  animation: slideInTop 0.3s ease-out;
}

.reka-drawer--bottom {
  left: 0;
  right: 0;
  bottom: 0;
  border-top: 1px solid var(--border);
  border-bottom: none;
  border-left: none;
  border-right: none;
  border-bottom-left-radius: 0;
  border-bottom-right-radius: 0;
  border-top-left-radius: 0.75rem;
  border-top-right-radius: 0.75rem;
  animation: slideInBottom 0.3s ease-out;
}

/* Size variants - horizontal drawers (left/right) */
.reka-drawer--left.reka-drawer--sm,
.reka-drawer--right.reka-drawer--sm {
  width: 320px;
  max-width: 90vw;
}

.reka-drawer--left.reka-drawer--md,
.reka-drawer--right.reka-drawer--md {
  width: 400px;
  max-width: 90vw;
}

.reka-drawer--left.reka-drawer--lg,
.reka-drawer--right.reka-drawer--lg {
  width: 520px;
  max-width: 90vw;
}

.reka-drawer--left.reka-drawer--xl,
.reka-drawer--right.reka-drawer--xl {
  width: 680px;
  max-width: 90vw;
}

.reka-drawer--left.reka-drawer--full,
.reka-drawer--right.reka-drawer--full {
  width: 100vw;
}

/* Size variants - vertical drawers (top/bottom) */
.reka-drawer--top.reka-drawer--sm,
.reka-drawer--bottom.reka-drawer--sm {
  height: 200px;
  max-height: 50vh;
}

.reka-drawer--top.reka-drawer--md,
.reka-drawer--bottom.reka-drawer--md {
  height: 300px;
  max-height: 60vh;
}

.reka-drawer--top.reka-drawer--lg,
.reka-drawer--bottom.reka-drawer--lg {
  height: 400px;
  max-height: 70vh;
}

.reka-drawer--top.reka-drawer--xl,
.reka-drawer--bottom.reka-drawer--xl {
  height: 500px;
  max-height: 80vh;
}

.reka-drawer--top.reka-drawer--full,
.reka-drawer--bottom.reka-drawer--full {
  height: 100vh;
}

.reka-drawer__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 1.25rem 1.5rem;
  border-bottom: 1px solid var(--border);
  background: var(--surface-secondary);
  flex-shrink: 0;
}

.reka-drawer__title {
  font-size: 1.125rem;
  font-weight: 600;
  color: var(--text-primary);
  margin: 0;
}

.reka-drawer__close {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 2rem;
  height: 2rem;
  padding: 0.375rem;
  border: none;
  background: transparent;
  color: var(--text-tertiary);
  cursor: pointer;
  border-radius: 0.5rem;
  transition: all 0.2s ease-in-out;
  flex-shrink: 0;
}

.reka-drawer__close:hover {
  background: var(--surface-tertiary);
  color: var(--text-primary);
}

.reka-drawer__close svg {
  width: 1.25rem;
  height: 1.25rem;
}

.reka-drawer__description {
  padding: 0.75rem 1.5rem 0;
  font-size: 0.875rem;
  color: var(--text-secondary);
  line-height: 1.5;
  flex-shrink: 0;
}

.reka-drawer__body {
  flex: 1;
  padding: 1.25rem 1.5rem;
  overflow: auto;
  min-height: 0;
  color: var(--text-secondary);
}

.reka-drawer__footer {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 0.75rem;
  padding: 1rem 1.5rem;
  border-top: 1px solid var(--border);
  background: var(--surface-secondary);
  flex-shrink: 0;
}

@keyframes fadeIn {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}

@keyframes slideInLeft {
  from {
    transform: translateX(-100%);
  }
  to {
    transform: translateX(0);
  }
}

@keyframes slideInRight {
  from {
    transform: translateX(100%);
  }
  to {
    transform: translateX(0);
  }
}

@keyframes slideInTop {
  from {
    transform: translateY(-100%);
  }
  to {
    transform: translateY(0);
  }
}

@keyframes slideInBottom {
  from {
    transform: translateY(100%);
  }
  to {
    transform: translateY(0);
  }
}
</style>
