<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import {
  TabsRoot,
  TabsList,
  TabsTrigger,
  TabsContent,
  AccordionRoot,
  AccordionItem,
  AccordionTrigger,
  AccordionContent,
  TooltipRoot,
  TooltipTrigger,
  TooltipContent,
  TooltipProvider,
  CheckboxRoot,
  CheckboxIndicator
} from 'reka-ui'
import RekaButton from '../reka/RekaButton.vue'
import RekaInput from '../reka/RekaInput.vue'

interface GrepMatch {
  path: string
  line: number
  column: number
  content: string
  context: {
    before: string[]
    after: string[]
  }
}

interface GlobSearchResponse {
  success: boolean
  matches: string[]
  total: number
  truncated: boolean
}

interface GrepPagination {
  offset: number
  limit: number
  hasMore: boolean
}

interface GrepSearchResponse {
  success: boolean
  matches: GrepMatch[]
  total: number
  truncated: boolean
  pagination: GrepPagination
}

const emit = defineEmits<{
  open: [path: string, line?: number]
  close: []
}>()

// State
const searchMode = ref<'glob' | 'content'>('content')
const searchQuery = ref('')
const loading = ref(false)
const hasSearched = ref(false)

// Options
const options = ref({
  caseSensitive: false,
  wholeWord: false,
  regex: false,
  glob: ''
})

// Glob results
const globResults = ref<string[]>([])
const globTruncated = ref(false)
const selectedResults = ref<Set<string>>(new Set())

// Grep results
const grepResults = ref<GrepMatch[]>([])
const grepTotal = ref(0)
const grepTruncated = ref(false)
const pagination = ref({
  offset: 0,
  limit: 50,
  hasMore: false
})

// Computed
const searchModes = [
  { label: 'Files', value: 'glob' },
  { label: 'Content', value: 'content' }
]

const placeholder = computed(() => {
  return searchMode.value === 'glob' ? 'Search by filename...' : 'Search file contents...'
})

const filesWithMatches = computed(() => {
  const files = new Set<string>()
  for (const match of grepResults.value) {
    files.add(match.path)
  }
  return files
})

const selectedCount = computed(() => selectedResults.value.size)

// Methods
async function search() {
  if (!searchQuery.value.trim()) return

  loading.value = true
  hasSearched.value = true

  try {
    if (searchMode.value === 'glob') {
      await searchGlob()
    } else {
      await searchGrep()
    }
  } catch (err) {
    console.error('Search failed:', err)
  } finally {
    loading.value = false
  }
}

async function searchGlob() {
  const response = await $fetch<GlobSearchResponse>('/api/files/glob', {
    query: {
      pattern: `**/*${searchQuery.value}*`
    }
  })

  if (response.success) {
    globResults.value = response.matches
    globTruncated.value = response.truncated
    selectedResults.value.clear()
  }
}

async function searchGrep() {
  const response = await $fetch<GrepSearchResponse>('/api/files/grep', {
    query: {
      pattern: searchQuery.value,
      offset: pagination.value.offset,
      limit: pagination.value.limit,
      glob: options.value.glob || undefined
    }
  })

  if (response.success) {
    grepResults.value = response.matches
    grepTotal.value = response.total
    grepTruncated.value = response.truncated
    pagination.value = response.pagination
  }
}

function toggleSelection(path: string) {
  if (selectedResults.value.has(path)) {
    selectedResults.value.delete(path)
  } else {
    selectedResults.value.add(path)
  }
}

function selectAll() {
  for (const path of globResults.value) {
    selectedResults.value.add(path)
  }
}

function selectNone() {
  selectedResults.value.clear()
}

function openFile(path: string, line?: number) {
  emit('open', path, line)
}

function openSelected() {
  for (const path of selectedResults.value) {
    emit('open', path)
  }
}

function nextPage() {
  if (pagination.value.hasMore) {
    pagination.value.offset += pagination.value.limit
    searchGrep()
  }
}

function prevPage() {
  if (pagination.value.offset > 0) {
    pagination.value.offset = Math.max(0, pagination.value.offset - pagination.value.limit)
    searchGrep()
  }
}

