<script setup lang="ts">
import { computed, ref } from 'vue'
import type { FileSystemNode, GitFileStatus } from '../../composables/useFileSystem'

interface Props {
  node: FileSystemNode
  gitStatus?: GitFileStatus
  selectedPath?: string
  level?: number
}

const props = withDefaults(defineProps<Props>(), {
  level: 0,
  selectedPath: '',
})

const emit = defineEmits<{
  select: [node: FileSystemNode]
  contextMenu: [event: MouseEvent, node: FileSystemNode]
}>()

const isExpanded = ref(false)
const isSelected = computed(() => props.selectedPath === props.node.path)
const isDirectory = computed(() => props.node.type === 'directory')

function getFileIcon(): string {
  if (isDirectory.value) {
    return isExpanded.value ? 'folder-open' : 'folder'
  }

  // Use icon from node if available
  if (props.node.icon) {
    return props.node.icon
  }

  const ext = props.node.name.split('.').pop()?.toLowerCase()
  const iconMap: Record<string, string> = {
    ts: 'typescript',
    tsx: 'react',
    js: 'javascript',
    jsx: 'react',
    vue: 'vue',
    json: 'json',
    md: 'markdown',
    css: 'css',
    scss: 'scss',
    html: 'html',
    svg: 'svg',
    png: 'image',
    jpg: 'image',
    pdf: 'pdf',
    py: 'python',
    rs: 'rust',
    go: 'go',
    java: 'java',
    sql: 'database',
    yaml: 'yaml',
    yml: 'yaml',
  }

  return iconMap[ext || ''] || 'file'
}

function getIconClass(): string {
  if (isDirectory.value) {
    return isExpanded.value ? 'text-yellow-400' : 'text-yellow-500'
  }

  // Use color based on file type
  const ext = props.node.name.split('.').pop()?.toLowerCase()
  const colorMap: Record<string, string> = {
    ts: 'text-blue-400',
    tsx: 'text-blue-400',
    js: 'text-yellow-300',
    jsx: 'text-yellow-300',
    vue: 'text-green-400',
    json: 'text-gray-400',
    md: 'text-blue-300',
    css: 'text-pink-400',
    scss: 'text-pink-400',
    html: 'text-orange-400',
    svg: 'text-purple-400',
    png: 'text-purple-400',
    jpg: 'text-purple-400',
    pdf: 'text-red-400',
    py: 'text-blue-300',
    rs: 'text-orange-500',
    go: 'text-cyan-400',
    java: 'text-orange-300',
    sql: 'text-blue-200',
  }

  return colorMap[ext || ''] || 'text-gray-400'
}

function getGitStatusClass(): string {
  switch (props.gitStatus) {
    case 'modified': return 'text-status-warning'
    case 'added': return 'text-status-success'
    case 'deleted': return 'text-status-error'
    case 'untracked': return 'text-text-tertiary'
    default: return ''
  }
}

function getGitStatusIcon(): string {
  switch (props.gitStatus) {
    case 'modified': return '~'
    case 'added': return '+'
    case 'deleted': return '-'
    case 'untracked': return '?'
    default: return ''
  }
}

