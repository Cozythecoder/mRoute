<script setup lang="ts">
import type { FileSystemNode } from '../../composables/useFileSystem'

interface Props {
  node: FileSystemNode | null
}

const props = defineProps<Props>()

const emit = defineEmits<{
  confirm: []
  cancel: []
}>()

const isDirectory = props.node?.type === 'directory'
const itemType = isDirectory ? 'folder' : 'file'
const itemName = props.node?.name || ''
</script>

<template>
  <Teleport to="body">
    <div class="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" @click.self="emit('cancel')">
      <div class="w-full max-w-md bg-surface-primary border border-border rounded-xl shadow-2xl p-6">
        <div class="flex items-start gap-4">
          <div class="p-2 bg-status-error/10 rounded-full">
            <svg class="w-6 h-6 text-status-error" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
            </svg>
          </div>

          <div class="flex-1">
            <h3 class="text-lg font-medium mb-1">Delete {{ itemType }}</h3>
            <p class="text-sm text-text-secondary">
              Are you sure you want to delete <strong class="text-text-primary">{{ itemName }}</strong>?
            </p>
            <p v-if="isDirectory" class="text-xs text-status-error mt-2">
              This will delete the folder and all its contents.
            </p>
            <p class="text-xs text-text-tertiary mt-2">
              This action cannot be undone.
            </p>
          </div>
        </div>

        <div class="flex justify-end gap-2 mt-6">
          <button
            class="px-4 py-2 rounded-lg text-sm font-medium text-text-secondary hover:bg-surface-tertiary transition-colors"
            @click="emit('cancel')"
          >
            Cancel
          </button>
          <button
            class="px-4 py-2 rounded-lg text-sm font-medium bg-status-error text-white hover:bg-status-error/90 transition-colors"
            @click="emit('confirm')"
          >
            Delete
          </button>
        </div>
      </div>
    </div>
  </Teleport>
</template>
