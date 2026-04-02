<script setup lang="ts">
import { computed } from 'vue'

interface Props {
  modelValue?: string
  placeholder?: string
  disabled?: boolean
  isLoading?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  modelValue: '',
  placeholder: 'Send a message to mRoute...',
  disabled: false,
  isLoading: false,
})

const emit = defineEmits<{
  'update:modelValue': [value: string]
  send: [value: string]
}>()

const message = computed({
  get: () => props.modelValue,
  set: (value: string) => emit('update:modelValue', value),
})

const helperText = computed(() => {
  if (props.isLoading) return 'The current response is still streaming.'
  if (props.disabled) return 'Select a provider and model to send messages.'
  return 'Enter to send. Shift + Enter adds a new line.'
})

function handleSend() {
  const trimmed = message.value.trim()
  if (!trimmed || props.disabled || props.isLoading) {
    return
  }

  emit('send', trimmed)
  emit('update:modelValue', '')
}

function handleKeydown(event: KeyboardEvent) {
  if (event.key === 'Enter' && !event.shiftKey) {
    event.preventDefault()
    handleSend()
  }
}
</script>

<template>
  <div class="chat-input-shell">
    <div class="chat-input-surface">
      <label class="sr-only" for="chat-composer">Message</label>
      <UTextarea
        id="chat-composer"
        v-model="message"
        :rows="2"
        :maxrows="8"
        autoresize
        :placeholder="placeholder"
        :disabled="disabled || isLoading"
        class="chat-input-textarea"
        @keydown="handleKeydown"
      />

      <div class="chat-input-footer">
        <div class="chat-input-meta">
          <p class="chat-input-hint">{{ helperText }}</p>
          <span class="chat-input-count">{{ message.trim().length }} chars</span>
        </div>

        <UButton
          icon="i-heroicons-paper-airplane"
          color="primary"
          :loading="isLoading"
          :disabled="!message.trim() || disabled"
          @click="handleSend"
        >
          {{ isLoading ? 'Sending' : 'Send' }}
        </UButton>
      </div>
    </div>
  </div>
</template>

<style scoped>
.chat-input-shell {
  padding: 1rem;
  border-top: 1px solid rgba(255, 255, 255, 0.06);
  background: linear-gradient(180deg, rgba(11, 16, 27, 0.55), rgba(3, 7, 18, 0.92));
}

.chat-input-surface {
  display: flex;
  flex-direction: column;
  gap: 0.85rem;
  padding: 0.9rem;
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 12px;
  background: rgba(15, 23, 42, 0.66);
}

.chat-input-textarea :deep(textarea) {
  min-height: 3.5rem;
  padding: 0.9rem 1rem;
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 12px;
  background: rgba(2, 6, 23, 0.8);
  color: rgba(248, 250, 252, 0.96);
  transition: border-color 300ms ease, box-shadow 300ms ease, background-color 300ms ease;
}

.chat-input-textarea :deep(textarea::placeholder) {
  color: rgba(100, 116, 139, 0.92);
}

.chat-input-textarea :deep(textarea:focus) {
  border-color: rgba(34, 211, 238, 0.35);
  box-shadow: 0 0 0 3px rgba(34, 211, 238, 0.12);
  outline: none;
}

.chat-input-textarea :deep(textarea:disabled) {
  background: rgba(15, 23, 42, 0.58);
  color: rgba(148, 163, 184, 0.82);
}

.chat-input-footer {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.chat-input-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.65rem;
}

.chat-input-hint,
.chat-input-count {
  margin: 0;
  font-size: 0.78rem;
  color: rgba(148, 163, 184, 0.82);
}

@media (min-width: 768px) {
  .chat-input-footer {
    flex-direction: row;
    align-items: center;
    justify-content: space-between;
  }
}
</style>
