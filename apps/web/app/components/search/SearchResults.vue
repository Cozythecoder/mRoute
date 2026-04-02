<script setup lang="ts">
import { computed } from 'vue'
import SearchHighlight from './SearchHighlight.vue'

type SearchableType = 'file' | 'activity' | 'workflow' | 'workflow_run' | 'chat' | 'provider'

interface SearchDocument {
  id: string
  type: SearchableType
  title: string
  path?: string
  timestamp: number
  metadata: Record<string, unknown>
  score: number
  highlights?: string[]
}

interface Props {
  results: SearchDocument[]
  selectedIndex: number
  query: string
  groupBy?: 'type' | 'none'
}

const props = withDefaults(defineProps<Props>(), {
  groupBy: 'type',
})

const emit = defineEmits<{
  select: [doc: SearchDocument]
}>()

const typeOrder: SearchableType[] = ['file', 'activity', 'workflow', 'workflow_run', 'chat', 'provider']

const typeNames: Record<SearchableType, string> = {
  file: 'Files',
  activity: 'Activity',
  workflow: 'Workflows',
  workflow_run: 'Workflow Runs',
  chat: 'Chat Messages',
  provider: 'Providers',
}

const groupedResults = computed(() => {
  if (props.groupBy === 'none') {
    return { 'all': props.results }
  }

  const groups: Record<string, SearchDocument[]> = {}

  for (const doc of props.results) {
    if (!groups[doc.type]) {
      groups[doc.type] = []
    }
    groups[doc.type]!.push(doc)
  }

  // Sort groups by type order
  const sorted: Record<string, SearchDocument[]> = {}
  for (const type of typeOrder) {
    if (groups[type]) {
      sorted[type] = groups[type]!
    }
  }

  return sorted
})

const highlightTerms = computed(() => {
  return props.query
    .toLowerCase()
    .replace(/\w+:\S+/g, '')
    .split(/\s+/)
    .filter(t => t.length >= 2)
})

function formatRelativeTime(timestamp: number): string {
  const now = Date.now()
  const diff = now - timestamp
  const seconds = Math.floor(diff / 1000)
  const minutes = Math.floor(seconds / 60)
  const hours = Math.floor(minutes / 60)
  const days = Math.floor(hours / 24)

  if (days > 30) {
    return new Date(timestamp).toLocaleDateString()
  }
  if (days > 0) return `${days}d ago`
  if (hours > 0) return `${hours}h ago`
  if (minutes > 0) return `${minutes}m ago`
  return 'just now'
}

function getTypeIcon(type: SearchableType): string {
  const icons: Record<SearchableType, string> = {
    file: 'M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z',
    activity: 'M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z',
    workflow: 'M19.428 15.428a2 2 0 00-1.022-.547l-2.387-.477a6 6 0 00-3.86.517l-.318.158a6 6 0 01-3.86.517L6.05 15.21a2 2 0 00-1.806.547M8 4h8l-1 1v5.172a2 2 0 00.586 1.414l5 5c1.26 1.26.367 3.414-1.415 3.414H4.828c-1.782 0-2.674-2.154-1.414-3.414l5-5A2 2 0 009 10.172V5L8 4z',
    workflow_run: 'M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z',
    chat: 'M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z',
    provider: 'M19.428 15.428a2 2 0 00-1.022-.547l-2.387-.477a6 6 0 00-3.86.517l-.318.158a6 6 0 01-3.86.517L6.05 15.21a2 2 0 00-1.806.547M8 4h8l-1 1v5.172a2 2 0 00.586 1.414l5 5c1.26 1.26.367 3.414-1.415 3.414H4.828c-1.782 0-2.674-2.154-1.414-3.414l5-5A2 2 0 009 10.172V5L8 4z',
  }
  return icons[type]
}

function getTypeColor(type: SearchableType): string {
  const colors: Record<SearchableType, string> = {
    file: 'text-accent-primary',
    activity: 'text-status-info',
    workflow: 'text-status-success',
    workflow_run: 'text-status-warning',
    chat: 'text-accent-secondary',
    provider: 'text-status-info',
  }
  return colors[type]
}

