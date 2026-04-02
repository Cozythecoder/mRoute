<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
  TreeRoot,
  TreeItem,
  type FlattenedItem
} from 'reka-ui'
import RekaButton from '../reka/RekaButton.vue'

export interface FileTreeNode {
  name: string
  path: string
  type: 'file' | 'directory'
  size?: number
  mtime?: string
  children?: FileTreeNode[]
}

// Tree view item interface for Reka UI Tree - matches FlattenedItem structure
interface TreeViewItem {
  id: string
  name: string
  isLeaf: boolean
  level: number
  data: FileTreeNode
  parentId?: string
  index: number
  children?: TreeViewItem[]
}

interface Props {
  nodes: FileTreeNode[]
  selectedPath?: string
  expandedPaths?: Set<string>
  loading?: boolean
  searchQuery?: string
}

const props = withDefaults(defineProps<Props>(), {
  selectedPath: '',
  expandedPaths: () => new Set(),
  loading: false,
  searchQuery: ''
})

const emit = defineEmits<{
  select: [node: FileTreeNode]
  toggle: [node: FileTreeNode]
  expand: [path: string]
  collapse: [path: string]
}>()

// Track expanded items
const expandedItems = ref<Set<string>>(new Set(props.expandedPaths))

// Convert FileTreeNode to TreeViewItem format for Reka UI
function convertToTreeItem(node: FileTreeNode, level: number = 0, parentId?: string, index: number = 0): TreeViewItem {
  const isExpanded = expandedItems.value.has(node.path)

  const treeItem: TreeViewItem = {
    id: node.path,
    name: node.name,
    isLeaf: node.type === 'file',
    level,
    parentId,
    index,
    data: node
  }

  // Add children if expanded or if it's the root level
  if (node.children && node.children.length > 0 && (isExpanded || level === 0)) {
    treeItem.children = node.children.map((child, idx) => convertToTreeItem(child, level + 1, node.path, idx))
  }

  return treeItem
}

const treeItems = computed((): TreeViewItem[] => {
  return props.nodes.map((node, idx) => convertToTreeItem(node, 0, undefined, idx))
})

// Filter nodes based on search query
const filteredItems = computed((): TreeViewItem[] => {
  if (!props.searchQuery) return treeItems.value

  const searchLower = props.searchQuery.toLowerCase()

  function filterNode(node: TreeViewItem): TreeViewItem | null {
    const fileNode = node.data as FileTreeNode
    const matches = fileNode.name.toLowerCase().includes(searchLower)

    if (matches) return node

    if (node.children) {
      const filteredChildren = node.children
        .map(filterNode)
        .filter((n): n is TreeViewItem => n !== null)

      if (filteredChildren.length > 0) {
        return { ...node, children: filteredChildren }
      }
    }

    return null
  }

  return treeItems.value.map(filterNode).filter((n): n is TreeViewItem => n !== null)
})

// Track selection
const selectedItems = computed(() => {
  return props.selectedPath ? [props.selectedPath] : []
})

function getFileIcon(node: FileTreeNode): string {
  if (node.type === 'directory') {
    return expandedItems.value.has(node.path) ? 'folder-open' : 'folder'
  }

  const ext = node.name.split('.').pop()?.toLowerCase()
  const iconMap: Record<string, string> = {
    ts: 'code',
    tsx: 'code',
    js: 'code',
    jsx: 'code',
    vue: 'code',
    json: 'cog',
    md: 'document-text',
    css: 'paint-brush',
    scss: 'paint-brush',
    html: 'globe-alt',
    svg: 'photo',
    png: 'photo',
    jpg: 'photo',
    pdf: 'document',
    py: 'code',
    rs: 'code',
    go: 'code',
    java: 'code',
    sql: 'database',
    yaml: 'cog',
    yml: 'cog',
    dockerfile: 'cube',
    sh: 'terminal',
    bash: 'terminal',
    zsh: 'terminal'
  }

  return iconMap[ext || ''] || 'document'
}

function getIconColor(node: FileTreeNode): string {
  if (node.type === 'directory') {
    return 'text-yellow-500'
  }

  const ext = node.name.split('.').pop()?.toLowerCase()
  const colorMap: Record<string, string> = {
    ts: 'text-blue-500',
    tsx: 'text-blue-500',
    js: 'text-yellow-400',
    jsx: 'text-yellow-400',
    vue: 'text-green-500',
    json: 'text-gray-400',
    md: 'text-gray-300',
    css: 'text-pink-500',
    scss: 'text-pink-500',
    html: 'text-orange-500',
    svg: 'text-purple-500',
    png: 'text-purple-500',
    jpg: 'text-purple-500',
    pdf: 'text-red-500',
    py: 'text-blue-400',
    rs: 'text-orange-600',
    go: 'text-cyan-400',
    java: 'text-orange-400',
    sql: 'text-blue-300',
    yaml: 'text-gray-400',
    yml: 'text-gray-400'
  }

  return colorMap[ext || ''] || 'text-gray-400'
}

