<script setup lang="ts">
import {
  ComboboxRoot,
  ComboboxInput,
  ComboboxAnchor,
  ComboboxContent,
  ComboboxViewport,
  ComboboxGroup,
  ComboboxLabel,
  ComboboxItem,
  ComboboxItemIndicator,
  ComboboxSeparator,
  DialogRoot,
  DialogTrigger,
  DialogPortal,
  DialogOverlay,
  DialogContent,
  DialogTitle,
  VisuallyHidden,
  TagsInputRoot,
  TagsInputInput,
  TagsInputItem,
  TagsInputItemText,
  TagsInputItemDelete,
  TabsRoot,
  TabsList,
  TabsTrigger,
  TabsContent,
} from 'reka-ui'
import { ref, computed, watch, nextTick, onMounted } from 'vue'
import SearchInput from './SearchInput.vue'
import SearchFilters from './SearchFilters.vue'
import FileSearchResults from './FileSearchResults.vue'
import ContentSearchResults from './ContentSearchResults.vue'
import ToolSearchResults from './ToolSearchResults.vue'
import SearchResultItem from './SearchResultItem.vue'

interface SearchType {
  value: SearchableType
  label: string
  icon: string
  color: string
}

type SearchableType = 'file' | 'activity' | 'workflow' | 'workflow_run' | 'chat' | 'provider'

interface SearchDocument {
  id: string
  type: SearchableType
  title: string
  path?: string
  timestamp: number
  metadata: {
    extension?: string
    size?: number
    language?: string
    status?: string
    activityType?: string
    workflowName?: string
    providerName?: string
    model?: string
  }
  score: number
  highlights?: string[]
}

interface SearchFacets {
  types: Record<string, number>
  statuses: Record<string, number>
  extensions: Record<string, number>
  languages: Record<string, number>
  providers: Record<string, number>
  dates: Record<string, number>
}

interface SearchResponse {
  success: boolean
  query: string
  documents: SearchDocument[]
  total: number
  facets?: SearchFacets
  timing: {
    indexSize: number
    searchTime: number
  }
  pagination: {
    limit: number
    offset: number
    hasMore: boolean
  }
}

const searchTypes: SearchType[] = [
  { value: 'file', label: 'Files', icon: 'M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z', color: 'text-accent-primary' },
  { value: 'activity', label: 'Activity', icon: 'M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z', color: 'text-status-info' },
  { value: 'workflow', label: 'Workflows', icon: 'M19.428 15.428a2 2 0 00-1.022-.547l-2.387-.477a6 6 0 00-3.86.517l-.318.158a6 6 0 01-3.86.517L6.05 15.21a2 2 0 00-1.806.547M8 4h8l-1 1v5.172a2 2 0 00.586 1.414l5 5c1.26 1.26.367 3.414-1.415 3.414H4.828c-1.782 0-2.674-2.154-1.414-3.414l5-5A2 2 0 009 10.172V5L8 4z', color: 'text-status-success' },
  { value: 'workflow_run', label: 'Runs', icon: 'M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z M21 12a9 9 0 11-18 0 9 9 0 0118 0z', color: 'text-status-warning' },
  { value: 'chat', label: 'Chat', icon: 'M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z', color: 'text-accent-secondary' },
  { value: 'provider', label: 'Providers', icon: 'M19.428 15.428a2 2 0 00-1.022-.547l-2.387-.477a6 6 0 00-3.86.517l-.318.158a6 6 0 01-3.86.517L6.05 15.21a2 2 0 00-1.806.547M8 4h8l-1 1v5.172a2 2 0 00.586 1.414l5 5c1.26 1.26.367 3.414-1.415 3.414H4.828c-1.782 0-2.674-2.154-1.414-3.414l5-5A2 2 0 009 10.172V5L8 4z', color: 'text-status-info' },
]

interface Props {
  placeholder?: string
  shortcut?: string
  open?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  placeholder: 'Search files, workflows, activity... (try: type:file status:error)',
  shortcut: '⌘K',
})

const emit = defineEmits<{
  'update:open': [value: boolean]
  select: [item: SearchDocument]
  close: []
}>()

const dialogOpen = computed({
  get: () => props.open,
  set: (val) => emit('update:open', val),
})

// Search state
const searchQuery = ref('')
const selectedTypes = ref<SearchableType[]>(['file', 'activity', 'workflow'])
const isLoading = ref(false)
const selectedIndex = ref(0)
const results = ref<SearchDocument[]>([])
const facets = ref<SearchFacets | undefined>()
const totalResults = ref(0)
const searchTime = ref(0)
const hasMore = ref(false)

