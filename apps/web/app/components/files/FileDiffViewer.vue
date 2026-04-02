<script setup lang="ts">
import { computed, ref } from 'vue'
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
  TooltipProvider
} from 'reka-ui'

interface Props {
  original: string
  modified: string
  filename?: string
  diff?: string
}

const props = withDefaults(defineProps<Props>(), {
  filename: ''
})

// View mode
const viewMode = ref<'split' | 'unified'>('unified')
const activeHunk = ref<number | null>(null)

// Types
interface DiffLine {
  type: ' ' | '-' | '+'
  content: string
  oldLineNum?: number
  newLineNum?: number
}

interface DiffHunk {
  oldStart: number
  oldLength: number
  newStart: number
  newLength: number
  lines: DiffLine[]
}

// Computed
const parsedHunks = computed((): DiffHunk[] => {
  if (props.diff) {
    return parseDiff(props.diff)
  }
  return computeDiff(props.original, props.modified)
})

const stats = computed(() => {
  const diff = parsedHunks.value
  let additions = 0
  let deletions = 0

  for (const hunk of diff) {
    for (const line of hunk.lines) {
      if (line.type === '+') additions++
      if (line.type === '-') deletions++
    }
  }

  return { additions, deletions, total: additions + deletions }
})

const hasChanges = computed(() => stats.value.total > 0)

// Methods
function parseDiff(diffText: string): DiffHunk[] {
  const hunks: DiffHunk[] = []
  const lines = diffText.split('\n')

  let currentHunk: DiffHunk | null = null
  let oldLineNum = 0
  let newLineNum = 0

  for (const line of lines) {
    // Hunk header
    const hunkMatch = line.match(/@@ -(\d+),(\d+) \+(\d+),(\d+) @@/)
    if (hunkMatch) {
      if (currentHunk) {
        hunks.push(currentHunk)
      }
      currentHunk = {
        oldStart: parseInt(hunkMatch[1]!, 10),
        oldLength: parseInt(hunkMatch[2]!, 10),
        newStart: parseInt(hunkMatch[3]!, 10),
        newLength: parseInt(hunkMatch[4]!, 10),
        lines: []
      }
      oldLineNum = currentHunk.oldStart
      newLineNum = currentHunk.newStart
      continue
    }

    // Diff line
    if (currentHunk && (line.startsWith(' ') || line.startsWith('-') || line.startsWith('+'))) {
      const type = line[0] as ' ' | '-' | '+'
      const content = line.slice(1)

      const diffLine: DiffLine = {
        type,
        content,
        oldLineNum: type !== '+' ? oldLineNum++ : undefined,
        newLineNum: type !== '-' ? newLineNum++ : undefined
      }

      currentHunk.lines.push(diffLine)
    }
  }

  if (currentHunk) {
    hunks.push(currentHunk)
  }

  return hunks
}

function computeDiff(original: string, modified: string): DiffHunk[] {
  const originalLines = original.split('\n')
  const modifiedLines = modified.split('\n')

  // Simple diff - treat entire content as one hunk
  const lines: DiffLine[] = []
  let oldLineNum = 1
  let newLineNum = 1

  const maxLen = Math.max(originalLines.length, modifiedLines.length)

  for (let i = 0; i < maxLen; i++) {
    const oldLine = originalLines[i]
    const newLine = modifiedLines[i]

    if (i >= originalLines.length) {
      lines.push({ type: '+', content: newLine!, newLineNum: newLineNum++ })
    } else if (i >= modifiedLines.length) {
      lines.push({ type: '-', content: oldLine!, oldLineNum: oldLineNum++ })
    } else if (oldLine !== newLine) {
      lines.push({ type: '-', content: oldLine!, oldLineNum: oldLineNum++ })
      lines.push({ type: '+', content: newLine!, newLineNum: newLineNum++ })
    } else {
      lines.push({
        type: ' ',
        content: oldLine!,
        oldLineNum: oldLineNum++,
        newLineNum: newLineNum++
      })
    }
  }

  return [{
    oldStart: 1,
    oldLength: originalLines.length,
    newStart: 1,
    newLength: modifiedLines.length,
    lines
  }]
}

function getLineClass(type: string): string {
  switch (type) {
    case '+':
      return 'bg-status-success/10'
    case '-':
      return 'bg-status-error/10'
    default:
      return ''
  }
}

function getPrefixClass(type: string): string {
  switch (type) {
    case '+':
      return 'text-status-success'
    case '-':
      return 'text-status-error'
    default:
      return 'text-text-tertiary'
  }
}

function toggleHunk(index: number) {
  activeHunk.value = activeHunk.value === index ? null : index
}
</script>

