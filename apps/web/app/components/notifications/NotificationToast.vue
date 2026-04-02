<!--
  NotificationToast.vue - Toast notification component for mRoute Web
  Redesigned with modern enterprise glassmorphism aesthetics
  Dark theme: bg #0a0a0f, glass rgba(17,17,25,0.6), cyan accent #06b6d4
-->
<template>
  <Teleport to="body">
    <div class="toast-container" :class="positionClass">
      <TransitionGroup name="toast">
        <div
          v-for="toast in toasts"
          :key="toast.id"
          class="toast-notification"
          :class="[typeClass(toast.type), priorityClass(toast.priority)]"
          @mouseenter="pauseToast(toast.id)"
          @mouseleave="resumeToast(toast.id)"
        >
          <!-- Glass border glow -->
          <div class="toast-glow" :class="`toast-glow--${toast.type}`" />

          <!-- Icon -->
          <div class="toast-icon" :class="`toast-icon--${toast.type}`">
            <UIcon :name="iconForType(toast.type)" class="h-5 w-5" />
          </div>

          <!-- Content -->
          <div class="toast-content">
            <div class="toast-header">
              <span class="toast-title">{{ toast.title }}</span>
              <button class="toast-close" @click="removeToast(toast.id)">
                <UIcon name="i-heroicons-x-mark" class="h-4 w-4" />
              </button>
            </div>
            <p class="toast-message">{{ toast.message }}</p>

            <!-- Actions -->
            <div v-if="toast.actions?.length" class="toast-actions">
              <button
                v-for="action in toast.actions"
                :key="action.id"
                class="toast-action"
                :class="{ 'toast-action--primary': action.primary }"
                @click="handleAction(toast.id, action)"
              >
                {{ action.label }}
              </button>
            </div>
          </div>

          <!-- Progress bar -->
          <div
            v-if="toast.duration && toast.duration > 0"
            class="toast-progress"
            :class="`toast-progress--${toast.type}`"
            :style="progressStyle(toast)"
          />
        </div>
      </TransitionGroup>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from 'vue'
import type { NotificationType, NotificationPriority } from '@mroute/core'

interface ToastNotification {
  id: string
  type: NotificationType
  priority: NotificationPriority
  title: string
  message: string
  duration?: number
  actions?: Array<{
    id: string
    label: string
    primary?: boolean
    action: () => void
  }>
}

interface Props {
  position?: 'top-right' | 'top-left' | 'bottom-right' | 'bottom-left' | 'top-center' | 'bottom-center'
  maxToasts?: number
}

const props = withDefaults(defineProps<Props>(), {
  position: 'top-right',
  maxToasts: 5,
})

const toasts = ref<ToastNotification[]>([])
const toastTimers = new Map<string, ReturnType<typeof setTimeout>>()
const toastProgress = new Map<string, number>()

const positionClass = computed(() => `toast-position-${props.position}`)

// Icon mapping
function iconForType(type: NotificationType): string {
  const icons: Record<NotificationType, string> = {
    info: 'i-heroicons-information-circle',
    success: 'i-heroicons-check-circle',
    warning: 'i-heroicons-exclamation-triangle',
    error: 'i-heroicons-x-circle',
    startup: 'i-heroicons-rocket-launch',
    mcp_status: 'i-heroicons-plug',
    fast_mode: 'i-heroicons-bolt',
    rate_limit: 'i-heroicons-clock',
    auto_mode: 'i-heroicons-cog-6-tooth',
    lsp_init: 'i-heroicons-code-bracket',
    ide_status: 'i-heroicons-computer-desktop',
    plugin_status: 'i-heroicons-puzzle-piece',
    teammate_shutdown: 'i-heroicons-user-minus',
    deprecation: 'i-heroicons-exclamation-circle',
  }
  return icons[type] || 'i-heroicons-information-circle'
}

function typeClass(type: NotificationType): string {
  return `toast--${type}`
}

function priorityClass(priority: NotificationPriority): string {
  return `toast-priority-${priority}`
}