// Filters
const activeFilters = ref<string[]>([])
const statusFilter = ref<string | null>(null)
const dateFilter = ref<string | null>(null)

// Pagination
const currentOffset = ref(0)
const resultsPerPage = 20

// Debounced search
let searchTimeout: ReturnType<typeof setTimeout> | null = null

const hasResults = computed(() => results.value.length > 0)
const hasActiveFilters = computed(() => activeFilters.value.length > 0 || statusFilter.value !== null)

// Group results by type
const groupedResults = computed(() => {
  const groups: Record<string, SearchDocument[]> = {}

  for (const doc of results.value) {
    if (!groups[doc.type]) {
      groups[doc.type] = []
    }
    groups[doc.type]!.push(doc)
  }

  return groups
})

// Watch for keyboard shortcut
onMounted(() => {
  const handleKeydown = (e: KeyboardEvent) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
      e.preventDefault()
      dialogOpen.value = true
    }
  }

  window.addEventListener('keydown', handleKeydown)
  return () => window.removeEventListener('keydown', handleKeydown)
})

// Execute search
async function performSearch(offset = 0, append = false) {
  if (!searchQuery.value.trim() && activeFilters.value.length === 0) {
    clearResults()
    return
  }

  isLoading.value = true
  currentOffset.value = offset

  try {
    // Build query with filters
    let queryString = searchQuery.value

    // Add type filters
    if (selectedTypes.value.length > 0 && !queryString.includes('type:')) {
      // If only one type selected, add as filter
      if (selectedTypes.value.length === 1) {
        queryString = `type:${selectedTypes.value[0]} ${queryString}`
      }
    }

    // Add status filter
    if (statusFilter.value && !queryString.includes('status:')) {
      queryString = `${queryString} status:${statusFilter.value}`
    }

    const response = await $fetch<SearchResponse>('/api/search', {
      query: {
        q: queryString.trim(),
        type: selectedTypes.value.join(','),
        limit: resultsPerPage,
        offset,
        facets: 'true',
      },
    })

    if (append) {
      results.value.push(...response.documents)
    } else {
      results.value = response.documents
    }

    facets.value = response.facets
    totalResults.value = response.total
    searchTime.value = response.timing.searchTime
    hasMore.value = response.pagination.hasMore

    // Update selected index
    if (!append) {
      selectedIndex.value = 0
    }
  } catch (error) {
    console.error('Search failed:', error)
    if (!append) {
      results.value = []
      totalResults.value = 0
    }
  } finally {
    isLoading.value = false
  }
}

// Debounced search trigger
function triggerSearch() {
  if (searchTimeout) {
    clearTimeout(searchTimeout)
  }

  searchTimeout = setTimeout(() => {
    performSearch(0, false)
  }, 150) // 150ms debounce
}

// Watch for query changes
watch(searchQuery, () => {
  triggerSearch()
})

// Watch for type changes
watch(selectedTypes, () => {
  if (searchQuery.value || hasActiveFilters.value) {
    triggerSearch()
  }
}, { deep: true })

// Watch for filter changes
watch([activeFilters, statusFilter], () => {
  if (searchQuery.value || hasActiveFilters.value) {
    triggerSearch()
  }
}, { deep: true })

function clearSearch() {
  searchQuery.value = ''
  clearResults()
}

function clearResults() {
  results.value = []
  facets.value = undefined
  totalResults.value = 0
  selectedIndex.value = 0
  hasMore.value = false
}

function clearFilters() {
  activeFilters.value = []
  statusFilter.value = null
  dateFilter.value = null
  if (searchQuery.value) {
    triggerSearch()
  }
}

function onSelect(item: SearchDocument) {
  emit('select', item)
  close()
}

function close() {
  dialogOpen.value = false
  emit('close')
}

function handleKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    close()
    return
  }

  if (!hasResults.value) return

  // Navigation
  if (event.key === 'ArrowDown') {
    event.preventDefault()
    selectedIndex.value = Math.min(selectedIndex.value + 1, results.value.length - 1)
  } else if (event.key === 'ArrowUp') {
    event.preventDefault()
    selectedIndex.value = Math.max(selectedIndex.value - 1, 0)
  } else if (event.key === 'Enter') {
    event.preventDefault()
    const selected = results.value[selectedIndex.value]
    if (selected) {
      onSelect(selected)
    }
  } else if (event.key === 'PageDown') {
    event.preventDefault()
    if (hasMore.value && !isLoading.value) {
      loadMore()
    }
  }
}

