<script setup lang="ts">
import {
  ListboxRoot,
  ListboxContent,
  ListboxItem,
  ListboxItemIndicator,
  TooltipRoot,
  TooltipTrigger,
  TooltipContent,
  TooltipProvider,
} from 'reka-ui'
import { ref, computed } from 'vue'

interface ToolResult {
  name: string
  description: string
  category?: string
  score: number
  matchType: 'name' | 'alias' | 'description' | 'keyword' | 'category'
  matchedText?: string
  keywords?: string[]
  deprecated?: boolean
  version?: string
  author?: string
}

interface Props {
  results: ToolResult[]
  selectedIndex: number
  query: string
}

const props = defineProps<Props>()

const emit = defineEmits<{
  select: [result: ToolResult]
}>()

const selectedValue = computed({
  get: () => props.results[props.selectedIndex]?.name || '',
  set: (val) => {
    const index = props.results.findIndex(r => r.name === val)
    if (index !== -1) {
      emit('select', props.results[index])
    }
  },
})

const matchTypeIcons: Record<string, { icon: string; label: string; color: string }> = {
  name: {
    icon: 'M13 10V3L4 14h7v7l9-11h-7z',
    label: 'Name match',
    color: 'text-accent-primary',
  },
  alias: {
    icon: 'M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1',
    label: 'Alias match',
    color: 'text-accent-secondary',
  },
  keyword: {
    icon: 'M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A1.994 1.994 0 013 12V7a4 4 0 014-4z',
    label: 'Keyword match',
    color: 'text-status-success',
  },
  category: {
    icon: 'M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z',
    label: 'Category match',
    color: 'text-status-warning',
  },
  description: {
    icon: 'M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z',
    label: 'Description match',
    color: 'text-text-secondary',
  },
}

const categoryColors: Record<string, string> = {
  core: 'bg-accent-primary/10 text-accent-primary',
  utility: 'bg-accent-secondary/10 text-accent-secondary',
  file: 'bg-status-success/10 text-status-success',
  git: 'bg-status-warning/10 text-status-warning',
  mcp: 'bg-status-error/10 text-status-error',
  search: 'bg-text-secondary/10 text-text-secondary',
  default: 'bg-surface-tertiary text-text-secondary',
}

function getMatchTypeInfo(type: string) {
  return matchTypeIcons[type] || {
    icon: 'M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z',
    label: 'Match',
    color: 'text-text-tertiary',
  }
}

function getCategoryClass(category?: string): string {
  return categoryColors[category || ''] || categoryColors.default
}
</script>

<template>
  <TooltipProvider>
    <ListboxRoot
      v-model="selectedValue"
      class="divide-y divide-border"
    >
      <ListboxContent>
        <ListboxItem
          v-for="(result, index) in results"
          :key="result.name"
          :value="result.name"
          class="group px-3 py-3 cursor-pointer transition-colors data-[highlighted]:bg-surface-tertiary/50 data-[selected]:bg-accent-primary/10"
          :data-index="index"
          @click="emit('select', result)"
        >
          <div class="flex flex-col gap-2">
            <!-- Tool Header -->
            <div class="flex items-center justify-between gap-2">
              <div class="flex items-center gap-2 flex-1 min-w-0">
                <!-- Tool Icon -->
                <div class="flex-shrink-0 text-accent-primary">
                  <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                  </svg>
                </div>

                <!-- Tool Name -->
                <span class="text-sm font-semibold text-text-primary truncate">
                  {{ result.name }}
                </span>

                <!-- Deprecated Badge -->
                <span
                  v-if="result.deprecated"
                  class="flex-shrink-0 text-xs px-2 py-0.5 rounded-full bg-status-error/10 text-status-error"
                >
                  deprecated
                </span>

                <!-- Match Type Badge -->
                <span
                  v-if="result.matchType === 'alias' && result.matchedText"
                  class="flex-shrink-0 text-xs px-2 py-0.5 rounded-full bg-accent-secondary/10 text-accent-secondary"
                >
                  alias: {{ result.matchedText }}
                </span>
              </div>

              <!-- Right Side Badges -->
              <div class="flex items-center gap-1.5 flex-shrink-0">
                <!-- Category -->
                <span
                  v-if="result.category"
                  class="text-xs px-2 py-0.5 rounded-full"
                  :class="getCategoryClass(result.category)"
                >
                  {{ result.category }}
                </span>

                <!-- Score -->
                <span class="text-xs text-text-tertiary bg-surface-tertiary px-2 py-0.5 rounded-full">
                  {{ Math.round(result.score) }}
                </span>
              </div>
            </div>

            <!-- Description -->
            <p v-if="result.description" class="text-sm text-text-secondary line-clamp-2 pl-7">
              {{ result.description }}
            </p>

            <!-- Keywords -->
            <div v-if="result.keywords?.length" class="flex flex-wrap gap-1 pl-7">
              <span
                v-for="keyword in result.keywords"
                :key="keyword"
                class="text-xs px-2 py-0.5 rounded-full bg-surface-tertiary/50 text-text-tertiary"
              >
                {{ keyword }}
              </span>
            </div>

            <!-- Match Type & Metadata Footer -->
            <div class="flex items-center justify-between gap-2 pl-7 text-xs">
              <!-- Match Type -->
              <TooltipRoot>
                <TooltipTrigger as-child>
                  <div class="flex items-center gap-1.5 text-text-tertiary cursor-help">
                    <svg
                      class="w-3.5 h-3.5"
                      :class="getMatchTypeInfo(result.matchType).color"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" :d="getMatchTypeInfo(result.matchType).icon" />
                    </svg>
                    <span class="capitalize">{{ result.matchType }}</span>
                  </div>
                </TooltipTrigger>
                <TooltipContent
                  side="bottom"
                  class="px-2 py-1 bg-surface-secondary border border-border rounded-md text-xs text-text-secondary shadow-lg z-50"
                >
                  {{ getMatchTypeInfo(result.matchType).label }}
                </TooltipContent>
              </TooltipRoot>

              <!-- Version/Author -->
              <div v-if="result.version || result.author" class="flex items-center gap-2 text-text-tertiary">
                <span v-if="result.version">v{{ result.version }}</span>
                <span v-if="result.author" class="flex items-center gap-1">
                  <svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                  </svg>
                  {{ result.author }}
                </span>
              </div>
            </div>
          </div>
        </ListboxItem>

        <!-- Empty State -->
        <div
          v-if="results.length === 0"
          class="px-3 py-8 text-center"
        >
          <div class="text-text-tertiary">
            <svg class="w-12 h-12 mx-auto mb-2 opacity-50" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
            </svg>
            <p class="text-sm">No tools found</p>
          </div>
        </div>
      </ListboxContent>
    </ListboxRoot>
  </TooltipProvider>
</template>

<style scoped>
.line-clamp-2 {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
</style>
