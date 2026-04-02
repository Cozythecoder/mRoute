<template>
  <div class="migrations-page">
    <!-- Page Header -->
    <div class="page-header">
      <div class="header-content">
        <div class="header-text">
          <h1 class="page-title">
            <span class="gradient-text">Migrations</span>
          </h1>
          <p class="page-subtitle">Track and manage database migrations</p>
        </div>
        <div class="header-actions">
          <button class="action-btn glass" @click="refreshMigrations">
            <Icon icon="refresh" :size="16" />
          </button>
          <button class="primary-btn gradient-border" @click="createMigration">
            <span class="btn-glow"></span>
            <Icon icon="plus" :size="16" />
            <span class="btn-text">New Migration</span>
          </button>
        </div>
      </div>
    </div>

    <!-- Status Dashboard -->
    <div class="status-dashboard glass">
      <div class="status-header">
        <div class="status-indicator" :class="systemStatus">
          <span class="status-dot"></span>
          <span class="status-text">{{ systemStatus === 'healthy' ? 'System Healthy' : systemStatus === 'warning' ? 'Attention Required' : 'Critical Issue' }}</span>
        </div>
        <span class="last-updated">Last updated: {{ lastUpdated }}</span>
      </div>
      <div class="status-grid">
        <div
          v-for="(stat, index) in migrationStats"
          :key="stat.label"
          class="status-item"
          :style="{ '--index': index }"
        >
          <div class="status-icon" :class="stat.color">
            <Icon :icon="stat.icon" :size="22" />
          </div>
          <div class="status-details">
            <span class="status-value">{{ stat.value }}</span>
            <span class="status-label">{{ stat.label }}</span>
          </div>
        </div>
      </div>
    </div>

    <!-- Running Migrations -->
    <div v-if="runningMigrations.length > 0" class="running-section">
      <div class="section-header">
        <div class="section-title">
          <Icon icon="activity" :size="18" />
          <span>Running Migrations</span>
        </div>
      </div>
      <div class="running-grid">
        <div
          v-for="(migration, index) in runningMigrations"
          :key="migration.id"
          class="running-card glass"
          :style="{ '--index': index }"
        >
          <div class="running-header">
            <span class="running-id">#{{ migration.id }}</span>
            <span class="running-status" :class="migration.status">{{ migration.status }}</span>
          </div>
          <h4 class="running-name">{{ migration.name }}</h4>
          <p class="running-description">{{ migration.description }}</p>
          <div class="progress-container">
            <div class="progress-bar">
              <div class="progress-fill" :style="{ width: migration.progress + '%' }"></div>
            </div>
            <span class="progress-text">{{ migration.progress }}%</span>
          </div>
          <div class="running-meta">
            <span class="running-time">{{ migration.elapsed }} elapsed</span>
            <span v-if="migration.eta" class="running-eta">ETA: {{ migration.eta }}</span>
          </div>
          <div class="running-actions">
            <button v-if="migration.status === 'running'" class="btn-pause" @click="pauseMigration(migration)">
              <Icon icon="pause" :size="14" />
              <span>Pause</span>
            </button>
            <button v-else class="btn-resume" @click="resumeMigration(migration)">
              <Icon icon="play" :size="14" />
              <span>Resume</span>
            </button>
            <button class="btn-cancel" @click="cancelMigration(migration)">
              <Icon icon="close" :size="14" />
              <span>Cancel</span>
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- Migration History Table -->
    <div class="history-section">
      <div class="section-header">
        <div class="section-title">
          <Icon icon="history" :size="18" />
          <span>Migration History</span>
        </div>
        <div class="section-filters">
          <button
            v-for="filter in filters"
            :key="filter.value"
            class="filter-btn"
            :class="{ active: activeFilter === filter.value }"
            @click="activeFilter = filter.value"
          >
            {{ filter.label }}
          </button>
        </div>
      </div>

      <div class="history-table glass">
        <div class="table-header">
          <div class="col-id">ID</div>
          <div class="col-name">Name</div>
          <div class="col-status">Status</div>
          <div class="col-duration">Duration</div>
          <div class="col-date">Date</div>
          <div class="col-actions">Actions</div>
        </div>
        <div class="table-body">
          <div
            v-for="(migration, index) in filteredHistory"
            :key="migration.id"
            class="table-row"
            :style="{ '--index': index }"
          >
            <div class="col-id">
              <span class="migration-id">#{{ migration.id }}</span>
            </div>
            <div class="col-name">
              <span class="migration-name">{{ migration.name }}</span>
              <span class="migration-batch">Batch {{ migration.batch }}</span>
            </div>
            <div class="col-status">
              <span class="status-badge" :class="migration.status">
                <Icon :icon="getStatusIcon(migration.status)" :size="12" />
                {{ migration.status }}
              </span>
            </div>
            <div class="col-duration">
              <span class="migration-duration">{{ migration.duration }}</span>
            </div>
            <div class="col-date">
              <span class="migration-date">{{ migration.date }}</span>
            </div>
            <div class="col-actions">
              <button
                v-if="migration.status === 'completed'"
                class="action-btn-table danger"
                @click="rollbackMigration(migration)"
              >
                <Icon icon="refresh" :size="14" />
                <span>Rollback</span>
              </button>
              <button
                v-else-if="migration.status === 'failed'"
                class="action-btn-table"
                @click="retryMigration(migration)"
              >
                <Icon icon="refresh" :size="14" />
                <span>Retry</span>
              </button>
              <button class="action-btn-table" @click="viewDetails(migration)">
                <Icon icon="eye" :size="14" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Pending Migrations -->
    <div v-if="pendingMigrations.length > 0" class="pending-section">
      <div class="section-header">
        <div class="section-title">
          <Icon icon="clock" :size="18" />
          <span>Pending Migrations</span>
          <span class="badge">{{ pendingMigrations.length }}</span>
        </div>
        <button class="section-action" @click="runAllPending">
          <Icon icon="play" :size="14" />
          <span>Run All</span>
        </button>
      </div>
      <div class="pending-list">
        <div
          v-for="(migration, index) in pendingMigrations"
          :key="migration.id"
          class="pending-card glass"
          :style="{ '--index': index }"
        >
          <div class="pending-icon">
            <Icon icon="database" :size="18" />
          </div>
          <div class="pending-info">
            <span class="pending-name">{{ migration.name }}</span>
            <span class="pending-path">{{ migration.path }}</span>
          </div>
          <button class="btn-run" @click="runMigration(migration)">
            <Icon icon="play" :size="14" />
            <span>Run</span>
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import Icon from '../components/ui/Icon.vue'

