<template>
  <div class="activity-timeline">
    <div
      v-for="activity in activities"
      :key="activity.id"
      class="timeline-item"
      :class="activity.type"
    >
      <!-- Connector line -->
      <div class="timeline-connector">
        <div class="timeline-dot" :class="getDotClass(activity.type)" />
        <div v-if="!isLast(activity)" class="timeline-line" />
      </div>

      <!-- Content -->
      <div class="timeline-content">
        <div class="glass-activity-item">
          <div class="flex items-start justify-between gap-3">
            <div class="flex items-center gap-3">
              <div class="activity-avatar" :class="getAvatarGradient(activity.type)">
                <span class="text-xs font-bold text-white">
                  {{ getInitials(activity.agentName) }}
                </span>
              </div>
              <div>
                <p class="text-sm text-gray-200">
                  <span class="font-semibold text-white">{{ activity.agentName }}</span>
                  {{ getActionText(activity.type) }}
                </p>
                <p class="text-xs text-gray-400 mt-0.5">{{ activity.message }}</p>
              </div>
            </div>
            <span class="text-xs text-gray-500 whitespace-nowrap">
              {{ formatTime(activity.timestamp) }}
            </span>
          </div>

          <!-- Type badge -->
          <div class="mt-3 flex items-center gap-2">
            <span
              class="activity-badge"
              :class="getBadgeClass(activity.type)"
            >
              <UIcon :name="getTypeIcon(activity.type)" class="w-3 h-3" />
              {{ formatType(activity.type) }}
            </span>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
interface Activity {
  id: string
  agentId: string
  agentName: string
  type: 'task_start' | 'task_complete' | 'error' | 'spawn' | 'pause' | 'message'
  message: string
  timestamp: Date
}

const props = defineProps<{
  activities: Activity[]
}>()

function isLast(activity: Activity): boolean {
  const index = props.activities.findIndex(a => a.id === activity.id)
  return index === props.activities.length - 1
}

function getDotClass(type: string): string {
  const classes: Record<string, string> = {
    task_start: 'bg-blue-500 shadow-[0_0_8px_rgba(59,130,246,0.6)]',
    task_complete: 'bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.6)]',
    error: 'bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.6)]',
    spawn: 'bg-violet-500 shadow-[0_0_8px_rgba(139,92,246,0.6)]',
    pause: 'bg-amber-500 shadow-[0_0_8px_rgba(245,158,11,0.6)]',
    message: 'bg-cyan-500 shadow-[0_0_8px_rgba(6,182,212,0.6)]'
  }
  return classes[type] || 'bg-gray-500'
}

function getAvatarGradient(type: string): string {
  const gradients: Record<string, string> = {
    task_start: 'from-blue-500 to-cyan-500',
    task_complete: 'from-emerald-500 to-green-500',
    error: 'from-rose-500 to-red-500',
    spawn: 'from-violet-500 to-purple-500',
    pause: 'from-amber-500 to-orange-500',
    message: 'from-cyan-500 to-blue-500'
  }
  return gradients[type] || 'from-gray-500 to-slate-500'
}

function getBadgeClass(type: string): string {
  const classes: Record<string, string> = {
    task_start: 'bg-blue-500/15 text-blue-400 border-blue-500/30',
    task_complete: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
    error: 'bg-rose-500/15 text-rose-400 border-rose-500/30',
    spawn: 'bg-violet-500/15 text-violet-400 border-violet-500/30',
    pause: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
    message: 'bg-cyan-500/15 text-cyan-400 border-cyan-500/30'
  }
  return classes[type] || 'bg-gray-500/15 text-gray-400 border-gray-500/30'
}

function getTypeIcon(type: string): string {
  const icons: Record<string, string> = {
    task_start: 'i-heroicons-play',
    task_complete: 'i-heroicons-check',
    error: 'i-heroicons-exclamation-triangle',
    spawn: 'i-heroicons-sparkles',
    pause: 'i-heroicons-pause',
    message: 'i-heroicons-chat-bubble-left'
  }
  return icons[type] || 'i-heroicons-information-circle'
}

function getInitials(name: string): string {
  return name
    .split(' ')
    .map(n => n[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()
}

function getActionText(type: string): string {
  const texts: Record<string, string> = {
    task_start: 'started',
    task_complete: 'completed',
    error: 'encountered',
    spawn: 'was spawned',
    pause: 'was paused',
    message: 'sent'
  }
  return texts[type] || 'performed'
}

function formatType(type: string): string {
  return type.replace('_', ' ').replace(/\b\w/g, l => l.toUpperCase())
}

function formatTime(timestamp: Date): string {
  const now = new Date()
  const diff = now.getTime() - timestamp.getTime()
  const seconds = Math.floor(diff / 1000)
  const minutes = Math.floor(seconds / 60)
  const hours = Math.floor(minutes / 60)
  const days = Math.floor(hours / 24)

  if (seconds < 60) return 'Just now'
  if (minutes < 60) return `${minutes}m ago`
  if (hours < 24) return `${hours}h ago`
  if (days === 1) return 'Yesterday'
  return `${days}d ago`
}
</script>

<style scoped>
.activity-timeline {
  display: flex;
  flex-direction: column;
  gap: 0;
}

.timeline-item {
  display: flex;
  gap: 16px;
  position: relative;
}

.timeline-connector {
  display: flex;
  flex-direction: column;
  align-items: center;
  width: 24px;
  flex-shrink: 0;
  padding-top: 20px;
}

.timeline-dot {
  width: 12px;
  height: 12px;
  border-radius: 50%;
  z-index: 2;
}

.timeline-line {
  flex: 1;
  width: 2px;
  background: linear-gradient(180deg, rgba(255,255,255,0.1) 0%, rgba(255,255,255,0.05) 100%);
  margin-top: 4px;
  min-height: 60px;
}

.timeline-content {
  flex: 1;
  padding-bottom: 16px;
}

.glass-activity-item {
  background: rgba(255, 255, 255, 0.03);
  border: 1px solid rgba(255, 255, 255, 0.06);
  border-radius: 16px;
  padding: 16px;
  transition: all 0.3s ease;
}

.glass-activity-item:hover {
  background: rgba(255, 255, 255, 0.05);
  border-color: rgba(255, 255, 255, 0.1);
}

.activity-avatar {
  width: 32px;
  height: 32px;
  border-radius: 10px;
  background: linear-gradient(135deg, var(--tw-gradient-from), var(--tw-gradient-to));
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.activity-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 4px 10px;
  border-radius: 20px;
  font-size: 0.75rem;
  font-weight: 500;
  border: 1px solid;
  text-transform: capitalize;
}
</style>
