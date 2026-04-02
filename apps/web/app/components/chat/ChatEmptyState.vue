<script setup lang="ts">
import { computed } from 'vue'

interface Props {
  providerLabel?: string | null
  modelLabel?: string | null
  suggestions?: string[]
}

const props = withDefaults(defineProps<Props>(), {
  providerLabel: null,
  modelLabel: null,
  suggestions: () => [
    'Summarize the architecture of this repository.',
    'Explain the best model choice for a coding task.',
    'Draft a migration plan for moving to Nuxt 4.',
    'Review an API design for a chat product.',
  ],
})

const emit = defineEmits<{
  select: [value: string]
}>()

const isReady = computed(() => Boolean(props.providerLabel && props.modelLabel))

const title = computed(() => {
  if (isReady.value) return 'Start the routed conversation.'
  if (props.providerLabel) return 'Pick a model to continue.'
  return 'Choose a provider and model to begin.'
})

const description = computed(() => {
  if (isReady.value) {
    return 'Your route is ready. Send a prompt below or pick one of the suggestions to warm up the conversation.'
  }

  if (props.providerLabel) {
    return 'The provider is selected, but the conversation cannot start until a model is chosen.'
  }

  return 'mRoute can stream responses from multiple providers, but it needs a live route before messages can be sent.'
})
</script>

<template>
  <div class="chat-empty-shell">
    <div class="chat-empty-hero">
      <div class="chat-empty-badge">
        <span class="h-2 w-2 rounded-full bg-cyan-300 shadow-[0_0_10px_rgba(34,211,238,0.8)]" />
        Routed chat
      </div>
      <h2>{{ title }}</h2>
      <p>{{ description }}</p>
    </div>

    <div class="chat-empty-meta">
      <div class="chat-empty-meta-card">
        <span class="chat-empty-meta-label">Provider</span>
        <strong>{{ providerLabel || 'Select a provider' }}</strong>
      </div>
      <div class="chat-empty-meta-card">
        <span class="chat-empty-meta-label">Model</span>
        <strong>{{ modelLabel || 'Select a model' }}</strong>
      </div>
    </div>

    <div class="chat-empty-suggestions">
      <button
        v-for="suggestion in suggestions"
        :key="suggestion"
        type="button"
        class="chat-empty-suggestion"
        @click="emit('select', suggestion)"
      >
        {{ suggestion }}
      </button>
    </div>
  </div>
</template>

<style scoped>
.chat-empty-shell {
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
  align-items: center;
  justify-content: center;
  min-height: 100%;
  padding: 2rem 1rem;
  text-align: center;
}

.chat-empty-hero {
  max-width: 44rem;
}

.chat-empty-badge {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  padding: 0.4rem 0.8rem;
  border: 1px solid rgba(34, 211, 238, 0.18);
  border-radius: 999px;
  background: rgba(34, 211, 238, 0.08);
  color: rgba(165, 243, 252, 0.92);
  font-size: 0.78rem;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

.chat-empty-hero h2 {
  margin: 1rem 0 0.55rem;
  font-size: clamp(1.85rem, 3vw, 2.6rem);
  line-height: 1.1;
  color: rgba(248, 250, 252, 0.98);
}

.chat-empty-hero p {
  margin: 0;
  color: rgba(203, 213, 225, 0.82);
  line-height: 1.7;
}

.chat-empty-meta {
  display: grid;
  width: 100%;
  max-width: 36rem;
  gap: 0.85rem;
}

.chat-empty-meta-card {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
  padding: 1rem;
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 12px;
  background: rgba(15, 23, 42, 0.64);
}

.chat-empty-meta-label {
  font-size: 0.75rem;
  text-transform: uppercase;
  letter-spacing: 0.07em;
  color: rgba(148, 163, 184, 0.8);
}

.chat-empty-meta-card strong {
  color: rgba(248, 250, 252, 0.96);
}

.chat-empty-suggestions {
  display: grid;
  gap: 0.85rem;
  width: 100%;
  max-width: 46rem;
}

.chat-empty-suggestion {
  padding: 1rem 1.05rem;
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 12px;
  background: rgba(15, 23, 42, 0.6);
  color: rgba(226, 232, 240, 0.92);
  text-align: left;
  cursor: pointer;
  transition: transform 300ms ease, border-color 300ms ease, background 300ms ease, box-shadow 300ms ease;
}

.chat-empty-suggestion:hover,
.chat-empty-suggestion:focus-visible {
  transform: translateY(-1px);
  border-color: rgba(56, 189, 248, 0.35);
  background: rgba(15, 23, 42, 0.82);
  box-shadow: 0 0 0 3px rgba(34, 211, 238, 0.12);
  outline: none;
}

@media (min-width: 900px) {
  .chat-empty-meta {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .chat-empty-suggestions {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
