<script setup lang="ts">
import { Primitive, type PrimitiveProps } from 'reka-ui'

interface Props extends PrimitiveProps {
  model?: string
}

withDefaults(defineProps<Props>(), {
  as: 'div',
  model: 'Assistant',
})
</script>

<template>
  <Primitive
    :as="as"
    :as-child="asChild"
    class="chat-typing-shell"
    aria-live="polite"
    role="status"
  >
    <div class="chat-typing-dots" aria-hidden="true">
      <span class="chat-typing-dot" style="animation-delay: 0ms" />
      <span class="chat-typing-dot" style="animation-delay: 150ms" />
      <span class="chat-typing-dot" style="animation-delay: 300ms" />
    </div>

    <div class="chat-typing-copy">
      <span class="chat-typing-label">{{ model }} is typing</span>
      <span class="chat-typing-meta">Streaming live response…</span>
    </div>
  </Primitive>
</template>

<style scoped>
.chat-typing-shell {
  display: inline-flex;
  align-items: center;
  gap: 0.85rem;
  width: fit-content;
  min-height: 3.25rem;
  padding: 0.85rem 1rem;
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 12px;
  background: rgba(15, 23, 42, 0.76);
  box-shadow: 0 16px 36px rgba(0, 0, 0, 0.18);
}

.chat-typing-dots {
  display: flex;
  align-items: center;
  gap: 0.3rem;
}

.chat-typing-dot {
  width: 0.48rem;
  height: 0.48rem;
  border-radius: 999px;
  background: rgb(34 211 238);
  animation: typing-bounce 1s ease-in-out infinite;
}

.chat-typing-copy {
  display: flex;
  flex-direction: column;
  gap: 0.15rem;
}

.chat-typing-label {
  font-size: 0.86rem;
  font-weight: 600;
  color: rgba(226, 232, 240, 0.94);
}

.chat-typing-meta {
  font-size: 0.76rem;
  color: rgba(148, 163, 184, 0.76);
}

@keyframes typing-bounce {
  0%, 100% {
    transform: translateY(0);
    opacity: 0.45;
  }

  50% {
    transform: translateY(-4px);
    opacity: 1;
  }
}
</style>
