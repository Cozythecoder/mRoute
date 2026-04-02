<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import {
  TabsRoot,
  TabsList,
  TabsTrigger,
  TabsContent,
  TooltipRoot,
  TooltipTrigger,
  TooltipContent,
  TooltipProvider
} from 'reka-ui'
import FileEditor from './FileEditor.vue'
import ImageViewer from './ImageViewer.vue'
import PDFViewer from './PDFViewer.vue'

interface Props {
  filePath: string
  fileType?: string
}

const props = defineProps<Props>()

const emit = defineEmits<{
  close: []
  error: [message: string]
}>()

// File type detection
const detectedType = computed(() => {
  const ext = props.filePath.split('.').pop()?.toLowerCase() || ''

  // Image types
  if (['png', 'jpg', 'jpeg', 'gif', 'svg', 'webp', 'bmp', 'ico'].includes(ext)) {
    return 'image'
  }

  // PDF
  if (ext === 'pdf') {
    return 'pdf'
  }

  // Text/Code types
  const textTypes = [
    'ts', 'tsx', 'js', 'jsx', 'vue', 'json', 'md', 'css', 'scss', 'html',
    'py', 'rs', 'go', 'java', 'rb', 'php', 'c', 'cpp', 'h', 'hpp', 'swift',
    'kt', 'scala', 'sql', 'yaml', 'yml', 'toml', 'xml', 'sh', 'bash', 'zsh',
    'dockerfile', 'gitignore', 'env', 'txt', 'log', 'ini', 'cfg', 'conf'
  ]

  if (textTypes.includes(ext) || !ext) {
    return 'text'
  }

  return 'unknown'
})

const fileName = computed(() => props.filePath.split('/').pop() || props.filePath)
const editorFiles = computed(() => [])

// Tab state for multi-view if needed (like diff + view)
const activeTab = ref('content')
</script>

<template>
  <TooltipProvider>
    <div class="file-viewer h-full flex flex-col bg-surface-primary">
      <!-- Header -->
      <div class="flex items-center justify-between px-4 py-2 border-b border-border bg-surface-secondary">
        <div class="flex items-center gap-2 min-w-0">
          <!-- File Icon based on type -->
          <svg
            class="w-5 h-5 flex-shrink-0"
            :class="{
              'text-blue-500': detectedType === 'text' && (fileType === 'ts' || fileType === 'tsx'),
              'text-yellow-400': detectedType === 'text' && (fileType === 'js' || fileType === 'jsx'),
              'text-green-500': detectedType === 'text' && fileType === 'vue',
              'text-purple-500': detectedType === 'image',
              'text-red-500': detectedType === 'pdf',
              'text-gray-400': detectedType === 'text' || detectedType === 'unknown'
            }"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              v-if="detectedType === 'image'"
              stroke-linecap="round"
              stroke-linejoin="round"
              stroke-width="2"
              d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"
            />
            <path
              v-else-if="detectedType === 'pdf'"
              stroke-linecap="round"
              stroke-linejoin="round"
              stroke-width="2"
              d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z"
            />
            <path
              v-else
              stroke-linecap="round"
              stroke-linejoin="round"
              stroke-width="2"
              d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
            />
          </svg>

          <TooltipRoot>
            <TooltipTrigger as-child>
              <span class="font-medium text-sm text-truncate max-w-[300px]">{{ fileName }}</span>
            </TooltipTrigger>
            <TooltipContent
              side="bottom"
              class="z-50 px-2 py-1 text-xs bg-surface-secondary border border-border rounded shadow-lg"
            >
              {{ filePath }}
            </TooltipContent>
          </TooltipRoot>

          <span class="text-xs text-text-tertiary px-2 py-0.5 bg-surface-tertiary rounded">
            {{ detectedType.toUpperCase() }}
          </span>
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

      <!-- Content -->
      <div class="flex-1 min-h-0 overflow-hidden">
        <!-- Text/Code Editor -->
        <FileEditor
          v-if="detectedType === 'text'"
          :files="editorFiles"
          :active-path="filePath"
          @save="emit('close')"
          @error="emit('error', $event)"
        />

        <!-- Image Viewer -->
        <ImageViewer
          v-else-if="detectedType === 'image'"
          :file-path="filePath"
        />

        <!-- PDF Viewer -->
        <PDFViewer
          v-else-if="detectedType === 'pdf'"
          :file-path="filePath"
        />

        <!-- Unknown Type -->
        <div v-else class="h-full flex flex-col items-center justify-center text-text-tertiary p-8">
          <svg class="w-16 h-16 mb-4 opacity-50" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1" d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
          </svg>
          <p class="text-lg font-medium mb-2">Unknown File Type</p>
          <p class="text-sm text-center max-w-md">
            This file type ({{ fileType || 'unknown' }}) is not supported for preview.
            You may need to download the file to view it.
          </p>
        </div>
      </div>
    </div>
  </TooltipProvider>
</template>
