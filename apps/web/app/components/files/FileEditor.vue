<script setup lang="ts">
import { ref, computed, watch, onMounted, nextTick } from 'vue'
import FileDiffViewer from './FileDiffViewer.vue'

interface OpenFile {
  path: string
  name: string
  content: string
  originalContent: string
  language?: string
  isDirty: boolean
  gitStatus?: string
}

interface Props {
  files: OpenFile[]
  activePath: string
}

const props = defineProps<Props>()

const emit = defineEmits<{
  close: [path: string]
  select: [path: string]
  change: [path: string, content: string]
  save: [path: string, content: string]
  error: [message: string]
}>()

// State
const loading = ref(false)
const showDiff = ref(false)
const pendingSavePath = ref<string>('')
const textareaRef = ref<HTMLTextAreaElement>()
const lineNumbersRef = ref<HTMLDivElement>()
const cursorLine = ref(1)
const cursorColumn = ref(1)

// Settings
const showLineNumbers = ref(true)
const wordWrap = ref(false)
const fontSize = ref(14)
const tabSize = ref(2)

// Computed
const activeFile = computed(() => {
  return props.files.find(f => f.path === props.activePath) || null
})

const activeFileIndex = computed(() => {
  return props.files.findIndex(f => f.path === props.activePath)
})

const lines = computed(() => {
  if (!activeFile.value) return []
  return activeFile.value.content.split('\n')
})

const cursorPosition = computed(() => {
  return `Ln ${cursorLine.value}, Col ${cursorColumn.value}`
})

const languageDisplay = computed(() => {
  if (!activeFile.value?.language) return 'Plain Text'
  const lang = activeFile.value.language
  const langMap: Record<string, string> = {
    typescript: 'TypeScript',
    javascript: 'JavaScript',
    python: 'Python',
    rust: 'Rust',
    go: 'Go',
    html: 'HTML',
    css: 'CSS',
    scss: 'SCSS',
    json: 'JSON',
    yaml: 'YAML',
    markdown: 'Markdown',
    vue: 'Vue',
    shell: 'Shell',
    sql: 'SQL',
  }
  return langMap[lang] || lang.charAt(0).toUpperCase() + lang.slice(1)
})

// Methods
function getFileIconClass(file: OpenFile): string {
  const ext = file.name.split('.').pop()?.toLowerCase() || ''
  const iconMap: Record<string, string> = {
    ts: 'text-blue-400',
    tsx: 'text-blue-400',
    js: 'text-yellow-400',
    jsx: 'text-yellow-400',
    py: 'text-green-400',
    rs: 'text-orange-400',
    go: 'text-cyan-400',
    html: 'text-orange-500',
    css: 'text-blue-500',
    scss: 'text-pink-400',
    json: 'text-gray-400',
    md: 'text-blue-300',
    vue: 'text-green-500',
  }
  return iconMap[ext] || 'text-gray-400'
}

function handleContentChange(event: Event) {
  const value = (event.target as HTMLTextAreaElement).value
  if (activeFile.value) {
    emit('change', activeFile.value.path, value)
  }
}

function handleTabKey(event: KeyboardEvent) {
  if (!activeFile.value) return

  if (event.key === 'Tab') {
    event.preventDefault()
    const textarea = event.target as HTMLTextAreaElement
    const start = textarea.selectionStart
    const end = textarea.selectionEnd
    const spaces = ' '.repeat(tabSize.value)

    const newContent =
      activeFile.value.content.substring(0, start) +
      spaces +
      activeFile.value.content.substring(end)

    emit('change', activeFile.value.path, newContent)

    nextTick(() => {
      textarea.selectionStart = textarea.selectionEnd = start + spaces.length
      updateCursorPosition(textarea)
    })
  }
}

function handleKeyDown(event: KeyboardEvent) {
  if (!activeFile.value) return

  // Ctrl/Cmd + S to save
  if ((event.ctrlKey || event.metaKey) && event.key === 's') {
    event.preventDefault()
    if (activeFile.value.isDirty) {
      pendingSavePath.value = activeFile.value.path
      showDiff.value = true
    }
    return
  }

  // Ctrl/Cmd + W to close tab
  if ((event.ctrlKey || event.metaKey) && event.key === 'w') {
    event.preventDefault()
    emit('close', activeFile.value.path)
    return
  }

  const textarea = event.target as HTMLTextAreaElement

  // Update cursor position for navigation keys
  if (
    ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End', 'PageUp', 'PageDown'].includes(event.key)
  ) {
    nextTick(() => updateCursorPosition(textarea))
  }
}

