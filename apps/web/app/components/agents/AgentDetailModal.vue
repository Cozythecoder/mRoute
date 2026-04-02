<template>
  <div class="detail-modal">
    <!-- Header -->
    <div class="modal-header">
      <div class="flex items-center gap-4">
        <div
          class="w-16 h-16 rounded-2xl bg-gradient-to-br flex items-center justify-center shadow-lg"
          :class="agent.avatarGradient"
        >
          <UIcon
            :name="getAgentIcon(agent.type)"
            class="w-8 h-8 text-white"
          />
        </div>
        <div>
          <h2 class="text-2xl font-bold text-white">{{ agent.name }}</h2>
          <div class="flex items-center gap-3 mt-1">
            <span
              class="px-2.5 py-0.5 rounded-full text-xs font-medium"
              :class="getTypeBadgeClass(agent.type)"
            >
              {{ agent.typeLabel }}
            </span>
            <div class="flex items-center gap-1.5">
              <span
                class="w-2 h-2 rounded-full"
                :class="getStatusClass(agent.status)"
              />
              <span class="text-sm capitalize" :class="getStatusTextClass(agent.status)">
                {{ agent.status }}
              </span>
            </div>
          </div>
        </div>
      </div>
      <button
        class="p-2 rounded-xl hover:bg-white/10 transition-colors"
        @click="$emit('close')"
      >
        <UIcon name="i-heroicons-x-mark" class="w-6 h-6 text-gray-400" />
      </button>
    </div>

    <!-- Content -->
    <div class="modal-content">
      <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <!-- Left column - Info -->
        <div class="lg:col-span-2 space-y-6">
          <!-- Current Task -->
          <div class="glass-section">
            <h3 class="section-title">
              <UIcon name="i-heroicons-bolt" class="w-5 h-5 text-amber-400" />
              Current Task
            </h3>
            <div class="p-4 bg-white/5 rounded-xl border border-white/10">
              <p class="text-white font-medium">
                {{ agent.currentTask || 'No active task - waiting for assignment' }}
              </p>
              <div v-if="agent.currentTask" class="flex items-center gap-4 mt-3 text-sm text-gray-400">
                <span class="flex items-center gap-1.5">
                  <UIcon name="i-heroicons-clock" class="w-4 h-4" />
                  Started 5 min ago
                </span>
                <span class="flex items-center gap-1.5">
                  <UIcon name="i-heroicons-chart-bar" class="w-4 h-4" />
                  67% complete
                </span>
              </div>
              <!-- Progress bar -->
              <div v-if="agent.currentTask" class="mt-3 h-2 bg-white/10 rounded-full overflow-hidden">
                <div class="h-full w-2/3 bg-gradient-to-r from-amber-500 to-orange-500 rounded-full relative">
                  <div class="absolute inset-0 bg-white/30 animate-pulse" />
                </div>
              </div>
            </div>
          </div>

          <!-- Performance Charts -->
          <div class="glass-section">
            <h3 class="section-title">
              <UIcon name="i-heroicons-chart-line" class="w-5 h-5 text-blue-400" />
              Performance (24h)
            </h3>
            <div class="grid grid-cols-2 gap-4">
              <div class="chart-box">
                <span class="text-sm text-gray-400">Response Time</span>
                <div class="mt-2 h-24 flex items-end gap-1">
                  <div
                    v-for="(height, i) in responseTimeData"
                    :key="i"
                    class="flex-1 bg-gradient-to-t from-blue-500 to-cyan-400 rounded-t-sm opacity-80"
                    :style="{ height: `${height}%` }"
                  />
                </div>
                <div class="flex justify-between mt-2 text-xs text-gray-500">
                  <span>00:00</span>
                  <span>12:00</span>
                  <span>Now</span>
                </div>
              </div>
              <div class="chart-box">
                <span class="text-sm text-gray-400">Task Completion</span>
                <div class="mt-2 h-24 flex items-end gap-1">
                  <div
                    v-for="(height, i) in taskCompletionData"
                    :key="i"
                    class="flex-1 bg-gradient-to-t from-emerald-500 to-green-400 rounded-t-sm opacity-80"
                    :style="{ height: `${height}%` }"
                  />
                </div>
                <div class="flex justify-between mt-2 text-xs text-gray-500">
                  <span>00:00</span>
                  <span>12:00</span>
                  <span>Now</span>
                </div>
              </div>
            </div>
          </div>

          <!-- Activity Log -->
          <div class="glass-section">
            <h3 class="section-title">
              <UIcon name="i-heroicons-list-bullet" class="w-5 h-5 text-purple-400" />
              Recent Activity
            </h3>
            <div class="space-y-2 max-h-48 overflow-y-auto pr-2">
              <div
                v-for="(activity, i) in recentActivities"
                :key="i"
                class="activity-item"
                :class="activity.type"
              >
                <div class="activity-icon">
                  <UIcon :name="activity.icon" class="w-4 h-4" />
                </div>
                <div class="flex-1 min-w-0">
                  <p class="text-sm text-gray-200">{{ activity.message }}</p>
                  <span class="text-xs text-gray-500">{{ activity.time }}</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- Right column - Stats & Config -->
        <div class="space-y-6">
          <!-- Quick Stats -->
          <div class="glass-section">
            <h3 class="section-title">
              <UIcon name="i-heroicons-information-circle" class="w-5 h-5 text-emerald-400" />
              Statistics
            </h3>
            <div class="space-y-4">
              <div class="stat-row">
                <span class="text-sm text-gray-400">Success Rate</span>
                <div class="flex items-center gap-2">
                  <div class="h-2 w-20 bg-white/10 rounded-full overflow-hidden">
                    <div
                      class="h-full rounded-full"
                      :class="getSuccessRateBarClass(agent.stats.successRate)"
                      :style="{ width: `${agent.stats.successRate}%` }"
                    />
                  </div>
                  <span class="text-sm font-semibold" :class="getSuccessRateColor(agent.stats.successRate)">
                    {{ agent.stats.successRate }}%
                  </span>
                </div>
              </div>
              <div class="stat-row">
                <span class="text-sm text-gray-400">Avg Response</span>
                <span class="text-sm font-semibold text-white">{{ agent.stats.avgResponseTime }}ms</span>
              </div>
              <div class="stat-row">
                <span class="text-sm text-gray-400">Tasks Completed</span>
                <span class="text-sm font-semibold text-white">{{ formatNumber(agent.stats.tasksCompleted) }}</span>
              </div>
              <div class="stat-row">
                <span class="text-sm text-gray-400">Uptime</span>
                <span class="text-sm font-semibold text-white">99.7%</span>
              </div>
            </div>
          </div>

          <!-- Capabilities -->
          <div class="glass-section">
            <h3 class="section-title">
              <UIcon name="i-heroicons-cog" class="w-5 h-5 text-amber-400" />
              Capabilities
            </h3>
            <div class="flex flex-wrap gap-2">
              <span
                v-for="cap in agent.capabilities"
                :key="cap"
                class="px-3 py-1.5 rounded-lg text-xs bg-white/5 text-gray-300 border border-white/10"
              >
                {{ cap }}
              </span>
            </div>
          </div>

          <!-- Configuration -->
          <div class="glass-section">
            <h3 class="section-title">
              <UIcon name="i-heroicons-wrench" class="w-5 h-5 text-rose-400" />
              Configuration
            </h3>
            <div class="space-y-3 text-sm">
              <div class="flex justify-between">
                <span class="text-gray-400">Model</span>
                <span class="text-white">Claude 3.5 Sonnet</span>
              </div>
              <div class="flex justify-between">
                <span class="text-gray-400">Temperature</span>
                <span class="text-white">0.7</span>
              </div>
              <div class="flex justify-between">
                <span class="text-gray-400">Max Tokens</span>
                <span class="text-white">4096</span>
              </div>
              <div class="flex justify-between">
                <span class="text-gray-400">Created</span>
                <span class="text-white">{{ formatDate(agent.createdAt) }}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Footer Actions -->
    <div class="modal-footer">
      <button
        class="action-btn secondary"
        @click="$emit('close')"
      >
        Close
      </button>
      <div class="flex items-center gap-2">
        <button
          class="action-btn"
          :class="{ 'warning': agent.status === 'busy' }"
          @click="$emit('pause', agent.id)"
        >
          <UIcon
            :name="agent.status === 'busy' ? 'i-heroicons-play' : 'i-heroicons-pause'"
            class="w-4 h-4"
          />
          {{ agent.status === 'busy' ? 'Resume' : 'Pause' }}
        </button>
        <button
          class="action-btn danger"
          @click="$emit('stop', agent.id)"
        >
          <UIcon name="i-heroicons-stop" class="w-4 h-4" />
          Stop Agent
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
interface Agent {
  id: string
  name: string
  type: string
  typeLabel: string
  status: 'online' | 'busy' | 'offline'
  avatarGradient?: string
  currentTask?: string
  lastActivity: string
  stats: {
    successRate: number
    avgResponseTime: number
    tasksCompleted: number
  }
  capabilities?: string[]
  createdAt?: string
}

