<!--
  BackgroundTasksDialog.vue - Background tasks management dialog
  Redesigned with modern enterprise glassmorphism aesthetics
  Dark theme: bg #0a0a0f, glass rgba(17,17,25,0.6), cyan accent #06b6d4
  INTEGRATED WITH REAL JOB SYSTEM - /api/jobs
-->
<script setup lang="ts">
import TaskProgress from './TaskProgress.vue'
import { ref, computed, onMounted, onUnmounted, watch } from 'vue'
import {
  DialogRoot,
  DialogContent,
  DialogTitle,
} from 'reka-ui'

// Job types from the real job system
type JobType = 'workflow_run' | 'agent_task' | 'provider_sync' | 'index_build'
type JobStatus = 'queued' | 'running' | 'completed' | 'failed' | 'cancelled'
type JobPriority = 'low' | 'normal' | 'high' | 'critical'

interface Job {
  id: string
  type: JobType
  status: JobStatus
  priority: JobPriority
  progress: number
  data: Record<string, unknown>
  result?: unknown
  error?: string
  createdAt: string
  startedAt?: string
  completedAt?: string
  retryCount: number
  maxRetries: number
}

interface JobStats {
  total: number
  queued: number
  running: number
  completed: number
  failed: number
  cancelled: number
}

const props = defineProps<{
  open: boolean
}>()

const emit = defineEmits<{
  (e: 'update:open', value: boolean): void
  (e: 'view', job: Job): void
  (e: 'create'): void
}>()

const jobs = ref<Job[]>([])
const stats = ref<JobStats | null>(null)
const loading = ref(false)
const refreshInterval = ref<NodeJS.Timeout | null>(null)
const activeEventSources = ref<EventSource[]>([])

// Priority weights for sorting
const priorityWeights: Record<JobPriority, number> = {
  critical: 4,
  high: 3,
  normal: 2,
  low: 1
}

const backgroundJobs = computed(() => {
  return jobs.value.sort((a, b) => {
    // Running jobs first
    if (a.status === 'running' && b.status !== 'running') return -1
    if (b.status === 'running' && a.status !== 'running') return 1
    // Then queued
    if (a.status === 'queued' && b.status !== 'queued' && b.status !== 'running') return -1
    if (b.status === 'queued' && a.status !== 'queued' && a.status !== 'running') return 1
    // Then by priority (higher first)
    const priorityDiff = priorityWeights[b.priority] - priorityWeights[a.priority]
    if (priorityDiff !== 0) return priorityDiff
    // Then by creation time (newest first)
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  })
})

const runningJobsCount = computed(() => jobs.value.filter(j => j.status === 'running').length)
const queuedJobsCount = computed(() => jobs.value.filter(j => j.status === 'queued').length)

const getStatusClasses = (status: JobStatus) => {
  const classes: Record<JobStatus, string> = {
    queued: 'bg-[var(--surface-tertiary)] text-[var(--text-secondary)]',
    running: 'bg-cyan-500/10 text-cyan-400 border border-cyan-500/20',
    completed: 'bg-green-500/10 text-green-400 border border-green-500/20',
    failed: 'bg-red-500/10 text-red-400 border border-red-500/20',
    cancelled: 'bg-amber-500/10 text-amber-400 border border-amber-500/20'
  }
  return classes[status]
}

const getJobIcon = (type: JobType) => {
  switch (type) {
    case 'workflow_run': return 'i-heroicons-arrow-path'
    case 'agent_task': return 'i-heroicons-cpu-chip'
    case 'provider_sync': return 'i-heroicons-cloud-arrow-up'
    case 'index_build': return 'i-heroicons-circle-stack'
    default: return 'i-heroicons-square-3-stack-3d'
  }
}

const getJobIconColor = (type: JobType) => {
  switch (type) {
    case 'workflow_run': return 'text-purple-400'
    case 'agent_task': return 'text-cyan-400'
    case 'provider_sync': return 'text-green-400'
    case 'index_build': return 'text-orange-400'
    default: return 'text-[var(--text-tertiary)]'
  }
}

const getPriorityLabel = (priority: JobPriority): string => {
  const labels: Record<JobPriority, string> = {
    critical: 'Critical',
    high: 'High',
    normal: 'Normal',
    low: 'Low'
  }
  return labels[priority]
}

