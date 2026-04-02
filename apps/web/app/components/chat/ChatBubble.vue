<script setup lang="ts">
import { computed } from 'vue'
import type { ChatMessage } from '../../../types/chat'

interface Props {
  message: ChatMessage
  isStreaming?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  isStreaming: false,
})

const emit = defineEmits<{
  copy: [value: string]
}>()

const isUser = computed(() => props.message.role === 'user')
const hasError = computed(() => Boolean(props.message.error))

function formatTime(timestamp: number) {
  return new Date(timestamp).toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit',
  })
}

function formatTokens(total?: number) {
  if (!total) return ''
  return `${total.toLocaleString()} tokens`
}

function copy() {
  emit('copy', props.message.content)
}

function modelBadgeText(message: ChatMessage) {
  if (message.provider && message.model) {
    return message.model.startsWith(`${message.provider}/`)
      ? message.model
      : `${message.provider}/${message.model}`
  }

  return message.model || message.provider || ''
}
</script>

<template>
  <div
    class="chat-bubble-row"
    :class="isUser ? 'is-user' : 'is-assistant'"
  >
    <div class="chat-bubble-avatar">
      <UIcon
        :name="isUser ? 'i-heroicons-user' : 'i-heroicons-cpu-chip'"
        class="h-4 w-4"
      />
    </div>

    <div class="chat-bubble-main">
      <div
        class="chat-bubble-surface"
        :class="[
          isUser ? 'is-user' : 'is-assistant',
          hasError && 'has-error',
        ]"
      >
        <div class="chat-bubble-content">{{ message.content }}</div>
        <span v-if="isStreaming" class="chat-bubble-caret" />
      </div>

      <div
        v-if="message.error"
        class="chat-bubble-error"
        role="alert"
      >
        {{ message.error }}
      </div>

      <div class="chat-bubble-meta">
        <span>{{ formatTime(message.timestamp) }}</span>
        <span v-if="modelBadgeText(message)" class="chat-bubble-pill">
          {{ modelBadgeText(message) }}
        </span>
        <span v-if="message.tokens?.total" class="chat-bubble-pill">
          {{ formatTokens(message.tokens.total) }}
        </span>
        <button
          v-if="message.content && !isStreaming"
          class="chat-bubble-copy"
          type="button"
          aria-label="Copy message"
          @click="copy"
        >
          Copy
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.chat-bubble-row {
  display: flex;
  gap: 0.9rem;
  align-items: flex-start;
}

.chat-bubble-row.is-user {
  flex-direction: row-reverse;
}

.chat-bubble-avatar {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  width: 2.35rem;
  height: 2.35rem;
  border-radius: 0.8rem;
  border: 1px solid rgba(255, 255, 255, 0.08);
  background: rgba(30, 41, 59, 0.76);
  color: rgba(226, 232, 240, 0.9);
}

.chat-bubble-row.is-user .chat-bubble-avatar {
  background: linear-gradient(135deg, rgba(6, 182, 212, 0.9), rgba(37, 99, 235, 0.88));
  color: white;
}

.chat-bubble-main {
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
  max-width: min(100%, 54rem);
}

.chat-bubble-row.is-user .chat-bubble-main {
  align-items: flex-end;
}

.chat-bubble-surface {
  position: relative;
  padding: 0.95rem 1rem;
  border-radius: 1rem;
  white-space: pre-wrap;
  word-break: break-word;
  line-height: 1.65;
  box-shadow: 0 16px 34px rgba(0, 0, 0, 0.16);
}

.chat-bubble-surface.is-user {
  background: linear-gradient(135deg, rgba(6, 182, 212, 0.94), rgba(37, 99, 235, 0.92));
  color: white;
  border-top-right-radius: 0.35rem;
}

.chat-bubble-surface.is-assistant {
  background: rgba(15, 23, 42, 0.78);
  color: rgba(226, 232, 240, 0.94);
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-top-left-radius: 0.35rem;
}

.chat-bubble-surface.has-error {
  border-color: rgba(251, 113, 133, 0.3);
  background: linear-gradient(180deg, rgba(76, 5, 25, 0.5), rgba(15, 23, 42, 0.88));
}

.chat-bubble-content {
  font-size: 0.95rem;
}

.chat-bubble-caret {
  display: inline-block;
  width: 0.55rem;
  height: 1rem;
  margin-left: 0.2rem;
  vertical-align: middle;
  border-radius: 999px;
  background: currentColor;
  animation: chat-caret 1s ease-in-out infinite;
}

.chat-bubble-error {
  padding: 0.45rem 0.7rem;
  border: 1px solid rgba(251, 113, 133, 0.2);
  border-radius: 999px;
  background: rgba(251, 113, 133, 0.08);
  font-size: 0.76rem;
  color: rgba(254, 205, 211, 0.96);
}

.chat-bubble-meta {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  flex-wrap: wrap;
  font-size: 0.74rem;
  color: rgba(148, 163, 184, 0.82);
}

.chat-bubble-pill {
  padding: 0.2rem 0.5rem;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.05);
}

.chat-bubble-copy {
  border: 0;
  border-radius: 999px;
  padding: 0.25rem 0.45rem;
  background: transparent;
  color: inherit;
  cursor: pointer;
  transition: background-color 300ms ease, color 300ms ease, box-shadow 300ms ease;
}

.chat-bubble-copy:hover,
.chat-bubble-copy:focus-visible {
  background: rgba(255, 255, 255, 0.05);
  color: rgba(226, 232, 240, 0.96);
  box-shadow: 0 0 0 3px rgba(34, 211, 238, 0.12);
  outline: none;
}

@keyframes chat-caret {
  0%, 100% {
    opacity: 0.28;
  }

  50% {
    opacity: 1;
  }
}

@media (max-width: 640px) {
  .chat-bubble-row {
    gap: 0.75rem;
  }

  .chat-bubble-avatar {
    width: 2rem;
    height: 2rem;
  }
}
</style>