const props = defineProps<{
  agent: Agent
}>()

defineEmits<{
  close: []
  pause: [agentId: string]
  stop: [agentId: string]
}>()

// Mock chart data
const responseTimeData = [40, 55, 45, 70, 60, 80, 65, 75, 90, 70, 85, 60]
const taskCompletionData = [30, 45, 60, 50, 70, 85, 75, 90, 80, 95, 85, 100]

const recentActivities = [
  { type: 'task', icon: 'i-heroicons-check-circle', message: 'Completed code review task', time: '2 min ago' },
  { type: 'message', icon: 'i-heroicons-chat-bubble-left', message: 'Received new assignment', time: '5 min ago' },
  { type: 'success', icon: 'i-heroicons-bolt', message: 'Successfully deployed changes', time: '12 min ago' },
  { type: 'task', icon: 'i-heroicons-code-bracket', message: 'Started implementation task', time: '18 min ago' },
  { type: 'info', icon: 'i-heroicons-information-circle', message: 'Agent initialized', time: '1 hour ago' }
]

function getAgentIcon(type: string): string {
  const icons: Record<string, string> = {
    coder: 'i-heroicons-code-bracket',
    reviewer: 'i-heroicons-shield-check',
    researcher: 'i-heroicons-magnifying-glass',
    analyst: 'i-heroicons-chart-bar',
    coordinator: 'i-heroicons-user-group'
  }
  return icons[type] || 'i-heroicons-sparkles'
}

