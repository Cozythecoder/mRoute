<!--
  JobDemo.vue - Demo page for testing the background job system
  Can be accessed at /jobs-demo
-->
<script setup lang="ts">
import BackgroundTasksDialog from '../components/tasks/BackgroundTasksDialog.vue'
import { useJobs, type JobPriority, type JobType } from '../../composables/useJobs'

const showTasksDialog = ref(false)
const selectedJobType = ref<JobType>('workflow_run')
const selectedPriority = ref<JobPriority>('normal')
const jobData = ref(JSON.stringify({ test: true, message: 'Hello from demo' }, null, 2))
const submitting = ref(false)
const submitError = ref<string | null>(null)
const lastSubmittedJob = ref<any>(null)

const { jobs, stats, loading, runningJobs, submitJob, fetchJobs, hasActiveJobs } = useJobs({
  autoRefresh: true,
  refreshInterval: 2000,
})

const jobTypes = [
  { value: 'workflow_run', label: 'Workflow Run', description: 'Execute a workflow with multiple steps' },
  { value: 'agent_task', label: 'Agent Task', description: 'Run an agent task with LLM' },
  { value: 'provider_sync', label: 'Provider Sync', description: 'Sync models and pricing from a provider' },
  { value: 'index_build', label: 'Index Build', description: 'Build a search index from source' },
]

const priorities = [
  { value: 'low', label: 'Low', color: 'text-gray-400' },
  { value: 'normal', label: 'Normal', color: 'text-blue-400' },
  { value: 'high', label: 'High', color: 'text-orange-400' },
  { value: 'critical', label: 'Critical', color: 'text-red-400' },
]

const submitTestJob = async () => {
  submitting.value = true
  submitError.value = null

  try {
    let data: Record<string, unknown>
    try {
      data = JSON.parse(jobData.value)
    } catch {
      data = { raw: jobData.value }
    }

    const job = await submitJob(selectedJobType.value, data, {
      priority: selectedPriority.value,
      maxRetries: 2,
    })

    lastSubmittedJob.value = job
  } catch (e) {
    submitError.value = e instanceof Error ? e.message : 'Failed to submit job'
  } finally {
    submitting.value = false
  }
}

const formatDate = (date: string) => new Date(date).toLocaleString()

const getStatusColor = (status: string) => {
  switch (status) {
    case 'queued': return 'text-gray-400'
    case 'running': return 'text-cyan-400'
    case 'completed': return 'text-green-400'
    case 'failed': return 'text-red-400'
    case 'cancelled': return 'text-amber-400'
    default: return 'text-gray-400'
  }
}

const getStatusBg = (status: string) => {
  switch (status) {
    case 'queued': return 'bg-gray-500/10'
    case 'running': return 'bg-cyan-500/10'
    case 'completed': return 'bg-green-500/10'
    case 'failed': return 'bg-red-500/10'
    case 'cancelled': return 'bg-amber-500/10'
    default: return 'bg-gray-500/10'
  }
}
</script>

