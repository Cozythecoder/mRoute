<script setup lang="ts">
import type { FileSystemNode } from '../../composables/useFileSystem'

interface Props {
  x: number
  y: number
  node: FileSystemNode | null
}

defineProps<Props>()

const emit = defineEmits<{
  createFile: []
  createFolder: []
  delete: []
  rename: []
  close: []
}>()
</script>

<template>
  <div
    class="fixed z-50 min-w-40 bg-surface-primary border border-border rounded-lg shadow-xl py-1"
    :style="{ left: `${x}px`, top: `${y}px` }"
  >
    <!-- New File -->
    <button
      class="w-full px-4 py-1.5 text-left text-sm text-text-primary hover:bg-surface-secondary flex items-center gap-2 transition-colors"
      @click="emit('createFile')"
    >
      <svg class="w-4 h-4 text-text-tertiary" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
      </svg>
      New File
    </button>

    <!-- New Folder -->
    <button
      class="w-full px-4 py-1.5 text-left text-sm text-text-primary hover:bg-surface-secondary flex items-center gap-2 transition-colors"
      @click="emit('createFolder')"
    >
      <svg class="w-4 h-4 text-text-tertiary" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 13h6m-3-3v6m-9 1V7a2 2 0 012-2h6l2 2h6a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2z" />
      </svg>
      New Folder
    </button>

    <div class="my-1 border-t border-border" />

    <!-- Rename -->
    <button
      class="w-full px-4 py-1.5 text-left text-sm text-text-primary hover:bg-surface-secondary flex items-center gap-2 transition-colors"
      @click="emit('rename')"
    >
      <svg class="w-4 h-4 text-text-tertiary" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
      </svg>
      Rename
    </button>

    <!-- Delete -->
    <button
      class="w-full px-4 py-1.5 text-left text-sm text-status-error hover:bg-status-error/10 flex items-center gap-2 transition-colors"
      @click="emit('delete')"
    >
      <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
      </svg>
      Delete
    </button>
  </div>
</template>
