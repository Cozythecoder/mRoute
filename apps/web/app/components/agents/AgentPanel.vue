<template>
  <UCard>
    <template #header>
      <div class="flex items-center justify-between">
        <div class="flex items-center gap-2">
          <UIcon name="i-heroicons-users" class="h-5 w-5 text-blue-500" />
          <h3 class="font-semibold">Active Agents</h3>
        </div>
        <UBadge :color="runningCount > 0 ? 'success' : 'neutral'" variant="soft">
          {{ runningCount }} running
        </UBadge>
      </div>
    </template>

    <!-- Empty State -->
    <div v-if="agents.length === 0" class="py-8 text-center">
      <UIcon name="i-heroicons-users" class="mx-auto h-12 w-12 text-gray-600" />
      <p class="mt-2 text-sm text-gray-400">No active agents</p>
      <p class="mt-1 text-xs text-gray-500">Spawn an agent to get started</p>
      <UButton
        class="mt-4"
        size="sm"
        color="primary"
        icon="i-heroicons-plus"
        @click="$emit('spawn')"
      >
        Spawn Agent
      </UButton>
    </div>

    <!-- Agent List -->
    <div v-else class="space-y-2">
      <div
        v-for="agent in agents"
        :key="agent.id"
        class="group cursor-pointer rounded-lg border p-3 transition-colors hover:border-blue-500/50"
        :class="selectedAgentId === agent.id ? 'border-blue-500 bg-blue-500/5' : 'border-gray-800'"
        @click="selectAgent(agent)"
      >
        <div class="flex items-start justify-between">
          <div class="flex items-center gap-3">
            <!-- Status Indicator -->
            <div
              class="h-2 w-2 rounded-full"
              :class="getStatusColor(agent.status)"
            />

            <!-- Agent Icon -->
            <div class="rounded-lg bg-gray-800 p-2">
              <UIcon :name="getAgentIcon(agent.type)" class="h-4 w-4" />
            </div>

            <div>
              <p class="font-medium">{{ agent.name }}</p>
              <div class="flex items-center gap-2 text-xs text-gray-400">
                <span class="capitalize">{{ agent.type }}</span>
                <span>•</span>
                <span class="uppercase">{{ agent.mode }}</span>
                <span v-if="agent.tokenUsage.totalTokens > 0">•</span>
                <span v-if="agent.tokenUsage.totalTokens > 0">
                  {{ formatTokens(agent.tokenUsage.totalTokens) }} tokens
                </span>
              </div>
            </div>
          </div>

          <!-- Actions -->
          <div class="flex items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100">
            <UButton
              v-if="agent.status === 'running'"
              size="xs"
              color="error"
              variant="ghost"
              icon="i-heroicons-stop"
              @click.stop="killAgent(agent)"
            />
            <UButton
              size="xs"
              color="neutral"
              variant="ghost"
              icon="i-heroicons-trash"
              @click.stop="removeAgent(agent)"
            />
          </div>
        </div>

        <!-- Progress/Status Bar -->
        <div class="mt-2">
          <div class="flex items-center justify-between text-xs">
            <span :class="getStatusTextColor(agent.status)">{{ agent.status }}</span>
            <span v-if="agent.children.length > 0" class="text-gray-500">
              {{ agent.children.length }} teammates
            </span>
          </div>

          <!-- Token Usage Bar -->
          <div v-if="agent.tokenUsage.totalTokens > 0" class="mt-1">
            <UProgress
              :value="getTokenPercentage(agent)"
              :color="agent.tokenUsage.exceeded ? 'error' : 'primary'"
              size="xs"
            />
          </div>
        </div>
      </div>
    </div>

    <!-- Footer Actions -->
    <template v-if="agents.length > 0" #footer>
      <div class="flex items-center justify-between">
        <span class="text-xs text-gray-500">{{ agents.length }} total agents</span>
        <UButton
          size="sm"
          color="primary"
          variant="soft"
          icon="i-heroicons-plus"
          @click="$emit('spawn')"
        >
          Spawn New
        </UButton>
      </div>
    </template>
  </UCard>
</template>

<script setup lang="ts">
import type { SpawnerAgentType, SpawnerAgentMode, SpawnerAgentStatus, TokenUsage } from '@mroute/core';

interface AgentListItem {
  id: string;
  name: string;
  type: SpawnerAgentType;
  mode: SpawnerAgentMode;
  status: SpawnerAgentStatus;
  tokenUsage: TokenUsage;
  children: string[];
}

const props = defineProps<{
  agents: AgentListItem[];
  selectedAgentId?: string;
}>();

const emit = defineEmits<{
  select: [agent: AgentListItem];
  spawn: [];
  kill: [agentId: string];
  remove: [agentId: string];
}>();

const runningCount = computed(() =>
  props.agents.filter((a: AgentListItem) => a.status === 'running').length
);

function selectAgent(agent: AgentListItem) {
  emit('select', agent);
}

function killAgent(agent: AgentListItem) {
  emit('kill', agent.id);
}

function removeAgent(agent: AgentListItem) {
  emit('remove', agent.id);
}

function getStatusColor(status: AgentListItem['status']) {
  const colors: Record<string, string> = {
    pending: 'bg-yellow-500',
    running: 'bg-green-500 animate-pulse',
    paused: 'bg-amber-500',
    completed: 'bg-blue-500',
    failed: 'bg-red-500',
    killed: 'bg-gray-500',
  };
  return colors[status] ?? 'bg-gray-500';
}

function getStatusTextColor(status: AgentListItem['status']) {
  const colors: Record<string, string> = {
    pending: 'text-yellow-500',
    running: 'text-green-500',
    paused: 'text-amber-500',
    completed: 'text-blue-500',
    failed: 'text-red-500',
    killed: 'text-gray-500',
  };
  return colors[status] ?? 'text-gray-500';
}

function getAgentIcon(type: AgentListItem['type']) {
  const icons: Record<string, string> = {
    coder: 'i-heroicons-code-bracket',
    reviewer: 'i-heroicons-eye',
    architect: 'i-heroicons-building-library',
    tester: 'i-heroicons-beaker',
    debugger: 'i-heroicons-bug-ant',
    custom: 'i-heroicons-sparkles',
  };
  return icons[type] ?? 'i-heroicons-sparkles';
}

function formatTokens(tokens: number): string {
  if (tokens >= 1000) {
    return `${(tokens / 1000).toFixed(1)}k`;
  }
  return tokens.toString();
}

function getTokenPercentage(agent: AgentListItem): number {
  // Assuming default budget of 12000 for simplicity
  // In real implementation, would use agent.config.tokenBudget.totalTokens
  const budget = 12000;
  return Math.min(100, (agent.tokenUsage.totalTokens / budget) * 100);
}
</script>