function getTypeBadgeClass(type: string): string {
  const classes: Record<string, string> = {
    coder: 'bg-violet-500/20 text-violet-300 border border-violet-500/30',
    reviewer: 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30',
    researcher: 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30',
    analyst: 'bg-amber-500/20 text-amber-300 border border-amber-500/30',
    coordinator: 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
  }
  return classes[type] || 'bg-gray-500/20 text-gray-300 border border-gray-500/30'
}

function getStatusClass(status: string): string {
  const classes: Record<string, string> = {
    online: 'bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.6)]',
    busy: 'bg-amber-500 shadow-[0_0_8px_rgba(245,158,11,0.6)]',
    offline: 'bg-gray-500'
  }
  return classes[status] || 'bg-gray-500'
}

function getStatusTextClass(status: string): string {
  const classes: Record<string, string> = {
    online: 'text-emerald-400',
    busy: 'text-amber-400',
    offline: 'text-gray-400'
  }
  return classes[status] || 'text-gray-400'
}

function getSuccessRateColor(rate: number): string {
  if (rate >= 98) return 'text-emerald-400'
  if (rate >= 95) return 'text-blue-400'
  if (rate >= 90) return 'text-amber-400'
  return 'text-rose-400'
}

function getSuccessRateBarClass(rate: number): string {
  if (rate >= 98) return 'bg-gradient-to-r from-emerald-500 to-green-400'
  if (rate >= 95) return 'bg-gradient-to-r from-blue-500 to-cyan-400'
  if (rate >= 90) return 'bg-gradient-to-r from-amber-500 to-yellow-400'
  return 'bg-gradient-to-r from-rose-500 to-red-400'
}