function updateCursorPosition(textarea: HTMLTextAreaElement) {
  const value = textarea.value
  const selectionStart = textarea.selectionStart

  const lines = value.slice(0, selectionStart).split('\n')
  cursorLine.value = lines.length
  cursorColumn.value = lines[lines.length - 1]!.length + 1
}

function handleScroll(event: Event) {
  const target = event.target as HTMLTextAreaElement
  if (lineNumbersRef.value) {
    lineNumbersRef.value.scrollTop = target.scrollTop
  }
}

function handleSaveConfirm() {
  if (!activeFile.value) return
  emit('save', activeFile.value.path, activeFile.value.content)
  showDiff.value = false
}

function handleSaveFromDiff() {
  const file = props.files.find(f => f.path === pendingSavePath.value)
  if (file) {
    emit('save', file.path, file.content)
  }
  showDiff.value = false
}

function handleDiscard() {
  if (!activeFile.value) return
  emit('change', activeFile.value.path, activeFile.value.originalContent)
}

function getGitStatusColor(status?: string): string {
  switch (status) {
    case 'modified': return 'bg-status-warning'
    case 'added': return 'bg-status-success'
    case 'deleted': return 'bg-status-error'
    case 'untracked': return 'bg-text-tertiary'
    default: return 'bg-transparent'
  }
}

// Watch for file changes and update cursor
watch(() => props.activePath, () => {
  if (textareaRef.value) {
    nextTick(() => {
      updateCursorPosition(textareaRef.value!)
      if (lineNumbersRef.value) {
        lineNumbersRef.value.scrollTop = textareaRef.value!.scrollTop
      }
    })
  }
})

onMounted(() => {
  if (textareaRef.value && activeFile.value) {
    updateCursorPosition(textareaRef.value)
  }
})
</script>