interface RunningMigration {
  id: string
  name: string
  description: string
  status: 'running' | 'paused'
  progress: number
  elapsed: string
  eta?: string
}

interface HistoryMigration {
  id: string
  name: string
  batch: number
  status: 'completed' | 'failed' | 'rolled_back'
  duration: string
  date: string
}

interface PendingMigration {
  id: string
  name: string
  path: string
}

// State
const systemStatus = ref<'healthy' | 'warning' | 'critical'>('healthy')
const lastUpdated = ref('Just now')
const activeFilter = ref('all')

// Data
const migrationStats = [
  { label: 'Total', value: '47', icon: 'database', color: 'cyan' },
  { label: 'Completed', value: '42', icon: 'check', color: 'emerald' },
  { label: 'Pending', value: '3', icon: 'clock', color: 'amber' },
  { label: 'Failed', value: '2', icon: 'error', color: 'red' },
]

const runningMigrations: RunningMigration[] = [
  {
    id: '20240401120000',
    name: 'Add user preferences table',
    description: 'Creating user_preferences table with indexes',
    status: 'running',
    progress: 65,
    elapsed: '2m 34s',
    eta: '1m 15s',
  },
]

const migrationHistory: HistoryMigration[] = [
  { id: '20240331000000', name: 'Create api_keys table', batch: 15, status: 'completed', duration: '1.2s', date: '2024-03-31' },
  { id: '20240330000000', name: 'Add index to requests', batch: 15, status: 'completed', duration: '0.8s', date: '2024-03-30' },
  { id: '20240329000000', name: 'Update provider configs', batch: 14, status: 'completed', duration: '2.1s', date: '2024-03-29' },
  { id: '20240328000000', name: 'Add caching layer', batch: 14, status: 'failed', duration: '5.2s', date: '2024-03-28' },
  { id: '20240327000000', name: 'Create sessions table', batch: 13, status: 'completed', duration: '1.5s', date: '2024-03-27' },
  { id: '20240326000000', name: 'Add memory storage', batch: 13, status: 'completed', duration: '3.2s', date: '2024-03-26' },
  { id: '20240325000000', name: 'Initial schema', batch: 12, status: 'rolled_back', duration: '0.5s', date: '2024-03-25' },
]

