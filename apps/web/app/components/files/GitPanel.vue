<script setup lang="ts">
import { ref, computed, onMounted, watch } from 'vue'
import { useFileSystem, type GitFileStatus } from '../../composables/useFileSystem'

const emit = defineEmits<{
  close: []
}>()

const fs = useFileSystem()
const commitMessage = ref('')
const isCommitting = ref(false)
const selectedFiles = ref<Set<string>>(new Set())

// Group files by status
const groupedFiles = computed(() => {
  const status = fs.gitStatus.value
  if (!status) return null

  return {
    staged: status.files.filter(f => status.staged.includes(f.path)),
    unstaged: status.files.filter(f => status.unstaged.includes(f.path)),
    untracked: status.files.filter(f => status.untracked.includes(f.path)),
  }
})

const hasChanges = computed(() => {
  return (groupedFiles.value?.staged.length || 0) > 0 ||
         (groupedFiles.value?.unstaged.length || 0) > 0 ||
         (groupedFiles.value?.untracked.length || 0) > 0
})

const canCommit = computed(() => {
  return commitMessage.value.trim().length > 0 && (groupedFiles.value?.staged.length || 0) > 0
})

function getStatusColor(status: GitFileStatus): string {
  switch (status) {
    case 'added': return 'text-status-success'
    case 'modified': return 'text-status-warning'
    case 'deleted': return 'text-status-error'
    case 'untracked': return 'text-text-tertiary'
    default: return 'text-text-secondary'
  }
}

function getStatusIcon(status: GitFileStatus): string {
  switch (status) {
    case 'added': return '+'
    case 'modified': return '~'
    case 'deleted': return '-'
    case 'untracked': return '?'
    default: return '•'
  }
}

async function stageFile(path: string) {
  await fs.stageFiles([path])
}

async function unstageFile(path: string) {
  await fs.stageFiles([path], true)
}

async function stageAll() {
  if (!groupedFiles.value) return
  const files = [...groupedFiles.value.unstaged, ...groupedFiles.value.untracked]
  if (files.length > 0) {
    await fs.stageFiles(files.map(f => f.path))
  }
}

async function unstageAll() {
  if (!groupedFiles.value) return
  if (groupedFiles.value.staged.length > 0) {
    await fs.stageFiles(groupedFiles.value.staged.map(f => f.path), true)
  }
}

async function handleCommit() {
  if (!canCommit.value) return

  isCommitting.value = true
  try {
    await fs.commitChanges(commitMessage.value)
    commitMessage.value = ''
  } catch (err) {
    console.error('Commit failed:', err)
  } finally {
    isCommitting.value = false
  }
}

// Refresh on mount
onMounted(() => {
  fs.getGitStatus()
})

// Refresh periodically
let interval: number | undefined
watch(() => fs.gitStatus.value, () => {
  if (!interval) {
    interval = window.setInterval(() => {
      fs.getGitStatus()
    }, 5000) as unknown as number
  }
})
</script>