function getStatusColor(status?: string): string {
  if (!status) return ''
  const colors: Record<string, string> = {
    success: 'text-status-success bg-status-success/10',
    error: 'text-status-error bg-status-error/10',
    pending: 'text-status-warning bg-status-warning/10',
    running: 'text-accent-primary bg-accent-primary/10',
    cancelled: 'text-text-tertiary bg-surface-tertiary',
  }
  return colors[status] || 'text-text-secondary bg-surface-tertiary'
}
</script>

<template>
  <div class="divide-y divide-border">
    <template v-for="(docs, type) in groupedResults" :key="type">
      <!-- Group Header -->
      <div v-if="groupBy === 'type'" class="sticky top-0 z-10 px-4 py-2 bg-surface-secondary/95 backdrop-blur border-b border-border/50 flex items-center gap-2">
        <svg class="w-4 h-4" :class="getTypeColor(type as SearchableType)" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" :d="getTypeIcon(type as SearchableType)" />
        </svg>
        <span class="text-xs font-semibold text-text-secondary uppercase tracking-wider">
          {{ typeNames[type as SearchableType] || type }}
        </span>
        <span class="text-xs text-text-tertiary">({{ docs.length }})</span>
      </div>

      <!-- Results in Group -->
      <div
        v-for="(doc, index) in docs"
        :key="doc.id"
        class="group px-4 py-3 cursor-pointer transition-colors hover:bg-surface-tertiary/30"
        :class="{ 'bg-accent-primary/5': results.indexOf(doc) === selectedIndex }"
        @click="emit('select', doc)"
      >
        <div class="flex items-start gap-3">
          <!-- Icon (for non-grouped view) -->
          <div v-if="groupBy === 'none'" class="flex-shrink-0 mt-0.5">
            <svg class="w-4 h-4" :class="getTypeColor(doc.type)" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" :d="getTypeIcon(doc.type)" />
            </svg>
          </div>

          <div class="flex-1 min-w-0">
            <!-- Title -->
            <div class="flex items-center gap-2">
              <span class="text-sm font-medium text-text-primary truncate">
                <SearchHighlight :text="doc.title" :terms="highlightTerms" />
              </span>

              <!-- Status Badge -->
              <span
                v-if="doc.metadata.status"
                class="flex-shrink-0 px-1.5 py-0.5 text-[10px] uppercase tracking-wide rounded-full font-medium"
                :class="getStatusColor(doc.metadata.status as string)"
              >
                {{ doc.metadata.status }}
              </span>
            </div>

            <!-- Path -->
            <div v-if="doc.path" class="text-xs text-text-tertiary truncate mt-0.5">
              {{ doc.path }}
            </div>

            <!-- Highlights -->
            <div v-if="doc.highlights?.length" class="mt-2 space-y-1">
              <div
                v-for="(highlight, idx) in doc.highlights.slice(0, 2)"
                :key="idx"
                class="text-xs text-text-secondary font-mono truncate"
              >
                <SearchHighlight :text="highlight" :terms="highlightTerms" />
              </div>
            </div>

            <!-- Meta -->
            <div class="flex items-center gap-3 mt-2 text-xs text-text-tertiary">
              <span v-if="doc.metadata.extension">{{ doc.metadata.extension }}</span>
              <span v-if="doc.metadata.providerName">{{ doc.metadata.providerName }}</span>
              <span v-if="doc.metadata.model">{{ doc.metadata.model }}</span>
              <span class="ml-auto">{{ formatRelativeTime(doc.timestamp) }}</span>
            </div>
          </div>

          <!-- Arrow -->
          <div
            class="flex-shrink-0 text-accent-primary opacity-0 group-hover:opacity-100 transition-opacity"
            :class="{ 'opacity-100': results.indexOf(doc) === selectedIndex }"
          >
            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7" />
            </svg>
          </div>
        </div>
      </div>
    </template>

    <!-- Empty State -->
    <div v-if="results.length === 0" class="px-4 py-8 text-center">
      <svg class="w-12 h-12 mx-auto mb-2 text-text-tertiary/50" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
      </svg>
      <p class="text-sm text-text-tertiary">No results found</p>
    </div>
  </div>
</template>