const pendingMigrations: PendingMigration[] = [
  { id: '20240402000000', name: 'Add rate limiting columns', path: 'database/migrations/2024_04_02_000000_add_rate_limiting.php' },
  { id: '20240403000000', name: 'Create audit log table', path: 'database/migrations/2024_04_03_000000_create_audit_log.php' },
  { id: '20240404000000', name: 'Add team permissions', path: 'database/migrations/2024_04_04_000000_add_team_permissions.php' },
]

const filters = [
  { label: 'All', value: 'all' },
  { label: 'Completed', value: 'completed' },
  { label: 'Failed', value: 'failed' },
  { label: 'Rolled Back', value: 'rolled_back' },
]

// Computed
const filteredHistory = computed(() => {
  if (activeFilter.value === 'all') return migrationHistory
  return migrationHistory.filter(m => m.status === activeFilter.value)
})

// Methods
function refreshMigrations() {
  console.log('Refreshing migrations...')
}

function createMigration() {
  console.log('Creating new migration...')
}

function pauseMigration(migration: RunningMigration) {
  migration.status = 'paused'
}

function resumeMigration(migration: RunningMigration) {
  migration.status = 'running'
}

function cancelMigration(migration: RunningMigration) {
  console.log('Cancelling migration:', migration.id)
}

function rollbackMigration(migration: HistoryMigration) {
  console.log('Rolling back migration:', migration.id)
}

function retryMigration(migration: HistoryMigration) {
  console.log('Retrying migration:', migration.id)
}

function runMigration(migration: PendingMigration) {
  console.log('Running migration:', migration.id)
}

function runAllPending() {
  console.log('Running all pending migrations')
}

function viewDetails(migration: HistoryMigration) {
  console.log('Viewing details:', migration.id)
}

function getStatusIcon(status: string): string {
  const icons: Record<string, string> = {
    completed: 'check',
    failed: 'error',
    rolled_back: 'refresh',
  }
  return icons[status] || 'clock'
}

definePageMeta({
  layout: 'default',
})
</script>

<style scoped>
.migrations-page {
  max-width: 1400px;
  margin: 0 auto;
  padding: 24px;
  min-height: 100vh;
  background: #0a0a0f;
  color: white;
}

@keyframes fadeIn {
  from { opacity: 0; }
  to { opacity: 1; }
}

@keyframes slideUp {
  from { opacity: 0; transform: translateY(20px); }
  to { opacity: 1; transform: translateY(0); }
}

@keyframes shimmer {
  0% { background-position: -200% 0; }
  100% { background-position: 200% 0; }
}

@keyframes pulse {
  0%, 100% { opacity: 1; box-shadow: 0 0 0 0 rgba(6, 182, 212, 0.4); }
  50% { opacity: 0.8; box-shadow: 0 0 0 8px rgba(6, 182, 212, 0); }
}

@keyframes progress {
  0% { background-position: 0 0; }
  100% { background-position: 40px 0; }
}

.glass {
  background: rgba(17, 17, 25, 0.6);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  border: 1px solid rgba(255, 255, 255, 0.08);
}

