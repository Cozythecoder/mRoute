<!--
  TaskCard.vue - Individual task card component
  Redesigned with modern enterprise glassmorphism aesthetics
  Dark theme: bg #0a0a0f, glass rgba(17,17,25,0.6), cyan accent #06b6d4
-->
<script setup lang="ts">
import TaskProgress from './TaskProgress.vue'

interface Task {
  id: string
  type: string
  name: string
  status: 'pending' | 'running' | 'completed' | 'failed' | 'killed' | 'cancelled'
  progress: {
    current: number
    total: number
    message?: string
  }
  isBackground: boolean
  createdAt: string
  command?: string
  tags?: string[]
}

const props = defineProps<{
  task: Task
  selected?: boolean
}>()

const emit = defineEmits<{
  (e: 'click', task: Task): void
  (e: 'start', task: Task): void
  (e: 'stop', task: Task): void
  (e: 'cancel', task: Task): void
}>()

const getStatusClasses = (status: string) => {
  const classes: Record<string, string> = {
    pending: 'bg-[var(--surface-tertiary)]',
    running: 'bg-cyan-500 animate-pulse',
    completed: 'bg-green-500',
    failed: 'bg-red-500',
    killed: 'bg-amber-500',
    cancelled: 'bg-[var(--text-tertiary)]'
  }
  return classes[status] || classes.pending
}

const getTaskIcon = (type: string) => {
  switch (type) {
    case 'local_bash': return 'i-heroicons-command-line'
    case 'local_agent': return 'i-heroicons-cpu-chip'
    case 'remote_agent': return 'i-heroicons-globe-alt'
    case 'in_process_teammate': return 'i-heroicons-user-group'
    case 'local_workflow': return 'i-heroicons-arrow-path'
    case 'monitor_mcp': return 'i-heroicons-eye'
    case 'dream': return 'i-heroicons-moon'
    default: return 'i-heroicons-square-3-stack-3d'
  }
}

const getTaskIconColor = (type: string) => {
  switch (type) {
    case 'local_bash': return 'text-purple-400'
    case 'local_agent': return 'text-cyan-400'
    case 'remote_agent': return 'text-green-400'
    case 'in_process_teammate': return 'text-amber-400'
    case 'local_workflow': return 'text-orange-400'
    case 'monitor_mcp': return 'text-cyan-400'
    case 'dream': return 'text-indigo-400'
    default: return 'text-[var(--text-tertiary)]'
  }
}

const formatType = (type: string) => {
  return type.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase())
}

const formatTime = (date: string) => {
  const d = new Date(date)
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}
</script>

<template>
  <div
    :class="[
      'group cursor-pointer rounded-xl border p-3 transition-all duration-200',
      selected
        ? 'border-cyan-500/50 bg-cyan-500/5'
        : 'border-[var(--border)] bg-[var(--surface-secondary)] hover:border-cyan-500/30 hover:bg-[var(--surface-primary)]'
    ]"
    @click="emit('click', task)"
  >
    <div class="flex items-start justify-between">
      <div class="flex items-center gap-3">
        <!-- Status indicator -->
        <div
          class="h-2.5 w-2.5 rounded-full flex-shrink-0"
          :class="getStatusClasses(task.status)"
        />

        <!-- Task icon -->
        <UIcon
          :name="getTaskIcon(task.type)"
          class="h-5 w-5 flex-shrink-0"
          :class="getTaskIconColor(task.type)"
        />

        <div class="min-w-0">
          <div class="flex items-center gap-2 flex-wrap">
            <h3 class="text-sm font-medium text-[var(--text-primary)] truncate">
              {{ task.name }}
            </h3>
            <span
              v-if="task.isBackground"
              class="inline-flex items-center rounded-full bg-[var(--surface-tertiary)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-secondary)]"
            >
              BG
            </span>
          </div>
          <div class="flex items-center gap-1.5 text-xs text-[var(--text-tertiary)] mt-0.5">
            <span class="truncate font-mono">{{ task.id.slice(0, 8) }}</span>
            <span>•</span>
            <span>{{ formatType(task.type) }}</span>
            <span>•</span>
            <span>{{ formatTime(task.createdAt) }}</span>
          </div>
        </div>
      </div>

      <!-- Actions -->
      <div class="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
        <button
          v-if="task.status === 'running'"
          class="flex h-7 w-7 items-center justify-center rounded-lg text-red-400 transition-colors hover:bg-red-500/10"
          @click.stop="emit('stop', task)"
        >
          <UIcon name="i-heroicons-stop" class="h-4 w-4" />
        </button>
        <button
          v-if="task.status === 'pending'"
          class="flex h-7 w-7 items-center justify-center rounded-lg text-green-400 transition-colors hover:bg-green-500/10"
          @click.stop="emit('start', task)"
        >
          <UIcon name="i-heroicons-play" class="h-4 w-4" />
        </button>
        <button
          class="flex h-7 w-7 items-center justify-center rounded-lg text-red-400 transition-colors hover:bg-red-500/10"
          @click.stop="emit('cancel', task)"
        >
          <UIcon name="i-heroicons-trash" class="h-4 w-4" />
        </button>
      </div>
    </div>

    <!-- Progress -->
    <TaskProgress
      v-if="task.status === 'running' || task.progress.current > 0"
      :progress="task.progress"
      size="sm"
      :show-label="false"
      class="mt-3"
    />

    <!-- Tags -->
    <div v-if="task.tags?.length" class="mt-3 flex flex-wrap gap-1">
      <span
        v-for="tag in task.tags"
        :key="tag"
        class="inline-flex items-center rounded-full bg-[var(--surface-tertiary)] px-2 py-0.5 text-xs font-medium text-[var(--text-secondary)]"
      >
        {{ tag }}
      </span>
    </div>
  </div>
</template>
