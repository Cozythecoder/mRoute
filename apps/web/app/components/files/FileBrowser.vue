<script setup lang="ts">
import { ref, computed, onMounted, watch } from 'vue'
import { useFileSystem, type FileSystemNode, type GitFileStatus } from '../../composables/useFileSystem'
import FileBreadcrumb from './FileBreadcrumb.vue'
import FileTreeNode from './FileTreeNode.vue'
import FileEditor from './FileEditor.vue'
import GitPanel from './GitPanel.vue'
import FileContextMenu from './FileContextMenu.vue'
import CreateItemDialog from './CreateItemDialog.vue'
import DeleteConfirmDialog from './DeleteConfirmDialog.vue'

// Props
interface Props {
  initialPath?: string
}

const props = withDefaults(defineProps<Props>(), {
  initialPath: ''
})

// Emits
const emit = defineEmits<{
  fileOpen: [node: FileSystemNode]
}>()

// File system composable
const fs = useFileSystem()

// UI State
const showGitPanel = ref(false)
const showCreateDialog = ref(false)
const showDeleteDialog = ref(false)
const createType = ref<'file' | 'directory'>('file')
const createParentPath = ref('')
const itemToDelete = ref<FileSystemNode | null>(null)
const contextMenu = ref({
  show: false,
  x: 0,
  y: 0,
  node: null as FileSystemNode | null,
})

// Computed
const breadcrumbItems = computed(() => {
  const items = [{ label: 'workspace', path: '' }]
  if (fs.currentDirectory.value) {
    const parts = fs.currentDirectory.value.split('/').filter(Boolean)
    let path = ''
    for (const part of parts) {
      path = path ? `${path}/${part}` : part
      items.push({ label: part, path })
    }
  }
  return items
})

const totalItems = computed(() => {
  return fs.directoryTree.value?.children?.length || 0
})

// Methods
async function navigateTo(path: string) {
  await fs.listDirectory(path)
}

function handleContextMenu(event: MouseEvent, node: FileSystemNode) {
  event.preventDefault()
  contextMenu.value = {
    show: true,
    x: event.clientX,
    y: event.clientY,
    node,
  }
}

function closeContextMenu() {
  contextMenu.value.show = false
}

function handleCreateFile(parentPath: string = fs.currentDirectory.value) {
  createType.value = 'file'
  createParentPath.value = parentPath
  showCreateDialog.value = true
  closeContextMenu()
}

function handleCreateFolder(parentPath: string = fs.currentDirectory.value) {
  createType.value = 'directory'
  createParentPath.value = parentPath
  showCreateDialog.value = true
  closeContextMenu()
}

function handleDelete(node: FileSystemNode) {
  itemToDelete.value = node
  showDeleteDialog.value = true
  closeContextMenu()
}

async function confirmDelete() {
  if (!itemToDelete.value) return

  try {
    await fs.deleteItem(
      itemToDelete.value.path,
      itemToDelete.value.type === 'directory'
    )
    showDeleteDialog.value = false
    itemToDelete.value = null
  } catch (err) {
    console.error('Failed to delete:', err)
  }
}

async function handleRename(node: FileSystemNode) {
  closeContextMenu()

  if (typeof window === 'undefined') return

  const nextName = window.prompt(`Rename ${node.name} to:`, node.name)
  if (!nextName) return

  const trimmedName = nextName.trim()
  if (!trimmedName || trimmedName === node.name) return

  const parentSegments = node.path.split('/').slice(0, -1)
  const newPath = [...parentSegments, trimmedName].filter(Boolean).join('/')

  try {
    await fs.renameItem(node.path, newPath)
  } catch (err) {
    console.error('Failed to rename item:', err)
  }
}

async function handleCreateItem(name: string) {
  const path = createParentPath.value
    ? `${createParentPath.value}/${name}`
    : name

  try {
    await fs.createItem(path, createType.value)
    showCreateDialog.value = false
  } catch (err) {
    console.error('Failed to create item:', err)
  }
}

async function handleSelectNode(node: FileSystemNode) {
  if (node.type === 'directory') {
    navigateTo(node.path)
  } else {
    try {
      await fs.openFile(node.path)
      emit('fileOpen', node)
    } catch (err) {
      console.error('Failed to open file:', err)
    }
  }
}