.gradient-text {
  background: linear-gradient(135deg, #06b6d4 0%, #3b82f6 50%, #06b6d4 100%);
  background-size: 200% auto;
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  background-clip: text;
  animation: shimmer 8s linear infinite;
}

/* Page Header */
.page-header {
  margin-bottom: 24px;
  animation: fadeIn 0.6s ease-out, slideUp 0.6s ease-out;
}

.header-content {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 24px;
}

.header-text {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.page-title {
  font-size: 36px;
  font-weight: 700;
  letter-spacing: -0.03em;
  margin: 0;
  line-height: 1.1;
}

.page-subtitle {
  font-size: 14px;
  color: #a1a1aa;
  margin: 0;
}

.header-actions {
  display: flex;
  align-items: center;
  gap: 12px;
}

.action-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  border-radius: 10px;
  color: #a1a1aa;
  cursor: pointer;
  transition: all 0.3s ease;
  background: rgba(17, 17, 25, 0.6);
  backdrop-filter: blur(12px);
  border: 1px solid rgba(255, 255, 255, 0.08);
}

.action-btn:hover {
  color: white;
  border-color: rgba(6, 182, 212, 0.3);
  box-shadow: 0 0 20px rgba(6, 182, 212, 0.15);
}

.primary-btn {
  position: relative;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 20px;
  border-radius: 10px;
  background: linear-gradient(135deg, rgba(6, 182, 212, 0.1) 0%, rgba(59, 130, 246, 0.1) 100%);
  color: white;
  font-size: 14px;
  font-weight: 500;
  border: 1px solid rgba(6, 182, 212, 0.3);
  cursor: pointer;
  overflow: hidden;
  transition: all 0.3s ease;
}

.btn-glow {
  position: absolute;
  inset: -2px;
  background: linear-gradient(135deg, #06b6d4 0%, #3b82f6 50%, #06b6d4 100%);
  background-size: 200% auto;
  border-radius: 12px;
  opacity: 0;
  z-index: -1;
  filter: blur(8px);
  transition: opacity 0.3s ease;
  animation: shimmer 3s linear infinite;
}

.primary-btn:hover {
  transform: translateY(-2px);
  border-color: rgba(6, 182, 212, 0.5);
  box-shadow: 0 8px 32px rgba(6, 182, 212, 0.25);
}

.primary-btn:hover .btn-glow {
  opacity: 0.5;
}

/* Status Dashboard */
.status-dashboard {
  padding: 24px;
  border-radius: 16px;
  margin-bottom: 32px;
  animation: fadeIn 0.5s ease-out 0.1s both, slideUp 0.5s ease-out 0.1s both;
}

.status-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 24px;
  padding-bottom: 16px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.06);
}

.status-indicator {
  display: flex;
  align-items: center;
  gap: 10px;
}

.status-indicator.healthy .status-dot {
  background: #10b981;
  box-shadow: 0 0 12px rgba(16, 185, 129, 0.5);
}

.status-indicator.warning .status-dot {
  background: #f59e0b;
  box-shadow: 0 0 12px rgba(245, 158, 11, 0.5);
}

.status-indicator.critical .status-dot {
  background: #ef4444;
  box-shadow: 0 0 12px rgba(239, 68, 68, 0.5);
}

.status-dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
}

.status-indicator.healthy .status-text {
  color: #10b981;
}

.status-indicator.warning .status-text {
  color: #f59e0b;
}

.status-indicator.critical .status-text {
  color: #ef4444;
}

.status-text {
  font-size: 14px;
  font-weight: 600;
}

.last-updated {
  font-size: 12px;
  color: #52525b;
}

.status-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 20px;
}

.status-item {
  display: flex;
  align-items: center;
  gap: 14px;
  animation: fadeIn 0.4s ease-out calc(var(--index) * 0.1s) both;
}

.status-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 48px;
  height: 48px;
  border-radius: 12px;
  color: white;
}

.status-icon.cyan {
  background: linear-gradient(135deg, rgba(6, 182, 212, 0.2) 0%, rgba(6, 182, 212, 0.05) 100%);
  box-shadow: 0 4px 20px rgba(6, 182, 212, 0.2);
}

.status-icon.emerald {
  background: linear-gradient(135deg, rgba(16, 185, 129, 0.2) 0%, rgba(16, 185, 129, 0.05) 100%);
  box-shadow: 0 4px 20px rgba(16, 185, 129, 0.2);
}

.status-icon.amber {
  background: linear-gradient(135deg, rgba(245, 158, 11, 0.2) 0%, rgba(245, 158, 11, 0.05) 100%);
  box-shadow: 0 4px 20px rgba(245, 158, 11, 0.2);
}

.status-icon.red {
  background: linear-gradient(135deg, rgba(239, 68, 68, 0.2) 0%, rgba(239, 68, 68, 0.05) 100%);
  box-shadow: 0 4px 20px rgba(239, 68, 68, 0.2);
}

.status-details {
  display: flex;
  flex-direction: column;
}

.status-value {
  font-size: 28px;
  font-weight: 700;
  color: white;
  letter-spacing: -0.02em;
}

.status-label {
  font-size: 12px;
  color: #71717a;
  text-transform: uppercase;
  letter-spacing: 0.05em;
}

/* Running Section */
.running-section {
  margin-bottom: 32px;
  animation: fadeIn 0.5s ease-out 0.2s both;
}

.section-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 20px;
}

.section-title {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 16px;
  font-weight: 600;
  color: white;
}

.badge {
  display: flex;
  align-items: center;
  justify-content: center;
  min-width: 24px;
  height: 24px;
  padding: 0 8px;
  border-radius: 12px;
  font-size: 12px;
  font-weight: 600;
  color: #0a0a0f;
  background: #f59e0b;
}