function getFileIcon(path: string): string {
  const ext = path.split('.').pop()?.toLowerCase() || ''
  const iconMap: Record<string, string> = {
    ts: 'code',
    tsx: 'code',
    js: 'code',
    jsx: 'code',
    vue: 'code',
    json: 'cog',
    md: 'document-text',
    css: 'paint-brush',
    html: 'globe-alt'
  }
  return iconMap[ext] || 'document'
}

function getFileIconClass(path: string): string {
  const ext = path.split('.').pop()?.toLowerCase() || ''
  const colorMap: Record<string, string> = {
    ts: 'text-blue-500',
    tsx: 'text-blue-500',
    js: 'text-yellow-400',
    jsx: 'text-yellow-400',
    vue: 'text-green-500',
    json: 'text-gray-400',
    md: 'text-gray-300'
  }
  return colorMap[ext] || 'text-gray-400'
}

// Watch mode change to reset results
watch(searchMode, () => {
  globResults.value = []
  grepResults.value = []
  hasSearched.value = false
  pagination.value.offset = 0
  selectedResults.value.clear()
})

// Debounced search
let searchTimeout: ReturnType<typeof setTimeout>
watch(searchQuery, () => {
  clearTimeout(searchTimeout)
  searchTimeout = setTimeout(() => {
    if (searchQuery.value) {
      search()
    }
  }, 300)
})
</script>

