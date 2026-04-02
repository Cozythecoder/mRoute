<template>
  <div
    class="group cursor-pointer rounded-lg border p-4 transition-all hover:shadow-md"
    :class="selected ? 'border-purple-500 bg-purple-500/5' : 'border-gray-800 bg-gray-900 hover:border-purple-500/50'"
  >
    <!-- Header -->
    <div class="flex items-start justify-between mb-3">
      <div class="flex items-center gap-3">
        <!-- Status Indicator -->
        <div
          class="h-3 w-3 rounded-full"
          :class="getStatusColor(agent.status)"
        />

        <!-- Agent Type Icon -->
        <div
          class="rounded-lg p-2"
          :class="getRoleBackground(agent.topologyRole)"
        >
          <UIcon :name="getAgentIcon(agent.type)" class="h-4 w-4" />
        </div>

        <!-- Name & Type -->
        <div>
          <p class="font-medium text-sm">{{ agent.name || truncateId(agent.id.id) }}</p>
          <div class="flex items-center gap-1 text-xs text-gray-400">
            <span class="capitalize">{{ agent.type }}</span>
            <span v-if="agent.topologyRole">•</span>
            <span v-if="agent.topologyRole" class="uppercase text-xs">{{ agent.topologyRole }}</span>
          </div>
        </div>
      </div>

      <!-- Health Indicator -->
      <div class="flex items-center gap-1">
        <div
          class="h-1.5 w-8 rounded-full overflow-hidden bg-gray-700"
          :title="`Health: ${Math.round(agent.health * 100)}%`"
        >
          <div
            class="h-full rounded-full transition-all"
            :class="getHealthColor(agent.health)"
            :style="{ width: `${agent.health * 100}%` }"
          />
        </div>
      </div>
    </div>

    <!-- Metrics Grid -->
    <div class="grid grid-cols-3 gap-2 mb-3">
      <div class="bg-gray-800/50 rounded p-2 text-center">
        <p class="text-xs text-gray-500">Tasks</p>
        <p class="text-sm font-medium">{{ agent.metrics?.tasksCompleted ?? 0 }}</p>
      </div>
      <div class="bg-gray-800/50 rounded p-2 text-center">
        <p class="text-xs text-gray-500">Success</p>
        <p class="text-sm font-medium">{{ Math.round((agent.metrics?.successRate ?? 0) * 100) }}%</p>
      </div>
      <div class="bg-gray-800/50 rounded p-2 text-center">
        <p class="text-xs text-gray-500">Load</p>
        <p class="text-sm font-medium">{{ Math.round((agent.workload ?? 0) * 100) }}%</p>
      </div>
    </div>

    <!-- Current Task -->
    <div v-if="agent.currentTask" class="mb-3">
      <div class="flex items-center gap-2 text-xs text-gray-400 mb-1">
        <UIcon name="i-heroicons-play" class="w-3 h-3" />
        <span>Current Task</span>
      </div>
      <p class="text-sm text-gray-300 truncate">{{ agent.currentTask.id }}</p>
    </div>

    <!-- Footer -->
    <div class="flex items-center justify-between pt-2 border-t border-gray-800">
      <div class="flex items-center gap-2 text-xs text-gray-500">
        <UIcon name="i-heroicons-clock" class="w-3 h-3" />
        <span>{{ formatLastActivity(agent.metrics?.lastActivity) }}</span>
      </div>

      <!-- Capabilities -->
      <div class="flex gap-1">
        <UTooltip
          v-for="cap in visibleCapabilities"
          :key="cap.key"
          :text="cap.label"
        >
          <UIcon :name="cap.icon" class="w-3 h-3 text-gray-500" />
        </UTooltip>
        <span v-if="additionalCapabilities > 0" class="text-xs text-gray-500">
          +{{ additionalCapabilities }}
        </span>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import type { AgentState, AgentStatus, AgentType } from '@mroute/core';

const props = defineProps<{
  agent: AgentState;
  selected?: boolean;
}>();

function getStatusColor(status: AgentStatus): string {
  const colors: Record<string, string> = {
    initializing: 'bg-yellow-500',
    idle: 'bg-gray-400',
    busy: 'bg-green-500 animate-pulse',
    paused: 'bg-amber-500',
    error: 'bg-red-500',
    offline: 'bg-gray-600',
    terminating: 'bg-orange-500',
    terminated: 'bg-gray-700',
  };
  return colors[status] ?? 'bg-gray-500';
}

function getRoleBackground(role?: string): string {
  const backgrounds: Record<string, string> = {
    queen: 'bg-purple-500/20 text-purple-400',
    worker: 'bg-blue-500/20 text-blue-400',
    coordinator: 'bg-green-500/20 text-green-400',
    peer: 'bg-gray-700/50 text-gray-400',
  };
  return backgrounds[role ?? ''] ?? 'bg-gray-700/50 text-gray-400';
}

function getAgentIcon(type: AgentType): string {
  const icons: Record<string, string> = {
    coordinator: 'i-heroicons-users',
    researcher: 'i-heroicons-magnifying-glass',
    coder: 'i-heroicons-code-bracket',
    analyst: 'i-heroicons-chart-bar',
    architect: 'i-heroicons-building-library',
    tester: 'i-heroicons-beaker',
    reviewer: 'i-heroicons-eye',
    optimizer: 'i-heroicons-bolt',
    documenter: 'i-heroicons-document-text',
    monitor: 'i-heroicons-signal',
    specialist: 'i-heroicons-sparkles',
    queen: 'i-heroicons-crown',
    worker: 'i-heroicons-briefcase',
  };
  return icons[type] ?? 'i-heroicons-user';
}

function getHealthColor(health: number): string {
  if (health >= 0.8) return 'bg-green-500';
  if (health >= 0.5) return 'bg-yellow-500';
  return 'bg-red-500';
}

function truncateId(id: string): string {
  if (id.length <= 12) return id;
  return id.slice(0, 6) + '...' + id.slice(-4);
}

function formatLastActivity(date?: Date): string {
  if (!date) return 'Never';
  const now = new Date();
  const activity = new Date(date);
  const diff = now.getTime() - activity.getTime();
  const minutes = Math.floor(diff / 60000);
  const hours = Math.floor(diff / 3600000);
  const days = Math.floor(diff / 86400000);

  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes}m ago`;
  if (hours < 24) return `${hours}h ago`;
  return `${days}d ago`;
}

const allCapabilities = computed(() => {
  const caps = props.agent.capabilities;
  return [
    { key: 'codeGeneration', label: 'Code Generation', icon: 'i-heroicons-code-bracket', enabled: caps.codeGeneration },
    { key: 'codeReview', label: 'Code Review', icon: 'i-heroicons-eye', enabled: caps.codeReview },
    { key: 'testing', label: 'Testing', icon: 'i-heroicons-beaker', enabled: caps.testing },
    { key: 'documentation', label: 'Documentation', icon: 'i-heroicons-document-text', enabled: caps.documentation },
    { key: 'research', label: 'Research', icon: 'i-heroicons-magnifying-glass', enabled: caps.research },
    { key: 'analysis', label: 'Analysis', icon: 'i-heroicons-chart-bar', enabled: caps.analysis },
    { key: 'coordination', label: 'Coordination', icon: 'i-heroicons-users', enabled: caps.coordination },
  ].filter(c => c.enabled);
});

const visibleCapabilities = computed(() => allCapabilities.value.slice(0, 4));
const additionalCapabilities = computed(() => Math.max(0, allCapabilities.value.length - 4));
</script>
