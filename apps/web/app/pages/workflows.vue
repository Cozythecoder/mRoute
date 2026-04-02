<template>
  <div class="workflows-page">
    <!-- Page Header -->
    <div class="page-header">
      <div class="header-content">
        <div class="title-section">
          <h1 class="gradient-title">Workflows</h1>
          <p class="subtitle">Create and manage automated batch processing workflows</p>
        </div>
        <div class="header-actions">
          <button class="refresh-btn" @click="fetchWorkflows" :disabled="loading">
            <svg class="w-5 h-5" :class="{ 'animate-spin': loading }" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
            </svg>
            Refresh
          </button>
          <button class="gradient-border-btn" @click="showCreateDialog = true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M12 5v14M5 12h14"/>
            </svg>
            New Workflow
          </button>
        </div>
      </div>
    </div>

    <!-- Stats Bar -->
    <div class="stats-bar">
      <div class="stat-item">
        <span class="stat-value">{{ workflows.length }}</span>
        <span class="stat-label">Total</span>
      </div>
      <div class="stat-item">
        <span class="stat-value running">{{ runningCount }}</span>
        <span class="stat-label">Running</span>
      </div>
      <div class="stat-item">
        <span class="stat-value completed">{{ completedCount }}</span>
        <span class="stat-label">Completed</span>
      </div>
      <div class="stat-item">
        <span class="stat-value failed">{{ failedCount }}</span>
        <span class="stat-label">Failed</span>
      </div>
    </div>

    <div
      v-if="pageError && workflows.length > 0"
      class="mb-6 flex flex-col gap-3 rounded-lg border border-rose-500/25 bg-rose-500/10 p-4 text-sm text-rose-100 sm:flex-row sm:items-center sm:justify-between"
      role="alert"
    >
      <p class="leading-relaxed">{{ pageError }}</p>
      <button class="refresh-btn" @click="fetchWorkflows" :disabled="loading">Retry</button>
    </div>

    <AsyncState
      v-if="loading && workflows.length === 0"
      state="loading"
      title="Loading workflows"
      description="Collecting the latest batch jobs, recent runs, and workflow health."
      :loading-rows="3"
    />

    <AsyncState
      v-else-if="pageError && !loading && workflows.length === 0"
      state="error"
      title="Unable to load workflows"
      :description="pageError"
      action-label="Try again"
      @action="fetchWorkflows"
    />

    <!-- Empty State -->
    <div v-else-if="workflows.length === 0" class="empty-state">
      <div class="empty-icon">
        <svg viewBox="0 0 24 24" fill="none" stroke="url(#empty-gradient)" stroke-width="1.5">
          <defs>
            <linearGradient id="empty-gradient" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" style="stop-color:#06b6d4"/>
              <stop offset="100%" style="stop-color:#3b82f6"/>
            </linearGradient>
          </defs>
          <path d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2"/>
        </svg>
      </div>
      <h3 class="empty-title">No workflows yet</h3>
      <p class="empty-subtitle">Create your first batch workflow to automate tasks across multiple files</p>
      <button class="gradient-border-btn" @click="showCreateDialog = true">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M12 5v14M5 12h14"/>
        </svg>
        Create First Workflow
      </button>
    </div>

    <!-- Workflows Grid -->
    <div v-else class="workflows-grid">
      <div
        v-for="(workflow, index) in workflows"
        :key="workflow.id"
        class="workflow-card"
        :style="{ animationDelay: `${index * 80}ms` }"
      >
        <div class="card-border"></div>

        <div class="card-content">
          <!-- Header -->
          <div class="card-header">
            <div class="workflow-icon" :class="workflow.status">
              <svg v-if="workflow.status === 'running'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z"/>
                <path d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/>
              </svg>
              <svg v-else-if="workflow.status === 'completed'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/>
              </svg>
              <svg v-else viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"/>
              </svg>
            </div>
            <div class="workflow-info">
              <h3 class="workflow-name">{{ workflow.name }}</h3>
              <span class="status-badge" :class="workflow.status">
                <span class="status-dot" :class="{ pulse: workflow.status === 'running' }"></span>
                {{ workflow.status }}
              </span>
            </div>
          </div>

          <!-- Stats -->
          <div class="workflow-stats">
            <div class="workflow-stat">
              <span class="stat-label-sm">Runs</span>
              <span class="stat-value-sm">{{ workflow.runs }}</span>
            </div>
            <div class="workflow-stat">
              <span class="stat-label-sm">Success</span>
              <span class="stat-value-sm" :class="{ good: workflow.successRate >= 90, warn: workflow.successRate < 90 }">
                {{ workflow.successRate.toFixed(0) }}%
              </span>
            </div>
            <div class="workflow-stat">
              <span class="stat-label-sm">Last Run</span>
              <span class="stat-value-sm">{{ workflow.lastRun }}</span>
            </div>
          </div>

          <!-- Actions -->
          <div class="card-actions">
            <button
              v-if="workflow.status === 'running'"
              class="action-btn danger"
              @click="handleStop(workflow.id)"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <rect x="6" y="6" width="12" height="12" rx="2"/>
              </svg>
              Stop
            </button>
            <button v-else class="action-btn primary" @click="handleRun(workflow.id)">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z"/>
                <path d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/>
              </svg>
              Run
            </button>
            <button class="action-btn secondary" @click="viewLogs(workflow.id)">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/>
              </svg>
              Logs
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- Create Workflow Modal -->
    <Transition name="modal">
      <div v-if="showCreateDialog" class="modal-overlay" @click.self="showCreateDialog = false">
        <div class="modal-content">
          <div class="modal-header">
            <h2>Create New Workflow</h2>
            <button class="close-btn" @click="showCreateDialog = false">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M18 6 6 18M6 6l12 12"/>
              </svg>
            </button>
          </div>
          <div class="modal-body">
            <div class="form-group">
              <label>Workflow Name <span class="required">*</span></label>
              <input v-model="newWorkflow.name" type="text" class="glass-input" placeholder="e.g., Refactor Auth Module" />
            </div>
            <div class="form-group">
              <label>Target Files <span class="required">*</span></label>
              <input v-model="newWorkflow.targets" type="text" class="glass-input" placeholder="src/auth.ts, src/middleware.ts (comma separated)" />
            </div>
            <div class="form-group">
              <label>Prompt Template <span class="required">*</span></label>
              <textarea v-model="newWorkflow.promptTemplate" class="glass-input" rows="4" placeholder="Describe what the workflow should do to each target file..."></textarea>
            </div>
          </div>
          <div class="modal-footer">
            <button class="action-btn secondary" @click="showCreateDialog = false">Cancel</button>
            <button class="action-btn primary" :disabled="creating" @click="handleCreate">
              <span v-if="creating" class="spinner-inline"></span>
              <span v-else>Create Workflow</span>
            </button>
          </div>
        </div>
      </div>
    </Transition>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import AsyncState from '../components/ui/AsyncState.vue'
