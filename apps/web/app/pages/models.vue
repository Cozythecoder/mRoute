<template>
  <div class="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-5 sm:px-6 lg:px-8">
    <section class="rounded-lg border border-white/10 bg-slate-950/75 p-5 shadow-glass backdrop-blur-xl sm:p-6">
      <div class="flex flex-col gap-5 xl:flex-row xl:items-end xl:justify-between">
        <div class="space-y-2">
          <div class="inline-flex items-center gap-2 rounded-full border border-cyan-500/20 bg-cyan-500/10 px-3 py-1 text-xs font-medium text-cyan-200">
            <span class="h-2 w-2 rounded-full bg-cyan-300 shadow-[0_0_10px_rgba(34,211,238,0.8)]" />
            Model catalog
          </div>
          <div>
            <h1 class="text-3xl font-semibold tracking-tight text-white sm:text-4xl">Models</h1>
            <p class="mt-2 max-w-2xl text-sm leading-relaxed text-slate-300 sm:text-base">
              Compare context windows, pricing, and capabilities across every provider exposed through mRoute.
            </p>
          </div>
        </div>

        <div class="grid gap-3 sm:grid-cols-3">
          <div class="rounded-lg border border-white/10 bg-white/4 p-4">
            <p class="text-xs uppercase tracking-[0.18em] text-slate-500">Visible</p>
            <p class="mt-2 text-2xl font-semibold text-white">{{ filteredModels.length }}</p>
            <p class="mt-1 text-sm text-slate-400">Matching current filters</p>
          </div>
          <div class="rounded-lg border border-cyan-500/20 bg-cyan-500/8 p-4">
            <p class="text-xs uppercase tracking-[0.18em] text-cyan-200/80">Catalog</p>
            <p class="mt-2 text-2xl font-semibold text-white">{{ models.length }}</p>
            <p class="mt-1 text-sm text-cyan-100/80">Indexed models</p>
          </div>
          <div class="rounded-lg border border-white/10 bg-white/4 p-4">
            <p class="text-xs uppercase tracking-[0.18em] text-slate-500">Providers</p>
            <p class="mt-2 text-2xl font-semibold text-white">{{ selectedProviders.length || providers.length }}</p>
            <p class="mt-1 text-sm text-slate-400">Active provider filters</p>
          </div>
        </div>
      </div>
    </section>

    <section class="rounded-lg border border-white/10 bg-slate-950/75 p-4 shadow-glass backdrop-blur-xl sm:p-5">
      <div class="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
        <div class="flex flex-wrap gap-2">
          <button
            v-for="tab in filterTabs"
            :key="tab.value"
            :class="[
              'inline-flex items-center gap-2 rounded-md border px-3 py-2 text-sm font-medium transition-all duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500',
              activeFilter === tab.value
                ? 'border-cyan-500/25 bg-gradient-to-r from-cyan-500/18 to-sky-500/18 text-white'
                : 'border-white/10 bg-white/4 text-slate-300 hover:border-cyan-500/20 hover:bg-white/6 hover:text-white',
            ]"
            @click="activeFilter = tab.value"
          >
            <Icon :icon="tab.icon" :size="14" />
            {{ tab.label }}
            <span v-if="tab.count !== null" class="rounded-full bg-black/25 px-2 py-0.5 text-[11px]">
              {{ tab.count }}
            </span>
          </button>
        </div>

        <div class="flex flex-col gap-3 md:flex-row md:items-center">
          <label class="relative min-w-0 md:min-w-[260px]">
            <span class="pointer-events-none absolute inset-y-0 left-3 flex items-center text-slate-500">
              <Icon icon="search" :size="15" />
            </span>
            <input
              v-model="searchQuery"
              type="search"
              placeholder="Search models"
              class="h-11 w-full rounded-md border border-white/10 bg-white/5 pl-10 pr-10 text-sm text-white placeholder:text-slate-500 transition-all duration-300 focus:border-cyan-500/40 focus:outline-none focus:ring-2 focus:ring-cyan-500/20"
            >
            <button
              v-if="searchQuery"
              class="absolute inset-y-0 right-3 flex items-center text-slate-500 transition-colors hover:text-white"
              @click="searchQuery = ''"
            >
              <Icon icon="close" :size="14" />
            </button>
          </label>

          <div class="relative">
            <select
              v-model="sortBy"
              class="h-11 min-w-[180px] appearance-none rounded-md border border-white/10 bg-white/5 px-4 pr-10 text-sm text-white transition-all duration-300 focus:border-cyan-500/40 focus:outline-none focus:ring-2 focus:ring-cyan-500/20"
            >
              <option v-for="option in sortOptions" :key="option.value" :value="option.value">
                {{ option.label }}
              </option>
            </select>
            <span class="pointer-events-none absolute inset-y-0 right-3 flex items-center text-slate-500">
              <Icon icon="chevronDown" :size="14" />
            </span>
          </div>

          <button
            class="inline-flex h-11 items-center justify-center gap-2 rounded-md border border-white/10 bg-white/5 px-4 text-sm font-medium text-slate-200 transition-all duration-300 hover:border-cyan-500/20 hover:bg-white/7 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 lg:hidden"
            @click="showSidebar = !showSidebar"
          >
            <Icon icon="sliders" :size="14" />
            {{ showSidebar ? 'Hide filters' : 'Show filters' }}
          </button>
        </div>
      </div>
    </section>

    <div
      v-if="pageError && models.length > 0"
      class="flex flex-col gap-3 rounded-lg border border-rose-500/25 bg-rose-500/10 p-4 text-sm text-rose-100 sm:flex-row sm:items-center sm:justify-between"
      role="alert"
    >
      <div class="flex items-start gap-3">
        <Icon icon="warning" :size="18" class-name="mt-0.5 text-rose-300" />
        <p class="leading-relaxed">{{ pageError }}</p>
      </div>
      <button
        class="inline-flex h-9 items-center justify-center rounded-md border border-rose-500/25 px-3 text-xs font-medium transition-colors hover:bg-rose-500/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
        @click="fetchModels"
      >
        Retry
      </button>
    </div>

    <div class="grid gap-6 lg:grid-cols-[280px_minmax(0,1fr)]">
      <aside
        v-show="showSidebar"
        class="rounded-lg border border-white/10 bg-slate-950/75 p-5 shadow-glass backdrop-blur-xl"
      >
        <div class="space-y-6">
          <div class="space-y-3">
            <h2 class="text-sm font-semibold uppercase tracking-[0.18em] text-slate-400">Providers</h2>
            <div class="space-y-2">
              <label
                v-for="provider in providers"
                :key="provider.id"
                class="flex items-center justify-between gap-3 rounded-md border border-white/8 bg-white/4 px-3 py-2 text-sm text-slate-200 transition-colors hover:bg-white/6"
              >
                <span class="flex items-center gap-3">
                  <input
                    v-model="selectedProviders"
                    type="checkbox"
                    :value="provider.id"
                    class="h-4 w-4 rounded border-white/10 bg-slate-950 text-cyan-500 focus:ring-cyan-500"
                  >
                  {{ provider.name }}
                </span>
                <span class="text-xs text-slate-500">{{ getProviderCount(provider.id) }}</span>
              </label>
            </div>
          </div>

          <div class="space-y-3">
            <h2 class="text-sm font-semibold uppercase tracking-[0.18em] text-slate-400">Capabilities</h2>
            <div class="flex flex-wrap gap-2">
              <button
                v-for="cap in capabilities"
                :key="cap.id"
                :class="[
                  'rounded-full border px-3 py-2 text-xs font-medium transition-all duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500',
                  selectedCapabilities.includes(cap.id)
                    ? 'border-cyan-500/25 bg-cyan-500/12 text-cyan-100'
                    : 'border-white/10 bg-white/4 text-slate-300 hover:border-cyan-500/20 hover:bg-white/6 hover:text-white',
                ]"
                @click="toggleCapability(cap.id)"
              >
                {{ cap.label }}
              </button>
            </div>
          </div>

          <div class="space-y-3">
            <h2 class="text-sm font-semibold uppercase tracking-[0.18em] text-slate-400">Price / 1M input</h2>
            <div class="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
              <label class="relative">
                <span class="pointer-events-none absolute inset-y-0 left-3 flex items-center text-slate-500">$</span>
                <input
                  v-model.number="minPrice"
                  type="number"
                  min="0"
                  placeholder="0"
                  class="h-11 w-full rounded-md border border-white/10 bg-white/5 pl-8 pr-4 text-sm text-white placeholder:text-slate-500 transition-all duration-300 focus:border-cyan-500/40 focus:outline-none focus:ring-2 focus:ring-cyan-500/20"
                >
              </label>
              <span class="text-slate-500">to</span>
              <label class="relative">
                <span class="pointer-events-none absolute inset-y-0 left-3 flex items-center text-slate-500">$</span>
                <input
                  v-model.number="maxPrice"
                  type="number"
                  min="0"
                  placeholder="max"
                  class="h-11 w-full rounded-md border border-white/10 bg-white/5 pl-8 pr-4 text-sm text-white placeholder:text-slate-500 transition-all duration-300 focus:border-cyan-500/40 focus:outline-none focus:ring-2 focus:ring-cyan-500/20"
                >
              </label>
            </div>
          </div>

          <button
            class="inline-flex h-10 w-full items-center justify-center gap-2 rounded-md border border-white/10 bg-white/5 px-4 text-sm font-medium text-slate-200 transition-colors hover:bg-white/7 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500"
            @click="resetFilters"
          >
            <Icon icon="rotateCcw" :size="14" />
            Reset filters
          </button>
        </div>
      </aside>

      <section class="min-w-0">
        <AsyncState
          v-if="pageError && !loading && models.length === 0"
          state="error"
          title="Unable to load models"
          :description="pageError"
          action-label="Try again"
          @action="fetchModels"
        />

        <div
          v-else-if="loading && models.length === 0"
          class="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3"
          aria-live="polite"
          aria-busy="true"
        >
          <ProviderModelCard
            v-for="index in 6"
            :key="index"
            id=""
            name=""
            provider=""
            :context-length="0"
            :supported-features="[]"
            loading
          />
        </div>

        <AsyncState
          v-else-if="filteredModels.length === 0"
          state="empty"
          :title="emptyTitle"
          :description="emptyDescription"
          :action-label="hasActiveFilters ? 'Reset filters' : ''"
          @action="resetFilters"
        />

        <div v-else class="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          <div
            v-for="model in filteredModels"
            :key="`${model.provider}-${model.id}`"
            class="space-y-3"
          >
            <ProviderModelCard
              :id="model.id"
              :name="model.name"
              :provider="getProviderName(model.provider)"
              :description="model.description"
              :context-length="model.contextWindow"
              :max-output-tokens="model.maxTokens"
              :supported-features="model.capabilities"
              :pricing="{
                promptCostPer1k: model.pricing.input / 1000,
                completionCostPer1k: model.pricing.output / 1000,
              }"
              @click="selectModel(model)"
            />

            <button
              class="inline-flex h-10 w-full items-center justify-center gap-2 rounded-md border border-cyan-500/20 bg-gradient-to-r from-cyan-500/14 to-sky-500/14 px-4 text-sm font-medium text-cyan-100 transition-all duration-300 hover:from-cyan-500/26 hover:to-sky-500/26 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500"
              @click="selectModel(model)"
            >
              <Icon icon="chatBubble" :size="14" />
              Use this model
            </button>
          </div>
        </div>
      </section>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import Icon from '../components/ui/Icon.vue'