<template>
  <div class="git-panel h-full flex flex-col bg-surface-secondary border-l border-border">
    <!-- Header -->
    <div class="flex items-center justify-between px-3 py-2 border-b border-border">
      <div class="flex items-center gap-2">
        <svg class="w-4 h-4 text-accent-primary" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A1.994 1.994 0 013 12V7a4 4 0 014-4z" />
        </svg>
        <span class="font-medium text-sm">Source Control</span>
      </div>
      <button
        class="p-1 rounded hover:bg-surface-tertiary text-text-tertiary hover:text-text-primary transition-colors"
        @click="emit('close')"
      >
        <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
        </svg>
      </button>
    </div>

    <!-- Branch Info -->
    <div v-if="fs.gitStatus.value" class="px-3 py-2 border-b border-border text-xs">
      <div class="flex items-center gap-1.5">
        <svg class="w-3.5 h-3.5 text-text-tertiary" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 20l4-4m0 0l4-4m-4 4V4" />
        </svg>
        <span class="font-medium">{{ fs.gitStatus.value.branch }}</span>
        <span v-if="fs.gitStatus.value.ahead > 0" class="text-status-success">
          ↑{{ fs.gitStatus.value.ahead }}
        </span>
        <span v-if="fs.gitStatus.value.behind > 0" class="text-status-warning">
          ↓{{ fs.gitStatus.value.behind }}
        </span>
      </div>
    </div>

    <!-- Changes List -->
    <div class="flex-1 overflow-auto">
      <div v-if="!hasChanges" class="p-4 text-center text-text-tertiary text-sm">
        <p>No changes</p>
        <p class="text-xs mt-1 opacity-75">Working tree clean</p>
      </div>

      <template v-else-if="groupedFiles">
        <!-- Staged Changes -->
        <div v-if="groupedFiles.staged.length > 0" class="border-b border-border">
          <div class="px-3 py-1.5 bg-surface-primary/50 flex items-center justify-between">
            <span class="text-xs font-medium text-status-success uppercase tracking-wide">
              Staged ({{ groupedFiles.staged.length }})
            </span>
            <button
              class="text-xs text-text-tertiary hover:text-text-primary transition-colors"
              @click="unstageAll"
            >
              Unstage All
            </button>
          </div>
          <div class="divide-y divide-border/50">
            <div
              v-for="file in groupedFiles.staged"
              :key="file.path"
              class="px-3 py-1.5 flex items-center gap-2 hover:bg-surface-primary/30 cursor-pointer group"
              @click="unstageFile(file.path)"
            >
              <span class="text-status-success font-mono text-xs w-3 flex-shrink-0">
                {{ getStatusIcon(file.status) }}
              </span>
              <span class="text-xs truncate flex-1">{{ file.path }}</span>
              <button class="opacity-0 group-hover:opacity-100 p-0.5 rounded hover:bg-surface-tertiary">
                <svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M20 12H4" />
                </svg>
              </button>
            </div>
          </div>
        </div>

        <!-- Unstaged Changes -->
        <div v-if="groupedFiles.unstaged.length > 0" class="border-b border-border">
          <div class="px-3 py-1.5 bg-surface-primary/50 flex items-center justify-between">
            <span class="text-xs font-medium text-status-warning uppercase tracking-wide">
              Changes ({{ groupedFiles.unstaged.length }})
            </span>
            <button
              class="text-xs text-text-tertiary hover:text-text-primary transition-colors"
              @click="stageAll"
            >
              Stage All
            </button>
          </div>
          <div class="divide-y divide-border/50">
            <div
              v-for="file in groupedFiles.unstaged"
              :key="file.path"
              class="px-3 py-1.5 flex items-center gap-2 hover:bg-surface-primary/30 cursor-pointer group"
              @click="stageFile(file.path)"
            >
              <span class="text-status-warning font-mono text-xs w-3 flex-shrink-0">
                {{ getStatusIcon(file.status) }}
              </span>
              <span class="text-xs truncate flex-1">{{ file.path }}</span>
              <button class="opacity-0 group-hover:opacity-100 p-0.5 rounded hover:bg-surface-tertiary">
                <svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4" />
                </svg>
              </button>
            </div>
          </div>
        </div>

        <!-- Untracked Files -->
        <div v-if="groupedFiles.untracked.length > 0">
          <div class="px-3 py-1.5 bg-surface-primary/50 flex items-center justify-between">
            <span class="text-xs font-medium text-text-tertiary uppercase tracking-wide">
              Untracked ({{ groupedFiles.untracked.length }})
            </span>
            <button
              class="text-xs text-text-tertiary hover:text-text-primary transition-colors"
              @click="stageAll"
            >
              Stage All
            </button>
          </div>
          <div class="divide-y divide-border/50">
            <div
              v-for="file in groupedFiles.untracked"
              :key="file.path"
              class="px-3 py-1.5 flex items-center gap-2 hover:bg-surface-primary/30 cursor-pointer group"
              @click="stageFile(file.path)"
            >
              <span class="text-text-tertiary font-mono text-xs w-3 flex-shrink-0">
                {{ getStatusIcon(file.status) }}
              </span>
              <span class="text-xs truncate flex-1 text-text-tertiary">{{ file.path }}</span>
              <button class="opacity-0 group-hover:opacity-100 p-0.5 rounded hover:bg-surface-tertiary">
                <svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4" />
                </svg>
              </button>
            </div>
          </div>
        </div>
      </template>
    </div>

    <!-- Commit Section -->
    <div v-if="hasChanges" class="p-3 border-t border-border bg-surface-primary/50">
      <textarea
        v-model="commitMessage"
        placeholder="Message (Ctrl+Enter to commit)"
        class="w-full px-3 py-2 bg-surface-primary border border-border rounded-md text-xs resize-none outline-none focus:border-accent-primary"
        rows="2"
        @keydown.ctrl.enter.prevent="handleCommit"
        @keydown.meta.enter.prevent="handleCommit"
      />
      <button
        class="w-full mt-2 px-3 py-1.5 rounded-md text-xs font-medium transition-colors"
        :class="canCommit
          ? 'bg-accent-primary text-white hover:bg-accent-primary/90'
          : 'bg-surface-tertiary text-text-tertiary cursor-not-allowed'"
        :disabled="!canCommit"
        @click="handleCommit"
      >
        {{ isCommitting ? 'Committing...' : 'Commit' }}
      </button>
    </div>
  </div>
</template>