function progressStyle(toast: ToastNotification) {
  const progress = toastProgress.get(toast.id) ?? 100
  return {
    width: `${progress}%`,
  }
}

function addToast(toast: ToastNotification) {
  // Limit max toasts
  if (toasts.value.length >= props.maxToasts) {
    const oldest = toasts.value[0]
    if (oldest) {
      removeToast(oldest.id)
    }
  }

  toasts.value.push(toast)

  // Auto-remove if duration specified
  if (toast.duration && toast.duration > 0) {
    toastProgress.set(toast.id, 100)
    startTimer(toast.id, toast.duration)
  }
}

function removeToast(id: string) {
  const index = toasts.value.findIndex((t: ToastNotification) => t.id === id)
  if (index > -1) {
    toasts.value.splice(index, 1)
  }

  // Clear timer
  const timer = toastTimers.get(id)
  if (timer) {
    clearTimeout(timer)
    toastTimers.delete(id)
  }
  toastProgress.delete(id)
}

function startTimer(id: string, duration: number) {
  const timer = setTimeout(() => {
    removeToast(id)
  }, duration)
  toastTimers.set(id, timer)

  // Animate progress
  const startTime = Date.now()
  const updateProgress = () => {
    if (!toastTimers.has(id)) return

    const elapsed = Date.now() - startTime
    const remaining = Math.max(0, 100 - (elapsed / duration) * 100)
    toastProgress.set(id, remaining)

    if (remaining > 0) {
      requestAnimationFrame(updateProgress)
    }
  }
  requestAnimationFrame(updateProgress)
}

function pauseToast(id: string) {
  const timer = toastTimers.get(id)
  if (timer) {
    clearTimeout(timer)
    toastTimers.delete(id)
  }
}

function resumeToast(id: string) {
  const toast = toasts.value.find((t: ToastNotification) => t.id === id)
  if (toast?.duration) {
    startTimer(id, toast.duration * 0.5) // Resume with half duration
  }
}

function handleAction(toastId: string, action: { id: string; label: string; action: () => void }) {
  action.action()
  removeToast(toastId)
}

// Public API
defineExpose({
  addToast,
  removeToast,
})
</script>

<style scoped>
.toast-container {
  position: fixed;
  z-index: 9999;
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  padding: 1rem;
  pointer-events: none;
}

.toast-position-top-right {
  top: 1rem;
  right: 1rem;
}

.toast-position-top-left {
  top: 1rem;
  left: 1rem;
}

.toast-position-bottom-right {
  bottom: 1rem;
  right: 1rem;
  flex-direction: column-reverse;
}

.toast-position-bottom-left {
  bottom: 1rem;
  left: 1rem;
  flex-direction: column-reverse;
}

.toast-position-top-center {
  top: 1rem;
  left: 50%;
  transform: translateX(-50%);
}

.toast-position-bottom-center {
  bottom: 1rem;
  left: 50%;
  transform: translateX(-50%);
  flex-direction: column-reverse;
}

.toast-notification {
  position: relative;
  display: flex;
  align-items: flex-start;
  gap: 0.875rem;
  padding: 1rem 1.25rem;
  border-radius: 0.75rem;
  background: rgba(17, 17, 25, 0.85);
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
  border: 1px solid rgba(255, 255, 255, 0.08);
  box-shadow:
    0 10px 40px -10px rgba(0, 0, 0, 0.5),
    0 0 0 1px rgba(255, 255, 255, 0.05) inset;
  min-width: 320px;
  max-width: 420px;
  pointer-events: auto;
  overflow: hidden;
}

/* Glow effect */
.toast-glow {
  position: absolute;
  inset: -1px;
  border-radius: inherit;
  opacity: 0.3;
  transition: opacity 0.3s ease;
}

.toast-glow--info {
  background: linear-gradient(135deg, rgba(6, 182, 212, 0.5), transparent 60%);
}

.toast-glow--success {
  background: linear-gradient(135deg, rgba(34, 197, 94, 0.5), transparent 60%);
}

.toast-glow--warning {
  background: linear-gradient(135deg, rgba(245, 158, 11, 0.5), transparent 60%);
}

