<script setup lang="ts">
import { ref } from 'vue'
import VoicePanel from '../components/voice/VoicePanel.vue'

definePageMeta({
  layout: 'default',
})

const submittedTranscript = ref('')

function handleTranscript(text: string) {
  submittedTranscript.value = text
}

function clearTranscript() {
  submittedTranscript.value = ''
}

function sendToChat() {
  if (!submittedTranscript.value.trim()) return
  navigateTo({
    path: '/chat',
    query: {
      draft: submittedTranscript.value,
    },
  })
}
</script>

<template>
  <div class="mx-auto max-w-6xl space-y-6 p-6">
    <header class="rounded-2xl border border-white/10 bg-slate-950/70 p-6 shadow-glass backdrop-blur-xl">
      <p class="text-xs font-semibold uppercase tracking-[0.24em] text-cyan-300/80">Voice</p>
      <h1 class="mt-2 text-3xl font-semibold text-white">Live voice mode</h1>
      <p class="mt-2 max-w-3xl text-sm text-slate-400">Record speech with browser speech recognition, stream transcript chunks through the voice API, and hand the captured text off to chat.</p>
    </header>

    <VoicePanel
      :show-history="true"
      @transcript="handleTranscript"
    />

    <UCard>
      <template #header>
        <div class="flex items-center gap-2">
          <UIcon name="i-heroicons-chat-bubble-bottom-center-text" class="h-5 w-5 text-cyan-300" />
          <span class="font-semibold text-white">Submitted transcript</span>
        </div>
      </template>

      <div v-if="submittedTranscript" class="space-y-4">
        <p class="whitespace-pre-wrap text-sm text-slate-200">{{ submittedTranscript }}</p>
        <div class="flex items-center gap-3">
          <UButton
            color="primary"
            icon="i-heroicons-paper-airplane"
            @click="sendToChat"
          >
            Send to chat
          </UButton>
          <UButton
            color="neutral"
            variant="soft"
            icon="i-heroicons-trash"
            @click="clearTranscript"
          >
            Clear
          </UButton>
        </div>
      </div>

      <div v-else class="text-sm text-slate-400">
        Use the voice controls above, then press Submit to stage the latest final transcript here.
      </div>
    </UCard>
  </div>
</template>