<template>
  <TooltipProvider>
    <div class="file-search-panel h-full flex flex-col bg-surface-primary">
      <!-- Header -->
      <div class="flex items-center justify-between px-4 py-3 border-b border-border bg-surface-secondary">
        <div class="flex items-center gap-2">
          <svg class="w-5 h-5 text-text-tertiary" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
          <span class="font-medium">Search</span>
        </div>

        <button
          type="button"
          class="p-1.5 text-text-tertiary hover:text-text-primary hover:bg-surface-tertiary rounded-lg transition-colors"
          @click="emit('close')"
        >
          <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </div>

      <!-- Search Input -->
      <div class="p-4 border-b border-border space-y-4">
        <!-- Mode & Query -->
        <div class="flex gap-2">
          <TabsRoot v-model="searchMode" class="flex-shrink-0">
            <TabsList class="flex items-center p-1 bg-surface-secondary rounded-lg border border-border">
              <TabsTrigger
                v-for="mode in searchModes"
                :key="mode.value"
                :value="mode.value"
                class="px-3 py-1.5 text-sm rounded-md transition-all duration-150 data-[state=active]:bg-surface-primary data-[state=active]:text-text-primary text-text-tertiary hover:text-text-primary"
              >
                {{ mode.label }}
              </TabsTrigger>
            </TabsList>
          </TabsRoot>

          <div class="flex-1 relative">
            <RekaInput
              v-model="searchQuery"
              type="search"
              size="md"
              :placeholder="placeholder"
              class="w-full"
              icon-left="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
              @keydown.enter="search"
            />
          </div>

          <RekaButton
            variant="primary"
            size="md"
            :loading="loading"
            @click="search"
          >
            Search
          </RekaButton>
        </div>

        <!-- Options -->
        <div class="flex flex-wrap gap-4">
          <label
            v-if="searchMode === 'content'"
            class="flex items-center gap-2 text-sm text-text-secondary cursor-pointer"
          >
            <CheckboxRoot
              v-model:checked="options.caseSensitive"
              class="w-4 h-4 flex items-center justify-center rounded border border-border bg-surface-secondary data-[state=checked]:bg-accent-primary data-[state=checked]:border-accent-primary transition-colors"
            >
              <CheckboxIndicator class="text-white">
                <svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M5 13l4 4L19 7" />
                </svg>
              </CheckboxIndicator>
            </CheckboxRoot>
            Case sensitive
          </label>

          <label
            v-if="searchMode === 'content'"
            class="flex items-center gap-2 text-sm text-text-secondary cursor-pointer"
          >
            <CheckboxRoot
              v-model:checked="options.wholeWord"
              class="w-4 h-4 flex items-center justify-center rounded border border-border bg-surface-secondary data-[state=checked]:bg-accent-primary data-[state=checked]:border-accent-primary transition-colors"
            >
              <CheckboxIndicator class="text-white">
                <svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M5 13l4 4L19 7" />
                </svg>
              </CheckboxIndicator>
            </CheckboxRoot>
            Whole word
          </label>

          <div
            v-if="searchMode === 'content'"
            class="flex items-center gap-2"
          >
            <span class="text-sm text-text-secondary">Filter:</span>
            <input
              v-model="options.glob"
              type="text"
              placeholder="e.g., *.ts"
              class="px-2 py-1 text-sm bg-surface-secondary border border-border rounded focus:outline-none focus:border-accent-primary w-32"
            />
          </div>
        </div>
      </div>

      <!-- Results -->
      <div class="flex-1 overflow-auto">
        <!-- Glob Results -->
        <div v-if="searchMode === 'glob' && hasSearched" class="p-4">
          <div v-if="globResults.length > 0" class="space-y-3">
            <div class="flex items-center justify-between text-sm text-text-tertiary">
              <span>
                Found {{ globResults.length }} files
                <span v-if="globTruncated" class="text-status-warning">(truncated)</span>
              </span>

              <div class="flex items-center gap-2">
                <button
                  class="text-accent-primary hover:underline"
                  @click="selectAll"
                >
                  Select All
                </button>
                <button
                  v-if="selectedCount > 0"
                  class="text-text-tertiary hover:text-text-primary"
                  @click="selectNone"
                >
                  Clear
                </button>
              </div>
            </div>

            <div class="space-y-1">
              <div
                v-for="match in globResults"
                :key="match"
                class="group flex items-center gap-3 px-3 py-2 rounded-lg cursor-pointer transition-colors"
                :class="[
                  selectedResults.has(match)
                    ? 'bg-accent-primary/10'
                    : 'hover:bg-surface-secondary'
                ]"
                @click="toggleSelection(match)"
                @dblclick="openFile(match)"
              >
                <CheckboxRoot
                  :checked="selectedResults.has(match)"
                  class="w-4 h-4 flex-shrink-0 flex items-center justify-center rounded border border-border bg-surface-secondary data-[state=checked]:bg-accent-primary data-[state=checked]:border-accent-primary transition-colors"
                  @click.stop="toggleSelection(match)"
                >
                  <CheckboxIndicator class="text-white">
                    <svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M5 13l4 4L19 7" />
                    </svg>
                  </CheckboxIndicator>
                </CheckboxRoot>

                <svg
                  class="w-4 h-4 flex-shrink-0"
                  :class="getFileIconClass(match)"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                </svg>

                <span class="flex-1 text-sm text-text-primary truncate">{{ match }}</span>

                <button
                  v-if="selectedResults.has(match)"
                  type="button"
                  class="opacity-0 group-hover:opacity-100 transition-opacity p-1 text-text-tertiary hover:text-accent-primary"
                  @click.stop="openFile(match)"
                >
                  <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                  </svg>
                </button>
              </div>
            </div>

            <!-- Open Selected -->
            <div v-if="selectedCount > 0" class="pt-4 border-t border-border">
              <RekaButton variant="primary" size="sm" @click="openSelected">
                Open {{ selectedCount }} Selected
              </RekaButton>
            </div>
          </div>

          <div v-else-if="!loading" class="flex flex-col items-center justify-center text-text-tertiary py-12">
            <svg class="w-12 h-12 mb-3 opacity-50" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
            <p>No files found</p>
          </div>
        </div>

        <!-- Grep Results -->
        <div v-if="searchMode === 'content' && hasSearched" class="p-4 space-y-4">
          <div v-if="grepResults.length > 0">
            <div class="flex items-center justify-between mb-4">
              <span class="text-sm text-text-tertiary">
                {{ grepTotal }} matches in {{ filesWithMatches.size }} files
                <span v-if="grepTruncated" class="text-status-warning">(truncated)</span>
              </span>

              <div class="flex items-center gap-1">
                <button
                  type="button"
                  class="p-1.5 text-text-tertiary hover:text-text-primary hover:bg-surface-secondary rounded transition-colors"
                  :disabled="pagination.offset === 0"
                  @click="prevPage"
                >
                  <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7" />
                  </svg>
                </button>
                <span class="text-sm text-text-secondary px-2">
                  Page {{ Math.floor(pagination.offset / pagination.limit) + 1 }}
                </span>
                <button
                  type="button"
                  class="p-1.5 text-text-tertiary hover:text-text-primary hover:bg-surface-secondary rounded transition-colors"
                  :disabled="!pagination.hasMore"
                  @click="nextPage"
                >
                  <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7" />
                  </svg>
                </button>
              </div>
            </div>

            <!-- Results Accordion -->
            <AccordionRoot type="multiple" class="space-y-3">
              <AccordionItem
                v-for="(match, index) in grepResults"
                :key="`${match.path}:${match.line}`"
                :value="`match-${index}`"
                class="border border-border rounded-lg overflow-hidden bg-surface-secondary"
              >
                <AccordionTrigger class="w-full px-4 py-3 flex items-center gap-3 text-left hover:bg-surface-tertiary/50 transition-colors group">
                  <svg
                    class="w-4 h-4 text-text-tertiary"
                    :class="getFileIconClass(match.path)"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                  </svg>

                  <div class="flex-1 min-w-0">
                    <div class="text-sm font-medium text-text-primary truncate">
                      {{ match.path }}
                    </div>
                    <div class="text-xs text-text-tertiary">
                      Line {{ match.line }}, Column {{ match.column }}
                    </div>
                  </div>

                  <svg
                    class="w-4 h-4 text-text-tertiary transition-transform duration-200 group-data-[state=open]:rotate-180"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7" />
                  </svg>
                </AccordionTrigger>

                <AccordionContent class="border-t border-border">
                  <div class="font-mono text-sm">
                    <!-- Context Before -->
                    <div
                      v-for="(ctx, idx) in match.context.before"
                      :key="`before-${idx}`"
                      class="flex"
                    >
                      <span class="w-12 px-2 text-right text-text-tertiary select-none bg-surface-primary">
                        {{ match.line - match.context.before.length + idx }}
                      </span>
                      <span class="flex-1 px-4 text-text-secondary">{{ ctx }}</span>
                    </div>

                    <!-- Match Line -->
                    <div
                      class="flex bg-status-warning/10 cursor-pointer"
                      @click="openFile(match.path, match.line)"
                    >
                      <span class="w-12 px-2 text-right text-accent-primary select-none bg-surface-primary font-medium">
                        {{ match.line }}
                      </span>
                      <span class="flex-1 px-4 text-text-primary font-medium">{{ match.content }}</span>
                    </div>

                    <!-- Context After -->
                    <div
                      v-for="(ctx, idx) in match.context.after"
                      :key="`after-${idx}`"
                      class="flex"
                    >
                      <span class="w-12 px-2 text-right text-text-tertiary select-none bg-surface-primary">
                        {{ match.line + idx + 1 }}
                      </span>
                      <span class="flex-1 px-4 text-text-secondary">{{ ctx }}</span>
                    </div>
                  </div>

                  <div class="px-4 py-2 border-t border-border bg-surface-primary">
                    <button
                      type="button"
                      class="text-xs text-accent-primary hover:underline"
                      @click="openFile(match.path, match.line)"
                    >
                      Open file at line {{ match.line }}
                    </button>
                  </div>
                </AccordionContent>
              </AccordionItem>
            </AccordionRoot>
          </div>

          <div v-else-if="!loading" class="flex flex-col items-center justify-center text-text-tertiary py-12">
            <svg class="w-12 h-12 mb-3 opacity-50" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
            <p>No matches found</p>
            <p class="text-sm mt-1">Try adjusting your search terms</p>
          </div>
        </div>

        <!-- Initial State -->
        <div v-if="!hasSearched && !loading" class="flex flex-col items-center justify-center text-text-tertiary h-full p-8">
          <svg class="w-16 h-16 mb-4 opacity-50" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
          <p class="text-lg font-medium mb-1">Search Files</p>
          <p class="text-sm text-center">Enter a query to search files by name or content</p>
        </div>
      </div>
    </div>
  </TooltipProvider>
</template>