.section-filters {
  display: flex;
  gap: 8px;
}

.filter-btn {
  padding: 6px 14px;
  border-radius: 8px;
  font-size: 13px;
  font-weight: 500;
  color: #71717a;
  background: transparent;
  border: 1px solid rgba(255, 255, 255, 0.06);
  cursor: pointer;
  transition: all 0.2s ease;
}

.filter-btn:hover {
  color: #a1a1aa;
  border-color: rgba(255, 255, 255, 0.1);
}

.filter-btn.active {
  color: #06b6d4;
  background: rgba(6, 182, 212, 0.1);
  border-color: rgba(6, 182, 212, 0.3);
}

.section-action {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 14px;
  border-radius: 8px;
  font-size: 13px;
  font-weight: 500;
  color: #a1a1aa;
  background: transparent;
  border: 1px solid rgba(255, 255, 255, 0.08);
  cursor: pointer;
  transition: all 0.2s ease;
}

.section-action:hover {
  color: white;
  border-color: rgba(6, 182, 212, 0.3);
  background: rgba(6, 182, 212, 0.05);
}

.running-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(400px, 1fr));
  gap: 16px;
}

.running-card {
  padding: 20px;
  border-radius: 16px;
  animation: fadeIn 0.4s ease-out calc(var(--index) * 0.1s) both, slideUp 0.4s ease-out calc(var(--index) * 0.1s) both;
}

.running-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 12px;
}

.running-id {
  font-size: 12px;
  color: #71717a;
  font-family: monospace;
}

.running-status {
  padding: 4px 10px;
  border-radius: 12px;
  font-size: 11px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.05em;
}

.running-status.running {
  color: #06b6d4;
  background: rgba(6, 182, 212, 0.1);
  animation: pulse 2s ease-in-out infinite;
}

.running-status.paused {
  color: #f59e0b;
  background: rgba(245, 158, 11, 0.1);
}

.running-name {
  font-size: 15px;
  font-weight: 600;
  color: white;
  margin: 0 0 6px 0;
}

.running-description {
  font-size: 13px;
  color: #71717a;
  margin: 0 0 16px 0;
}

.progress-container {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 12px;
}

.progress-bar {
  flex: 1;
  height: 6px;
  background: rgba(255, 255, 255, 0.06);
  border-radius: 3px;
  overflow: hidden;
}

.progress-fill {
  height: 100%;
  background: linear-gradient(90deg, #06b6d4 0%, #3b82f6 100%);
  border-radius: 3px;
  transition: width 0.3s ease;
  background-size: 40px 40px;
  animation: progress 1s linear infinite;
  background-image: linear-gradient(
    45deg,
    rgba(255, 255, 255, 0.15) 25%,
    transparent 25%,
    transparent 50%,
    rgba(255, 255, 255, 0.15) 50%,
    rgba(255, 255, 255, 0.15) 75%,
    transparent 75%,
    transparent
  );
}

.progress-text {
  font-size: 12px;
  font-weight: 600;
  color: #06b6d4;
  min-width: 40px;
  text-align: right;
}

.running-meta {
  display: flex;
  justify-content: space-between;
  margin-bottom: 16px;
}

.running-time,
.running-eta {
  font-size: 12px;
  color: #52525b;
}

.running-eta {
  color: #06b6d4;
}

.running-actions {
  display: flex;
  gap: 8px;
}

.btn-pause,
.btn-resume,
.btn-cancel {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 14px;
  border-radius: 8px;
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.2s ease;
  border: none;
}

.btn-pause {
  color: #f59e0b;
  background: rgba(245, 158, 11, 0.1);
  border: 1px solid rgba(245, 158, 11, 0.3);
}

.btn-pause:hover {
  background: rgba(245, 158, 11, 0.2);
}

.btn-resume {
  color: #10b981;
  background: rgba(16, 185, 129, 0.1);
  border: 1px solid rgba(16, 185, 129, 0.3);
}

.btn-resume:hover {
  background: rgba(16, 185, 129, 0.2);
}

.btn-cancel {
  color: #ef4444;
  background: rgba(239, 68, 68, 0.1);
  border: 1px solid rgba(239, 68, 68, 0.3);
}

.btn-cancel:hover {
  background: rgba(239, 68, 68, 0.2);
}

/* History Section */
.history-section {
  margin-bottom: 32px;
  animation: fadeIn 0.5s ease-out 0.3s both;
}

.history-table {
  border-radius: 16px;
  overflow: hidden;
}

.table-header {
  display: grid;
  grid-template-columns: 80px 2fr 100px 100px 120px 140px;
  gap: 16px;
  padding: 16px 20px;
  background: rgba(0, 0, 0, 0.3);
  border-bottom: 1px solid rgba(255, 255, 255, 0.06);
  font-size: 12px;
  font-weight: 600;
  color: #71717a;
  text-transform: uppercase;
  letter-spacing: 0.05em;
}

.table-body {
  max-height: 400px;
  overflow-y: auto;
}

.table-row {
  display: grid;
  grid-template-columns: 80px 2fr 100px 100px 120px 140px;
  gap: 16px;
  padding: 16px 20px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.04);
  transition: all 0.2s ease;
  animation: fadeIn 0.4s ease-out calc(var(--index) * 0.05s) both;
}