async function loadMore() {
  if (!hasMore.value || isLoading.value) return

  const newOffset = currentOffset.value + resultsPerPage
  await performSearch(newOffset, true)
}

function formatRelativeTime(timestamp: number): string {
  const now = Date.now()
  const diff = now - timestamp
  const seconds = Math.floor(diff / 1000)
  const minutes = Math.floor(seconds / 60)
  const hours = Math.floor(minutes / 60)
  const days = Math.floor(hours / 24)

  if (days > 0) return `${days}d ago`
  if (hours > 0) return `${hours}h ago`
  if (minutes > 0) return `${minutes}m ago`
  return 'just now'
}

function getTypeIcon(type: SearchableType): string {
  return searchTypes.find(t => t.value === type)?.icon || ''
}

function getTypeColor(type: SearchableType): string {
  return searchTypes.find(t => t.value === type)?.color || 'text-text-tertiary'
}

function getTypeLabel(type: SearchableType): string {
  return searchTypes.find(t => t.value === type)?.label || type
}

function toggleType(type: SearchableType) {
  const index = selectedTypes.value.indexOf(type)
  if (index > -1) {
    if (selectedTypes.value.length > 1) {
      selectedTypes.value.splice(index, 1)
    }
  } else {
    selectedTypes.value.push(type)
  }
}

function isTypeSelected(type: SearchableType): boolean {
  return selectedTypes.value.includes(type)
}

// Expose methods
const searchInputRef = ref<InstanceType<typeof SearchInput> | null>(null)

defineExpose({
  focus: () => searchInputRef.value?.focus(),
  clear: clearSearch,
  setType: (type: SearchableType) => { selectedTypes.value = [type] },
})
</script>

