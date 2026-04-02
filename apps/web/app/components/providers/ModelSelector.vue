<script setup lang="ts">
import { ref, computed } from 'vue'
import {
  SelectRoot,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from 'reka-ui'
import Icon from '~/components/ui/Icon.vue'
import { DialogRoot, DialogTrigger, DialogContent, DialogTitle, DialogDescription } from 'reka-ui'

export interface Model {
  id: string
  modelId: string
  provider: string
  name: string
  description?: string
  contextLength: number
  maxOutputTokens?: number
  supportedFeatures: string[]
  pricing?: {
    promptCostPer1k: number
    completionCostPer1k: number
    currency?: string
  }
  isFavorite?: boolean
  isDefault?: boolean
}

interface Props {
  models: Model[]
  modelValue?: string | null
  placeholder?: string
  disabled?: boolean
  showDetails?: boolean
  groupByProvider?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  modelValue: null,
  placeholder: 'Select a model...',
  disabled: false,
  showDetails: true,
  groupByProvider: true,
})

const emit = defineEmits<{
  'update:modelValue': [value: string | null]
  select: [model: Model]
}>()

const showDetailsDialog = ref(false)
const selectedModelForDetails = ref<Model | null>(null)

// Group models by provider
const groupedModels = computed(() => {
  if (!props.groupByProvider) {
    return { 'All Models': props.models }
  }

  const groups: Record<string, Model[]> = {}
  props.models.forEach(model => {
    const provider = model.provider
    if (!groups[provider]) {
      groups[provider] = []
    }
    groups[provider].push(model)
  })

  // Sort each group: favorites first, defaults second, then by name
  Object.keys(groups).forEach(key => {
    groups[key].sort((a, b) => {
      if (a.isFavorite && !b.isFavorite) return -1
      if (!a.isFavorite && b.isFavorite) return 1
      if (a.isDefault && !b.isDefault) return -1
      if (!a.isDefault && b.isDefault) return 1
      return a.name.localeCompare(b.name)
    })
  })

  return groups
})

const selectedModel = computed(() => {
  return props.models.find(m => m.modelId === props.modelValue) || null
})

const getFeatureIcon = (feature: string): string => {
  const icons: Record<string, string> = {
    streaming: 'signal',
    'tool-calling': 'wrench',
    vision: 'eye',
    audio: 'speaker-wave',
    'system-messages': 'chat-bubble-left-right',
  }
  return icons[feature] || 'check'
}

const getFeatureLabel = (feature: string): string => {
  const labels: Record<string, string> = {
    streaming: 'Stream',
    'tool-calling': 'Tools',
    vision: 'Vision',
    audio: 'Audio',
    'system-messages': 'System',
  }
  return labels[feature] || feature
}

const formatNumber = (num: number): string => {
  if (num >= 1000000) return `${(num / 1000000).toFixed(1)}M`
  if (num >= 1000) return `${(num / 1000).toFixed(0)}K`
  return num.toString()
}

const formatPrice = (price: number): string => {
  if (price === 0) return 'Free'
  if (price < 0.001) return `<$0.001`
  return `$${price.toFixed(4)}`
}

const handleSelect = (modelId: string) => {
  const model = props.models.find(m => m.modelId === modelId)
  if (model) {
    emit('select', model)
    emit('update:modelValue', modelId)
  }
}

const showModelDetails = (model: Model) => {
  selectedModelForDetails.value = model
  showDetailsDialog.value = true
}

const getProviderDisplayName = (provider: string): string => {
  const names: Record<string, string> = {
    anthropic: 'Anthropic',
    openai: 'OpenAI',
    ollama: 'Ollama',
    google: 'Google',
    azure: 'Azure',
    groq: 'Groq',
    bedrock: 'AWS Bedrock',
    vertex: 'Vertex AI',
  }
  return names[provider] || provider
}
</script>

