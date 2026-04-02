<template>
  <div
    class="agent-card group relative overflow-hidden"
    :class="{ 'selected': isSelected }"
    @click="$emit('select', agent)"
  >
    <!-- Status glow effect -->
    <div
      class="status-glow"
      :class="{
        'online': agent.status === 'online',
        'busy': agent.status === 'busy',
        'offline': agent.status === 'offline'
      }"
    />

    <!-- Card content -->
    <div class="relative z-10 p-5">
      <!-- Header -->
      <div class="flex items-start justify-between mb-4">
        <div class="flex items-center gap-3">
          <!-- Avatar with gradient -->
          <div
            class="w-14 h-14 rounded-2xl bg-gradient-to-br flex items-center justify-center shadow-lg transition-transform duration-300 group-hover:scale-105"
            :class="agent.avatarGradient"
          >
            <UIcon
              :name="getAgentIcon(agent.type)"
              class="w-7 h-7 text-white"
            />
          </div>

          <!-- Name and type -->
          <div>
            <h3 class="font-semibold text-white text-lg leading-tight">{{ agent.name }}</h3>
            <span
              class="inline-flex items-center gap-1.5 mt-1 px-2 py-0.5 rounded-full text-xs font-medium"
              :class="getTypeBadgeClass(agent.type)"
            >
              {{ agent.typeLabel }}
            </span>
          </div>
        </div>

        <!-- Status indicator -->
        <div class="flex flex-col items-end gap-1">
          <div class="flex items-center gap-1.5">
            <span
              class="w-2.5 h-2.5 rounded-full animate-pulse"
              :class="getStatusClass(agent.status)"
            />
            <span class="text-xs font-medium capitalize" :class="getStatusTextClass(agent.status)">
              {{ agent.status }}
            </span>
          </div>
          <span class="text-xs text-gray-500">{{ agent.lastActivity }}</span>
        </div>
      </div>

      <!-- Current task -->
      <div class="mb-4">
        <div class="flex items-center gap-2 text-sm">
          <UIcon name="i-heroicons-bolt" class="w-4 h-4 text-amber-400" />
          <span class="text-gray-400">Current:</span>
          <span class="text-gray-200 truncate">
            {{ agent.currentTask || 'Idle - waiting for tasks' }}
          </span>
        </div>
      </div>

      <!-- Stats row -->
      <div class="grid grid-cols-3 gap-3 mb-4">
        <div class="stat-box">
          <span class="stat-value" :class="getSuccessRateColor(agent.stats.successRate)">
            {{ agent.stats.successRate }}%
          </span>
          <span class="stat-label">Success</span>
        </div>
        <div class="stat-box">
          <span class="stat-value text-white">{{ agent.stats.avgResponseTime }}ms</span>
          <span class="stat-label">Avg Time</span>
        </div>
        <div class="stat-box">
          <span class="stat-value text-white">{{ formatNumber(agent.stats.tasksCompleted) }}</span>
          <span class="stat-label">Tasks</span>
        </div>
      </div>

      <!-- Capabilities -->
      <div class="flex flex-wrap gap-1.5 mb-4">
        <span
          v-for="cap in agent.capabilities.slice(0, 3)"
          :key="cap"
          class="px-2 py-1 rounded-md text-xs bg-white/5 text-gray-400 border border-white/10"
        >
          {{ cap }}
        </span>
        <span
          v-if="agent.capabilities.length > 3"
          class="px-2 py-1 rounded-md text-xs bg-white/5 text-gray-400 border border-white/10"
        >
          +{{ agent.capabilities.length - 3 }}
        </span>
      </div>

      <!-- Action buttons -->
      <div class="flex items-center gap-2 pt-3 border-t border-white/10">
        <button
          class="action-btn flex-1"
          :class="{ 'active': agent.status === 'busy' }"
          @click.stop="$emit('pause', agent.id)"
        >
          <UIcon
            :name="agent.status === 'busy' ? 'i-heroicons-play' : 'i-heroicons-pause'"
            class="w-4 h-4"
          />
          <span>{{ agent.status === 'busy' ? 'Resume' : 'Pause' }}</span>
        </button>
        <button
          class="action-btn danger flex-1"
          @click.stop="$emit('stop', agent.id)"
        >
          <UIcon name="i-heroicons-stop" class="w-4 h-4" />
          <span>Stop</span>
        </button>
        <button
          class="action-btn secondary"
          @click.stop="$emit('logs', agent.id)"
        >
          <UIcon name="i-heroicons-document-text" class="w-4 h-4" />
        </button>
      </div>
    </div>

    <!-- Hover border effect -->
    <div class="hover-border" />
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
  isSelected?: boolean
}>()