<template>
  <TooltipProvider>
    <div class="file-diff-viewer h-full flex flex-col bg-surface-primary rounded-lg border border-border overflow-hidden">
      <!-- Header -->
      <div class="flex items-center justify-between px-4 py-3 border-b border-border bg-surface-secondary">
        <div class="flex items-center gap-3">
          <svg class="w-5 h-5 text-text-tertiary" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
          </svg>

          <span class="font-medium text-sm truncate max-w-[300px]">{{ filename }}</span>

          <div class="flex items-center gap-2">
            <span
              v-if="stats.additions > 0"
              class="text-xs text-status-success px-2 py-0.5 bg-status-success/10 rounded-full flex items-center gap-1"
            >
              <svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4" />
              </svg>
              {{ stats.additions }}
            </span>
            <span
              v-if="stats.deletions > 0"
              class="text-xs text-status-error px-2 py-0.5 bg-status-error/10 rounded-full flex items-center gap-1"
            >
              <svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M20 12H4" />
              </svg>
              {{ stats.deletions }}
            </span>
          </div>
        </div>

        <TabsRoot v-model="viewMode" class="flex">
          <TabsList class="flex items-center gap-1 p-1 bg-surface-primary rounded-lg border border-border">
            <TabsTrigger
              value="unified"
              class="px-3 py-1 text-xs rounded-md transition-all duration-150 data-[state=active]:bg-surface-tertiary data-[state=active]:text-text-primary text-text-tertiary hover:text-text-primary"
            >
              Unified
            </TabsTrigger>
            <TabsTrigger
              value="split"
              class="px-3 py-1 text-xs rounded-md transition-all duration-150 data-[state=active]:bg-surface-tertiary data-[state=active]:text-text-primary text-text-tertiary hover:text-text-primary"
            >
              Split
            </TabsTrigger>
          </TabsList>
        </TabsRoot>
      </div>

      <!-- No Changes -->
      <div v-if="!hasChanges" class="flex-1 flex flex-col items-center justify-center text-text-tertiary p-8">
        <svg class="w-16 h-16 mb-4 opacity-50" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
        <p class="text-lg font-medium">No Changes</p>
        <p class="text-sm">The file content is identical</p>
      </div>

      <!-- Unified View -->
      <div v-else-if="viewMode === 'unified'" class="flex-1 overflow-auto">
        <div
          v-for="(hunk, hunkIndex) in parsedHunks"
          :key="hunkIndex"
          class="border-b border-border last:border-0"
        >
          <!-- Hunk Header (Accordion) -->
          <AccordionRoot type="single" collapsible :default-value="'hunk-' + hunkIndex">
            <AccordionItem :value="'hunk-' + hunkIndex">
              <AccordionTrigger class="w-full px-4 py-2 bg-surface-secondary hover:bg-surface-tertiary text-xs font-mono text-text-tertiary flex items-center justify-between transition-colors group">
                <span>@@ -{{ hunk.oldStart }},{{ hunk.oldLength }} +{{ hunk.newStart }},{{ hunk.newLength }} @@</span>
                <svg
                  class="w-4 h-4 transition-transform duration-200 group-data-[state=open]:rotate-180"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7" />
                </svg>
              </AccordionTrigger>

              <AccordionContent class="overflow-hidden">
                <!-- Hunk Lines -->
                <div
                  v-for="(line, lineIndex) in hunk.lines"
                  :key="lineIndex"
                  class="flex text-sm font-mono leading-6"
                  :class="getLineClass(line.type)"
                >
                  <!-- Old Line Number -->
                  <div class="w-12 px-2 text-right text-text-tertiary select-none bg-surface-secondary/50">
                    {{ line.oldLineNum || '' }}
                  </div>

                  <!-- New Line Number -->
                  <div class="w-12 px-2 text-right text-text-tertiary select-none bg-surface-secondary/50 border-r border-border">
                    {{ line.newLineNum || '' }}
                  </div>

                  <!-- Content -->
                  <div class="flex-1 px-4 whitespace-pre overflow-x-auto">
                    <span class="select-none mr-2 w-3 inline-block text-center" :class="getPrefixClass(line.type)">
                      {{ line.type }}
                    </span>
                    <span :class="line.type === '-' ? 'text-status-error' : line.type === '+' ? 'text-status-success' : ''">
                      {{ line.content }}
                    </span>
                  </div>
                </div>
              </AccordionContent>
            </AccordionItem>
          </AccordionRoot>
        </div>
      </div>

      <!-- Split View -->
      <div v-else class="flex-1 overflow-hidden flex">
        <div class="flex-1 overflow-auto border-r border-border">
          <div class="px-4 py-2 bg-surface-secondary text-xs font-medium text-text-tertiary sticky top-0 z-10">
            Original
          </div>
          <div
            v-for="(hunk, hunkIndex) in parsedHunks"
            :key="'old-' + hunkIndex"
          >
            <div class="px-4 py-1 bg-surface-secondary/50 text-xs font-mono text-text-tertiary">
              @@ -{{ hunk.oldStart }},{{ hunk.oldLength }} @@
            </div>
            <div
              v-for="(line, lineIndex) in hunk.lines.filter(l => l.type !== '+')"
              :key="lineIndex"
              class="flex text-sm font-mono leading-6"
              :class="{ 'bg-status-error/10': line.type === '-' }"
            >
              <div class="w-12 px-2 text-right text-text-tertiary select-none bg-surface-secondary/30">
                {{ line.oldLineNum }}
              </div>
              <div class="flex-1 px-4 whitespace-pre overflow-x-auto">
                <span :class="{ 'text-status-error': line.type === '-' }">{{ line.content }}</span>
              </div>
            </div>
          </div>
        </div>

        <div class="flex-1 overflow-auto">
          <div class="px-4 py-2 bg-surface-secondary text-xs font-medium text-text-tertiary sticky top-0 z-10">
            Modified
          </div>
          <div
            v-for="(hunk, hunkIndex) in parsedHunks"
            :key="'new-' + hunkIndex"
          >
            <div class="px-4 py-1 bg-surface-secondary/50 text-xs font-mono text-text-tertiary">
              @@ +{{ hunk.newStart }},{{ hunk.newLength }} @@
            </div>
            <div
              v-for="(line, lineIndex) in hunk.lines.filter(l => l.type !== '-')"
              :key="lineIndex"
              class="flex text-sm font-mono leading-6"
              :class="{ 'bg-status-success/10': line.type === '+' }"
            >
              <div class="w-12 px-2 text-right text-text-tertiary select-none bg-surface-secondary/30">
                {{ line.newLineNum }}
              </div>
              <div class="flex-1 px-4 whitespace-pre overflow-x-auto">
                <span :class="{ 'text-status-success': line.type === '+' }">{{ line.content }}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </TooltipProvider>
</template>