import AsyncState from '../components/ui/AsyncState.vue'
import ProviderModelCard from '../components/providers/ModelCard.vue'
import { getUserFriendlyError } from '../utils/helpers'
import { useModels } from '../../composables/useApi'

definePageMeta({
  layout: 'default',
})

type Capability = 'chat' | 'vision' | 'code' | 'tools' | 'embedding' | 'image' | 'audio'

interface Provider {
  id: string
  name: string
  color: string
  icon: string
}

const { models, loading, error, fetchModels } = useModels()

const activeFilter = ref('all')
const searchQuery = ref('')
const sortBy = ref('featured')
const showSidebar = ref(true)
const selectedProviders = ref<string[]>([])
const selectedCapabilities = ref<string[]>([])
const minPrice = ref<number | null>(null)
const maxPrice = ref<number | null>(null)

const filterTabs = computed(() => [
  { value: 'all', label: 'All', icon: 'grid', count: null },
  { value: 'chat', label: 'Chat', icon: 'chatBubble', count: models.value.filter(model => model.capabilities.includes('chat')).length },
  { value: 'embedding', label: 'Embedding', icon: 'layers', count: models.value.filter(model => model.capabilities.includes('embedding')).length },
  { value: 'image', label: 'Image', icon: 'sparkles', count: models.value.filter(model => model.capabilities.includes('image')).length },
  { value: 'audio', label: 'Audio', icon: 'mic', count: models.value.filter(model => model.capabilities.includes('audio')).length },
])

