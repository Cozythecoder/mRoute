import { ref, computed, readonly, onUnmounted } from 'vue'

export type JobType = 'workflow_run' | 'agent_task' | 'provider_sync' | 'index_build'
export type JobStatus = 'queued' | 'running' | 'completed' | 'failed' | 'cancelled'
export type JobPriority = 'low' | 'normal' | 'high' | 'critical'

export interface Job {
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

export interface JobStats {
  total: number
  queued: number
  running: number
  completed: number
  failed: number
  cancelled: number
}

export interface SubmitJobOptions {
  priority?: JobPriority
  maxRetries?: number
  timeout?: number
}

export interface UseJobsOptions {
  autoRefresh?: boolean
  refreshInterval?: number
}

/**
 * Composable for managing background jobs in the UI
 */
export function useJobs(options: UseJobsOptions = {}) {
  const { autoRefresh = true, refreshInterval = 3000 } = options

  const jobs = ref<Job[]>([])
  const stats = ref<JobStats | null>(null)
  const loading = ref(false)
  const error = ref<string | null>(null)

  let refreshTimer: NodeJS.Timeout | null = null
  const eventSources = ref<EventSource[]>([])

  // Computed
  const runningJobs = computed(() => jobs.value.filter(j => j.status === 'running'))
  const queuedJobs = computed(() => jobs.value.filter(j => j.status === 'queued'))
  const completedJobs = computed(() => jobs.value.filter(j => j.status === 'completed'))
  const failedJobs = computed(() => jobs.value.filter(j => j.status === 'failed' || j.status === 'cancelled'))
  const hasActiveJobs = computed(() => runningJobs.value.length > 0 || queuedJobs.value.length > 0)

  // Methods
  async function fetchJobs() {
    try {
      loading.value = true
      error.value = null

      const response = await $fetch<{ jobs: Job[]; stats: JobStats }>('/api/jobs')
      jobs.value = response.jobs
      stats.value = response.stats

      // Subscribe to progress updates for running jobs
      subscribeToProgress()
    } catch (e) {
      error.value = e instanceof Error ? e.message : 'Failed to fetch jobs'
      console.error('[useJobs] Error fetching jobs:', e)
    } finally {
      loading.value = false
    }
  }

  function subscribeToProgress() {
    // Close existing event sources
    eventSources.value.forEach(es => es.close())
    eventSources.value = []

    const running = jobs.value.filter(j => j.status === 'running')

    for (const job of running) {
      const es = new EventSource(`/api/jobs/${job.id}/progress`)

      es.onmessage = (event) => {
        const data = JSON.parse(event.data)
        const existingJob = jobs.value.find(j => j.id === job.id)

        if (existingJob) {
          existingJob.progress = data.progress
          existingJob.status = data.status
          if (data.error) existingJob.error = data.error
          if (data.result) existingJob.result = data.result

          // Close when finished
          if (data.status === 'completed' || data.status === 'failed' || data.status === 'cancelled') {
            es.close()
            fetchJobs() // Refresh full list
          }
        }
      }

      es.onerror = () => {
        es.close()
      }

      eventSources.value.push(es)
    }
  }

  async function submitJob(
    type: JobType,
    data: Record<string, unknown>,
    opts: SubmitJobOptions = {}
  ): Promise<Job> {
    const response = await $fetch<Job>('/api/jobs', {
      method: 'POST',
      body: {
        type,
        data,
        priority: opts.priority || 'normal',
        maxRetries: opts.maxRetries,
        timeout: opts.timeout,
      },
    })

    // Refresh to get the new job
    await fetchJobs()

    return response
  }

  async function cancelJob(jobId: string): Promise<boolean> {
    try {
      await $fetch(`/api/jobs/${jobId}`, { method: 'DELETE' })
      await fetchJobs()
      return true
    } catch (e) {
      console.error('[useJobs] Failed to cancel job:', e)
      return false
    }
  }

  async function getJob(jobId: string): Promise<Job | null> {
    try {
      const job = await $fetch<Job>(`/api/jobs/${jobId}`)
      return job
    } catch (e) {
      console.error('[useJobs] Failed to get job:', e)
      return null
    }
  }

  async function cancelAllJobs(): Promise<void> {
    const toCancel = jobs.value.filter(j => j.status === 'running' || j.status === 'queued')
    for (const job of toCancel) {
      await cancelJob(job.id)
    }
  }

  function startAutoRefresh() {
    if (refreshTimer) clearInterval(refreshTimer)
    refreshTimer = setInterval(fetchJobs, refreshInterval)
  }

  function stopAutoRefresh() {
    if (refreshTimer) {
      clearInterval(refreshTimer)
      refreshTimer = null
    }
  }

  function cleanup() {
    stopAutoRefresh()
    eventSources.value.forEach(es => es.close())
  }

  // Auto-start refresh
  if (autoRefresh && import.meta.client) {
    fetchJobs()
    startAutoRefresh()

    // Cleanup on component unmount
    onUnmounted(cleanup)
  }

  return {
    // State
    jobs: readonly(jobs),
    stats: readonly(stats),
    loading: readonly(loading),
    error: readonly(error),

    // Computed
    runningJobs,
    queuedJobs,
    completedJobs,
    failedJobs,
    hasActiveJobs,

    // Methods
    fetchJobs,
    submitJob,
    cancelJob,
    getJob,
    cancelAllJobs,
    startAutoRefresh,
    stopAutoRefresh,
    cleanup,
  }
}
