<script setup lang="ts">
import { computed } from 'vue'
import type { ChatModelOption, ChatProviderOption } from '../../../types/chat'

interface Props {
  title?: string
  providers: ChatProviderOption[]
  models: ChatModelOption[]
  selectedProvider?: string | null
  selectedModel?: string | null
  loadingProviders?: boolean
  loadingModels?: boolean
  isConnected?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  title: 'New chat',
  selectedProvider: null,
  selectedModel: null,
  loadingProviders: false,
  loadingModels: false,
  isConnected: false,
})

const emit = defineEmits<{
  'update:provider': [value: string | null]
  'update:model': [value: string | null]
  'new-chat': []
}>()

const providerOptions = computed(() =>
  props.providers.map((provider) => ({
    label: provider.label,
    value: provider.name,
  })),
)

const modelOptions = computed(() =>
  props.models.map((model) => ({
    label: model.name,
    value: model.id,
  })),
)

const selectedProviderMeta = computed(() =>
  props.providers.find((provider) => provider.name === props.selectedProvider) || null,
)

const selectedModelMeta = computed(() =>
  props.models.find((model) => model.id === props.selectedModel) || null,
)

const providerHelp = computed(() => {
  if (props.loadingProviders) return 'Loading providers…'
  if (!providerOptions.value.length) return 'No providers are configured yet.'
  if (selectedProviderMeta.value?.available) return 'Healthy and ready to route requests.'
  if (selectedProviderMeta.value) return 'Configured, but not currently available.'
  return 'Choose the provider that should handle this chat.'
})

const modelHelp = computed(() => {
  if (props.loadingModels) return 'Loading models…'
  if (!modelOptions.value.length) return 'No models are available for the current provider.'
  if (selectedModelMeta.value?.contextLength) {
    return `${selectedModelMeta.value.contextLength.toLocaleString()} token context window`
  }
  return 'Choose the model that should respond.'
})

const providerBadgeTone = computed(() => {
  if (selectedProviderMeta.value?.available) {
    return 'border-emerald-500/20 bg-emerald-500/10 text-emerald-200'
  }

  return 'border-white/10 bg-white/5 text-slate-300'
})
</script>

<template>
  <div class="chat-header-shell">
    <div class="chat-header-main">
      <div class="space-y-2">
        <div class="chat-header-kicker">mRoute Chat</div>
        <div>
          <h1 class="chat-header-title">{{ title }}</h1>
          <p class="chat-header-subtitle">
            Route each prompt through the selected provider and monitor live responses without leaving the dashboard.
          </p>
        </div>
      </div>

      <div class="chat-header-actions">
        <div class="chat-header-status" :class="isConnected ? 'is-online' : 'is-offline'">
          <span class="chat-header-status-dot" />
          <span>{{ isConnected ? 'Provider ready' : 'Waiting for a live route' }}</span>
        </div>

        <UButton
          icon="i-heroicons-pencil-square"
          color="neutral"
          variant="soft"
          @click="emit('new-chat')"
        >
          New chat
        </UButton>
      </div>
    </div>

    <div class="chat-header-controls">
      <div class="chat-header-control">
        <label class="chat-header-label">Provider</label>
        <USelect
          :model-value="selectedProvider"
          :options="providerOptions"
          :loading="loadingProviders"
          :disabled="!providerOptions.length && !loadingProviders"
          placeholder="Select provider"
          @update:model-value="emit('update:provider', $event as string | null)"
        />
        <p class="chat-header-help">{{ providerHelp }}</p>
      </div>

      <div class="chat-header-control">
        <label class="chat-header-label">Model</label>
        <USelect
          :model-value="selectedModel"
          :options="modelOptions"
          :loading="loadingModels"
          :disabled="!modelOptions.length && !loadingModels"
          placeholder="Select model"
          @update:model-value="emit('update:model', $event as string | null)"
        />
        <p class="chat-header-help">{{ modelHelp }}</p>
      </div>

      <div class="chat-header-provider-meta" aria-live="polite">
        <div class="chat-header-meta-card">
          <span class="chat-header-meta-label">Route</span>
          <span class="chat-header-meta-value">{{ selectedProviderMeta?.label || 'Not selected' }}</span>
        </div>
        <div class="chat-header-meta-card">
          <span class="chat-header-meta-label">Model</span>
          <span class="chat-header-meta-value">{{ selectedModelMeta?.name || 'Not selected' }}</span>
        </div>
        <div class="chat-header-meta-inline">
          <span class="chat-header-provider-badge" :class="providerBadgeTone">
            {{ selectedProviderMeta?.available ? 'Live' : 'Configured' }}
          </span>
          <span v-if="selectedProviderMeta?.latency" class="chat-header-latency">
            {{ selectedProviderMeta.latency }}ms
          </span>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.chat-header-shell {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  padding: 1.25rem;
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 12px;
  background:
    radial-gradient(circle at top left, rgba(34, 211, 238, 0.12), transparent 42%),
    linear-gradient(180deg, rgba(9, 14, 24, 0.9), rgba(3, 7, 18, 0.96));
  box-shadow: 0 24px 64px rgba(0, 0, 0, 0.24);
  backdrop-filter: blur(22px);
}