.table-row:hover {
  background: rgba(255, 255, 255, 0.02);
}

.migration-id {
  font-size: 12px;
  color: #52525b;
  font-family: monospace;
}

.migration-name {
  display: block;
  font-size: 14px;
  font-weight: 500;
  color: white;
}

.migration-batch {
  display: block;
  font-size: 11px;
  color: #52525b;
  margin-top: 2px;
}

.status-badge {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px;
  border-radius: 12px;
  font-size: 11px;
  font-weight: 500;
  text-transform: capitalize;
}

.status-badge.completed {
  color: #10b981;
  background: rgba(16, 185, 129, 0.1);
}

.status-badge.failed {
  color: #ef4444;
  background: rgba(239, 68, 68, 0.1);
}

.status-badge.rolled_back {
  color: #f59e0b;
  background: rgba(245, 158, 11, 0.1);
}

.migration-duration,
.migration-date {
  font-size: 13px;
  color: #a1a1aa;
}

.col-actions {
  display: flex;
  gap: 8px;
}

.action-btn-table {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 12px;
  border-radius: 6px;
  font-size: 12px;
  font-weight: 500;
  color: #a1a1aa;
  background: transparent;
  border: 1px solid rgba(255, 255, 255, 0.08);
  cursor: pointer;
  transition: all 0.2s ease;
}

.action-btn-table:hover {
  color: white;
  border-color: rgba(6, 182, 212, 0.3);
  background: rgba(6, 182, 212, 0.05);
}

.action-btn-table.danger:hover {
  color: #ef4444;
  border-color: rgba(239, 68, 68, 0.3);
  background: rgba(239, 68, 68, 0.05);
}

/* Pending Section */
.pending-section {
  animation: fadeIn 0.5s ease-out 0.4s both;
}

.pending-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.pending-card {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 16px 20px;
  border-radius: 12px;
  animation: fadeIn 0.4s ease-out calc(var(--index) * 0.1s) both;
}

.pending-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  border-radius: 10px;
  color: #f59e0b;
  background: rgba(245, 158, 11, 0.1);
}

.pending-info {
  flex: 1;
  display: flex;
  flex-direction: column;
}

.pending-name {
  font-size: 14px;
  font-weight: 500;
  color: white;
}

.pending-path {
  font-size: 12px;
  color: #52525b;
  font-family: monospace;
}

.btn-run {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 16px;
  border-radius: 8px;
  font-size: 13px;
  font-weight: 500;
  color: white;
  background: linear-gradient(135deg, rgba(6, 182, 212, 0.2) 0%, rgba(59, 130, 246, 0.2) 100%);
  border: 1px solid rgba(6, 182, 212, 0.4);
  cursor: pointer;
  transition: all 0.2s ease;
}

.btn-run:hover {
  background: linear-gradient(135deg, rgba(6, 182, 212, 0.3) 0%, rgba(59, 130, 246, 0.3) 100%);
  box-shadow: 0 4px 20px rgba(6, 182, 212, 0.2);
}

/* Responsive */
@media (max-width: 1024px) {
  .status-grid {
    grid-template-columns: repeat(2, 1fr);
  }

  .running-grid {
    grid-template-columns: 1fr;
  }

  .table-header,
  .table-row {
    grid-template-columns: 60px 1fr 80px 80px;
  }

  .col-duration,
  .col-date {
    display: none;
  }
}

@media (max-width: 768px) {
  .status-grid {
    grid-template-columns: 1fr;
  }

  .section-filters {
    display: none;
  }
}
</style>