<template>
  <div class="file-editor h-full flex flex-col bg-surface-primary">
    <!-- Tabs -->
    <div class="flex items-center border-b border-border bg-surface-secondary overflow-x-auto scrollbar-thin">
      <div
        v-for="(file, index) in files"
        :key="file.path"
        class="group flex items-center gap-2 px-3 py-2.5 text-sm border-r border-border cursor-pointer transition-all min-w-0 max-w-xs select-none"
        :class="file.path === activePath ? 'bg-surface-primary text-text-primary border-t-2 border-t-accent-primary' : 'text-text-tertiary hover:text-text-secondary hover:bg-surface-primary/50'"
        @click="emit('select', file.path)"
        @mousedown.middle.prevent="emit('close', file.path)"
      >
        <!-- Git Status Indicator -->
        <div
          v-if="file.gitStatus && file.gitStatus !== 'unmodified'"
          class="w-2 h-2 rounded-full flex-shrink-0"
          :class="getGitStatusColor(file.gitStatus)"
          :title="`Git: ${file.gitStatus}`"
        />

        <!-- File Icon -->
        <svg
          class="w-4 h-4 flex-shrink-0"
          :class="getFileIconClass(file)"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
        </svg>

        <!-- Filename -->
        <span class="truncate" :class="{ 'italic': file.isDirty }">
          {{ file.name }}
        </span>

        <!-- Modified Indicator -->
        <span v-if="file.isDirty" class="w-2 h-2 rounded-full bg-status-warning flex-shrink-0" title="Modified" />

        <!-- Close Button -->
        <button
          type="button"
          class="opacity-0 group-hover:opacity-100 p-0.5 rounded hover:bg-surface-tertiary text-text-tertiary hover:text-text-primary transition-all flex-shrink-0 ml-1"
          :class="{ 'opacity-100': file.isDirty || file.path === activePath }"
          @click.stop="emit('close', file.path)"
        >
          <svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </div>

      <!-- Empty state when no tabs -->
      <div v-if="files.length === 0" class="px-4 py-2.5 text-sm text-text-tertiary italic">
        No files open
      </div>
    </div>

    <!-- Toolbar -->
    <div
      v-if="activeFile"
      class="flex items-center gap-4 px-3 py-1.5 border-b border-border bg-surface-secondary text-xs"
    >
      <div class="flex items-center gap-2">
        <span class="text-text-tertiary font-medium">{{ languageDisplay }}</span>
        <span class="text-border">|</span>
        <span class="text-text-tertiary">
          {{ lines.length }} lines
        </span>
        <span class="text-border">|</span>
        <span class="text-text-tertiary">
          {{ activeFile.content.length }} chars
        </span>
      </div>

      <div class="flex-1" />

      <div class="flex items-center gap-1">
        <!-- Settings -->
        <button
          class="p-1.5 rounded hover:bg-surface-tertiary text-text-tertiary hover:text-text-primary"
          :class="{ 'text-accent-primary': wordWrap }"
          title="Toggle word wrap"
          @click="wordWrap = !wordWrap"
        >
          <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 6h16M4 10h16M4 14h16M4 18h16" />
          </svg>
        </button>

        <button
          class="p-1.5 rounded hover:bg-surface-tertiary text-text-tertiary hover:text-text-primary"
          :class="{ 'text-accent-primary': showLineNumbers }"
          title="Toggle line numbers"
          @click="showLineNumbers = !showLineNumbers"
        >
          <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 20l4-4m0 0l4-4m-4 4V4" />
          </svg>
        </button>

        <!-- Font Size -->
        <select
          v-model="fontSize"
          class="bg-transparent text-text-tertiary text-xs border border-border rounded px-1 py-0.5 focus:outline-none focus:border-accent-primary"
          title="Font size"
        >
          <option :value="12">12px</option>
          <option :value="14">14px</option>
          <option :value="16">16px</option>
          <option :value="18">18px</option>
        </select>

        <span class="text-border mx-1">|</span>

        <!-- Save/Discard -->
        <button
          v-if="activeFile.isDirty"
          class="px-2 py-1 rounded bg-accent-primary/20 text-accent-primary hover:bg-accent-primary/30 transition-colors flex items-center gap-1"
          @click="showDiff = true; pendingSavePath = activeFile.path"
        >
          <svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 7H5a2 2 0 00-2 2v9a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-3m-1 4l-3 3m0 0l-3-3m3 3V4" />
          </svg>
          Save
          <span class="text-[10px] opacity-75">Ctrl+S</span>
        </button>

        <button
          v-if="activeFile.isDirty"
          class="px-2 py-1 rounded hover:bg-surface-tertiary text-text-tertiary hover:text-status-error transition-colors text-xs"
          title="Discard changes"
          @click="handleDiscard"
        >
          Discard
        </button>
      </div>
    </div>

    <!-- Editor -->
    <div v-if="activeFile" class="flex-1 min-h-0 flex relative overflow-hidden">
      <!-- Line Numbers -->
      <div
        v-if="showLineNumbers"
        ref="lineNumbersRef"
        class="w-14 flex-shrink-0 bg-surface-secondary border-r border-border overflow-hidden py-2 select-none"
        :style="{ fontSize: `${fontSize}px`, lineHeight: '1.6' }"
      >
        <div
          v-for="n in lines.length"
          :key="n"
          class="px-2 text-right font-mono"
          :class="n === cursorLine ? 'text-accent-primary font-medium' : 'text-text-tertiary/60'"
          :style="{ height: `${fontSize * 1.6}px` }"
        >
          {{ n }}
        </div>
      </div>

      <!-- Text Area -->
      <textarea
        ref="textareaRef"
        :value="activeFile.content"
        class="flex-1 w-full h-full p-3 bg-surface-primary text-text-primary font-mono resize-none outline-none border-none leading-relaxed"
        :class="{ 'whitespace-pre-wrap': wordWrap, 'whitespace-pre': !wordWrap, 'overflow-x-auto': !wordWrap }"
        :style="{ fontSize: `${fontSize}px`, tabSize }"
        spellcheck="false"
        placeholder="Start typing..."
        @keydown="handleKeyDown"
        @input="handleContentChange"
        @click="updateCursorPosition($event.target as HTMLTextAreaElement)"
        @keyup="updateCursorPosition($event.target as HTMLTextAreaElement)"
        @scroll="handleScroll"
      />
    </div>

    <!-- Empty State -->
    <div v-else class="flex-1 flex flex-col items-center justify-center text-text-tertiary p-8">
      <svg class="w-20 h-20 mb-4 opacity-30" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
      </svg>
      <p class="text-lg font-medium mb-2">No file selected</p>
      <p class="text-sm opacity-75">Select a file from the tree to start editing</p>
    </div>

    <!-- Status Bar -->
    <div class="px-3 py-1.5 border-t border-border bg-surface-secondary text-xs flex items-center gap-4 select-none">
      <span v-if="activeFile" class="text-text-tertiary truncate max-w-md" :title="activeFile.path">
        {{ activeFile.path }}
      </span>

      <div class="flex-1" />

      <div v-if="activeFile" class="flex items-center gap-4">
        <span class="text-text-tertiary">{{ cursorPosition }}</span>

        <span v-if="activeFile.isDirty" class="text-status-warning font-medium">
          Unsaved changes
        </span>

        <span
          v-if="activeFile.gitStatus && activeFile.gitStatus !== 'unmodified'"
          class="uppercase px-2 py-0.5 rounded text-[10px] font-medium tracking-wide"
          :class="{
            'bg-status-success/20 text-status-success': activeFile.gitStatus === 'added',
            'bg-status-warning/20 text-status-warning': activeFile.gitStatus === 'modified',
            'bg-status-error/20 text-status-error': activeFile.gitStatus === 'deleted',
            'bg-text-tertiary/20 text-text-tertiary': activeFile.gitStatus === 'untracked',
          }"
        >
          {{ activeFile.gitStatus }}
        </span>

        <span class="text-text-tertiary/50">UTF-8</span>
      </div>
    </div>

    <!-- Diff Modal -->
    <Teleport to="body">
      <div
        v-if="showDiff"
        class="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        @click.self="showDiff = false"
      >
        <div class="w-full max-w-5xl h-[85vh] bg-surface-primary border border-border rounded-xl shadow-2xl flex flex-col">
          <!-- Modal Header -->
          <div class="px-6 py-4 border-b border-border flex items-center justify-between">
            <div>
              <h3 class="text-lg font-medium">Review Changes</h3>
              <p class="text-xs text-text-tertiary mt-0.5">
                {{ files.find(f => f.path === pendingSavePath)?.name || activeFile?.name }}
              </p>
            </div>
            <button
              type="button"
              class="p-1.5 text-text-tertiary hover:text-text-primary rounded-lg hover:bg-surface-tertiary transition-colors"
              @click="showDiff = false"
            >
              <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          <!-- Diff Content -->
          <div class="flex-1 overflow-auto p-6">
            <FileDiffViewer
              v-if="files.find(f => f.path === pendingSavePath) || activeFile"
              :original="(files.find(f => f.path === pendingSavePath) || activeFile)?.originalContent || ''"
              :modified="(files.find(f => f.path === pendingSavePath) || activeFile)?.content || ''"
              :filename="pendingSavePath || activeFile?.path || ''"
            />
          </div>

          <!-- Modal Footer -->
          <div class="px-6 py-4 border-t border-border flex justify-end gap-2">
            <button
              class="px-4 py-2 rounded-lg text-sm font-medium text-text-secondary hover:bg-surface-tertiary transition-colors"
              @click="showDiff = false"
            >
              Cancel
            </button>
            <button
              class="px-4 py-2 rounded-lg text-sm font-medium bg-accent-primary text-white hover:bg-accent-primary/90 transition-colors"
              @click="handleSaveFromDiff"
            >
              Save Changes
            </button>
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<style scoped>
/* Custom scrollbar for tabs */
.scrollbar-thin::-webkit-scrollbar {
  height: 4px;
}

.scrollbar-thin::-webkit-scrollbar-track {
  background: transparent;
}

.scrollbar-thin::-webkit-scrollbar-thumb {
  background: rgba(255, 255, 255, 0.1);
  border-radius: 2px;
}

.scrollbar-thin::-webkit-scrollbar-thumb:hover {
  background: rgba(255, 255, 255, 0.2);
}

/* Editor scrollbar */
textarea::-webkit-scrollbar {
  width: 10px;
  height: 10px;
}

textarea::-webkit-scrollbar-track {
  background: transparent;
}

textarea::-webkit-scrollbar-thumb {
  background: rgba(255, 255, 255, 0.1);
  border-radius: 5px;
}

textarea::-webkit-scrollbar-thumb:hover {
  background: rgba(255, 255, 255, 0.2);
}

/* Firefox */
textarea {
  scrollbar-width: thin;
  scrollbar-color: rgba(255, 255, 255, 0.1) transparent;
}
</style>