.chat-header-main {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.chat-header-kicker {
  display: inline-flex;
  width: fit-content;
  align-items: center;
  gap: 0.5rem;
  padding: 0.35rem 0.75rem;
  border: 1px solid rgba(34, 211, 238, 0.18);
  border-radius: 999px;
  background: rgba(34, 211, 238, 0.08);
  color: rgba(165, 243, 252, 0.94);
  font-size: 0.74rem;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.chat-header-title {
  margin: 0;
  font-size: clamp(1.35rem, 3vw, 1.85rem);
  font-weight: 700;
  line-height: 1.1;
  color: rgba(248, 250, 252, 0.98);
}

.chat-header-subtitle {
  margin: 0.45rem 0 0;
  max-width: 42rem;
  color: rgba(203, 213, 225, 0.82);
  line-height: 1.6;
}

.chat-header-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
}

.chat-header-status {
  display: inline-flex;
  align-items: center;
  gap: 0.55rem;
  min-height: 2.5rem;
  padding: 0.55rem 0.85rem;
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.04);
  font-size: 0.82rem;
  color: rgba(226, 232, 240, 0.82);
}

.chat-header-status-dot {
  width: 0.55rem;
  height: 0.55rem;
  border-radius: 999px;
}

.chat-header-status.is-online .chat-header-status-dot {
  background: #34d399;
  box-shadow: 0 0 0 0.35rem rgba(52, 211, 153, 0.14);
}

.chat-header-status.is-offline .chat-header-status-dot {
  background: #fb7185;
  box-shadow: 0 0 0 0.35rem rgba(251, 113, 133, 0.12);
}

.chat-header-controls {
  display: grid;
  gap: 1rem;
}

.chat-header-control {
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
}

.chat-header-label {
  font-size: 0.75rem;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: rgba(148, 163, 184, 0.8);
}

.chat-header-help {
  margin: 0;
  font-size: 0.78rem;
  color: rgba(148, 163, 184, 0.78);
}

.chat-header-provider-meta {
  display: grid;
  gap: 0.75rem;
}

.chat-header-meta-card {
  display: flex;
  flex-direction: column;
  gap: 0.3rem;
  padding: 0.85rem 0.95rem;
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 12px;
  background: rgba(255, 255, 255, 0.04);
}

.chat-header-meta-label {
  font-size: 0.72rem;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: rgba(148, 163, 184, 0.72);
}

.chat-header-meta-value {
  color: rgba(248, 250, 252, 0.96);
  font-size: 0.92rem;
  font-weight: 600;
}

.chat-header-meta-inline {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.65rem;
}

.chat-header-provider-badge {
  display: inline-flex;
  align-items: center;
  min-height: 2rem;
  padding: 0.4rem 0.75rem;
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 999px;
  font-size: 0.76rem;
  font-weight: 700;
  letter-spacing: 0.05em;
  text-transform: uppercase;
}

.chat-header-latency {
  font-size: 0.82rem;
  color: rgba(148, 163, 184, 0.84);
}

@media (min-width: 980px) {
  .chat-header-main {
    flex-direction: row;
    align-items: flex-start;
    justify-content: space-between;
  }

  .chat-header-actions {
    justify-content: flex-end;
  }

  .chat-header-controls {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) minmax(220px, 0.9fr);
    align-items: start;
  }
}
</style>