<template>
  <div class="model-selector">
    <SelectRoot
      :model-value="modelValue"
      :disabled="disabled"
      @update:model-value="handleSelect"
    >
      <SelectTrigger
        class="w-full min-w-[280px] h-11 px-3 py-2 rounded-lg bg-surface-secondary border border-border text-text-primary text-sm transition-all hover:border-text-tertiary focus:border-accent-primary focus:outline-none focus:ring-1 focus:ring-accent-primary disabled:opacity-50 disabled:cursor-not-allowed"
      >
        <div class="flex items-center gap-2">
          <Icon
            v-if="selectedModel?.isFavorite"
            icon="star-solid"
            :size="12"
            className="text-amber-500"
          />
          <SelectValue :placeholder="placeholder" />
        </div>
      </SelectTrigger>

      <SelectContent
        class="w-[var(--reka-select-trigger-width)] min-w-[320px] max-h-[400px] overflow-y-auto bg-surface-primary border border-border rounded-lg shadow-lg shadow-black/20 z-50"
        position="popper"
        :side-offset="4"
      >
        <SelectGroup
          v-for="(models, provider) in groupedModels"
          :key="provider"
        >
          <SelectLabel class="px-3 py-2 text-xs font-medium text-text-tertiary bg-surface-secondary/50 flex items-center justify-between">
            <span>{{ groupByProvider ? getProviderDisplayName(provider) : provider }}</span>
            <span class="text-[10px] text-text-tertiary/70">{{ models.length }}</span>
          </SelectLabel>

          <SelectItem
            v-for="model in models"
            :key="model.id"
            :value="model.modelId"
            class="relative flex items-center justify-between px-3 py-2.5 text-sm text-text-primary cursor-pointer transition-colors hover:bg-surface-secondary focus:bg-surface-secondary focus:outline-none data-[state=checked]:bg-accent-primary/10 data-[state=checked]:text-accent-primary"
            @select="$emit('select', model)"
          >
            <div class="flex items-center gap-2 min-w-0 flex-1">
              <Icon
                v-if="model.isFavorite"
                icon="star-solid"
                :size="12"
                className="text-amber-500 flex-shrink-0"
              />
              <Icon
                v-else-if="model.isDefault"
                icon="check-circle"
                :size="12"
                className="text-accent-primary flex-shrink-0"
              />
              <span class="truncate">{{ model.name }}</span>
              <span class="text-xs text-text-tertiary whitespace-nowrap">
                {{ formatNumber(model.contextLength) }}
              </span>
            </div>

            <div class="flex items-center gap-1.5 ml-2">
              <Icon
                v-for="feature in model.supportedFeatures.slice(0, 3)"
                :key="feature"
                :icon="getFeatureIcon(feature)"
                :size="12"
                :title="getFeatureLabel(feature)"
                className="text-text-tertiary"
              />
              <button
                v-if="showDetails"
                class="p-1 rounded hover:bg-surface-tertiary ml-1"
                @click.stop="showModelDetails(model)"
                title="View details"
              >
                <Icon icon="information-circle" :size="14" className="text-text-tertiary hover:text-text-primary" />
              </button>
            </div>
          </SelectItem>
        </SelectGroup>

        <div
          v-if="models.length === 0"
          class="px-3 py-4 text-sm text-text-tertiary text-center"
        >
          No models available
        </div>
      </SelectContent>
    </SelectRoot>

    <!-- Model Details Dialog -->
    <DialogRoot v-model:open="showDetailsDialog">
      <DialogContent class="sm:max-w-[500px] bg-surface-primary border border-border rounded-xl shadow-xl p-0">
        <div v-if="selectedModelForDetails" class="p-6">
          <DialogHeader class="mb-4">
            <div class="flex items-start justify-between gap-4">
              <div>
                <DialogTitle class="text-lg font-semibold text-text-primary flex items-center gap-2">
                  <Icon
                    v-if="selectedModelForDetails.isFavorite"
                    icon="star-solid"
                    :size="16"
                    className="text-amber-500"
                  />
                  {{ selectedModelForDetails.name }}
                </DialogTitle>
                <DialogDescription class="text-sm text-text-tertiary font-mono mt-1">
                  {{ selectedModelForDetails.modelId }}
                </DialogDescription>
              </div>
              <div class="flex gap-2">
                <Badge v-if="selectedModelForDetails.isDefault" variant="primary" size="sm">Default</Badge>
                <Badge variant="neutral" size="sm">{{ selectedModelForDetails.provider }}</Badge>
              </div>
            </div>
          </DialogHeader>

          <div class="space-y-4">
            <!-- Description -->
            <p v-if="selectedModelForDetails.description" class="text-sm text-text-secondary">
              {{ selectedModelForDetails.description }}
            </p>

            <!-- Specifications -->
            <div class="grid grid-cols-2 gap-3">
              <div class="p-3 bg-surface-secondary rounded-lg">
                <p class="text-xs text-text-tertiary mb-1">Context Window</p>
                <p class="text-sm font-medium text-text-primary">
                  {{ formatNumber(selectedModelForDetails.contextLength) }} tokens
                </p>
              </div>
              <div v-if="selectedModelForDetails.maxOutputTokens" class="p-3 bg-surface-secondary rounded-lg">
                <p class="text-xs text-text-tertiary mb-1">Max Output</p>
                <p class="text-sm font-medium text-text-primary">
                  {{ formatNumber(selectedModelForDetails.maxOutputTokens) }} tokens
                </p>
              </div>
            </div>

            <!-- Features -->
            <div>
              <p class="text-xs text-text-tertiary mb-2">Supported Features</p>
              <div class="flex flex-wrap gap-2">
                <span
                  v-for="feature in selectedModelForDetails.supportedFeatures"
                  :key="feature"
                  class="inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-full bg-surface-secondary text-text-secondary"
                >
                  <Icon :icon="getFeatureIcon(feature)" :size="12" />
                  {{ getFeatureLabel(feature) }}
                </span>
              </div>
            </div>

            <!-- Pricing -->
            <div v-if="selectedModelForDetails.pricing" class="p-3 bg-surface-secondary rounded-lg">
              <p class="text-xs text-text-tertiary mb-2">Pricing per 1K tokens</p>
              <div class="flex items-center gap-6 text-sm">
                <div>
                  <span class="text-text-tertiary">Input:</span>
                  <span class="font-medium text-text-primary ml-1">
                    {{ formatPrice(selectedModelForDetails.pricing.promptCostPer1k) }}
                  </span>
                </div>
                <div>
                  <span class="text-text-tertiary">Output:</span>
                  <span class="font-medium text-text-primary ml-1">
                    {{ formatPrice(selectedModelForDetails.pricing.completionCostPer1k) }}
                  </span>
                </div>
              </div>
            </div>

            <!-- Actions -->
            <div class="flex justify-end gap-2 pt-2">
              <button
                class="px-4 py-2 text-sm font-medium text-text-secondary hover:text-text-primary hover:bg-surface-secondary rounded-lg transition-colors"
                @click="showDetailsDialog = false"
              >
                Close
              </button>
              <button
                class="px-4 py-2 text-sm font-medium text-surface-primary bg-accent-primary hover:bg-accent-primary/90 rounded-lg transition-colors"
                @click="() => {
                  handleSelect(selectedModelForDetails!.modelId)
                  showDetailsDialog = false
                }"
              >
                Select Model
              </button>
            </div>
          </div>
        </div>
      </DialogContent>
    </DialogRoot>
  </div>
</template>
