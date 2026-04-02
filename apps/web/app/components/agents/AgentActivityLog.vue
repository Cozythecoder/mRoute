<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  AccordionRoot,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
  ScrollAreaRoot,
  ScrollAreaViewport,
  ScrollAreaScrollbar,
  ScrollAreaThumb,
  Separator
} from 'reka-ui'
import RekaCard from '../reka/layout/RekaCard.vue'
import RekaBadge from '../reka/feedback/RekaBadge.vue'
import RekaButton from '../reka/RekaButton.vue'
import Icon from '../ui/Icon.vue'

export interface ActivityLogEntry {
  id: string
  timestamp: Date | string
  type: 'spawn' | 'message' | 'output' | 'status' | 'error' | 'complete' | 'kill'
  title: string
  description?: string
  metadata?: Record<string, string | number | boolean>
  sequence?: number
}

interface Props {
  logs: ActivityLogEntry[]
  loading?: boolean
  maxHeight?: string
  groupByDate?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  loading: false,
  maxHeight: '400px',
  groupByDate: true
})

const emit = defineEmits<{
  click: [entry: ActivityLogEntry]
}>()

const expandedItems = ref<string[]>([])

const typeConfig = {
  spawn: {
    icon: 'M13 10V3L4 14h7v7l9-11h-7z',
    color: 'bg-accent-primary/10 text-accent-primary border-accent-primary/20',
    label: 'Spawn'
  },
  message: {
    icon: 'M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z',
    color: 'bg-accent-secondary/10 text-accent-secondary border-accent-secondary/20',
    label: 'Message'
  },
  output: {
    icon: 'M8 9l3 3-3 3m5 0h3M5 20h14a2 2 0 002-2V6a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z',
    color: 'bg-text-tertiary/10 text-text-tertiary border-border',
    label: 'Output'
  },
  status: {
    icon: 'M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z',
    color: 'bg-status-success/10 text-status-success border-status-success/20',
    label: 'Status'
  },
  error: {
    icon: 'M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z',
    color: 'bg-status-error/10 text-status-error border-status-error/20',
    label: 'Error'
  },
  complete: {
    icon: 'M5 13l4 4L19 7',
    color: 'bg-status-success/10 text-status-success border-status-success/20',
    label: 'Complete'
  },
  kill: {
    icon: 'M21 12a9 9 0 11-18 0 9 9 0 0118 0z M9 10a1 1 0 011-1h4a1 1 0 011 1v4a1 1 0 01-1 1h-4a1 1 0 01-1-1v-4z',
    color: 'bg-status-error/10 text-status-error border-status-error/20',
    label: 'Kill'
  }
}

const groupedLogs = computed(() => {
  if (!props.groupByDate) {
    return [{ date: 'All', entries: props.logs }]
  }

  const groups: Record<string, ActivityLogEntry[]> = {}

  props.logs.forEach(log => {
    const date = new Date(log.timestamp).toLocaleDateString('en-US', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    })

    if (!groups[date]) {
      groups[date] = []
    }
    groups[date].push(log)
  })

  return Object.entries(groups)
    .map(([date, entries]) => ({ date, entries }))
    .sort((a, b) => {
      const aTime = new Date(a.entries[0]?.timestamp || 0).getTime()
      const bTime = new Date(b.entries[0]?.timestamp || 0).getTime()
      return bTime - aTime
    })
})

function formatTime(timestamp: Date | string): string {
  const date = new Date(timestamp)
  return date.toLocaleTimeString('en-US', {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  })
}

