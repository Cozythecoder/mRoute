<script setup lang="ts">
import {
  CollapsibleRoot,
  CollapsibleTrigger,
  CollapsibleContent,
  ListboxRoot,
  ListboxContent,
  ListboxItem,
  ListboxItemIndicator,
} from 'reka-ui'
import { ref, computed } from 'vue'
import SearchHighlight from './SearchHighlight.vue'

interface ContentMatch {
  line: number
  column: number
  text: string
  context: {
    before: string[]
    after: string[]
  }
  matchIndex: number
  matchLength: number
}

interface ContentResult {
  file: string
  matches: ContentMatch[]
  totalMatches: number
}

interface Props {
  results: ContentResult[]
  selectedIndex: number
  query: string
}

const props = defineProps<Props>()

const emit = defineEmits<{
  select: [item: { file: string; match: ContentMatch }]
}>()

// Track expanded files
const expandedFiles = ref<Set<string>>(new Set())

function toggleFile(file: string) {
  if (expandedFiles.value.has(file)) {
    expandedFiles.value.delete(file)
  } else {
    expandedFiles.value.add(file)
  }
}

function isFileExpanded(file: string): boolean {
  return expandedFiles.value.has(file)
}

function getFileIcon(file: string): string {
  const ext = file.slice(file.lastIndexOf('.')).toLowerCase()
  const iconMap: Record<string, string> = {
    '.ts': 'text-accent-primary',
    '.tsx': 'text-accent-primary',
    '.js': 'text-status-warning',
    '.vue': 'text-status-success',
  }
  return iconMap[ext] || 'text-text-tertiary'
}

function calculateGlobalIndex(fileIndex: number, matchIndex: number): number {
  let globalIndex = 0
  for (let i = 0; i < fileIndex; i++) {
    globalIndex += props.results[i]?.matches.length || 0
  }
  return globalIndex + matchIndex
}

function isMatchSelected(fileIndex: number, matchIndex: number): boolean {
  return calculateGlobalIndex(fileIndex, matchIndex) === props.selectedIndex
}

// Auto-expand first file if results exist
const fileIds = computed(() => props.results.map(r => r.file))
watch(fileIds, (newIds, oldIds) => {
  if (newIds.length > 0 && oldIds.length === 0) {
    expandedFiles.value = new Set([newIds[0]])
  }
})
</script>

<script lang="ts">
import { watch } from 'vue'
</script>

<template>
  <div class="divide-y divide-border">
    <CollapsibleRoot
      v-for="(result, fileIndex) in results"
      :key="result.file"
      v-model:open="expandedFiles.has(result.file)"
      class="group"
      :default-open="fileIndex === 0"
    >
      <!-- File Header -->
      <CollapsibleTrigger
        class="w-full flex items-center gap-3 px-3 py-3 cursor-pointer hover:bg-surface-tertiary/30 transition-colors"
        @click="toggleFile(result.file)"
      >
        <!-- File Icon -->
        <div :class="['flex-shrink-0', getFileIcon(result.file)]">
          <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
          </svg>
        </div>

        <!-- File Path -->
        <span class="flex-1 text-sm font-medium text-text-primary truncate text-left">
          {{ result.file }}
        </span>

        <!-- Match Count -->
        <span class="flex-shrink-0 text-xs text-accent-primary bg-accent-primary/10 px-2 py-0.5 rounded-full">
          {{ result.totalMatches }} matches
        </span>

        <!-- Expand Icon -->
        <svg
          class="w-4 h-4 text-text-tertiary transition-transform duration-200"
          :class="{ 'rotate-90': isFileExpanded(result.file) }"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7" />
        </svg>
      </CollapsibleTrigger>

      <!-- Match List -->
      <CollapsibleContent class="overflow-hidden">
        <div class="border-t border-border/50">
          <ListboxRoot class="w-full">
            <ListboxContent>
              <ListboxItem
                v-for="(match, matchIndex) in result.matches"
                :key="`${match.line}-${match.column}`"
                :value="`${result.file}:${match.line}`"
                class="px-3 py-3 pl-11 cursor-pointer transition-colors data-[highlighted]:bg-surface-tertiary/50 data-[selected]:bg-accent-primary/10"
                :data-selected="isMatchSelected(fileIndex, matchIndex)"
                @click="emit('select', { file: result.file, match })"
              >
                <!-- Match Line -->
                <div class="flex gap-4">
                  <!-- Line Number -->
                  <span class="flex-shrink-0 w-10 text-xs text-text-tertiary font-mono text-right">
                    {{ match.line }}
                  </span>

                  <!-- Line Content -->
                  <div class="flex-1 min-w-0">
                    <p class="text-sm text-text-primary font-mono">
                      <SearchHighlight
                        :text="match.text"
                        :start-index="match.matchIndex"
                        :length="match.matchLength"
                      />
                    </p>

                    <!-- Context Lines Before -->
                    <div v-if="match.context.before.length > 0" class="mt-1 space-y-0.5">
                      <div
                        v-for="(ctx, idx) in match.context.before"
                        :key="`before-${idx}`"
                        class="flex gap-4 text-xs text-text-tertiary/60"
                      >
                        <span class="w-10 text-right font-mono">
                          {{ match.line - match.context.before.length + idx }}
                        </span>
                        <span class="font-mono truncate">{{ ctx }}</span>
                      </div>
                    </div>

                    <!-- Context Lines After -->
                    <div v-if="match.context.after.length > 0" class="mt-1 space-y-0.5">
                      <div
                        v-for="(ctx, idx) in match.context.after"
                        :key="`after-${idx}`"
                        class="flex gap-4 text-xs text-text-tertiary/60"
                      >
                        <span class="w-10 text-right font-mono">
                          {{ match.line + idx + 1 }}
                        </span>
                        <span class="font-mono truncate">{{ ctx }}</span>
                      </div>
                    </div>
                  </div>
                </div>
              </ListboxItem>
            </ListboxContent>
          </ListboxRoot>
        </div>
      </CollapsibleContent>
    </CollapsibleRoot>

    <!-- Empty State -->
    <div v-if="results.length === 0" class="px-3 py-8 text-center">
      <svg class="w-12 h-12 mx-auto mb-2 text-text-tertiary/50" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M10 20l4-16m4 4l4 4-4 4M6 16l-4-4 4-4" />
      </svg>
      <p class="text-sm text-text-tertiary">No content matches found</p>
    </div>
  </div>
</template>
