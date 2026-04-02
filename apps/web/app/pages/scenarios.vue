<template>
  <div class="space-y-6 animate-fade-in">
    <!-- Header with controls -->
    <div class="card-hover">
      <div class="flex flex-between flex-wrap gap-4">
        <div>
          <h2 class="text-2xl font-bold text-text-primary mb-1">Scenarios</h2>
          <p class="text-text-secondary">Manage and monitor batch workflow scenarios</p>
        </div>
        <div class="flex gap-2">
          <Button variant="secondary" @click="fetchWorkflows" :loading="loading">
            <Icon icon="refresh" class="w-4 h-4" />
            Refresh
          </Button>
          <Button variant="primary" icon="plus" @click="showCreateDialog = true">Create Scenario</Button>
        </div>
      </div>
    </div>

    <div
      v-if="pageError && workflows.length > 0"
      class="flex flex-col gap-3 rounded-lg border border-rose-500/25 bg-rose-500/10 p-4 text-sm text-rose-100 sm:flex-row sm:items-center sm:justify-between"
      role="alert"
    >
      <p class="leading-relaxed">{{ pageError }}</p>
      <Button variant="secondary" @click="fetchWorkflows">Retry</Button>
    </div>

    <AsyncState
      v-if="loading && workflows.length === 0"
      state="loading"
      title="Loading scenarios"
      description="Fetching workflow scenarios, recent runs, and status information."
      :loading-rows="3"
    />

    <AsyncState
      v-else-if="pageError && !loading && workflows.length === 0"
      state="error"
      title="Unable to load scenarios"
      :description="pageError"
      action-label="Try again"
      @action="fetchWorkflows"
    />

    <!-- Empty State -->
    <div v-else-if="workflows.length === 0" class="card-hover p-8 text-center">
      <div class="text-4xl mb-4">📋</div>
      <h3 class="text-lg font-semibold text-text-primary mb-2">No scenarios yet</h3>
      <p class="text-text-secondary mb-4">Create your first batch workflow scenario to get started</p>
      <Button variant="primary" icon="plus" @click="showCreateDialog = true">Create First Scenario</Button>
    </div>

    <!-- Scenarios Table -->
    <div v-else class="card-hover overflow-x-auto">
      <table class="w-full">
        <thead>
          <tr class="border-b border-border">
            <th class="text-left py-3 px-4 text-sm font-semibold text-text-secondary">Name</th>
            <th class="text-left py-3 px-4 text-sm font-semibold text-text-secondary">Status</th>
            <th class="text-left py-3 px-4 text-sm font-semibold text-text-secondary">Runs</th>
            <th class="text-left py-3 px-4 text-sm font-semibold text-text-secondary">Success Rate</th>
            <th class="text-left py-3 px-4 text-sm font-semibold text-text-secondary">Last Run</th>
            <th class="text-left py-3 px-4 text-sm font-semibold text-text-secondary">Actions</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="workflow in workflows" :key="workflow.id" class="border-b border-border hover:bg-surface-secondary transition-colors">
            <td class="py-4 px-4 text-sm text-text-primary">{{ workflow.name }}</td>
            <td class="py-4 px-4">
              <Badge :variant="getStatusVariant(workflow.status)">
                {{ workflow.status }}
              </Badge>
            </td>
            <td class="py-4 px-4 text-sm text-text-secondary">{{ workflow.runs }}</td>
            <td class="py-4 px-4 text-sm">
              <span class="font-medium" :class="workflow.successRate >= 90 ? 'text-status-success' : 'text-status-warning'">
                {{ workflow.successRate.toFixed(1) }}%
              </span>
            </td>
            <td class="py-4 px-4 text-sm text-text-secondary">{{ workflow.lastRun }}</td>
            <td class="py-4 px-4 text-sm">
              <div class="flex gap-2">
                <button
                  v-if="workflow.status === 'running'"
                  class="p-1 hover:bg-surface-tertiary rounded transition-colors"
                  title="Stop"
                  @click="handleStop(workflow.id)"
                >
                  <Icon icon="stop" class="w-4 h-4 text-status-error" />
                </button>
                <button
                  v-else
                  class="p-1 hover:bg-surface-tertiary rounded transition-colors"
                  title="Run"
                  @click="handleRun(workflow.id)"
                >
                  <Icon icon="play" class="w-4 h-4 text-status-success" />
                </button>
                <button class="p-1 hover:bg-surface-tertiary rounded transition-colors" title="Delete" @click="handleDelete(workflow.id)">
                  <Icon icon="delete" class="w-4 h-4 text-status-error" />
                </button>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- Create Scenario Dialog -->
    <Dialog v-if="showCreateDialog" @close="showCreateDialog = false">
      <div class="p-6 w-full max-w-md">
        <h3 class="text-lg font-semibold mb-4">Create New Scenario</h3>
        <div class="space-y-4">
          <div>
            <label class="block text-sm font-medium text-text-secondary mb-1">Name</label>
            <input v-model="newScenario.name" type="text" class="w-full px-3 py-2 border border-border rounded-md bg-surface-primary" placeholder="Scenario name" />
          </div>
          <div>
            <label class="block text-sm font-medium text-text-secondary mb-1">Targets</label>
            <input v-model="newScenario.targets" type="text" class="w-full px-3 py-2 border border-border rounded-md bg-surface-primary" placeholder="file1.ts, file2.ts (comma separated)" />
          </div>
          <div>
            <label class="block text-sm font-medium text-text-secondary mb-1">Prompt Template</label>
            <textarea v-model="newScenario.promptTemplate" class="w-full px-3 py-2 border border-border rounded-md bg-surface-primary" rows="3" placeholder="Describe what the scenario should do..."></textarea>
          </div>
          <div class="flex gap-2 justify-end">
            <Button variant="secondary" @click="showCreateDialog = false">Cancel</Button>
            <Button variant="primary" :loading="creating" @click="handleCreate">Create</Button>
          </div>
        </div>
      </div>
    </Dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, onMounted } from 'vue'
