<!--
  TaskList.vue - Task list container component
  Redesigned with modern enterprise glassmorphism aesthetics
  Dark theme: bg #0a0a0f, glass rgba(17,17,25,0.6), cyan accent #06b6d4
-->
<script setup lang="ts">
import TaskCard from './TaskCard.vue'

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
  description?: string
  command?: string
  tags?: string[]
}

interface TaskStats {
  total: number
  running: number
  background: number
  stalled: number
}

const props = defineProps<{
  tasks: Task[]
  stats?: TaskStats | null
  loading?: boolean
  selectedTask?: Task | null
}>()

const emit = defineEmits<{
  (e: 'select', task: Task): void
  (e: 'start', task: Task): void
  (e: 'stop', task: Task): void
  (e: 'cancel', task: Task): void
  (e: 'refresh'): void
  (e: 'create'): void
}>()
</script>

<template>
  <div class="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface-primary)]">
    <!-- Glass Header -->
    <div class="relative overflow-hidden bg-gradient-to-br from-[var(--surface-secondary)] to-[var(--surface-primary)] p-4">
      <div class="absolute -right-8 -top-8 h-32 w-32 rounded-full bg-cyan-500/10 blur-3xl" />

      <div class="relative flex items-center justify-between">
        <div class="flex items-center gap-4">
          <div class="flex items-center gap-3">
            <div class="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-500/20 to-purple-500/10 border border-cyan-500/20">
              <UIcon name="i-heroicons-square-3-stack-3d" class="h-5 w-5 text-cyan-400" />
            </div>
            <h2 class="text-xl font-semibold text-[var(--text-primary)]">Tasks</h2>
          </div>
          <div class="flex items-center gap-2">
            <span
              v-if="stats?.running"
              class="inline-flex items-center rounded-full bg-cyan-500/10 px-2.5 py-1 text-xs font-medium text-cyan-400 border border-cyan-500/20"
            >
              {{ stats.running }} running
            </span>
            <span
              v-if="stats?.stalled"
              class="inline-flex items-center rounded-full bg-red-500/10 px-2.5 py-1 text-xs font-medium text-red-400 border border-red-500/20"
            >
              {{ stats.stalled }} stalled
            </span>
          </div>
        </div>
        <div class="flex items-center gap-2">
          <button
            class="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-tertiary)] hover:text-[var(--text-primary)]"
            :class="{ 'animate-spin': loading }"
            @click="emit('refresh')"
          >
            <UIcon name="i-heroicons-arrow-path" class="h-4 w-4" />
          </button>
          <button
            class="flex items-center gap-1.5 rounded-lg bg-cyan-500 px-3 py-2 text-sm font-medium text-white transition-all hover:bg-cyan-400 hover:shadow-lg hover:shadow-cyan-500/25"
            @click="emit('create')"
          >
            <UIcon name="i-heroicons-plus" class="h-4 w-4" />
            New Task
          </button>
        </div>
      </div>
    </div>

    <!-- Content -->
    <div class="p-4">
      <!-- Empty state -->
      <div v-if="tasks.length === 0" class="flex flex-col items-center justify-center py-12">
        <div class="flex h-12 w-12 items-center justify-center rounded-xl bg-[var(--surface-tertiary)]">
          <UIcon name="i-heroicons-inbox" class="h-6 w-6 text-[var(--text-tertiary)]" />
        </div>
        <p class="mt-3 text-sm text-[var(--text-secondary)]">No tasks found</p>
      </div>

      <!-- Task list -->
      <div v-else class="space-y-2">
        <TaskCard
          v-for="task in tasks"
          :key="task.id"
          :task="task"
          :selected="selectedTask?.id === task.id"
          @click="emit('select', $event)"
          @start="emit('start', $event)"
          @stop="emit('stop', $event)"
          @cancel="emit('cancel', $event)"
        />
      </div>
    </div>
  </div>
</template>
