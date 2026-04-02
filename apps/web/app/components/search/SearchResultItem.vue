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
  metadata: {
    extension?: string
    size?: number
    language?: string
    status?: string
    activityType?: string
    workflowName?: string
    providerName?: string
    model?: string
    agentId?: string
    triggeredBy?: string
    stepCount?: number
    enabled?: boolean
  }
  score: number
  highlights?: string[]
}

interface Props {
  document: SearchDocument
  query: string
  selected?: boolean
}

const props = defineProps<Props>()

const typeConfig: Record<SearchableType, { label: string; icon: string; color: string; bgColor: string }> = {
  file: {
    label: 'File',
    icon: 'M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z',
    color: 'text-accent-primary',
    bgColor: 'bg-accent-primary/10',
  },
  activity: {
    label: 'Activity',
    icon: 'M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z',
    color: 'text-status-info',
    bgColor: 'bg-status-info/10',
  },
  workflow: {
    label: 'Workflow',
    icon: 'M19.428 15.428a2 2 0 00-1.022-.547l-2.387-.477a6 6 0 00-3.86.517l-.318.158a6 6 0 01-3.86.517L6.05 15.21a2 2 0 00-1.806.547M8 4h8l-1 1v5.172a2 2 0 00.586 1.414l5 5c1.26 1.26.367 3.414-1.415 3.414H4.828c-1.782 0-2.674-2.154-1.414-3.414l5-5A2 2 0 009 10.172V5L8 4z',
    color: 'text-status-success',
    bgColor: 'bg-status-success/10',
  },
  workflow_run: {
    label: 'Run',
    icon: 'M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z M21 12a9 9 0 11-18 0 9 9 0 0118 0z',
    color: 'text-status-warning',
    bgColor: 'bg-status-warning/10',
  },
  chat: {
    label: 'Chat',
    icon: 'M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z',
    color: 'text-accent-secondary',
    bgColor: 'bg-accent-secondary/10',
  },
  provider: {
    label: 'Provider',
    icon: 'M19.428 15.428a2 2 0 00-1.022-.547l-2.387-.477a6 6 0 00-3.86.517l-.318.158a6 6 0 01-3.86.517L6.05 15.21a2 2 0 00-1.806.547M8 4h8l-1 1v5.172a2 2 0 00.586 1.414l5 5c1.26 1.26.367 3.414-1.415 3.414H4.828c-1.782 0-2.674-2.154-1.414-3.414l5-5A2 2 0 009 10.172V5L8 4z',
    color: 'text-status-info',
    bgColor: 'bg-status-info/10',
  },
}

const statusColors: Record<string, string> = {
  success: 'text-status-success bg-status-success/10',
  error: 'text-status-error bg-status-error/10',
  pending: 'text-status-warning bg-status-warning/10',
  running: 'text-accent-primary bg-accent-primary/10',
  cancelled: 'text-text-tertiary bg-surface-tertiary',
}

const extensionColors: Record<string, string> = {
  '.ts': 'text-accent-primary',
  '.tsx': 'text-accent-primary',
  '.js': 'text-status-warning',
  '.jsx': 'text-status-warning',
  '.vue': 'text-status-success',
  '.py': 'text-accent-secondary',
  '.go': 'text-accent-primary',
  '.rs': 'text-status-warning',
  '.java': 'text-status-error',
}

const typeInfo = computed(() => typeConfig[props.document.type])

const statusClass = computed(() => {
  const status = props.document.metadata.status
  return status ? (statusColors[status] || 'text-text-secondary bg-surface-tertiary') : ''
})

const extensionClass = computed(() => {
  const ext = props.document.metadata.extension
  return ext ? (extensionColors[ext] || 'text-text-tertiary') : ''
})

const relativeTime = computed(() => {
  const now = Date.now()
  const diff = now - props.document.timestamp
  const seconds = Math.floor(diff / 1000)
  const minutes = Math.floor(seconds / 60)
  const hours = Math.floor(minutes / 60)
  const days = Math.floor(hours / 24)

  if (days > 30) {
    return new Date(props.document.timestamp).toLocaleDateString()
  }
  if (days > 0) return `${days}d ago`
  if (hours > 0) return `${hours}h ago`
  if (minutes > 0) return `${minutes}m ago`
  return 'just now'
})