<template>
  <div class="min-h-screen bg-[#0a0a0f] text-white p-6">
    <!-- Header -->
    <div class="max-w-6xl mx-auto">
      <div class="flex items-center justify-between mb-8">
        <div>
          <h1 class="text-3xl font-bold bg-gradient-to-r from-cyan-400 to-purple-400 bg-clip-text text-transparent">
            Job System Demo
          </h1>
          <p class="text-gray-400 mt-1">
            Real background job processing with queue, worker pool, and SSE progress
          </p>
        </div>
        <button
          @click="showTasksDialog = true"
          class="flex items-center gap-2 px-4 py-2 bg-cyan-500/10 border border-cyan-500/30 rounded-lg text-cyan-400 hover:bg-cyan-500/20 transition-colors"
        >
          <UIcon name="i-heroicons-list-bullet" class="w-5 h-5" />
          View All Tasks
          <span
            v-if="hasActiveJobs"
            class="ml-1 px-2 py-0.5 text-xs bg-cyan-500 text-black rounded-full"
          >
            {{ runningJobs.length }}
          </span>
        </button>
      </div>

      <!-- Stats Grid -->
      <div v-if="stats" class="grid grid-cols-6 gap-4 mb-8">
        <div class="bg-[#111119] border border-gray-800 rounded-lg p-4 text-center">
          <div class="text-3xl font-bold text-white">{{ stats.total }}</div>
          <div class="text-xs text-gray-500 uppercase">Total</div>
        </div>
        <div class="bg-[#111119] border border-gray-800 rounded-lg p-4 text-center">
          <div class="text-3xl font-bold text-gray-400">{{ stats.queued }}</div>
          <div class="text-xs text-gray-500 uppercase">Queued</div>
        </div>
        <div class="bg-[#111119] border border-gray-800 rounded-lg p-4 text-center">
          <div class="text-3xl font-bold text-cyan-400">{{ stats.running }}</div>
          <div class="text-xs text-gray-500 uppercase">Running</div>
        </div>
        <div class="bg-[#111119] border border-gray-800 rounded-lg p-4 text-center">
          <div class="text-3xl font-bold text-green-400">{{ stats.completed }}</div>
          <div class="text-xs text-gray-500 uppercase">Completed</div>
        </div>
        <div class="bg-[#111119] border border-gray-800 rounded-lg p-4 text-center">
          <div class="text-3xl font-bold text-red-400">{{ stats.failed }}</div>
          <div class="text-xs text-gray-500 uppercase">Failed</div>
        </div>
        <div class="bg-[#111119] border border-gray-800 rounded-lg p-4 text-center">
          <div class="text-3xl font-bold text-amber-400">{{ stats.cancelled }}</div>
          <div class="text-xs text-gray-500 uppercase">Cancelled</div>
        </div>
      </div>

      <div class="grid grid-cols-2 gap-6">
        <!-- Submit Job Form -->
        <div class="bg-[#111119] border border-gray-800 rounded-lg p-6">
          <h2 class="text-xl font-semibold mb-4 flex items-center gap-2">
            <UIcon name="i-heroicons-plus-circle" class="w-5 h-5 text-cyan-400" />
            Submit New Job
          </h2>

          <div class="space-y-4">
            <div>
              <label class="block text-sm text-gray-400 mb-2">Job Type</label>
              <select
                v-model="selectedJobType"
                class="w-full bg-[#0a0a0f] border border-gray-700 rounded-lg px-3 py-2 text-white focus:border-cyan-500 focus:outline-none"
              >
                <option
                  v-for="type in jobTypes"
                  :key="type.value"
                  :value="type.value"
                >
                  {{ type.label }}
                </option>
              </select>
              <p class="text-xs text-gray-500 mt-1">
                {{ jobTypes.find(t => t.value === selectedJobType)?.description }}
              </p>
            </div>

            <div>
              <label class="block text-sm text-gray-400 mb-2">Priority</label>
              <div class="flex gap-2">
                <button
                  v-for="p in priorities"
                  :key="p.value"
                  @click="selectedPriority = p.value as JobPriority"
                  :class="[
                    'px-3 py-2 rounded-lg border transition-colors text-sm',
                    selectedPriority === p.value
                      ? `${p.color} bg-gray-800 border-gray-600`
                      : 'text-gray-400 border-gray-700 hover:border-gray-600'
                  ]"
                >
                  {{ p.label }}
                </button>
              </div>
            </div>

            <div>
              <label class="block text-sm text-gray-400 mb-2">Job Data (JSON)</label>
              <textarea
                v-model="jobData"
                rows="6"
                class="w-full bg-[#0a0a0f] border border-gray-700 rounded-lg px-3 py-2 text-white font-mono text-sm focus:border-cyan-500 focus:outline-none"
                placeholder='{"key": "value"}'
              />
            </div>

            <button
              @click="submitTestJob"
              :disabled="submitting"
              class="w-full py-3 bg-cyan-500 hover:bg-cyan-400 disabled:bg-gray-700 text-black font-semibold rounded-lg transition-colors flex items-center justify-center gap-2"
            >
              <UIcon
                v-if="submitting"
                name="i-heroicons-arrow-path"
                class="w-5 h-5 animate-spin"
              />
              {{ submitting ? 'Submitting...' : 'Submit Job' }}
            </button>

            <div v-if="submitError" class="p-3 bg-red-500/10 border border-red-500/30 rounded-lg text-red-400 text-sm">
              {{ submitError }}
            </div>

            <div v-if="lastSubmittedJob" class="p-3 bg-green-500/10 border border-green-500/30 rounded-lg">
              <div class="text-green-400 text-sm font-medium">Job Submitted!</div>
              <div class="text-xs text-gray-400 font-mono mt-1">ID: {{ lastSubmittedJob.id }}</div>
            </div>
          </div>
        </div>

        <!-- Recent Jobs -->
        <div class="bg-[#111119] border border-gray-800 rounded-lg p-6">
          <div class="flex items-center justify-between mb-4">
            <h2 class="text-xl font-semibold flex items-center gap-2">
              <UIcon name="i-heroicons-clock" class="w-5 h-5 text-cyan-400" />
              Recent Jobs
            </h2>
            <button
              @click="fetchJobs"
              :class="{ 'animate-spin': loading }"
              class="p-2 text-gray-400 hover:text-white transition-colors"
            >
              <UIcon name="i-heroicons-arrow-path" class="w-5 h-5" />
            </button>
          </div>

          <div v-if="jobs.length === 0" class="text-center py-12 text-gray-500">
            No jobs yet. Submit one to see it here!
          </div>

          <div v-else class="space-y-3 max-h-96 overflow-y-auto">
            <div
              v-for="job in jobs.slice(0, 10)"
              :key="job.id"
              class="p-3 bg-[#0a0a0f] rounded-lg border border-gray-800"
            >
              <div class="flex items-center justify-between mb-2">
                <div class="flex items-center gap-2">
                  <span
                    class="px-2 py-0.5 text-xs rounded-full border"
                    :class="`${getStatusBg(job.status)} ${getStatusColor(job.status)}`"
                  >
                    {{ job.status }}
                  </span>
                  <span class="text-xs text-gray-500">{{ job.type }}</span>
                </div>
                <span class="text-xs text-gray-500">{{ formatDate(job.createdAt) }}</span>
              </div>

              <div class="text-xs text-gray-400 font-mono truncate mb-2">
                {{ job.id }}
              </div>

              <!-- Progress bar -->
              <div class="flex items-center gap-2">
                <div class="flex-1 h-2 bg-gray-800 rounded-full overflow-hidden">
                  <div
                    :class="[
                      'h-full transition-all duration-500',
                      getStatusBg(job.status).replace('/10', '500')
                    ]"
                    :style="{ width: `${job.progress}%` }"
                  />
                </div>
                <span class="text-xs text-gray-500 w-8 text-right">{{ job.progress }}%</span>
              </div>

              <div v-if="job.error" class="mt-2 text-xs text-red-400">
                {{ job.error }}
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- API Documentation -->
      <div class="mt-8 bg-[#111119] border border-gray-800 rounded-lg p-6">
        <h2 class="text-xl font-semibold mb-4">API Reference</h2>
        <div class="grid grid-cols-2 gap-4 text-sm">
          <div>
            <code class="text-cyan-400">POST /api/jobs</code>
            <p class="text-gray-400 mt-1">Submit a new job</p>
          </div>
          <div>
            <code class="text-cyan-400">GET /api/jobs</code>
            <p class="text-gray-400 mt-1">List all jobs with stats</p>
          </div>
          <div>
            <code class="text-cyan-400">GET /api/jobs/:id</code>
            <p class="text-gray-400 mt-1">Get job details</p>
          </div>
          <div>
            <code class="text-cyan-400">DELETE /api/jobs/:id</code>
            <p class="text-gray-400 mt-1">Cancel a job</p>
          </div>
          <div>
            <code class="text-cyan-400">GET /api/jobs/:id/progress</code>
            <p class="text-gray-400 mt-1">SSE stream of job progress</p>
          </div>
          <div>
            <code class="text-cyan-400">GET /api/jobs/stats</code>
            <p class="text-gray-400 mt-1">Get job statistics</p>
          </div>
        </div>
      </div>
    </div>

    <!-- Dialog -->
    <BackgroundTasksDialog :open="showTasksDialog" @update:open="showTasksDialog = $event" />
  </div>
</template>