defineEmits<{
  select: [agent: Agent]
  pause: [agentId: string]
  stop: [agentId: string]
  logs: [agentId: string]
}>()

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

function formatNumber(num: number): string {
  if (num >= 1000) {
    return (num / 1000).toFixed(1) + 'K'
  }
  return num.toString()
}
</script>

<style scoped>
.agent-card {
  position: relative;
  background: rgba(255, 255, 255, 0.03);
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 20px;
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
  transition: all 0.3s ease;
  cursor: pointer;
}

.agent-card:hover {
  background: rgba(255, 255, 255, 0.05);
  border-color: rgba(255, 255, 255, 0.12);
  transform: translateY(-4px);
  box-shadow: 0 20px 40px -15px rgba(0, 0, 0, 0.5);
}

.agent-card.selected {
  border-color: rgba(139, 92, 246, 0.4);
  box-shadow: 0 0 30px -5px rgba(139, 92, 246, 0.2);
}

/* Status glow effect */
.status-glow {
  position: absolute;
  top: -50%;
  right: -50%;
  width: 200%;
  height: 200%;
  border-radius: 50%;
  opacity: 0;
  transition: opacity 0.3s ease;
  pointer-events: none;
}

.status-glow.online {
  background: radial-gradient(circle at 70% 30%, rgba(16, 185, 129, 0.15) 0%, transparent 50%);
  opacity: 1;
}

.status-glow.busy {
  background: radial-gradient(circle at 70% 30%, rgba(245, 158, 11, 0.15) 0%, transparent 50%);
  opacity: 1;
}

.status-glow.offline {
  background: radial-gradient(circle at 70% 30%, rgba(107, 114, 128, 0.1) 0%, transparent 50%);
  opacity: 1;
}

.agent-card:hover .status-glow.online {
  opacity: 0.3;
}

.agent-card:hover .status-glow.busy {
  opacity: 0.3;
}

/* Hover border animation */
.hover-border {
  position: absolute;
  inset: 0;
  border-radius: 20px;
  padding: 1px;
  background: linear-gradient(135deg, rgba(139, 92, 246, 0.5), rgba(59, 130, 246, 0.5), rgba(16, 185, 129, 0.5));
  -webkit-mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);
  mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);
  -webkit-mask-composite: xor;
  mask-composite: exclude;
  opacity: 0;
  transition: opacity 0.3s ease;
}

.agent-card:hover .hover-border {
  opacity: 0.5;
}

.agent-card.selected .hover-border {
  opacity: 1;
}

/* Stat box */
.stat-box {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 8px 4px;
  background: rgba(255, 255, 255, 0.03);
  border-radius: 10px;
  border: 1px solid rgba(255, 255, 255, 0.05);
}

.stat-value {
  font-size: 1rem;
  font-weight: 700;
}

.stat-label {
  font-size: 0.7rem;
  color: #9ca3af;
  margin-top: 2px;
}

/* Action buttons */
.action-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 8px 12px;
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.05);
  border: 1px solid rgba(255, 255, 255, 0.1);
  color: #d1d5db;
  font-size: 0.8rem;
  font-weight: 500;
  transition: all 0.2s ease;
}

.action-btn:hover {
  background: rgba(255, 255, 255, 0.1);
  border-color: rgba(255, 255, 255, 0.2);
  color: white;
}

.action-btn.active {
  background: rgba(16, 185, 129, 0.15);
  border-color: rgba(16, 185, 129, 0.3);
  color: #34d399;
}

.action-btn.danger:hover {
  background: rgba(244, 63, 94, 0.15);
  border-color: rgba(244, 63, 94, 0.3);
  color: #fb7185;
}

.action-btn.secondary {
  padding: 8px;
}
</style>