import AsyncState from '../components/ui/AsyncState.vue'
import { getUserFriendlyError } from '../utils/helpers'
import { useWorkflows } from '../../composables/useApi'
type ScenarioBadgeVariant = 'error' | 'neutral' | 'primary' | 'success' | 'info' | 'warning' | 'accent'

definePageMeta({
  layout: 'default',
})

// Use real API composable
const { workflows, loading, error, fetchWorkflows, runWorkflow, stopWorkflow } = useWorkflows()

// State
const showCreateDialog = ref(false)
const creating = ref(false)
const newScenario = ref({
  name: '',
  targets: '',
  promptTemplate: ''
})

// Helper functions
const pageError = computed(() => {
  return error.value ? getUserFriendlyError(error.value, 'The scenarios list could not be loaded.') : null
})

function getStatusVariant(status: string): ScenarioBadgeVariant {
  const variants: Record<string, ScenarioBadgeVariant> = {
    'running': 'warning',
    'completed': 'success',
    'failed': 'error',
    'pending': 'neutral'
  }
  return variants[status] || 'neutral'
}

async function handleRun(id: string) {
  // In real implementation, this would start the workflow
  console.log('Running workflow:', id)
}

async function handleStop(id: string) {
  await stopWorkflow(id)
  await fetchWorkflows()
}

async function handleDelete(id: string) {
  // In real implementation, this would delete the workflow
  console.log('Deleting workflow:', id)
}

async function handleCreate() {
  creating.value = true
  try {
    const targets = newScenario.value.targets.split(',').map(t => t.trim()).filter(Boolean)
    await runWorkflow(newScenario.value.name, targets, newScenario.value.promptTemplate)
    await fetchWorkflows()
    showCreateDialog.value = false
    newScenario.value = { name: '', targets: '', promptTemplate: '' }
  } finally {
    creating.value = false
  }
}

// Load data on mount
onMounted(() => {
  fetchWorkflows()
})
</script>

<style scoped>
</style>
