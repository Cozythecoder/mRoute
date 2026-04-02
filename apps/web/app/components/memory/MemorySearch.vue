<script setup lang="ts">
import { ref, computed } from 'vue'
import {
  Primitive,
  AccordionRoot,
  AccordionItem,
  AccordionHeader,
  AccordionTrigger,
  AccordionContent
} from 'reka-ui'
import RekaInput from '../reka/RekaInput.vue'
import RekaButton from '../reka/RekaButton.vue'
import MemoryCard from './MemoryCard.vue'
import type { MemorySearchResult, Memory, MemorySource, MemoryType, MemoryStatus } from '@mroute/core'

interface Props {
  projectPath?: string
}

const props = defineProps<Props>()

const query = ref('')
const loading = ref(false)
const results = ref<MemorySearchResult[]>([])
const hasSearched = ref(false)
const recentSearches = ref<string[]>([])
const selectedMemory = ref<Memory | null>(null)

const selectedSources = ref<MemorySource[]>([])
const selectedTypes = ref<MemoryType[]>([])
const selectedStatus = ref<MemoryStatus[]>([])

const sourceOptions: { value: MemorySource; label: string }[] = [
  { value: 'session', label: 'Session' },
  { value: 'durable', label: 'Durable' },
  { value: 'team', label: 'Team' }
]

const typeOptions: { value: MemoryType; label: string }[] = [
  { value: 'user', label: 'User' },
  { value: 'feedback', label: 'Feedback' },
  { value: 'project', label: 'Project' },
  { value: 'reference', label: 'Reference' },
  { value: 'auto', label: 'Auto' },
  { value: 'manual', label: 'Manual' }
]

const statusOptions: { value: MemoryStatus; label: string }[] = [
  { value: 'active', label: 'Active' },
  { value: 'archived', label: 'Archived' },
  { value: 'promoted', label: 'Promoted' },
  { value: 'synced', label: 'Synced' }
]

const hasResults = computed(() => results.value.length > 0)

const performSearch = async () => {
  if (!query.value.trim()) return

  loading.value = true
  hasSearched.value = true

  try {
    const params = new URLSearchParams()
    params.append('q', query.value)
    if (props.projectPath) params.append('project', props.projectPath)
    if (selectedSources.value.length > 0) params.append('sources', selectedSources.value.join(','))
    if (selectedTypes.value.length > 0) params.append('types', selectedTypes.value.join(','))
    if (selectedStatus.value.length > 0) params.append('status', selectedStatus.value.join(','))
    params.append('limit', '20')

    const response = await fetch(`/api/memory/search?${params}`)
    const data = await response.json()
    results.value = data.results || []

    if (!recentSearches.value.includes(query.value)) {
      recentSearches.value.unshift(query.value)
      if (recentSearches.value.length > 5) {
        recentSearches.value = recentSearches.value.slice(0, 5)
      }
    }
  } catch (error) {
    console.error('Failed to search:', error)
  } finally {
    loading.value = false
  }
}

const clearSearch = () => {
  query.value = ''
  results.value = []
  hasSearched.value = false
  selectedMemory.value = null
}

const toggleFilter = (type: 'sources' | 'types' | 'status', value: string) => {
  if (type === 'sources') {
    const arr = selectedSources.value
    const index = arr.indexOf(value as MemorySource)
    if (index > -1) {
      arr.splice(index, 1)
    } else {
      arr.push(value as MemorySource)
    }
  } else if (type === 'types') {
    const arr = selectedTypes.value
    const index = arr.indexOf(value as MemoryType)
    if (index > -1) {
      arr.splice(index, 1)
    } else {
      arr.push(value as MemoryType)
    }
  } else {
    const arr = selectedStatus.value
    const index = arr.indexOf(value as MemoryStatus)
    if (index > -1) {
      arr.splice(index, 1)
    } else {
      arr.push(value as MemoryStatus)
    }
  }
}

const isFilterActive = (type: 'sources' | 'types' | 'status', value: string): boolean => {
  if (type === 'sources') {
    return selectedSources.value.includes(value as MemorySource)
  } else if (type === 'types') {
    return selectedTypes.value.includes(value as MemoryType)
  } else {
    return selectedStatus.value.includes(value as MemoryStatus)
  }
}