const formatFileSize = (bytes?: number): string => {
  if (!bytes) return ''
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

// Extract terms from query for highlighting
const highlightTerms = computed(() => {
  return props.query
    .toLowerCase()
    .replace(/\w+:\S+/g, '') // Remove filter syntax
    .split(/\s+/)
    .filter(t => t.length >= 2)
})

const displayTitle = computed(() => {
  // For files, show just the filename
  if (props.document.type === 'file' && props.document.path) {
    return props.document.path.split('/').pop() || props.document.title
  }
  return props.document.title
})

const displaySubtitle = computed(() => {
  // For files, show the directory path
  if (props.document.type === 'file' && props.document.path) {
    const parts = props.document.path.split('/')
    parts.pop()
    return parts.join('/') || '/'
  }
  return null
})

const subtitleText = computed(() => {
  const { metadata } = props.document

  switch (props.document.type) {
    case 'activity':
      return metadata.activityType || 'activity'
    case 'workflow':
      return `${metadata.stepCount || 0} steps`
    case 'workflow_run':
      return metadata.triggeredBy || 'manual'
    case 'chat':
      return metadata.model || 'chat'
    default:
      return null
  }
})
</script>

<template>
  <div class="flex items-start gap-3 px-4 py-3" :class="{ 'bg-accent-primary/5': selected }">
    <!-- Type Icon -->
    <div
      class="flex-shrink-0 w-8 h-8 rounded-lg flex items-center justify-center"
      :class="[typeInfo.bgColor]"
    >
      <svg
        class="w-4 h-4"
        :class="typeInfo.color"
        fill="none"
        stroke="currentColor"
        viewBox="0 0 24 24"
      >
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" :d="typeInfo.icon" />
      </svg>
    </div>

    <!-- Content -->
    <div class="flex-1 min-w-0">
      <!-- Title Row -->
      <div class="flex items-center gap-2">
        <span class="text-sm font-medium text-text-primary truncate">
          <SearchHighlight :text="displayTitle" :terms="highlightTerms" />
        </span>

        <!-- Status Badge -->
        <span
          v-if="document.metadata.status"
          class="flex-shrink-0 px-1.5 py-0.5 text-[10px] uppercase tracking-wide rounded-full font-medium"
          :class="statusClass"
        >
          {{ document.metadata.status }}
        </span>

        <!-- Extension Badge (for files) -->
        <span
          v-if="document.metadata.extension"
          class="flex-shrink-0 text-xs text-text-tertiary"
        >
          {{ document.metadata.extension }}
        </span>
      </div>

      <!-- Subtitle / Path -->
      <div v-if="displaySubtitle || subtitleText" class="flex items-center gap-2 mt-0.5">
        <span v-if="displaySubtitle" class="text-xs text-text-tertiary truncate">
          {{ displaySubtitle }}
        </span>
        <span v-else-if="subtitleText" class="text-xs text-text-tertiary">
          {{ subtitleText }}
        </span>
      </div>

      <!-- Highlights -->
      <div v-if="document.highlights?.length" class="mt-2 space-y-1">
        <div
          v-for="(highlight, idx) in document.highlights.slice(0, 2)"
          :key="idx"
          class="text-xs text-text-secondary font-mono truncate"
        >
          <SearchHighlight :text="highlight" :terms="highlightTerms" />
        </div>
      </div>

      <!-- Meta Row -->
      <div class="flex items-center gap-3 mt-2">
        <!-- Provider -->
        <span v-if="document.metadata.providerName" class="text-xs text-text-tertiary">
          {{ document.metadata.providerName }}
        </span>

        <!-- Model -->
        <span v-if="document.metadata.model" class="text-xs text-text-tertiary">
          {{ document.metadata.model }}
        </span>

        <!-- Size -->
        <span v-if="document.metadata.size" class="text-xs text-text-tertiary">
          {{ formatFileSize(document.metadata.size) }}
        </span>

        <!-- Language -->
        <span v-if="document.metadata.language" class="text-xs text-text-tertiary">
          {{ document.metadata.language }}
        </span>

        <!-- Timestamp -->
        <span class="text-xs text-text-tertiary ml-auto">
          {{ relativeTime }}
        </span>

        <!-- Score (for debugging) -->
        <span
          v-if="false"
          class="text-[10px] text-text-tertiary bg-surface-tertiary px-1.5 py-0.5 rounded"
        >
          {{ document.score.toFixed(1) }}
        </span>
      </div>
    </div>

    <!-- Arrow -->
    <div
      class="flex-shrink-0 text-accent-primary opacity-0 group-hover:opacity-100 transition-opacity"
      :class="{ 'opacity-100': selected }"
    >
      <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7" />
      </svg>
    </div>
  </div>
</template>
