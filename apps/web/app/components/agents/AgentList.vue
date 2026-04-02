<script setup lang="ts">
import { computed } from 'vue'
import RekaCard from '../reka/layout/RekaCard.vue'
import RekaButton from '../reka/RekaButton.vue'
import Icon from '../ui/Icon.vue'
import AgentCard, { type Agent } from './AgentCard.vue'

interface Props {
  agents: Agent[]
  selectedAgentId?: string
  viewMode?: 'grid' | 'list'
  loading?: boolean
  emptyTitle?: string
  emptyDescription?: string
}

const props = withDefaults(defineProps<Props>(), {
  viewMode: 'grid',
  loading: false,
  emptyTitle: 'No agents found',
  emptyDescription: 'Get started by spawning a new agent'
})

const emit = defineEmits<{
  select: [agent: Agent]
  spawn: []
  kill: [agentId: string]
  'update:viewMode': [mode: 'grid' | 'list']
}>()

const runningCount = computed(() =>
  props.agents.filter(a => a.status === 'running').length
)

const sortedAgents = computed(() => {
  const statusOrder = { running: 0, pending: 1, paused: 2, completed: 3, failed: 4, killed: 5 }
  return [...props.agents].sort((a, b) => {
    const statusDiff = statusOrder[a.status] - statusOrder[b.status]
    if (statusDiff !== 0) return statusDiff
    return new Date(b.lastActive || 0).getTime() - new Date(a.lastActive || 0).getTime()
  })
})

const gridClasses = computed(() => {
  if (props.viewMode === 'list') return 'grid-cols-1'
  return 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4'
})
</script>

<template>
  <Card class="bg-surface-primary border-border h-full flex flex-col">
    <CardHeader class="p-4 border-b border-border flex-shrink-0">
      <div class="flex items-center justify-between">
        <div class="flex items-center gap-3">
          <div class="w-10 h-10 rounded-lg bg-accent-primary/10 flex items-center justify-center">
            <svg class="w-5 h-5 text-accent-primary" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
            </svg>
          </div>
          <div>
            <CardTitle class="text-lg font-semibold text-text-primary">Active Agents</CardTitle>
            <p class="text-xs text-text-tertiary">
              {{ agents.length }} total • {{ runningCount }} running
            </p>
          </div>
        </div>

        <div class="flex items-center gap-2">
          <!-- View Mode Toggle -->
          <div class="flex items-center bg-surface-secondary rounded-lg p-1">
            <button
              :class="[
                'p-1.5 rounded-md transition-colors',
                viewMode === 'grid' ? 'bg-surface-tertiary text-text-primary' : 'text-text-tertiary hover:text-text-secondary'
              ]"
              @click="emit('update:viewMode', 'grid')"
            >
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z" />
              </svg>
            </button>
            <button
              :class="[
                'p-1.5 rounded-md transition-colors',
                viewMode === 'list' ? 'bg-surface-tertiary text-text-primary' : 'text-text-tertiary hover:text-text-secondary'
              ]"
              @click="emit('update:viewMode', 'list')"
            >
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            </button>
          </div>

          <!-- Spawn Button -->
          <button
            class="btn-primary"
            @click="emit('spawn')"
          >
            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4" />
            </svg>
            Spawn
          </button>
        </div>
      </div>
    </CardHeader>

    <CardContent class="p-4 flex-1 overflow-y-auto">
      <!-- Loading State -->
      <div v-if="loading" class="flex items-center justify-center py-12">
        <div class="flex items-center gap-3 text-text-tertiary">
          <svg class="w-6 h-6 animate-spin" fill="none" viewBox="0 0 24 24">
            <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
            <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
          </svg>
          <span>Loading agents...</span>
        </div>
      </div>

      <!-- Empty State -->
      <div v-else-if="agents.length === 0" class="flex flex-col items-center justify-center py-12 text-center">
        <div class="w-16 h-16 rounded-2xl bg-surface-secondary flex items-center justify-center mb-4">
          <svg class="w-8 h-8 text-text-tertiary" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
          </svg>
        </div>
        <h3 class="text-lg font-semibold text-text-primary mb-1">{{ emptyTitle }}</h3>
        <p class="text-sm text-text-secondary mb-4 max-w-xs">{{ emptyDescription }}</p>
        <button class="btn-primary" @click="emit('spawn')">
          <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4" />
          </svg>
          Spawn Your First Agent
        </button>
      </div>

      <!-- Agent Grid/List -->
      <div v-else :class="['grid gap-4', gridClasses]">
        <AgentCard
          v-for="agent in sortedAgents"
          :key="agent.id"
          :agent="agent"
          :selected="selectedAgentId === agent.id"
          @click="emit('select', agent)"
        />
      </div>
    </CardContent>
  </Card>
</template>