function formatRelativeTime(timestamp: Date | string): string {
  const now = new Date()
  const date = new Date(timestamp)
  const diff = now.getTime() - date.getTime()

  const minutes = Math.floor(diff / 60000)
  if (minutes < 1) return 'Just now'
  if (minutes < 60) return `${minutes}m ago`

  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}h ago`

  const days = Math.floor(hours / 24)
  if (days < 7) return `${days}d ago`

  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}
</script>

<template>
  <RekaCard class="bg-surface-primary border-border">
    <div class="p-4 border-b border-border">
      <div class="flex items-center justify-between">
        <div class="flex items-center gap-3">
          <div class="w-10 h-10 rounded-lg bg-accent-primary/10 flex items-center justify-center">
            <svg class="w-5 h-5 text-accent-primary" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          </div>
          <div>
            <h3 class="text-lg font-semibold text-text-primary">Activity Log</h3>
            <p class="text-xs text-text-tertiary">{{ logs.length }} events recorded</p>
          </div>
        </div>

        <div v-if="loading" class="flex items-center gap-2 text-text-tertiary">
          <svg class="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
            <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
            <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
          </svg>
          <span class="text-sm">Updating...</span>
        </div>
      </div>
    </div>

    <div class="p-0">
      <ScrollAreaRoot :style="{ maxHeight }" class="w-full">
        <ScrollAreaViewport class="w-full">
          <div v-if="logs.length === 0" class="flex flex-col items-center justify-center py-12 text-center px-4">
            <div class="w-12 h-12 rounded-xl bg-surface-secondary flex items-center justify-center mb-3">
              <svg class="w-6 h-6 text-text-tertiary" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </div>
            <p class="text-sm text-text-secondary">No activity recorded yet</p>
            <p class="text-xs text-text-tertiary mt-1">Agent events will appear here</p>
          </div>

          <AccordionRoot
            v-else
            v-model="expandedItems"
            type="multiple"
            class="w-full"
          >
            <template v-for="(group, groupIndex) in groupedLogs" :key="group.date">
              <div v-if="groupByDate" class="sticky top-0 bg-surface-secondary/80 backdrop-blur-sm z-10 px-4 py-2 border-b border-border">
                <p class="text-xs font-medium text-text-tertiary uppercase tracking-wider">{{ group.date }}</p>
              </div>

              <AccordionItem
                v-for="entry in group.entries"
                :key="entry.id"
                :value="entry.id"
                class="border-b border-border last:border-0"
              >
                <AccordionTrigger class="px-4 py-3 hover:no-underline hover:bg-surface-secondary/50 group">
                  <div class="flex items-center gap-3 w-full pr-4">
                    <div
                      class="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 border"
                      :class="typeConfig[entry.type].color"
                    >
                      <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" :d="typeConfig[entry.type].icon" />
                      </svg>
                    </div>

                    <div class="flex-1 min-w-0 text-left">
                      <div class="flex items-center gap-2">
                        <p class="text-sm font-medium text-text-primary truncate">{{ entry.title }}</p>
                        <RekaBadge
                          variant="neutral"
                          class="text-xs px-1.5 py-0 flex-shrink-0"
                        >
                          {{ typeConfig[entry.type].label }}
                        </RekaBadge>
                      </div>
                      <p v-if="entry.description" class="text-xs text-text-tertiary truncate mt-0.5">
                        {{ entry.description }}
                      </p>
                    </div>

                    <div class="flex items-center gap-2 text-xs text-text-tertiary flex-shrink-0">
                      <span>{{ formatTime(entry.timestamp) }}</span>
                      <span class="text-text-tertiary/50">{{ formatRelativeTime(entry.timestamp) }}</span>
                    </div>
                  </div>
                </AccordionTrigger>

                <AccordionContent class="px-4 pb-4">
                  <div class="ml-11 space-y-3">
                    <!-- Full Description -->
                    <p v-if="entry.description" class="text-sm text-text-secondary">
                      {{ entry.description }}
                    </p>

                    <!-- Metadata -->
                    <div v-if="entry.metadata && Object.keys(entry.metadata).length > 0" class="space-y-2">
                      <Separator class="bg-border" />
                      <div class="grid grid-cols-2 gap-2">
                        <div
                          v-for="(value, key) in entry.metadata"
                          :key="key"
                          class="card bg-surface-secondary p-2"
                        >
                          <p class="text-xs text-text-tertiary capitalize">{{ key }}</p>
                          <p class="text-sm font-medium text-text-primary truncate">{{ value }}</p>
                        </div>
                      </div>
                    </div>

                    <!-- Sequence -->
                    <div v-if="entry.sequence !== undefined" class="text-xs text-text-tertiary">
                      Sequence: <span class="font-mono">#{{ entry.sequence }}</span>
                    </div>

                    <!-- Timestamp Detail -->
                    <div class="text-xs text-text-tertiary">
                      Full timestamp: {{ new Date(entry.timestamp).toISOString() }}
                    </div>
                  </div>
                </AccordionContent>
              </AccordionItem>
            </template>
          </AccordionRoot>
        </ScrollAreaViewport>
        <ScrollAreaScrollbar orientation="vertical" class="w-2 bg-surface-tertiary rounded-full">
          <ScrollAreaThumb class="bg-text-tertiary/30 rounded-full hover:bg-text-tertiary/50" />
        </ScrollAreaScrollbar>
      </ScrollAreaRoot>
    </div>
  </RekaCard>
</template>
