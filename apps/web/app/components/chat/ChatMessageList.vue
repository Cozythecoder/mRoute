<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import type { ChatMessage } from '../../../types/chat'
import ChatBubble from './ChatBubble.vue'
import ChatTypingIndicator from './ChatTypingIndicator.vue'

interface Props {
  messages: ChatMessage[]
  isStreaming?: boolean
  isLoading?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  isStreaming: false,
  isLoading: false,
})

const emit = defineEmits<{
  copy: [value: string]
}>()

const viewport = ref<HTMLElement | null>(null)
const shouldStickToBottom = ref(true)

const visibleMessages = computed(() => {
  return props.messages.filter((message, index) => {
    const isLastMessage = index === props.messages.length - 1
    return !(props.isStreaming && isLastMessage && message.role === 'assistant' && !message.content.trim())
  })
})

const activeStreamingMessageId = computed(() => {
  if (!props.isStreaming) return null

  const last = visibleMessages.value[visibleMessages.value.length - 1]
  return last?.role === 'assistant' ? last.id : null
})

const showTypingIndicator = computed(() => {
  if (!props.isStreaming) return false

  const last = props.messages[props.messages.length - 1]
  return !last || last.role !== 'assistant' || !last.content.trim()
})

const typingLabel = computed(() => {
  const last = props.messages[props.messages.length - 1]
  if (!last) return 'Assistant'
  return last.model?.split('/').pop() || last.provider || 'Assistant'
})

async function scrollToBottom() {
  if (!viewport.value || !shouldStickToBottom.value) {
    return
  }

  await nextTick()
  viewport.value.scrollTop = viewport.value.scrollHeight
}

function handleScroll() {
  if (!viewport.value) {
    return
  }

  const distanceFromBottom = viewport.value.scrollHeight - viewport.value.scrollTop - viewport.value.clientHeight
  shouldStickToBottom.value = distanceFromBottom < 72
}

watch(
  () => [props.messages.length, props.isStreaming],
  () => {
    shouldStickToBottom.value = true
    scrollToBottom()
  },
)

watch(
  () => props.messages.map((message) => `${message.id}:${message.content}`).join('\n'),
  () => {
    if (props.isStreaming) {
      scrollToBottom()
    }
  },
)

onMounted(() => {
  scrollToBottom()
})
</script>

<template>
  <div
    ref="viewport"
    class="chat-message-list"
    aria-live="polite"
    @scroll="handleScroll"
  >
    <div
      v-if="isLoading && messages.length === 0"
      class="chat-message-list-loading"
      aria-busy="true"
      role="status"
    >
      <div v-for="index in 3" :key="index" class="chat-message-skeleton" />
    </div>

    <TransitionGroup v-else name="message-stack" tag="div" class="chat-message-stack">
      <ChatBubble
        v-for="message in visibleMessages"
        :key="message.id"
        :message="message"
        :is-streaming="activeStreamingMessageId === message.id"
        @copy="emit('copy', $event)"
      />

      <ChatTypingIndicator
        v-if="showTypingIndicator"
        key="typing-indicator"
        class="chat-message-typing"
        :model="typingLabel"
      />
    </TransitionGroup>
  </div>
</template>

<style scoped>
.chat-message-list {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 1rem;
  scroll-behavior: smooth;
}

.chat-message-stack {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  max-width: 68rem;
  margin: 0 auto;
}

.chat-message-list-loading {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  max-width: 56rem;
  margin: 0 auto;
}

.chat-message-skeleton {
  height: 6rem;
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 12px;
  background:
    linear-gradient(90deg, rgba(15, 23, 42, 0.7) 25%, rgba(30, 41, 59, 0.82) 37%, rgba(15, 23, 42, 0.7) 63%);
  background-size: 400% 100%;
  animation: shimmer 1.7s ease-in-out infinite;
}

.chat-message-skeleton:nth-child(2) {
  width: 86%;
  margin-left: auto;
}

.chat-message-skeleton:nth-child(3) {
  width: 92%;
}

.chat-message-typing {
  margin-left: 3rem;
}

.message-stack-enter-active,
.message-stack-leave-active {
  transition: opacity 300ms ease, transform 300ms ease;
}

.message-stack-enter-from,
.message-stack-leave-to {
  opacity: 0;
  transform: translateY(12px);
}

.message-stack-move {
  transition: transform 300ms ease;
}

@keyframes shimmer {
  0% {
    background-position: 100% 0;
  }

  100% {
    background-position: -100% 0;
  }
}

@media (min-width: 768px) {
  .chat-message-list {
    padding: 1.25rem;
  }
}
</style>