function getGitStatusColor(status?: GitFileStatus): string {
  switch (status) {
    case 'modified': return 'text-status-warning'
    case 'added': return 'text-status-success'
    case 'deleted': return 'text-status-error'
    case 'untracked': return 'text-text-tertiary'
    default: return ''
  }
}

// Keyboard shortcuts
function handleKeyDown(event: KeyboardEvent) {
  // Ctrl/Cmd + S to save
  if ((event.ctrlKey || event.metaKey) && event.key === 's') {
    event.preventDefault()
    if (fs.activeFile.value) {
      fs.saveFile(fs.activeFile.value.path, fs.activeFile.value.content)
    }
  }
}

// Initialize
onMounted(() => {
  fs.listDirectory(props.initialPath)
  fs.getGitStatus()
  window.addEventListener('keydown', handleKeyDown)
  window.addEventListener('click', closeContextMenu)
})

watch(() => props.initialPath, (newPath) => {
  if (newPath !== fs.currentDirectory.value) {
    fs.listDirectory(newPath)
  }
})
</script>

<template>
  <div class="file-browser h-full flex flex-col bg-surface-primary rounded-lg border border-border overflow-hidden">
    <!-- Header -->
    <div class="flex items-center gap-2 p-3 border-b border-border bg-surface-secondary">
      <!-- Navigation -->
      <div class="flex items-center gap-1">
        <button
          class="p-1.5 rounded-md hover:bg-surface-tertiary text-text-secondary transition-colors"
          title="Go to workspace root"
          @click="navigateTo('')"
        >
          <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
          </svg>
        </button>

        <button
          class="p-1.5 rounded-md hover:bg-surface-tertiary text-text-secondary transition-colors"
          :class="{ 'opacity-50 cursor-not-allowed': !fs.currentDirectory.value }"
          :disabled="!fs.currentDirectory.value"
          title="Go to parent directory"
          @click="fs.navigateToParent()"
        >
          <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 10l7-7m0 0l7 7m-7-7v18" />
          </svg>
        </button>
      </div>

      <!-- Breadcrumb -->
      <FileBreadcrumb
        :items="breadcrumbItems"
        class="flex-1 min-w-0"
        @navigate="navigateTo"
      />

      <!-- Actions -->
      <div class="flex items-center gap-1">
        <!-- New File -->
        <button
          class="p-1.5 rounded-md hover:bg-surface-tertiary text-text-secondary transition-colors"
          title="New file"
          @click="handleCreateFile()"
        >
          <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
          </svg>
        </button>

        <!-- New Folder -->
        <button
          class="p-1.5 rounded-md hover:bg-surface-tertiary text-text-secondary transition-colors"
          title="New folder"
          @click="handleCreateFolder()"
        >
          <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 13h6m-3-3v6m-9 1V7a2 2 0 012-2h6l2 2h6a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2z" />
          </svg>
        </button>

        <!-- Git Panel Toggle -->
        <button
          class="p-1.5 rounded-md hover:bg-surface-tertiary transition-colors"
          :class="showGitPanel ? 'text-accent-primary' : 'text-text-secondary'"
          title="Toggle git panel"
          @click="showGitPanel = !showGitPanel"
        >
          <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A1.994 1.994 0 013 12V7a4 4 0 014-4z" />
          </svg>
        </button>

        <!-- Refresh -->
        <button
          class="p-1.5 rounded-md hover:bg-surface-tertiary text-text-secondary transition-colors"
          :class="{ 'animate-spin': fs.isLoading.value }"
          title="Refresh"
          @click="fs.listDirectory(fs.currentDirectory.value)"
        >
          <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
          </svg>
        </button>
      </div>
    </div>

    <!-- Main Content -->
    <div class="flex-1 min-h-0 flex">
      <!-- Left Panel - File Tree -->
      <div class="w-64 flex flex-col border-r border-border">
        <!-- Git Status Bar -->
        <div
          v-if="fs.gitStatus.value"
          class="px-3 py-2 border-b border-border text-xs flex items-center gap-2 cursor-pointer hover:bg-surface-secondary"
          @click="showGitPanel = !showGitPanel"
        >
          <span class="font-medium">{{ fs.gitStatus.value.branch }}</span>
          <span v-if="fs.gitStatus.value.staged.length > 0" class="text-status-success">
            +{{ fs.gitStatus.value.staged.length }}
          </span>
          <span v-if="fs.gitStatus.value.unstaged.length > 0" class="text-status-warning">
            ~{{ fs.gitStatus.value.unstaged.length }}
          </span>
          <span v-if="fs.gitStatus.value.untracked.length > 0" class="text-text-tertiary">
            ?{{ fs.gitStatus.value.untracked.length }}
          </span>
        </div>

        <!-- File Tree -->
        <div class="flex-1 overflow-auto p-2">
          <div v-if="fs.isLoading.value" class="flex items-center justify-center h-32">
            <svg class="w-6 h-6 animate-spin text-accent-primary" fill="none" viewBox="0 0 24 24">
              <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" />
              <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
            </svg>
          </div>

          <div v-else-if="fs.error.value" class="p-4 text-center">
            <p class="text-status-error text-sm">{{ fs.error.value }}</p>
            <button
              class="mt-2 text-xs text-accent-primary hover:underline"
              @click="fs.listDirectory(fs.currentDirectory.value)"
            >
              Retry
            </button>
          </div>

          <div v-else-if="fs.directoryTree.value?.children" class="space-y-0.5">
            <FileTreeNode
              v-for="node in fs.directoryTree.value.children"
              :key="node.path"
              :node="node"
              :git-status="fs.gitStatus.value?.files.find(f => f.path === node.path)?.status"
              @select="handleSelectNode"
              @context-menu="handleContextMenu"
            />
          </div>

          <div v-else class="p-4 text-center text-text-tertiary text-sm">
            Empty directory
          </div>
        </div>

        <!-- Status Bar -->
        <div class="px-3 py-2 border-t border-border text-xs text-text-tertiary flex justify-between">
          <span>{{ totalItems }} items</span>
          <span v-if="fs.modifiedFiles.value.length > 0" class="text-status-warning">
            {{ fs.modifiedFiles.value.length }} unsaved
          </span>
        </div>
      </div>

      <!-- Git Panel (optional) -->
      <GitPanel
        v-if="showGitPanel"
        class="w-64 border-r border-border"
        @close="showGitPanel = false"
      />

      <!-- Right Panel - File Editor -->
      <div class="flex-1 min-w-0">
        <FileEditor
          v-if="fs.openFiles.value.length > 0"
          :files="fs.openFiles.value"
          :active-path="fs.activeFilePath.value"
          @close="fs.closeFile"
          @select="fs.setActiveFile"
          @change="fs.setFileContent"
          @save="fs.saveFile"
        />

        <!-- Empty State -->
        <div v-else class="h-full flex flex-col items-center justify-center text-text-tertiary p-8">
          <svg class="w-16 h-16 mb-4 opacity-50" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
          </svg>
          <p class="text-lg font-medium mb-1">No file open</p>
          <p class="text-sm opacity-75">Select a file from the tree to edit it</p>
        </div>
      </div>
    </div>

    <!-- Context Menu -->
    <FileContextMenu
      v-if="contextMenu.show"
      :x="contextMenu.x"
      :y="contextMenu.y"
      :node="contextMenu.node"
      @create-file="handleCreateFile(contextMenu.node?.path + '')"
      @create-folder="handleCreateFolder(contextMenu.node?.path + '')"
      @delete="handleDelete(contextMenu.node!)"
      @rename="handleRename(contextMenu.node!)"
      @close="closeContextMenu"
    />

    <!-- Dialogs -->
    <CreateItemDialog
      v-if="showCreateDialog"
      :type="createType"
      :parent-path="createParentPath"
      @create="handleCreateItem"
      @cancel="showCreateDialog = false"
    />

    <DeleteConfirmDialog
      v-if="showDeleteDialog"
      :node="itemToDelete"
      @confirm="confirmDelete"
      @cancel="showDeleteDialog = false"
    />
  </div>
</template>