const selectMemory = (memory: Memory) => {
  selectedMemory.value = selectedMemory.value?.id === memory.id ? null : memory
}

const copyToClipboard = async (text: string) => {
  await navigator.clipboard.writeText(text)
}

const deleteMemory = async (memory: Memory) => {
  if (!confirm('Delete this memory?')) return

  try {
    const params = new URLSearchParams()
    if (props.projectPath) params.append('project', props.projectPath)

    const response = await fetch(`/api/memory/${memory.id}?${params}`, {
      method: 'DELETE'
    })

    if (response.ok) {
      results.value = results.value.filter(r => r.memory.id !== memory.id)
      if (selectedMemory.value?.id === memory.id) {
        selectedMemory.value = null
      }
    }
  } catch (error) {
    console.error('Failed to delete:', error)
  }
}
</script>

<template>
  <div class="h-full">
    <!-- Search Header -->
    <div class="flex items-center justify-between mb-6">
      <div class="flex items-center gap-3">
        <div class="w-10 h-10 rounded-xl bg-surface-secondary border border-border flex items-center justify-center">
          <svg class="w-5 h-5 text-accent-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
        </div>
        <div>
          <h3 class="text-lg font-semibold text-text-primary">Search Memories</h3>
          <p class="text-sm text-text-tertiary">Find memories across all sources</p>
        </div>
      </div>
    </div>

    <!-- Search Input -->
    <div class="mb-6">
      <div class="flex gap-3">
        <RekaInput
          v-model="query"
          placeholder="Search memories..."
          size="lg"
          class="flex-1"
          icon-left="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
          @keydown.enter="performSearch"
        />
        <RekaButton
          variant="primary"
          size="lg"
          :loading="loading"
          @click="performSearch"
        >
          <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M14 5l7 7m0 0l-7 7m7-7H3" />
          </svg>
        </RekaButton>
      </div>

      <!-- Filters Accordion -->
      <AccordionRoot type="multiple" class="mt-3">
        <AccordionItem value="filters" class="border border-border rounded-xl bg-surface-secondary overflow-hidden">
          <AccordionHeader>
            <AccordionTrigger class="flex items-center justify-between w-full px-4 py-3 text-sm text-text-secondary hover:text-text-primary transition-colors">
              <div class="flex items-center gap-2">
                <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z" />
                </svg>
                Filters
                <span v-if="selectedSources.length + selectedTypes.length + selectedStatus.length > 0" class="px-1.5 py-0.5 text-xs bg-accent-primary/10 text-accent-primary rounded">
                  {{ selectedSources.length + selectedTypes.length + selectedStatus.length }}
                </span>
              </div>
              <svg class="w-4 h-4 transition-transform duration-200" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7" />
              </svg>
            </AccordionTrigger>
          </AccordionHeader>
          <AccordionContent class="px-4 pb-4">
            <div class="grid grid-cols-3 gap-4">
              <!-- Sources -->
              <div>
                <p class="text-xs font-medium text-text-secondary mb-2">Source</p>
                <div class="space-y-1.5">
                  <button
                    v-for="opt in sourceOptions"
                    :key="opt.value"
                    :class="[
                      'w-full text-left px-3 py-1.5 text-sm rounded-lg transition-colors',
                      isFilterActive('sources', opt.value)
                        ? 'bg-accent-primary/10 text-accent-primary'
                        : 'text-text-secondary hover:bg-surface-tertiary'
                    ]"
                    @click="toggleFilter('sources', opt.value)"
                  >
                    <span class="flex items-center justify-between">
                      {{ opt.label }}
                      <svg v-if="isFilterActive('sources', opt.value)" class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
                      </svg>
                    </span>
                  </button>
                </div>
              </div>

              <!-- Types -->
              <div>
                <p class="text-xs font-medium text-text-secondary mb-2">Type</p>
                <div class="space-y-1.5">
                  <button
                    v-for="opt in typeOptions"
                    :key="opt.value"
                    :class="[
                      'w-full text-left px-3 py-1.5 text-sm rounded-lg transition-colors',
                      isFilterActive('types', opt.value)
                        ? 'bg-accent-primary/10 text-accent-primary'
                        : 'text-text-secondary hover:bg-surface-tertiary'
                    ]"
                    @click="toggleFilter('types', opt.value)"
                  >
                    <span class="flex items-center justify-between">
                      {{ opt.label }}
                      <svg v-if="isFilterActive('types', opt.value)" class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
                      </svg>
                    </span>
                  </button>
                </div>
              </div>

              <!-- Status -->
              <div>
                <p class="text-xs font-medium text-text-secondary mb-2">Status</p>
                <div class="space-y-1.5">
                  <button
                    v-for="opt in statusOptions"
                    :key="opt.value"
                    :class="[
                      'w-full text-left px-3 py-1.5 text-sm rounded-lg transition-colors',
                      isFilterActive('status', opt.value)
                        ? 'bg-accent-primary/10 text-accent-primary'
                        : 'text-text-secondary hover:bg-surface-tertiary'
                    ]"
                    @click="toggleFilter('status', opt.value)"
                  >
                    <span class="flex items-center justify-between">
                      {{ opt.label }}
                      <svg v-if="isFilterActive('status', opt.value)" class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
                      </svg>
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </AccordionContent>
        </AccordionItem>
      </AccordionRoot>

      <!-- Recent Searches -->
      <div v-if="recentSearches.length > 0 && !hasSearched" class="mt-3 flex items-center gap-2 flex-wrap">
        <span class="text-xs text-text-tertiary">Recent:</span>
        <button
          v-for="search in recentSearches"
          :key="search"
          class="px-2 py-1 text-xs rounded-md bg-surface-secondary text-text-secondary hover:text-text-primary hover:bg-surface-tertiary transition-colors"
          @click="query = search; performSearch()"
        >
          {{ search }}
        </button>
      </div>
    </div>

    <!-- Results -->
    <div v-if="hasSearched">
      <!-- Result Header -->
      <div v-if="hasResults" class="flex items-center justify-between mb-4">
        <p class="text-sm text-text-secondary">
          <span class="font-medium text-text-primary">{{ results.length }}</span>
          result{{ results.length === 1 ? '' : 's' }}
          <span v-if="query" class="text-text-tertiary"> for "{{ query }}"</span>
        </p>
        <button
          class="text-xs text-accent-primary hover:text-accent-primary/80 transition-colors"
          @click="clearSearch"
        >
          Clear results
        </button>
      </div>

      <!-- Loading -->
      <div v-if="loading" class="flex justify-center py-12">
        <div class="animate-spin">
          <svg class="w-8 h-8 text-accent-primary" fill="none" viewBox="0 0 24 24">
            <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
            <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
          </svg>
        </div>
      </div>

      <!-- No Results -->
      <div v-else-if="!hasResults" class="flex flex-col items-center justify-center py-12 text-center">
        <div class="w-16 h-16 rounded-2xl bg-surface-secondary border border-border flex items-center justify-center mb-4">
          <svg class="w-8 h-8 text-text-tertiary" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M9.172 16.172a4 4 0 015.656 0M9 10h.01M15 10h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
        </div>
        <h3 class="text-base font-medium text-text-primary mb-1">No results found</h3>
        <p class="text-sm text-text-tertiary">Try adjusting your search or filters</p>
      </div>

      <!-- Results List -->
      <div v-else class="space-y-3">
        <div
          v-for="result in results"
          :key="result.memory.id"
          class="group"
        >
          <MemoryCard
            :memory="result.memory"
            :selected="selectedMemory?.id === result.memory.id"
            @select="selectMemory"
            @delete="deleteMemory"
          />

          <!-- Highlights -->
          <div v-if="result.highlights?.length && selectedMemory?.id === result.memory.id" class="mt-2 ml-4 pl-4 border-l-2 border-accent-primary/30 space-y-2">
            <div
              v-for="(highlight, i) in result.highlights"
              :key="i"
              class="text-sm text-text-secondary"
            >
              ...<span class="text-accent-primary">{{ highlight }}</span>...
            </div>
          </div>

          <!-- Match Score -->
          <div v-if="result.score > 0.8" class="mt-1 ml-4">
            <span class="text-xs text-emerald-400 font-medium">
              {{ Math.round(result.score * 100) }}% match
            </span>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