<template>
  <DialogRoot v-model:open="dialogOpen">
    <DialogTrigger as-child>
      <slot name="trigger">
        <button
          class="flex items-center gap-2 px-3 py-2 rounded-lg bg-surface-secondary border border-border text-text-secondary hover:text-text-primary hover:border-text-tertiary transition-all"
        >
          <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
          <span class="text-sm">Search...</span>
          <kbd class="ml-2 px-1.5 py-0.5 text-xs rounded bg-surface-tertiary text-text-tertiary border border-border">{{ shortcut }}</kbd>
        </button>
      </slot>
    </DialogTrigger>

    <DialogPortal>
      <DialogOverlay
        class="fixed inset-0 z-50 bg-surface-primary/80 backdrop-blur-sm data-[state=open]:animate-fadeIn data-[state=closed]:animate-fadeOut"
        @click="close"
      />
      <DialogContent
        class="fixed left-1/2 top-[10%] -translate-x-1/2 z-50 w-full max-w-3xl p-0 bg-surface-secondary border border-border rounded-xl shadow-2xl overflow-hidden data-[state=open]:animate-zoomIn data-[state=closed]:animate-zoomOut focus:outline-none"
        @keydown="handleKeydown"
      >
        <VisuallyHidden>
          <DialogTitle>Search Panel</DialogTitle>
        </VisuallyHidden>

        <!-- Search Header -->
        <div class="border-b border-border">
          <!-- Search Input -->
          <div class="p-4">
            <div class="relative">
              <span class="absolute left-3 top-1/2 -translate-y-1/2 text-text-tertiary pointer-events-none">
                <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
              </span>
              <input
                ref="searchInputRef"
                v-model="searchQuery"
                type="text"
                :placeholder="placeholder"
                class="w-full pl-10 pr-20 py-3 bg-surface-tertiary/50 border border-border rounded-lg text-text-primary placeholder:text-text-tertiary focus:outline-none focus:ring-2 focus:ring-accent-primary/50 focus:border-accent-primary transition-all"
              >
              <div class="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-2">
                <!-- Loading Spinner -->
                <svg
                  v-if="isLoading"
                  class="w-4 h-4 animate-spin text-text-tertiary"
                  fill="none"
                  viewBox="0 0 24 24"
                >
                  <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                  <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                </svg>

                <!-- Clear Button -->
                <button
                  v-if="searchQuery"
                  class="p-1 rounded-md text-text-tertiary hover:text-text-primary hover:bg-surface-tertiary transition-colors"
                  @click="clearSearch"
                >
                  <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>
            </div>
          </div>

          <!-- Type Filters -->
          <div class="px-4 pb-3">
            <div class="flex flex-wrap gap-1.5">
              <button
                v-for="type in searchTypes"
                :key="type.value"
                class="flex items-center gap-1.5 px-2.5 py-1.5 text-xs rounded-md border transition-all"
                :class="[
                  isTypeSelected(type.value)
                    ? 'bg-accent-primary/10 border-accent-primary/50 text-accent-primary'
                    : 'bg-surface-tertiary/50 border-transparent text-text-secondary hover:text-text-primary hover:bg-surface-tertiary'
                ]"
                @click="toggleType(type.value)"
              >
                <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" :d="type.icon" />
                </svg>
                {{ type.label }}
                <span
                  v-if="facets?.types[type.value]"
                  class="ml-1 px-1 py-0.5 text-[10px] rounded-full bg-surface-primary text-text-tertiary"
                >
                  {{ facets.types[type.value] }}
                </span>
              </button>
            </div>
          </div>

          <!-- Facet Filters -->
          <div v-if="facets && hasResults" class="px-4 pb-3 border-t border-border/50 pt-3">
            <div class="flex items-center gap-4 overflow-x-auto scrollbar-hide">
              <!-- Status Filter -->
              <div v-if="Object.keys(facets.statuses).length > 0" class="flex items-center gap-2">
                <span class="text-xs text-text-tertiary">Status:</span>
                <div class="flex gap-1">
                  <button
                    v-for="(count, status) in facets.statuses"
                    :key="status"
                    class="px-2 py-1 text-xs rounded-md transition-colors"
                    :class="statusFilter === status
                      ? 'bg-accent-primary/20 text-accent-primary border border-accent-primary/30'
                      : 'bg-surface-tertiary/50 text-text-secondary hover:bg-surface-tertiary border border-transparent'"
                    @click="statusFilter = statusFilter === status ? null : status"
                  >
                    {{ status }}
                    <span class="text-text-tertiary">({{ count }})</span>
                  </button>
                </div>
              </div>

              <!-- Extension Filter (for files) -->
              <div v-if="Object.keys(facets.extensions).length > 0 && selectedTypes.includes('file')" class="flex items-center gap-2">
                <span class="text-xs text-text-tertiary">Ext:</span>
                <div class="flex gap-1">
                  <button
                    v-for="([ext, count], index) in Object.entries(facets.extensions).slice(0, 5)"
                    :key="`${ext}-${index}`"
                    class="px-2 py-1 text-xs rounded-md bg-surface-tertiary/50 text-text-secondary hover:bg-surface-tertiary transition-colors"
                  >
                    .{{ ext }}
                    <span class="text-text-tertiary">({{ count }})</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- Results Area -->
        <div class="max-h-[60vh] overflow-y-auto scrollbar-thin">
          <!-- Loading State -->
          <div v-if="isLoading && results.length === 0" class="p-8 text-center">
            <div class="inline-flex items-center gap-2 text-text-tertiary">
              <svg class="w-5 h-5 animate-spin" fill="none" viewBox="0 0 24 24">
                <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
              </svg>
              <span class="text-sm">Searching...</span>
            </div>
          </div>

          <!-- Empty State -->
          <div v-else-if="searchQuery && !hasResults" class="p-8 text-center">
            <svg class="w-12 h-12 mx-auto mb-3 text-text-tertiary/50" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
            <p class="text-sm text-text-secondary">No results found for "{{ searchQuery }}"</p>
            <p v-if="hasActiveFilters" class="text-xs text-text-tertiary mt-2">
              Try clearing your filters
            </p>
          </div>

          <!-- Help State -->
          <div v-else-if="!searchQuery" class="p-6">
            <div class="grid grid-cols-2 gap-6">
              <div class="space-y-3">
                <h4 class="text-xs font-semibold text-text-secondary uppercase tracking-wider">Search Types</h4>
                <ul class="space-y-2">
                  <li class="flex items-center gap-2 text-sm text-text-tertiary">
                    <span class="w-2 h-2 rounded-full bg-accent-primary"></span>
                    Files - Fuzzy search file paths and content
                  </li>
                  <li class="flex items-center gap-2 text-sm text-text-tertiary">
                    <span class="w-2 h-2 rounded-full bg-status-info"></span>
                    Activity - System and user actions
                  </li>
                  <li class="flex items-center gap-2 text-sm text-text-tertiary">
                    <span class="w-2 h-2 rounded-full bg-status-success"></span>
                    Workflows - Automation definitions
                  </li>
                  <li class="flex items-center gap-2 text-sm text-text-tertiary">
                    <span class="w-2 h-2 rounded-full bg-status-warning"></span>
                    Runs - Workflow executions
                  </li>
                </ul>
              </div>
              <div class="space-y-3">
                <h4 class="text-xs font-semibold text-text-secondary uppercase tracking-wider">Search Syntax</h4>
                <ul class="space-y-2">
                  <li class="flex items-center gap-2 text-sm text-text-tertiary font-mono text-xs">
                    <span class="text-accent-primary">type:file</span>
                    <span>Filter by type</span>
                  </li>
                  <li class="flex items-center gap-2 text-sm text-text-tertiary font-mono text-xs">
                    <span class="text-accent-primary">status:error</span>
                    <span>Filter by status</span>
                  </li>
                  <li class="flex items-center gap-2 text-sm text-text-tertiary font-mono text-xs">
                    <span class="text-accent-primary">ext:ts</span>
                    <span>Filter by extension</span>
                  </li>
                  <li class="flex items-center gap-2 text-sm text-text-tertiary font-mono text-xs">
                    <span class="text-accent-primary">provider:anthropic</span>
                    <span>Filter by provider</span>
                  </li>
                </ul>
              </div>
            </div>
          </div>

          <!-- Results -->
          <div v-else class="divide-y divide-border">
            <div
              v-for="(doc, index) in results"
              :key="doc.id"
              class="group cursor-pointer transition-colors"
              :class="index === selectedIndex ? 'bg-accent-primary/10' : 'hover:bg-surface-tertiary/30'"
              @click="onSelect(doc)"
              @mouseenter="selectedIndex = index"
            >
              <SearchResultItem
                :document="doc"
                :query="searchQuery"
                :selected="index === selectedIndex"
              />
            </div>

            <!-- Load More -->
            <div v-if="hasMore" class="p-4 text-center">
              <button
                class="px-4 py-2 text-sm text-accent-primary hover:bg-accent-primary/10 rounded-lg transition-colors"
                :disabled="isLoading"
                @click="loadMore"
              >
                <span v-if="isLoading">Loading...</span>
                <span v-else>Load more results</span>
              </button>
            </div>
          </div>
        </div>

        <!-- Footer -->
        <div class="flex items-center justify-between px-4 py-3 bg-surface-primary border-t border-border text-xs text-text-tertiary">
          <div class="flex items-center gap-4">
            <span v-if="hasResults">{{ totalResults }} results</span>
            <span v-if="searchTime > 0">({{ searchTime.toFixed(1) }}ms)</span>
            <span v-if="facets" class="flex items-center gap-1">
              <span class="w-1.5 h-1.5 rounded-full bg-accent-primary"></span>
              Indexed
            </span>
          </div>
          <div class="flex items-center gap-3">
            <span class="flex items-center gap-1">
              <kbd class="px-1 py-0.5 rounded bg-surface-tertiary border border-border">↑↓</kbd>
              to navigate
            </span>
            <span class="flex items-center gap-1">
              <kbd class="px-1 py-0.5 rounded bg-surface-tertiary border border-border">Enter</kbd>
              to select
            </span>
            <span class="flex items-center gap-1">
              <kbd class="px-1 py-0.5 rounded bg-surface-tertiary border border-border">Esc</kbd>
              to close
            </span>
          </div>
        </div>
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>

<style scoped>
:deep(.animate-fadeIn) {
  animation: fadeIn 0.2s ease-out;
}

:deep(.animate-fadeOut) {
  animation: fadeOut 0.2s ease-out;
}

:deep(.animate-zoomIn) {
  animation: zoomIn 0.2s ease-out;
}

:deep(.animate-zoomOut) {
  animation: zoomOut 0.2s ease-out;
}

@keyframes fadeIn {
  from { opacity: 0; }
  to { opacity: 1; }
}

@keyframes fadeOut {
  from { opacity: 1; }
  to { opacity: 0; }
}

@keyframes zoomIn {
  from { opacity: 0; transform: translate(-50%, -48%) scale(0.96); }
  to { opacity: 1; transform: translate(-50%, -50%) scale(1); }
}

@keyframes zoomOut {
  from { opacity: 1; transform: translate(-50%, -50%) scale(1); }
  to { opacity: 0; transform: translate(-50%, -48%) scale(0.96); }
}

.scrollbar-hide {
  -ms-overflow-style: none;
  scrollbar-width: none;
}
.scrollbar-hide::-webkit-scrollbar {
  display: none;
}
</style>
