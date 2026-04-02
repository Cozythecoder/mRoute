<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { DialogRoot, DialogTrigger, DialogContent, DialogTitle, DialogDescription } from 'reka-ui'
import Card from '~/components/ui/Card.vue'
import Badge from '~/components/ui/Badge.vue'
import Icon from '~/components/ui/Icon.vue'

export interface Model {
  id: string
  modelId: string
  provider: string
  name: string
  description: string
  contextLength: number
  maxOutputTokens: number
  supportedFeatures: string[]
  pricing?: {
    promptCostPer1k: number
    completionCostPer1k: number
    currency: string
  }
  isFavorite?: boolean
  isDefault?: boolean
  lastUpdated?: string
}

interface Props {
  provider: string
  providerDisplayName: string
  models: Model[]
  loading?: boolean
  error?: string | null
  lastUpdated?: string
}

const props = withDefaults(defineProps<Props>(), {
  loading: false,
  error: null,
})

const emit = defineEmits<{
  refresh: []
  select: [model: Model]
  favorite: [model: Model, isFavorite: boolean]
  setDefault: [model: Model]
}>()

// State
const searchQuery = ref('')
const selectedFeature = ref<string | null>(null)
const expandedModelId = ref<string | null>(null)
const showFavoritesOnly = ref(false)

// Feature options
const availableFeatures = computed(() => {
  const features = new Set<string>()
  props.models.forEach(m => m.supportedFeatures.forEach(f => features.add(f)))
  return Array.from(features).sort()
})

// Filtered models
const filteredModels = computed(() => {
  let filtered = props.models

  // Search filter
  if (searchQuery.value) {
    const query = searchQuery.value.toLowerCase()
    filtered = filtered.filter(m =>
      m.name.toLowerCase().includes(query) ||
      m.description.toLowerCase().includes(query) ||
      m.modelId.toLowerCase().includes(query)
    )
  }

  // Feature filter
  if (selectedFeature.value) {
    filtered = filtered.filter(m => m.supportedFeatures.includes(selectedFeature.value!))
  }

  // Favorites filter
  if (showFavoritesOnly.value) {
    filtered = filtered.filter(m => m.isFavorite)
  }

  // Sort: favorites first, then defaults, then by name
  return filtered.sort((a, b) => {
    if (a.isFavorite && !b.isFavorite) return -1
    if (!a.isFavorite && b.isFavorite) return 1
    if (a.isDefault && !b.isDefault) return -1
    if (!a.isDefault && b.isDefault) return 1
    return a.name.localeCompare(b.name)
  })
})

// Stats
const stats = computed(() => ({
  total: props.models.length,
  favorites: props.models.filter(m => m.isFavorite).length,
  withVision: props.models.filter(m => m.supportedFeatures.includes('vision')).length,
  withTools: props.models.filter(m => m.supportedFeatures.includes('tool-calling')).length,
}))

// Helpers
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
    streaming: 'Streaming',
    'tool-calling': 'Tools',
    vision: 'Vision',
    audio: 'Audio',
    'system-messages': 'System',
  }
  return labels[feature] || feature
}

const getFeatureColor = (feature: string): string => {
  const colors: Record<string, string> = {
    streaming: 'text-blue-500',
    'tool-calling': 'text-emerald-500',
    vision: 'text-purple-500',
    audio: 'text-amber-500',
    'system-messages': 'text-slate-500',
  }
  return colors[feature] || 'text-slate-500'
}

const toggleFavorite = async (model: Model) => {
  emit('favorite', model, !model.isFavorite)
}

const setAsDefault = async (model: Model) => {
  emit('setDefault', model)
}

const selectModel = (model: Model) => {
  emit('select', model)
}

const clearFilters = () => {
  searchQuery.value = ''
  selectedFeature.value = null
  showFavoritesOnly.value = false
}

const formatLastUpdated = (date: string): string => {
  const d = new Date(date)
  const now = new Date()
  const diff = now.getTime() - d.getTime()
  const minutes = Math.floor(diff / 60000)
  const hours = Math.floor(diff / 3600000)

  if (minutes < 1) return 'Just now'
  if (minutes < 60) return `${minutes}m ago`
  if (hours < 24) return `${hours}h ago`
  return d.toLocaleDateString()
}
</script>