.toast-glow--error {
  background: linear-gradient(135deg, rgba(239, 68, 68, 0.5), transparent 60%);
}

.toast-icon {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 2rem;
  height: 2rem;
  border-radius: 0.5rem;
  background: rgba(255, 255, 255, 0.05);
}

.toast-icon--info {
  color: rgb(6, 182, 212);
}

.toast-icon--success {
  color: rgb(34, 197, 94);
}

.toast-icon--warning {
  color: rgb(245, 158, 11);
}

.toast-icon--error {
  color: rgb(239, 68, 68);
}

.toast-content {
  flex: 1;
  min-width: 0;
}

.toast-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  margin-bottom: 0.25rem;
}

.toast-title {
  font-weight: 600;
  font-size: 0.9375rem;
  color: rgb(244, 244, 245);
}

.toast-close {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 1.5rem;
  height: 1.5rem;
  border-radius: 0.375rem;
  border: none;
  background: transparent;
  color: rgb(161, 161, 170);
  cursor: pointer;
  transition: all 0.2s;
}

.toast-close:hover {
  background: rgba(255, 255, 255, 0.1);
  color: rgb(244, 244, 245);
}

.toast-message {
  font-size: 0.875rem;
  line-height: 1.5;
  margin: 0;
  color: rgb(161, 161, 170);
}

.toast-actions {
  display: flex;
  gap: 0.5rem;
  margin-top: 0.75rem;
}

.toast-action {
  padding: 0.375rem 0.75rem;
  font-size: 0.8125rem;
  font-weight: 500;
  border-radius: 0.375rem;
  border: 1px solid rgba(255, 255, 255, 0.1);
  background: transparent;
  color: rgb(161, 161, 170);
  cursor: pointer;
  transition: all 0.2s;
}

.toast-action:hover {
  background: rgba(255, 255, 255, 0.05);
  color: rgb(244, 244, 245);
}

.toast-action--primary {
  background: rgba(6, 182, 212, 0.15);
  border-color: rgba(6, 182, 212, 0.3);
  color: rgb(6, 182, 212);
}

.toast-action--primary:hover {
  background: rgba(6, 182, 212, 0.25);
  color: rgb(34, 211, 238);
}

/* Progress bar */
.toast-progress {
  position: absolute;
  bottom: 0;
  left: 0;
  height: 2px;
  transition: width 0.1s linear;
}

.toast-progress--info {
  background: rgba(6, 182, 212, 0.5);
}

.toast-progress--success {
  background: rgba(34, 197, 94, 0.5);
}

.toast-progress--warning {
  background: rgba(245, 158, 11, 0.5);
}

.toast-progress--error {
  background: rgba(239, 68, 68, 0.5);
}

/* Priority indicators */
.toast-priority-urgent {
  animation: pulse-urgent 2s infinite;
  border-left: 3px solid rgb(239, 68, 68);
}

.toast-priority-high {
  border-left: 3px solid rgb(245, 158, 11);
}

@keyframes pulse-urgent {
  0%, 100% {
    box-shadow: 0 0 0 0 rgba(239, 68, 68, 0.4);
  }
  50% {
    box-shadow: 0 0 0 8px rgba(239, 68, 68, 0);
  }
}

/* Transitions */
.toast-enter-active {
  transition: all 0.35s cubic-bezier(0.4, 0, 0.2, 1);
}

.toast-leave-active {
  transition: all 0.25s cubic-bezier(0.4, 0, 0.2, 1);
}

.toast-enter-from {
  opacity: 0;
  transform: translateX(100%) scale(0.95);
}

.toast-leave-to {
  opacity: 0;
  transform: translateX(100%) scale(0.95);
}

.toast-position-top-left .toast-enter-from,
.toast-position-bottom-left .toast-enter-from {
  transform: translateX(-100%) scale(0.95);
}

.toast-position-top-center .toast-enter-from,
.toast-position-bottom-center .toast-enter-from {
  transform: translateY(-100%) scale(0.95);
}
</style>