function formatSize(bytes?: number): string {
  if (!bytes) return ''
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function handleSelect(item: FlattenedItem<TreeViewItem>) {
  const node = item.value as TreeViewItem
  emit('select', node.data)
}

function handleToggle(item: FlattenedItem<TreeViewItem>) {
  const node = item.value as TreeViewItem
  const path = node.id

  if (expandedItems.value.has(path)) {
    expandedItems.value.delete(path)
    emit('collapse', path)
  } else {
    expandedItems.value.add(path)
    emit('expand', path)
  }

  emit('toggle', node.data)
}

// Sync with external expandedPaths prop
watch(() => props.expandedPaths, (newPaths) => {
  expandedItems.value = new Set(newPaths)
}, { deep: true })
</script>

<template>
  <div class="file-tree h-full flex flex-col">
    <!-- Empty State -->
    <div v-if="filteredItems.length === 0 && !loading" class="flex flex-col items-center justify-center h-full text-text-tertiary p-4">
      <svg class="w-12 h-12 mb-3 opacity-50" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z" />
      </svg>
      <p class="text-sm">No files found</p>
    </div>

    <!-- Loading State -->
    <div v-else-if="loading" class="flex items-center justify-center h-full">
      <svg class="w-8 h-8 animate-spin text-text-tertiary" fill="none" viewBox="0 0 24 24">
        <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
        <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
      </svg>
    </div>

    <!-- Tree -->
    <TreeRoot
      v-else
      v-model:selected="selectedItems"
      :items="filteredItems"
      :get-key="(item: TreeViewItem) => item.id"
      class="flex-1 overflow-auto"
      @select="handleSelect"
    >
      <template #default="{ flattenItems }">
        <div class="space-y-0.5">
          <TreeItem
            v-for="flatItem in flattenItems"
            :key="flatItem.value.id"
            :item="flatItem"
            :level="flatItem.level"
            class="group"
          >
            <template #default="{ isSelected, isExpanded }">
              <div
                class="flex items-center gap-2 px-2 py-1.5 rounded-lg cursor-pointer transition-all duration-150"
                :class="[
                  isSelected
                    ? 'bg-accent-primary/10 text-accent-primary'
                    : 'hover:bg-surface-secondary text-text-primary',
                  flatItem.value.data?.type === 'directory' ? 'font-medium' : 'font-normal'
                ]"
                :style="{ paddingLeft: `${(flatItem.level || 0) * 16 + 8}px` }"
              >
                <!-- Expand/Collapse Button -->
                <button
                  v-if="!flatItem.value.isLeaf"
                  type="button"
                  class="w-4 h-4 flex items-center justify-center text-text-tertiary hover:text-text-primary transition-colors"
                  @click.stop="handleToggle(flatItem)"
                >
                  <svg
                    class="w-4 h-4 transition-transform duration-150"
                    :class="{ 'rotate-90': isExpanded }"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7" />
                  </svg>
                </button>
                <span v-else class="w-4" />

                <!-- File/Folder Icon -->
                <svg
                  class="w-5 h-5 flex-shrink-0"
                  :class="getIconColor(flatItem.value.data)"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    v-if="getFileIcon(flatItem.value.data) === 'folder'"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    stroke-width="2"
                    d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z"
                  />
                  <path
                    v-else-if="getFileIcon(flatItem.value.data) === 'folder-open'"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    stroke-width="2"
                    d="M5 19a2 2 0 01-2-2V7a2 2 0 012-2h4l2 2h4a2 2 0 012 2v1M5 19h14a2 2 0 002-2v-5a2 2 0 00-2-2H9a2 2 0 00-2 2v5a2 2 0 01-2 2z"
                  />
                  <path
                    v-else-if="getFileIcon(flatItem.value.data) === 'code'"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    stroke-width="2"
                    d="M10 20l4-16m4 4l4 4-4 4M6 16l-4-4 4-4"
                  />
                  <path
                    v-else-if="getFileIcon(flatItem.value.data) === 'document-text'"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    stroke-width="2"
                    d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                  />
                  <path
                    v-else-if="getFileIcon(flatItem.value.data) === 'photo'"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    stroke-width="2"
                    d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"
                  />
                  <path
                    v-else-if="getFileIcon(flatItem.value.data) === 'document'"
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
                    d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z"
                  />
                </svg>

                <!-- Name -->
                <span class="flex-1 text-sm truncate">
                  {{ flatItem.value.name }}
                </span>

                <!-- Size for files -->
                <span
                  v-if="flatItem.value.data?.type === 'file' && flatItem.value.data?.size"
                  class="text-xs text-text-tertiary"
                >
                  {{ formatSize(flatItem.value.data?.size) }}
                </span>
              </div>
            </template>
          </TreeItem>
        </div>
      </template>
    </TreeRoot>
  </div>
</template>
