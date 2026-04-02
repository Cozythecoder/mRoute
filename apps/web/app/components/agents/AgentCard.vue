<script setup lang="ts">
import RekaCard from '../reka/layout/RekaCard.vue'
import RekaButton from '../reka/RekaButton.vue'
import Icon from '../ui/Icon.vue'

export interface AgentCapabilities {
  coding?: boolean
  reviewing?: boolean
  testing?: boolean
  debugging?: boolean
  architecting?: boolean
}

export interface Agent {
  id: string
  name: string
  avatar?: string
  status: 'pending' | 'running' | 'paused' | 'completed' | 'failed' | 'killed'
  type: 'coder' | 'reviewer' | 'architect' | 'tester' | 'debugger' | 'custom'
  mode: 'sync' | 'async' | 'background'
  capabilities?: AgentCapabilities
  messageCount?: number
  lastActive?: Date
  description?: string
}

interface Props {
  agent: Agent
  selected?: boolean
}

withDefaults(defineProps<Props>(), {
  selected: false
})

const emit = defineEmits<{
  click: [agent: Agent]
  kill: [agentId: string]
}>()

const statusConfig = {
  pending: { color: 'bg-status-warning', label: 'Pending', animate: false },
  running: { color: 'bg-status-success', label: 'Running', animate: true },
  paused: { color: 'bg-status-warning', label: 'Paused', animate: false },
  completed: { color: 'bg-accent-primary', label: 'Completed', animate: false },
  failed: { color: 'bg-status-error', label: 'Failed', animate: false },
  killed: { color: 'bg-text-tertiary', label: 'Killed', animate: false }
}

const typeIcons = {
  coder: 'M10 20l4-16m4 4l4 4-4 4M6 16l-4-4 4-4',
  reviewer: 'M15 12a3 3 0 11-6 0 3 3 0 016 0z M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z',
  architect: 'M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4',
  tester: 'M19.428 15.428a2 2 0 00-1.022-.547l-2.387-.477a6 6 0 00-3.86.517l-.318.158a6 6 0 01-3.86.517L6.05 15.21a2 2 0 00-1.806.547M8 4h8l-1 1v5.172a2 2 0 00.586 1.414l5 5c1.26 1.26.367 3.414-1.415 3.414H4.828c-1.782 0-2.674-2.154-1.414-3.414l5-5A2 2 0 009 10.172V5L8 4z',
  debugger: 'M10 20l4-16m4 4l4 4-4 4M6 16l-4-4 4-4M12 6l-4 4 4 4',
  custom: 'M5 3v4M3 5h4M6 17v4m-2-2h4m5-16l2.286 6.857L21 12l-5.714 2.143L13 21l-2.286-6.857L5 12l5.714-2.143L13 3z'
}

const typeColors = {
  coder: 'text-accent-primary bg-accent-primary/10',
  reviewer: 'text-accent-secondary bg-accent-secondary/10',
  architect: 'text-status-success bg-status-success/10',
  tester: 'text-status-warning bg-status-warning/10',
  debugger: 'text-status-error bg-status-error/10',
  custom: 'text-text-secondary bg-surface-tertiary'
}

function getInitials(name: string): string {
  return name
    .split(' ')
    .map(n => n[0])
    .join('')
    .toUpperCase()
    .slice(0, 2)
}

function formatLastActive(date?: Date): string {
  if (!date) return 'Never'
  const now = new Date()
  const diff = now.getTime() - new Date(date).getTime()
  const minutes = Math.floor(diff / 60000)
  if (minutes < 1) return 'Just now'
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.floor(hours / 24)
  return `${days}d ago`
}
</script>

<template>
  <Card
    :class="[
      'cursor-pointer transition-all duration-200',
      'bg-surface-primary border-border',
      'hover:border-accent-primary/50',
      selected && 'border-accent-primary bg-accent-primary/5'
    ]"
    @click="emit('click', agent)"
  >
    <CardHeader class="p-4 pb-2">
      <div class="flex items-start justify-between">
        <div class="flex items-center gap-3">
          <!-- Avatar -->
          <div
            class="w-10 h-10 rounded-lg flex items-center justify-center text-sm font-semibold"
            :class="typeColors[agent.type]"
          >
            <svg
              v-if="!agent.avatar"
              class="w-5 h-5"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" :d="typeIcons[agent.type]" />
            </svg>
            <img
              v-else
              :src="agent.avatar"
              :alt="agent.name"
              class="w-full h-full rounded-lg object-cover"
            />
          </div>

          <div class="min-w-0">
            <CardTitle class="text-base font-semibold text-text-primary truncate">
              {{ agent.name }}
            </CardTitle>
            <CardDescription class="text-xs text-text-tertiary flex items-center gap-1 mt-0.5">
              <span class="capitalize">{{ agent.type }}</span>
              <span>•</span>
              <span class="uppercase">{{ agent.mode }}</span>
            </CardDescription>
          </div>
        </div>

        <!-- Status Indicator -->
        <div class="flex items-center gap-1.5">
          <div
            class="w-2 h-2 rounded-full"
            :class="[
              statusConfig[agent.status].color,
              statusConfig[agent.status].animate && 'animate-pulse'
            ]"
          />
        </div>
      </div>
    </CardHeader>

    <CardContent class="p-4 pt-2">
      <!-- Description -->
      <p v-if="agent.description" class="text-sm text-text-secondary line-clamp-2 mb-3">
        {{ agent.description }}
      </p>

      <!-- Capabilities -->
      <div v-if="agent.capabilities" class="flex flex-wrap gap-1.5 mb-3">
        <span
          v-if="agent.capabilities.coding"
          class="px-2 py-0.5 rounded text-xs font-medium bg-accent-primary/10 text-accent-primary"
        >
          Code
        </span>
        <span
          v-if="agent.capabilities.reviewing"
          class="px-2 py-0.5 rounded text-xs font-medium bg-accent-secondary/10 text-accent-secondary"
        >
          Review
        </span>
        <span
          v-if="agent.capabilities.testing"
          class="px-2 py-0.5 rounded text-xs font-medium bg-status-warning/10 text-status-warning"
        >
          Test
        </span>
        <span
          v-if="agent.capabilities.debugging"
          class="px-2 py-0.5 rounded text-xs font-medium bg-status-error/10 text-status-error"
        >
          Debug
        </span>
        <span
          v-if="agent.capabilities.architecting"
          class="px-2 py-0.5 rounded text-xs font-medium bg-status-success/10 text-status-success"
        >
          Architect
        </span>
      </div>

      <!-- Footer Stats -->
      <div class="flex items-center justify-between text-xs text-text-tertiary pt-2 border-t border-border">
        <div class="flex items-center gap-3">
          <span v-if="agent.messageCount !== undefined" class="flex items-center gap-1">
            <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z" />
            </svg>
            {{ agent.messageCount }}
          </span>
        </div>
        <span>{{ formatLastActive(agent.lastActive) }}</span>
      </div>
    </CardContent>
  </Card>
</template>