function formatSize(bytes?: number): string {
  if (!bytes) return ''
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function handleSelect() {
  emit('select', props.node)
}

function handleToggle(event: MouseEvent) {
  if (isDirectory.value) {
    event.stopPropagation()
    isExpanded.value = !isExpanded.value
  }
}

function handleContextMenu(event: MouseEvent) {
  emit('contextMenu', event, props.node)
}
</script>

<template>
  <div>
    <div
      class="group flex items-center gap-1.5 px-2 py-1 rounded-md cursor-pointer transition-all duration-150"
      :class="[
        isSelected
          ? 'bg-accent-primary/10 text-accent-primary'
          : 'hover:bg-surface-secondary text-text-primary',
        isDirectory ? 'font-medium' : 'font-normal'
      ]"
      :style="{ paddingLeft: `${level * 12 + 8}px` }"
      @click="handleSelect"
      @contextmenu.prevent="handleContextMenu"
    >
      <!-- Expand/Collapse for directories -->
      <button
        v-if="isDirectory"
        type="button"
        class="w-4 h-4 flex items-center justify-center text-text-tertiary hover:text-text-primary transition-colors flex-shrink-0"
        @click="handleToggle"
      >
        <svg
          class="w-3 h-3 transition-transform duration-150"
          :class="{ 'rotate-90': isExpanded }"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7" />
        </svg>
      </button>
      <span v-else class="w-4 flex-shrink-0" />

      <!-- File/Folder Icon -->
      <svg
        class="w-4 h-4 flex-shrink-0"
        :class="getIconClass()"
        fill="none"
        stroke="currentColor"
        viewBox="0 0 24 24"
      >
        <!-- Folder Closed -->
        <path
          v-if="getFileIcon() === 'folder'"
          stroke-linecap="round"
          stroke-linejoin="round"
          stroke-width="2"
          d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z"
        />
        <!-- Folder Open -->
        <path
          v-else-if="getFileIcon() === 'folder-open'"
          stroke-linecap="round"
          stroke-linejoin="round"
          stroke-width="2"
          d="M5 19a2 2 0 01-2-2V7a2 2 0 012-2h4l2 2h4a2 2 0 012 2v1M5 19h14a2 2 0 002-2v-5a2 2 0 00-2-2H9a2 2 0 00-2 2v5a2 2 0 01-2 2z"
        />
        <!-- TypeScript -->
        <path
          v-else-if="getFileIcon() === 'typescript'"
          stroke-linecap="round"
          stroke-linejoin="round"
          stroke-width="2"
          d="M10 20l4-16m4 4l4 4-4 4M6 16l-4-4 4-4"
        />
        <!-- React -->
        <circle
          v-else-if="getFileIcon() === 'react'"
          cx="12"
          cy="12"
          r="3"
          stroke-linecap="round"
          stroke-linejoin="round"
          stroke-width="2"
        />
        <!-- Vue -->
        <path
          v-else-if="getFileIcon() === 'vue'"
          stroke-linecap="round"
          stroke-linejoin="round"
          stroke-width="2"
          d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"
        />
        <!-- Python -->
        <path
          v-else-if="getFileIcon() === 'python'"
          stroke-linecap="round"
          stroke-linejoin="round"
          stroke-width="2"
          d="M12 2v6m0 8v6m-6-8h12"
        />
        <!-- Rust -->
        <path
          v-else-if="getFileIcon() === 'rust'"
          stroke-linecap="round"
          stroke-linejoin="round"
          stroke-width="2"
          d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10"
        />
        <!-- Go -->
        <path
          v-else-if="getFileIcon() === 'go'"
          stroke-linecap="round"
          stroke-linejoin="round"
          stroke-width="2"
          d="M13 10V3L4 14h7v7l9-11h-7z"
        />
        <!-- Markdown -->
        <path
          v-else-if="getFileIcon() === 'markdown'"
          stroke-linecap="round"
          stroke-linejoin="round"
          stroke-width="2"
          d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
        />
        <!-- JSON -->
        <path
          v-else-if="getFileIcon() === 'json'"
          stroke-linecap="round"
          stroke-linejoin="round"
          stroke-width="2"
          d="M4 6h16M4 10h16M4 14h16M4 18h16"
        />
        <!-- CSS -->
        <path
          v-else-if="getFileIcon() === 'css'"
          stroke-linecap="round"
          stroke-linejoin="round"
          stroke-width="2"
          d="M7 21a4 4 0 01-4-4V5a2 2 0 012-2h4a2 2 0 012 2v12a4 4 0 01-4 4zm0 0h12a2 2 0 002-2v-4a2 2 0 00-2-2h-2.343M11 7.343l1.657-1.657a2 2 0 012.828 0l2.829 2.829a2 2 0 010 2.828l-8.486 8.485M7 17h.01"
        />
        <!-- Image -->
        <path
          v-else-if="getFileIcon() === 'image'"
          stroke-linecap="round"
          stroke-linejoin="round"
          stroke-width="2"
          d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"
        />
        <!-- SVG -->
        <path
          v-else-if="getFileIcon() === 'svg'"
          stroke-linecap="round"
          stroke-linejoin="round"
          stroke-width="2"
          d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"
        />
        <!-- PDF -->
        <path
          v-else-if="getFileIcon() === 'pdf'"
          stroke-linecap="round"
          stroke-linejoin="round"
          stroke-width="2"
          d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z"
        />
        <!-- Database -->
        <path
          v-else-if="getFileIcon() === 'database'"
          stroke-linecap="round"
          stroke-linejoin="round"
          stroke-width="2"
          d="M4 7v10c0 2.21 3.582 4 8 4s8-1.79 8-4V7M4 7c0 2.21 3.582 4 8 4s8-1.79 8-4M4 7c0-2.21 3.582-4 8-4s8 1.79 8 4m0 5c0 2.21-3.582 4-8 4s-8-1.79-8-4"
        />
        <!-- Archive -->
        <path
          v-else-if="getFileIcon() === 'archive'"
          stroke-linecap="round"
          stroke-linejoin="round"
          stroke-width="2"
          d="M5 8h14M5 8a2 2 0 110-4h14a2 2 0 110 4M5 8v10a2 2 0 002 2h10a2 2 0 002-2V8m-9 4h4"
        />
        <!-- Default File -->
        <path
          v-else
          stroke-linecap="round"
          stroke-linejoin="round"
          stroke-width="2"
          d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
        />
      </svg>

      <!-- Name -->
      <span
        class="flex-1 text-sm truncate"
        :class="{ 'text-accent-primary font-medium': isSelected }"
      >
        {{ node.name }}
      </span>

      <!-- Git Status Indicator -->
      <span
        v-if="gitStatus && gitStatus !== 'unmodified'"
        class="text-xs font-mono w-3 text-center"
        :class="getGitStatusClass()"
        :title="`Git: ${gitStatus}`"
      >
        {{ getGitStatusIcon() }}
      </span>

      <!-- Size for files -->
      <span
        v-if="!isDirectory && node.size"
        class="text-xs text-text-tertiary opacity-0 group-hover:opacity-100 transition-opacity"
      >
        {{ formatSize(node.size) }}
      </span>
    </div>

    <!-- Children (recursive) -->
    <div v-if="isDirectory && isExpanded && node.children && node.children.length > 0" class="mt-0.5">
      <FileTreeNode
        v-for="child in node.children"
        :key="child.path"
        :node="child"
        :git-status="child.gitStatus"
        :selected-path="selectedPath"
        :level="level + 1"
        @select="emit('select', $event)"
        @context-menu="emit('contextMenu', $event[0], $event[1])"
      />
    </div>
  </div>
</template>
