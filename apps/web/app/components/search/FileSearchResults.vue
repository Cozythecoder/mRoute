<script setup lang="ts">
import {
  ListboxRoot,
  ListboxContent,
  ListboxItem,
  ListboxItemIndicator,
} from 'reka-ui'
import { ref, computed } from 'vue'
import SearchHighlight from './SearchHighlight.vue'

interface FileResult {
  path: string
  score: number
  matches: number[]
  rank: number
  metadata?: {
    extension?: string
    size?: number
    mtime?: Date | string
  }
}

interface Props {
  results: FileResult[]
  selectedIndex: number
  query: string
}

const props = defineProps<Props>()

const emit = defineEmits<{
  select: [result: FileResult]
}>()

const selectedValue = computed({
  get: () => props.results[props.selectedIndex]?.path || '',
  set: (val) => {
    const index = props.results.findIndex(r => r.path === val)
    if (index !== -1) {
      emit('select', props.results[index])
    }
  },
})

const fileIconMap: Record<string, string> = {
  '.ts': 'M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z',
  '.tsx': 'M10 20l4-16m4 4l4 4-4 4M6 16l-4-4 4-4',
  '.js': 'M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z',
  '.jsx': 'M10 20l4-16m4 4l4 4-4 4M6 16l-4-4 4-4',
  '.vue': 'M14 10l-2 1m0 0l-2-1m2 1v2.5M20 7l-2 1m2-1l-2-1m2 1v2.5M14 4l-2-1-2 1M4 7l2-1M4 7l2 1M4 7v2.5M12 21l-2-1m2 1l2-1m-2 1v-2.5M6 18l-2-1v-2.5M18 18l2-1v-2.5',
  '.json': 'M10 20l4-16m4 4l4 4-4 4M6 16l-4-4 4-4',
  '.md': 'M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z',
  '.css': 'M7 21a4 4 0 01-4-4V5a2 2 0 012-2h4a2 2 0 012 2v12a4 4 0 01-4 4zm0 0h12a2 2 0 002-2v-4a2 2 0 00-2-2h-2.343M11 7.343l1.657-1.657a2 2 0 012.828 0l2.829 2.829a2 2 0 010 2.828l-8.486 8.485M7 17h.01',
  '.scss': 'M7 21a4 4 0 01-4-4V5a2 2 0 012-2h4a2 2 0 012 2v12a4 4 0 01-4 4zm0 0h12a2 2 0 002-2v-4a2 2 0 00-2-2h-2.343M11 7.343l1.657-1.657a2 2 0 012.828 0l2.829 2.829a2 2 0 010 2.828l-8.486 8.485M7 17h.01',
  '.html': 'M21 12a9 9 0 01-9 9m9-9a9 9 0 00-9-9m9 9H3m9 9a9 9 0 01-9-9m9 9c1.657 0 3-4.03 3-9s-1.343-9-3-9m0 18c-1.657 0-3-4.03-3-9s1.343-9 3-9m-9 9a9 9 0 019-9',
  '.yml': 'M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z',
  '.yaml': 'M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z',
  '.sh': 'M8 9l3 3-3 3m5 0h3M5 20h14a2 2 0 002-2V6a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z',
  '.py': 'M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z',
  '.go': 'M13 10V3L4 14h7v7l9-11h-7z',
  '.rs': 'M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10',
  '.java': 'M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z',
  '.php': 'M10 20l4-16m4 4l4 4-4 4M6 16l-4-4 4-4',
}

function getFileIcon(path: string): string {
  const ext = path.slice(path.lastIndexOf('.')).toLowerCase()
  return fileIconMap[ext] || 'M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z'
}

function getIconColor(path: string): string {
  const ext = path.slice(path.lastIndexOf('.')).toLowerCase()
  const colorMap: Record<string, string> = {
    '.ts': 'text-accent-primary',
    '.tsx': 'text-accent-primary',
    '.js': 'text-status-warning',
    '.jsx': 'text-status-warning',
    '.vue': 'text-status-success',
    '.json': 'text-text-tertiary',
    '.md': 'text-text-primary',
    '.css': 'text-accent-secondary',
    '.scss': 'text-accent-secondary',
    '.html': 'text-status-error',
  }
  return colorMap[ext] || 'text-text-tertiary'
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function formatDate(date: Date | string): string {
  const d = typeof date === 'string' ? new Date(date) : date
  const now = new Date()
  const diff = now.getTime() - d.getTime()
  const days = Math.floor(diff / (1000 * 60 * 60 * 24))

  if (days === 0) return 'Today'
  if (days === 1) return 'Yesterday'
  if (days < 7) return `${days} days ago`
  if (days < 30) return `${Math.floor(days / 7)} weeks ago`

  return d.toLocaleDateString()
}
</script>

<template>
  <ListboxRoot
    v-model="selectedValue"
    class="divide-y divide-border"
  >
    <ListboxContent>
      <ListboxItem
        v-for="(result, index) in results"
        :key="result.path"
        :value="result.path"
        class="group px-3 py-3 cursor-pointer transition-colors data-[highlighted]:bg-surface-tertiary/50 data-[selected]:bg-accent-primary/10"
        :data-index="index"
        @click="emit('select', result)"
      >
        <div class="flex items-center gap-3">
          <!-- File Icon -->
          <div :class="['flex-shrink-0', getIconColor(result.path)]">
            <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" :d="getFileIcon(result.path)" />
            </svg>
          </div>

          <!-- File Info -->
          <div class="flex-1 min-w-0">
            <!-- File Path -->
            <div class="flex items-center gap-2">
              <span class="flex-1 text-sm font-medium text-text-primary truncate">
                <SearchHighlight
                  :text="result.path"
                  :matches="result.matches"
                />
              </span>
              <span class="flex-shrink-0 text-xs text-text-tertiary bg-surface-tertiary px-2 py-0.5 rounded-full">
                {{ Math.round(result.score) }}
              </span>
            </div>

            <!-- Metadata -->
            <div v-if="result.metadata" class="flex items-center gap-3 mt-1">
              <span v-if="result.metadata.extension" class="text-xs text-text-tertiary">
                {{ result.metadata.extension }}
              </span>
              <span v-if="result.metadata.size" class="text-xs text-text-tertiary">
                {{ formatSize(result.metadata.size) }}
              </span>
              <span v-if="result.metadata.mtime" class="text-xs text-text-tertiary">
                {{ formatDate(result.metadata.mtime) }}
              </span>
            </div>

            <!-- Match Info -->
            <div v-if="result.matches.length > 0" class="flex items-center gap-2 mt-1.5 text-xs">
              <span class="text-accent-primary font-medium">{{ result.matches.length }} matches</span>
              <span class="text-text-tertiary">
                at positions {{ result.matches.slice(0, 3).join(', ') }}
                <span v-if="result.matches.length > 3">+{{ result.matches.length - 3 }} more</span>
              </span>
            </div>
          </div>

          <!-- Arrow -->
          <ListboxItemIndicator class="flex-shrink-0 text-accent-primary opacity-0 group-data-[highlighted]:opacity-100 transition-opacity">
            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7" />
            </svg>
          </ListboxItemIndicator>
        </div>
      </ListboxItem>

      <!-- Empty State -->
      <div
        v-if="results.length === 0"
        class="px-3 py-8 text-center"
      >
        <div class="text-text-tertiary">
          <svg class="w-12 h-12 mx-auto mb-2 opacity-50" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
          </svg>
          <p class="text-sm">No files found</p>
        </div>
      </div>
    </ListboxContent>
  </ListboxRoot>
</template>