<template>
  <div class="model-browser">
    <!-- Header -->
    <div class="mb-4 space-y-3">
      <div class="flex items-center justify-between">
        <h3 class="text-lg font-semibold text-text-primary">
          {{ providerDisplayName }} Models
        </h3>
        <div class="flex items-center gap-2">
          <span v-if="lastUpdated" class="text-xs text-text-tertiary">
            Updated {{ formatLastUpdated(lastUpdated) }}
          </span>
          <button
            class="p-2 rounded-lg text-text-tertiary hover:text-text-primary hover:bg-surface-secondary transition-colors"
            :disabled="loading"
            @click="$emit('refresh')"
            title="Refresh models"
          >
            <Icon
              icon="refresh"
              :size="16"
              :class="{ 'animate-spin': loading }"
            />
          </button>
        </div>
      </div>

      <!-- Stats -->
      <div class="flex flex-wrap gap-2">
        <Badge variant="neutral" size="sm">
          {{ stats.total }} models
        </Badge>
        <Badge v-if="stats.favorites > 0" variant="primary" size="sm">
          {{ stats.favorites }} favorites
        </Badge>
        <Badge v-if="stats.withVision > 0" variant="success" size="sm">
          {{ stats.withVision }} with vision
        </Badge>
        <Badge v-if="stats.withTools > 0" variant="warning" size="sm">
          {{ stats.withTools }} with tools
        </Badge>
      </div>

      <!-- Filters -->
      <div class="flex flex-wrap gap-2 items-center">
        <div class="relative flex-1 min-w-[200px]">
          <Icon
            icon="search"
            :size="16"
            className="absolute left-3 top-1/2 -translate-y-1/2 text-text-tertiary"
          />
          <input
            v-model="searchQuery"
            type="text"
            placeholder="Search models..."
            class="w-full pl-9 pr-4 py-2 bg-surface-secondary border border-border rounded-lg text-sm text-text-primary placeholder:text-text-tertiary focus:outline-none focus:border-accent-primary"
          />
        </div>

        <select
          v-model="selectedFeature"
          class="px-3 py-2 bg-surface-secondary border border-border rounded-lg text-sm text-text-primary focus:outline-none focus:border-accent-primary"
        >
          <option :value="null">All features</option>
          <option v-for="feature in availableFeatures" :key="feature" :value="feature">
            {{ getFeatureLabel(feature) }}
          </option>
        </select>

        <button
          class="px-3 py-2 rounded-lg text-sm font-medium transition-colors"
          :class="showFavoritesOnly
            ? 'bg-accent-primary text-surface-primary'
            : 'bg-surface-secondary text-text-secondary hover:bg-surface-tertiary'"
          @click="showFavoritesOnly = !showFavoritesOnly"
        >
          <Icon icon="star" :size="14" className="inline mr-1" />
          Favorites
        </button>

        <button
          v-if="searchQuery || selectedFeature || showFavoritesOnly"
          class="px-3 py-2 text-sm text-text-tertiary hover:text-text-primary transition-colors"
          @click="clearFilters"
        >
          Clear
        </button>
      </div>
    </div>

    <!-- Loading State -->
    <div v-if="loading" class="py-8 text-center">
      <Icon icon="refresh" :size="24" className="animate-spin text-accent-primary mx-auto mb-2" />
      <p class="text-text-tertiary text-sm">Loading models...</p>
    </div>

    <!-- Error State -->
    <div v-else-if="error" class="py-8 text-center">
      <Icon icon="exclamation" :size="24" className="text-error mx-auto mb-2" />
      <p class="text-error text-sm">{{ error }}</p>
      <button
        class="mt-3 px-4 py-2 text-sm font-medium text-accent-primary hover:bg-accent-primary/10 rounded-lg transition-colors"
        @click="$emit('refresh')"
      >
        Try Again
      </button>
    </div>

    <!-- Empty State -->
    <div v-else-if="filteredModels.length === 0" class="py-8 text-center">
      <Icon icon="cube" :size="24" className="text-text-tertiary mx-auto mb-2" />
      <p class="text-text-tertiary text-sm">
        {{ models.length === 0 ? 'No models available' : 'No models match your filters' }}
      </p>
      <button
        v-if="models.length > 0"
        class="mt-3 px-4 py-2 text-sm font-medium text-accent-primary hover:bg-accent-primary/10 rounded-lg transition-colors"
        @click="clearFilters"
      >
        Clear Filters
      </button>
    </div>

    <!-- Model Grid -->
    <div v-else class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
      <Card
        v-for="model in filteredModels"
        :key="model.id"
        hoverable
        :class="[
          'relative overflow-hidden',
          model.isDefault && 'ring-2 ring-accent-primary',
          expandedModelId === model.id && 'ring-1 ring-border'
        ]"
        @click="selectModel(model)"
      >
        <!-- Default Badge -->
        <div
          v-if="model.isDefault"
          class="absolute top-0 right-0 px-2 py-0.5 bg-accent-primary text-surface-primary text-[10px] font-medium rounded-bl-lg"
        >
          Default
        </div>

        <div class="p-4">
          <!-- Header -->
          <div class="flex items-start justify-between gap-2 mb-2">
            <div class="min-w-0 flex-1">
              <h4 class="text-sm font-semibold text-text-primary truncate">
                {{ model.name }}
              </h4>
              <p class="text-xs text-text-tertiary font-mono truncate">
                {{ model.modelId }}
              </p>
            </div>

            <!-- Actions -->
            <div class="flex items-center gap-1">
              <button
                class="p-1.5 rounded-md transition-colors"
                :class="model.isFavorite
                  ? 'text-amber-500 hover:bg-amber-500/10'
                  : 'text-text-tertiary hover:text-amber-500 hover:bg-amber-500/10'"
                @click.stop="toggleFavorite(model)"
                :title="model.isFavorite ? 'Remove from favorites' : 'Add to favorites'"
              >
                <Icon
                  :icon="model.isFavorite ? 'star-solid' : 'star'"
                  :size="14"
                />
              </button>
              <button
                v-if="!model.isDefault"
                class="p-1.5 rounded-md text-text-tertiary hover:text-accent-primary hover:bg-accent-primary/10 transition-colors"
                @click.stop="setAsDefault(model)"
                title="Set as default"
              >
                <Icon icon="check-circle" :size="14" />
              </button>
            </div>
          </div>

          <!-- Description -->
          <p v-if="model.description" class="text-xs text-text-secondary line-clamp-2 mb-3">
            {{ model.description }}
          </p>

          <!-- Specs -->
          <div class="flex items-center gap-3 text-xs mb-3">
            <div class="flex items-center gap-1 text-text-tertiary">
              <Icon icon="chat-bubble-left-right" :size="12" />
              <span>{{ formatNumber(model.contextLength) }} ctx</span>
            </div>
            <div v-if="model.maxOutputTokens" class="flex items-center gap-1 text-text-tertiary">
              <Icon icon="arrow-up" :size="12" />
              <span>{{ formatNumber(model.maxOutputTokens) }} out</span>
            </div>
          </div>

          <!-- Features -->
          <div class="flex flex-wrap gap-1 mb-3">
            <span
              v-for="feature in model.supportedFeatures.slice(0, 3)"
              :key="feature"
              class="inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded-full bg-surface-tertiary"
              :class="getFeatureColor(feature)"
            >
              <Icon :icon="getFeatureIcon(feature)" :size="10" />
              {{ getFeatureLabel(feature) }}
            </span>
            <span
              v-if="model.supportedFeatures.length > 3"
              class="text-[10px] px-1.5 py-0.5 rounded-full bg-surface-tertiary text-text-tertiary"
            >
              +{{ model.supportedFeatures.length - 3 }}
            </span>
          </div>

          <!-- Pricing -->
          <div v-if="model.pricing" class="pt-2 border-t border-border">
            <div class="flex items-center justify-between text-xs">
              <div class="flex items-center gap-3">
                <span class="text-text-tertiary">
                  In: <span class="text-text-secondary">{{ formatPrice(model.pricing.promptCostPer1k) }}/1K</span>
                </span>
                <span class="text-text-tertiary">
                  Out: <span class="text-text-secondary">{{ formatPrice(model.pricing.completionCostPer1k) }}/1K</span>
                </span>
              </div>
            </div>
          </div>
        </div>
      </Card>
    </div>

    <!-- Results Count -->
    <div v-if="!loading && !error && filteredModels.length > 0" class="mt-4 text-center">
      <span class="text-xs text-text-tertiary">
        Showing {{ filteredModels.length }} of {{ models.length }} models
      </span>
    </div>
  </div>
</template>

<style scoped>
.model-browser {
  @apply w-full;
}
</style>