import { getUserFriendlyError } from '../utils/helpers'
import { useWorkflows } from '../../composables/useApi'

definePageMeta({
  layout: 'default',
})

// Use real API composable
const { workflows, loading, error, fetchWorkflows, runWorkflow, stopWorkflow } = useWorkflows()

// State
const showCreateDialog = ref(false)
const creating = ref(false)
const newWorkflow = ref({
  name: '',
  targets: '',
  promptTemplate: ''
})

// Computed stats
const runningCount = computed(() => workflows.value.filter(w => w.status === 'running').length)
const completedCount = computed(() => workflows.value.filter(w => w.status === 'completed').length)
const failedCount = computed(() => workflows.value.filter(w => w.status === 'failed').length)
const pageError = computed(() => {
  return error.value ? getUserFriendlyError(error.value, 'The workflow queue could not be loaded.') : null
})

// Actions
async function handleRun(id: string) {
  console.log('Running workflow:', id)
}

async function handleStop(id: string) {
  await stopWorkflow(id)
  await fetchWorkflows()
}

function viewLogs(id: string) {
  console.log('View logs for workflow:', id)
}

async function handleCreate() {
  creating.value = true
  try {
    const targets = newWorkflow.value.targets.split(',').map(t => t.trim()).filter(Boolean)
    await runWorkflow(newWorkflow.value.name, targets, newWorkflow.value.promptTemplate)
    await fetchWorkflows()
    showCreateDialog.value = false
    newWorkflow.value = { name: '', targets: '', promptTemplate: '' }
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
.workflows-page {
  min-height: 100%;
  padding: 2rem;
  background: #0a0a0f;
}

/* Header */
.page-header {
  margin-bottom: 2rem;
}

.header-content {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 1.5rem;
}

.title-section {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.gradient-title {
  font-size: 2.5rem;
  font-weight: 700;
  background: linear-gradient(135deg, #06b6d4 0%, #3b82f6 100%);
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  background-clip: text;
  margin: 0;
}

.subtitle {
  color: #a1a1aa;
  font-size: 1rem;
  margin: 0;
}

.header-actions {
  display: flex;
  align-items: center;
  gap: 1rem;
  flex-wrap: wrap;
}

.refresh-btn {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.75rem 1.25rem;
  background: rgba(17, 17, 25, 0.8);
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 0.75rem;
  color: #ffffff;
  font-size: 0.9375rem;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.2s ease;
}

.refresh-btn:hover {
  background: rgba(17, 17, 25, 0.95);
  border-color: rgba(6, 182, 212, 0.3);
}

.refresh-btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.gradient-border-btn {
  position: relative;
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.75rem 1.25rem;
  background: rgba(17, 17, 25, 0.8);
  border: none;
  border-radius: 0.75rem;
  color: #ffffff;
  font-size: 0.9375rem;
  font-weight: 500;
  cursor: pointer;
  overflow: hidden;
  transition: all 0.2s ease;
}

.gradient-border-btn::before {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: 0.75rem;
  padding: 1px;
  background: linear-gradient(135deg, #06b6d4, #3b82f6);
  -webkit-mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);
  mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);
  -webkit-mask-composite: xor;
  mask-composite: exclude;
  transition: opacity 0.2s ease;
}

.gradient-border-btn:hover {
  transform: translateY(-2px);
  background: rgba(17, 17, 25, 0.95);
}

.gradient-border-btn svg {
  width: 1.25rem;
  height: 1.25rem;
}

/* Stats Bar */
.stats-bar {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 1rem;
  padding: 1.25rem;
  background: rgba(17, 17, 25, 0.4);
  backdrop-filter: blur(12px);
  border: 1px solid rgba(255, 255, 255, 0.06);
  border-radius: 1rem;
  margin-bottom: 2rem;
}

@media (max-width: 640px) {
  .stats-bar {
    grid-template-columns: repeat(2, 1fr);
  }
}

.stat-item {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.375rem;
  padding: 1rem;
  border-radius: 0.75rem;
  background: rgba(255, 255, 255, 0.03);
}

.stat-value {
  font-size: 1.75rem;
  font-weight: 700;
  color: #ffffff;
}

.stat-value.running {
  color: #f59e0b;
}

.stat-value.completed {
  color: #10b981;
}

.stat-value.failed {
  color: #ef4444;
}

.stat-label {
  font-size: 0.75rem;
  color: #71717a;
  text-transform: uppercase;
  letter-spacing: 0.05em;
}

/* Loading State */
.loading-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 4rem 2rem;
  gap: 1rem;
  color: #a1a1aa;
}

.spinner {
  width: 2rem;
  height: 2rem;
  border: 2px solid rgba(255, 255, 255, 0.1);
  border-top-color: #06b6d4;
  border-radius: 50%;
  animation: spin 1s linear infinite;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

/* Empty State */
.empty-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 4rem 2rem;
  text-align: center;
  background: rgba(17, 17, 25, 0.4);
  backdrop-filter: blur(12px);
  border: 1px solid rgba(255, 255, 255, 0.06);
  border-radius: 1.5rem;
}

.empty-icon {
  width: 5rem;
  height: 5rem;
  margin-bottom: 1.5rem;
  color: #06b6d4;
}

.empty-icon svg {
  width: 100%;
  height: 100%;
}

.empty-title {
  font-size: 1.5rem;
  font-weight: 600;
  color: #ffffff;
  margin: 0 0 0.5rem 0;
}

.empty-subtitle {
  color: #71717a;
  margin: 0 0 1.5rem 0;
  font-size: 0.9375rem;
}

/* Workflows Grid */
.workflows-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
  gap: 1.25rem;
}

.workflow-card {
  position: relative;
  background: rgba(17, 17, 25, 0.6);
  backdrop-filter: blur(12px);
  border-radius: 1rem;
  border: 1px solid rgba(255, 255, 255, 0.06);
  cursor: pointer;
  overflow: hidden;
  opacity: 0;
  animation: cardEnter 0.5s ease forwards;
  transition: transform 0.2s ease, box-shadow 0.2s ease;
}

@keyframes cardEnter {
  from {
    opacity: 0;
    transform: translateY(20px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

.card-border {
  position: absolute;
  inset: 0;
  border-radius: 1rem;
  padding: 1px;
  background: linear-gradient(135deg, rgba(6, 182, 212, 0.5), rgba(59, 130, 246, 0.5));
  -webkit-mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);
  mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);
  -webkit-mask-composite: xor;
  mask-composite: exclude;
  opacity: 0;
  transition: opacity 0.2s ease;
}

.workflow-card:hover {
  transform: translateY(-4px);
  box-shadow: 0 20px 40px rgba(0, 0, 0, 0.4);
}

.workflow-card:hover .card-border {
  opacity: 1;
}

.card-content {
  position: relative;
  padding: 1.5rem;
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
  height: 100%;
}

.card-header {
  display: flex;
  align-items: center;
  gap: 1rem;
}

.workflow-icon {
  width: 3rem;
  height: 3rem;
  border-radius: 0.75rem;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.workflow-icon.running {
  background: linear-gradient(135deg, rgba(245, 158, 11, 0.2), rgba(245, 158, 11, 0.05));
  color: #f59e0b;
}

.workflow-icon.completed {
  background: linear-gradient(135deg, rgba(16, 185, 129, 0.2), rgba(16, 185, 129, 0.05));
  color: #10b981;
}

.workflow-icon.failed {
  background: linear-gradient(135deg, rgba(239, 68, 68, 0.2), rgba(239, 68, 68, 0.05));
  color: #ef4444;
}

.workflow-icon svg {
  width: 1.5rem;
  height: 1.5rem;
}

.workflow-info {
  flex: 1;
  min-width: 0;
}

.workflow-name {
  font-size: 1.125rem;
  font-weight: 600;
  color: #ffffff;
  margin: 0 0 0.375rem 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.status-badge {
  display: inline-flex;
  align-items: center;
  gap: 0.375rem;
  padding: 0.25rem 0.625rem;
  border-radius: 9999px;
  font-size: 0.75rem;
  font-weight: 500;
  text-transform: capitalize;
  background: rgba(17, 17, 25, 0.8);
  border: 1px solid rgba(255, 255, 255, 0.08);
}

.status-badge.running {
  color: #f59e0b;
  box-shadow: 0 0 12px rgba(245, 158, 11, 0.15);
}

.status-badge.completed {
  color: #10b981;
  box-shadow: 0 0 12px rgba(16, 185, 129, 0.15);
}

.status-badge.failed {
  color: #ef4444;
  box-shadow: 0 0 12px rgba(239, 68, 68, 0.15);
}

.status-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: currentColor;
}

.status-dot.pulse {
  animation: pulse 1.5s ease-in-out infinite;
}

@keyframes pulse {
  0%, 100% {
    opacity: 1;
    transform: scale(1);
  }
  50% {
    opacity: 0.5;
    transform: scale(1.2);
  }
}

/* Workflow Stats */
.workflow-stats {
  display: flex;
  gap: 1rem;
  padding: 1rem;
  background: rgba(255, 255, 255, 0.03);
  border-radius: 0.75rem;
}

.workflow-stat {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  flex: 1;
}

.stat-label-sm {
  font-size: 0.75rem;
  color: #71717a;
  text-transform: uppercase;
  letter-spacing: 0.05em;
}

.stat-value-sm {
  font-size: 1rem;
  font-weight: 600;
  color: #ffffff;
}

.stat-value-sm.good {
  color: #10b981;
}

.stat-value-sm.warn {
  color: #f59e0b;
}

/* Card Actions */
.card-actions {
  display: flex;
  gap: 0.75rem;
  padding-top: 0.5rem;
  border-top: 1px solid rgba(255, 255, 255, 0.06);
}

.action-btn {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  padding: 0.625rem 1rem;
  border-radius: 0.5rem;
  font-size: 0.875rem;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.2s ease;
  border: none;
  outline: none;
}

.action-btn svg {
  width: 1rem;
  height: 1rem;
}

.action-btn.primary {
  background: linear-gradient(135deg, #06b6d4, #3b82f6);
  color: #ffffff;
}

.action-btn.primary:hover:not(:disabled) {
  transform: translateY(-1px);
  box-shadow: 0 4px 12px rgba(6, 182, 212, 0.3);
}

.action-btn.secondary {
  background: rgba(255, 255, 255, 0.06);
  color: #a1a1aa;
  border: 1px solid rgba(255, 255, 255, 0.08);
}

.action-btn.secondary:hover {
  background: rgba(255, 255, 255, 0.1);
  color: #ffffff;
}

.action-btn.danger {
  background: rgba(239, 68, 68, 0.1);
  color: #ef4444;
  border: 1px solid rgba(239, 68, 68, 0.2);
}

.action-btn.danger:hover {
  background: rgba(239, 68, 68, 0.2);
}

.action-btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.spinner-inline {
  display: inline-block;
  width: 1rem;
  height: 1rem;
  border: 2px solid rgba(255, 255, 255, 0.3);
  border-top-color: #ffffff;
  border-radius: 50%;
  animation: spin 0.8s linear infinite;
}

/* Modal */
.modal-overlay {
  position: fixed;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(0, 0, 0, 0.7);
  backdrop-filter: blur(8px);
  z-index: 100;
  padding: 1rem;
}

.modal-content {
  width: 100%;
  max-width: 480px;
  background: rgba(17, 17, 25, 0.95);
  backdrop-filter: blur(20px);
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 1.25rem;
  overflow: hidden;
  box-shadow: 0 25px 50px rgba(0, 0, 0, 0.5);
}

.modal-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 1.5rem;
  border-bottom: 1px solid rgba(255, 255, 255, 0.06);
}

.modal-header h2 {
  font-size: 1.25rem;
  font-weight: 600;
  color: #ffffff;
  margin: 0;
}

.close-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 2rem;
  height: 2rem;
  background: rgba(255, 255, 255, 0.06);
  border: none;
  border-radius: 0.5rem;
  color: #a1a1aa;
  cursor: pointer;
  transition: all 0.2s ease;
}

.close-btn:hover {
  background: rgba(255, 255, 255, 0.1);
  color: #ffffff;
}

.close-btn svg {
  width: 1.25rem;
  height: 1.25rem;
}

.modal-body {
  padding: 1.5rem;
}

.form-group {
  margin-bottom: 1.25rem;
}

.form-group:last-child {
  margin-bottom: 0;
}

.form-group label {
  display: block;
  font-size: 0.875rem;
  font-weight: 500;
  color: #a1a1aa;
  margin-bottom: 0.5rem;
}

.required {
  color: #ef4444;
}

.glass-input {
  background: rgba(17, 17, 25, 0.6);
  backdrop-filter: blur(12px);
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 0.75rem;
  padding: 0.75rem 1rem;
  color: #ffffff;
  font-size: 0.9375rem;
  width: 100%;
  transition: all 0.2s ease;
  outline: none;
  font-family: inherit;
}

.glass-input::placeholder {
  color: #71717a;
}

.glass-input:focus {
  border-color: rgba(6, 182, 212, 0.4);
  box-shadow: 0 0 0 3px rgba(6, 182, 212, 0.1);
}

textarea.glass-input {
  resize: vertical;
  min-height: 100px;
}

.modal-footer {
  display: flex;
  justify-content: flex-end;
  gap: 0.75rem;
  padding: 1rem 1.5rem 1.5rem;
  border-top: 1px solid rgba(255, 255, 255, 0.06);
}

.modal-footer .action-btn {
  flex: none;
  padding: 0.625rem 1.25rem;
}

/* Modal Transitions */
.modal-enter-active,
.modal-leave-active {
  transition: opacity 0.2s ease;
}

.modal-enter-from,
.modal-leave-to {
  opacity: 0;
}

.modal-enter-active .modal-content,
.modal-leave-active .modal-content {
  transition: transform 0.2s ease;
}

.modal-enter-from .modal-content,
.modal-leave-to .modal-content {
  transform: scale(0.95) translateY(10px);
}

/* Responsive */
@media (max-width: 768px) {
  .header-content {
    flex-direction: column;
    align-items: flex-start;
  }

  .workflows-grid {
    grid-template-columns: 1fr;
  }

  .stats-bar {
    grid-template-columns: repeat(2, 1fr);
  }
}
</style>