function formatNumber(num: number): string {
  if (num >= 1000) {
    return (num / 1000).toFixed(1) + 'K'
  }
  return num.toString()
}

function formatDate(dateString: string): string {
  const date = new Date(dateString)
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}
</script>

<style scoped>
.detail-modal {
  position: relative;
  width: 100%;
  max-width: 900px;
  max-height: 90vh;
  overflow-y: auto;
  background: linear-gradient(135deg, rgba(26, 26, 46, 0.95) 0%, rgba(15, 15, 26, 0.98) 100%);
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 24px;
  backdrop-filter: blur(40px);
  -webkit-backdrop-filter: blur(40px);
  box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.5);
}

.modal-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 24px 28px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
}

.modal-content {
  padding: 24px 28px;
}

.modal-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 20px 28px;
  border-top: 1px solid rgba(255, 255, 255, 0.08);
  background: rgba(255, 255, 255, 0.02);
  border-radius: 0 0 24px 24px;
}

.glass-section {
  background: rgba(255, 255, 255, 0.03);
  border: 1px solid rgba(255, 255, 255, 0.06);
  border-radius: 16px;
  padding: 20px;
}

.section-title {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 0.95rem;
  font-weight: 600;
  color: white;
  margin-bottom: 16px;
}

.chart-box {
  background: rgba(255, 255, 255, 0.03);
  border: 1px solid rgba(255, 255, 255, 0.05);
  border-radius: 12px;
  padding: 16px;
}

.activity-item {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 12px;
  background: rgba(255, 255, 255, 0.03);
  border: 1px solid rgba(255, 255, 255, 0.05);
  border-radius: 10px;
}

.activity-item.task {
  border-left: 2px solid #3b82f6;
}

.activity-item.success {
  border-left: 2px solid #10b981;
}

.activity-item.message {
  border-left: 2px solid #8b5cf6;
}

.activity-item.info {
  border-left: 2px solid #6b7280;
}

.activity-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border-radius: 8px;
  background: rgba(255, 255, 255, 0.05);
  color: #9ca3af;
}

.stat-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 0;
  border-bottom: 1px solid rgba(255, 255, 255, 0.05);
}

.stat-row:last-child {
  border-bottom: none;
}

.action-btn {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 20px;
  border-radius: 12px;
  background: rgba(255, 255, 255, 0.08);
  border: 1px solid rgba(255, 255, 255, 0.15);
  color: white;
  font-size: 0.9rem;
  font-weight: 500;
  transition: all 0.2s ease;
}

.action-btn:hover {
  background: rgba(255, 255, 255, 0.12);
  transform: translateY(-1px);
}

.action-btn.secondary {
  background: transparent;
  border-color: rgba(255, 255, 255, 0.1);
  color: #9ca3af;
}

.action-btn.secondary:hover {
  background: rgba(255, 255, 255, 0.05);
  color: white;
}

.action-btn.danger {
  background: rgba(244, 63, 94, 0.15);
  border-color: rgba(244, 63, 94, 0.3);
  color: #fb7185;
}

.action-btn.danger:hover {
  background: rgba(244, 63, 94, 0.25);
}

.action-btn.warning {
  background: rgba(245, 158, 11, 0.15);
  border-color: rgba(245, 158, 11, 0.3);
  color: #fbbf24;
}

.action-btn.warning:hover {
  background: rgba(245, 158, 11, 0.25);
}

/* Custom scrollbar */
::-webkit-scrollbar {
  width: 4px;
}

::-webkit-scrollbar-track {
  background: transparent;
}

::-webkit-scrollbar-thumb {
  background: rgba(255, 255, 255, 0.1);
  border-radius: 2px;
}

::-webkit-scrollbar-thumb:hover {
  background: rgba(255, 255, 255, 0.15);
}
</style>