const sortOptions = [
  { value: 'featured', label: 'Featured' },
  { value: 'price-low', label: 'Price: low to high' },
  { value: 'price-high', label: 'Price: high to low' },
  { value: 'context', label: 'Largest context' },
  { value: 'newest', label: 'Newest first' },
]

const providerPalette: Record<string, { color: string; icon: string; name: string }> = {
  anthropic: { color: '#d97757', icon: 'sparkles', name: 'Anthropic' },
  openai: { color: '#10a37f', icon: 'zap', name: 'OpenAI' },
  google: { color: '#4285f4', icon: 'search', name: 'Google' },
  ollama: { color: '#ff6b6b', icon: 'server', name: 'Ollama' },
  cohere: { color: '#d4a574', icon: 'alignLeft', name: 'Cohere' },
  fireworks: { color: '#f97316', icon: 'flame', name: 'Fireworks' },
  kimi: { color: '#818cf8', icon: 'moon', name: 'Kimi' },
}

const providers = computed<Provider[]>(() => {
  return [...new Set(models.value.map(model => model.provider))].map((providerId) => {
    const palette = providerPalette[providerId] || {
      color: '#94a3b8',
      icon: 'server',
      name: providerId.charAt(0).toUpperCase() + providerId.slice(1),
    }

    return {
      id: providerId,
      name: palette.name,
      color: palette.color,
      icon: palette.icon,
    }
  })
})