const getPriorityColor = (priority: JobPriority): string => {
  switch (priority) {
    case 'critical': return 'text-red-400 bg-red-500/10 border-red-500/20'
    case 'high': return 'text-orange-400 bg-orange-500/10 border-orange-500/20'
    case 'normal': return 'text-blue-400 bg-blue-500/10 border-blue-500/20'
    case 'low': return 'text-gray-400 bg-gray-500/10 border-gray-500/20'
  }
}

const formatType = (type: JobType): string => {
  const labels: Record<JobType, string> = {
    workflow_run: 'Workflow',
    agent_task: 'Agent Task',
    provider_sync: 'Provider Sync',
    index_build: 'Index Build'
  }
  return labels[type]
}

const formatTime = (date: string): string => {
  const d = new Date(date)
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

const formatDuration = (job: Job): string => {
  const end = job.completedAt ? new Date(job.completedAt) : new Date()
  const start = job.startedAt ? new Date(job.startedAt) : new Date(job.createdAt)
  const diff = Math.floor((end.getTime() - start.getTime()) / 1000)

  if (diff < 60) return `${diff}s`
  if (diff < 3600) return `${Math.floor(diff / 60)}m ${diff % 60}s`
  return `${Math.floor(diff / 3600)}h ${Math.floor((diff % 3600) / 60)}m`
}

const getJobName = (job: Job): string => {
  // Extract a meaningful name from job data
  switch (job.type) {
    case 'workflow_run':
      return (job.data.workflowId as string) || 'Unknown Workflow'
    case 'agent_task':
      return (job.data.agentId as string) || 'Unknown Agent'
    case 'provider_sync':
      return `${job.data.provider || 'Unknown'} Sync`
    case 'index_build':
      return `${job.data.indexType || 'Unknown'} Index`
    default:
      return job.id.slice(0, 12)
  }
}

const fetchJobs = async () => {
  loading.value = true
  try {
    const response = await $fetch('/api/jobs') as { jobs: Job[]; stats: JobStats }
    jobs.value = response.jobs
    stats.value = response.stats

    // Subscribe to progress updates for running jobs
    subscribeToProgress()
  } catch (error) {
    console.error('Failed to fetch jobs:', error)
  } finally {
    loading.value = false
  }
}

// Subscribe to SSE progress for running jobs
const subscribeToProgress = () => {
  // Close existing event sources
  activeEventSources.value.forEach(es => es.close())
  activeEventSources.value = []

  const runningJobs = jobs.value.filter(j => j.status === 'running')

  for (const job of runningJobs) {
    const eventSource = new EventSource(`/api/jobs/${job.id}/progress`)

    eventSource.onmessage = (event) => {
      const data = JSON.parse(event.data)
      const existingJob = jobs.value.find(j => j.id === job.id)

      if (existingJob) {
        existingJob.progress = data.progress
        existingJob.status = data.status
        if (data.error) existingJob.error = data.error

        // Close connection when job finishes
        if (data.status === 'completed' || data.status === 'failed' || data.status === 'cancelled') {
          eventSource.close()
          fetchJobs() // Refresh full list
        }
      }
    }

    eventSource.onerror = () => {
      eventSource.close()
    }

    activeEventSources.value.push(eventSource)
  }
}

const cancelJob = async (job: Job) => {
  try {
    await $fetch(`/api/jobs/${job.id}`, { method: 'DELETE' })
    fetchJobs()
  } catch (error) {
    console.error('Failed to cancel job:', error)
  }
}

const cancelAllJobs = async () => {
  const runningOrQueued = jobs.value.filter(j => j.status === 'running' || j.status === 'queued')
  for (const job of runningOrQueued) {
    await cancelJob(job)
  }
}

const viewJob = (job: Job) => {
  emit('view', job)
  close()
}

const close = () => {
  emit('update:open', false)
}

onMounted(() => {
  if (props.open) {
    fetchJobs()
    refreshInterval.value = setInterval(fetchJobs, 3000)
  }
})

onUnmounted(() => {
  if (refreshInterval.value) {
    clearInterval(refreshInterval.value)
  }
  activeEventSources.value.forEach(es => es.close())
})

// Watch for dialog open/close
watch(() => props.open, (isOpen) => {
  if (isOpen) {
    fetchJobs()
    refreshInterval.value = setInterval(fetchJobs, 3000)
  } else {
    if (refreshInterval.value) {
      clearInterval(refreshInterval.value)
    }
    activeEventSources.value.forEach(es => es.close())
  }
})
</script>

<template>
  <DialogRoot :open="open" @update:open="emit('update:open', $event)">
    <DialogContent class="max-w-2xl border border-[var(--border)] bg-[var(--surface-primary)] p-0 max-h-[80vh] overflow-hidden">
      <!-- Glass Header -->
      <div class="relative overflow-hidden bg-gradient-to-br from-[var(--surface-secondary)] to-[var(--surface-primary)] p-4">
        <div class="absolute -right-8 -top-8 h-32 w-32 rounded-full bg-cyan-500/10 blur-3xl" />

        <div class="relative flex items-center justify-between">
          <div class="flex items-center gap-3">
            <div class="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-500/20 to-purple-500/10 border border-cyan-500/20">
              <UIcon name="i-heroicons-play-circle" class="h-5 w-5 text-cyan-400" />
            </div>
            <div>
              <DialogTitle class="text-lg font-semibold text-[var(--text-primary)]">Background Tasks</DialogTitle>
              <p v-if="stats" class="text-xs text-[var(--text-secondary)]">
                {{ runningJobsCount }} running • {{ queuedJobsCount }} queued • {{ stats.completed }} completed
              </p>
            </div>
          </div>
          <div class="flex items-center gap-2">
            <button
              v-if="runningJobsCount > 0 || queuedJobsCount > 0"
              class="flex items-center gap-1.5 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-1.5 text-xs font-medium text-red-400 transition-all hover:bg-red-500/20"
              @click="cancelAllJobs"
            >
              <UIcon name="i-heroicons-stop" class="h-3.5 w-3.5" />
              Cancel All
            </button>
            <button
              class="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-tertiary)] hover:text-[var(--text-primary)]"
              :class="{ 'animate-spin': loading }"
              @click="fetchJobs"
            >
              <UIcon name="i-heroicons-arrow-path" class="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      <!-- Stats Row -->
      <div v-if="stats" class="grid grid-cols-5 gap-1 px-4 py-2 border-b border-[var(--border)] bg-[var(--surface-secondary)]/30">
        <div class="text-center">
          <div class="text-lg font-bold text-[var(--text-primary)]">{{ stats.total }}</div>
          <div class="text-[10px] uppercase tracking-wider text-[var(--text-tertiary)]">Total</div>
        </div>
        <div class="text-center">
          <div class="text-lg font-bold text-cyan-400">{{ stats.running }}</div>
          <div class="text-[10px] uppercase tracking-wider text-[var(--text-tertiary)]">Running</div>
        </div>
        <div class="text-center">
          <div class="text-lg font-bold text-gray-400">{{ stats.queued }}</div>
          <div class="text-[10px] uppercase tracking-wider text-[var(--text-tertiary)]">Queued</div>
        </div>
        <div class="text-center">
          <div class="text-lg font-bold text-green-400">{{ stats.completed }}</div>
          <div class="text-[10px] uppercase tracking-wider text-[var(--text-tertiary)]">Done</div>
        </div>
        <div class="text-center">
          <div class="text-lg font-bold text-red-400">{{ stats.failed + stats.cancelled }}</div>
          <div class="text-[10px] uppercase tracking-wider text-[var(--text-tertiary)]">Failed</div>
        </div>
      </div>

      <!-- Empty state -->
      <div v-if="backgroundJobs.length === 0" class="flex flex-col items-center justify-center py-12 px-6">
        <div class="flex h-12 w-12 items-center justify-center rounded-xl bg-[var(--surface-tertiary)]">
          <UIcon name="i-heroicons-inbox" class="h-6 w-6 text-[var(--text-tertiary)]" />
        </div>
        <p class="mt-3 text-sm text-[var(--text-secondary)]">No background jobs</p>
        <p class="text-xs text-[var(--text-tertiary)]">Submit jobs via API or CLI</p>
      </div>

      <!-- Job list -->
      <div v-else class="space-y-3 p-4 max-h-96 overflow-y-auto">
        <div
          v-for="job in backgroundJobs"
          :key="job.id"
          class="group relative overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface-secondary)] p-3 transition-all hover:border-cyan-500/30"
        >
          <div class="flex items-start justify-between">
            <div class="flex items-center gap-3 min-w-0">
              <UIcon
                :name="getJobIcon(job.type)"
                class="h-5 w-5 flex-shrink-0"
                :class="getJobIconColor(job.type)"
              />
              <div class="min-w-0">
                <div class="flex items-center gap-2 flex-wrap">
                  <span class="font-medium text-sm text-[var(--text-primary)] truncate">{{ getJobName(job) }}</span>
                  <span
                    class="inline-flex items-center rounded-full px-1.5 py-0.5 text-[10px] font-medium border"
                    :class="getStatusClasses(job.status)"
                  >
                    {{ job.status }}
                  </span>
                  <span
                    class="inline-flex items-center rounded-full px-1.5 py-0.5 text-[10px] font-medium border"
                    :class="getPriorityColor(job.priority)"
                  >
                    {{ getPriorityLabel(job.priority) }}
                  </span>
                </div>
                <div class="text-xs text-[var(--text-tertiary)] mt-0.5 flex items-center gap-2">
                  <span class="font-mono">{{ job.id.slice(0, 16) }}...</span>
                  <span>•</span>
                  <span>{{ formatType(job.type) }}</span>
                  <span>•</span>
                  <span>{{ formatTime(job.createdAt) }}</span>
                  <span v-if="job.status === 'running' || job.status === 'completed' || job.status === 'failed'">
                    • {{ formatDuration(job) }}
                  </span>
                  <span v-if="job.retryCount > 0" class="text-amber-400">
                    • Retry {{ job.retryCount }}/{{ job.maxRetries }}
                  </span>
                </div>
              </div>
            </div>
            <div class="flex items-center gap-1 flex-shrink-0">
              <button
                v-if="job.status === 'running' || job.status === 'queued'"
                class="flex h-7 w-7 items-center justify-center rounded-lg text-red-400 transition-colors hover:bg-red-500/10"
                @click="cancelJob(job)"
                title="Cancel job"
              >
                <UIcon name="i-heroicons-stop" class="h-4 w-4" />
              </button>
              <button
                class="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-tertiary)] hover:text-[var(--text-primary)]"
                @click="viewJob(job)"
                title="View details"
              >
                <UIcon name="i-heroicons-eye" class="h-4 w-4" />
              </button>
            </div>
          </div>

          <!-- Progress bar for running jobs -->
          <div v-if="job.status === 'running' || job.status === 'completed' || job.progress > 0" class="mt-3">
            <div class="flex items-center gap-2">
              <div class="flex-1 h-2 bg-[var(--surface-tertiary)] rounded-full overflow-hidden">
                <div
                  :class="[
                    'h-full transition-all duration-500 ease-out',
                    {
                      'bg-cyan-500': job.status === 'running',
                      'bg-green-500': job.status === 'completed',
                      'bg-red-500': job.status === 'failed',
                      'bg-amber-500': job.status === 'cancelled',
                      'bg-gray-500': job.status === 'queued',
                    },
                  ]"
                  :style="{ width: `${job.progress}%` }"
                />
              </div>
              <span class="text-xs text-[var(--text-tertiary)] w-10 text-right">
                {{ job.progress }}%
              </span>
            </div>
          </div>

          <!-- Error message -->
          <div
            v-if="job.error && job.status === 'failed'"
            class="mt-2 rounded-lg bg-red-500/10 border border-red-500/20 px-2 py-1.5 text-xs text-red-400"
          >
            {{ job.error }}
          </div>

          <!-- Job data preview -->
          <div
            v-if="job.data && Object.keys(job.data).length > 0"
            class="mt-2 rounded-lg bg-[var(--surface-primary)] px-2 py-1.5 text-xs font-mono text-[var(--text-secondary)] truncate"
          >
            <span v-for="(value, key) in job.data" :key="key" class="mr-3">
              {{ key }}: {{ typeof value === 'string' ? value : JSON.stringify(value).slice(0, 30) }}
            </span>
          </div>
        </div>
      </div>

      <!-- Footer -->
      <div class="border-t border-[var(--border)] bg-[var(--surface-secondary)]/50 p-4">
        <div class="flex justify-between">
          <button
            class="flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-secondary)] px-3 py-2 text-sm font-medium text-[var(--text-primary)] transition-all hover:bg-[var(--surface-tertiary)]"
            @click="$emit('create')"
          >
            <UIcon name="i-heroicons-plus" class="h-4 w-4" />
            New Job
          </button>
          <button
            class="rounded-lg px-4 py-2 text-sm font-medium text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
            @click="close"
          >
            Close
          </button>
        </div>
      </div>
    </DialogContent>
  </DialogRoot>
</template>