const capabilities = [
  { id: 'chat', label: 'Chat' },
  { id: 'vision', label: 'Vision' },
  { id: 'code', label: 'Code' },
  { id: 'tools', label: 'Tools' },
  { id: 'embedding', label: 'Embedding' },
]

const pageError = computed(() => {
  return error.value ? getUserFriendlyError(error.value, 'The model catalog could not be loaded.') : null
})

const hasActiveFilters = computed(() => {
  return activeFilter.value !== 'all' ||
    !!searchQuery.value.trim() ||
    selectedProviders.value.length > 0 ||
    selectedCapabilities.value.length > 0 ||
    minPrice.value !== null ||
    maxPrice.value !== null
})

const filteredModels = computed(() => {
  let result = models.value

  if (searchQuery.value.trim()) {
    const query = searchQuery.value.toLowerCase()
    result = result.filter(model =>
      model.name.toLowerCase().includes(query) ||
      model.description.toLowerCase().includes(query) ||
      model.provider.toLowerCase().includes(query)
    )
  }

  if (activeFilter.value !== 'all') {
    result = result.filter(model => model.capabilities.includes(activeFilter.value))
  }

  if (selectedProviders.value.length > 0) {
    result = result.filter(model => selectedProviders.value.includes(model.provider))
  }

  if (selectedCapabilities.value.length > 0) {
    result = result.filter(model =>
      selectedCapabilities.value.every(capability => model.capabilities.includes(capability))
    )
  }

  if (minPrice.value !== null) {
    result = result.filter(model => model.pricing.input >= minPrice.value)
  }

  if (maxPrice.value !== null) {
    result = result.filter(model => model.pricing.input <= maxPrice.value)
  }

  switch (sortBy.value) {
    case 'price-low':
      return [...result].sort((a, b) => a.pricing.input - b.pricing.input)
    case 'price-high':
      return [...result].sort((a, b) => b.pricing.input - a.pricing.input)
    case 'context':
      return [...result].sort((a, b) => b.contextWindow - a.contextWindow)
    case 'newest':
      return [...result].reverse()
    default:
      return result
  }
})

const emptyTitle = computed(() => {
  if (models.value.length === 0) return 'No models available'
  return 'No models match these filters'
})

const emptyDescription = computed(() => {
  if (models.value.length === 0) {
    return 'Connect a provider or retry the catalog sync to populate available models.'
  }

  return 'Adjust the selected providers, capabilities, or pricing range to broaden the result set.'
})

function getProviderName(providerId: string): string {
  return providers.value.find(provider => provider.id === providerId)?.name || providerId
}

function getProviderCount(providerId: string): number {
  return models.value.filter(model => model.provider === providerId).length
}

function toggleCapability(capabilityId: string) {
  const index = selectedCapabilities.value.indexOf(capabilityId)

  if (index > -1) {
    selectedCapabilities.value.splice(index, 1)
  } else {
    selectedCapabilities.value.push(capabilityId)
  }
}

function resetFilters() {
  activeFilter.value = 'all'
  searchQuery.value = ''
  sortBy.value = 'featured'
  selectedProviders.value = []
  selectedCapabilities.value = []
  minPrice.value = null
  maxPrice.value = null
}

function selectModel(model: { id: string; provider: string }) {
  navigateTo(`/chat?model=${model.provider}/${model.id}`)
}

onMounted(() => {
  fetchModels()
})
</script>
