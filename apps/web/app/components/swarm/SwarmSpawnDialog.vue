<template>
  <UModal v-model="isOpen" :ui="{ content: 'max-w-2xl' }">
    <UCard>
      <template #header>
        <div class="flex items-center justify-between">
          <div>
            <h3 class="text-lg font-semibold flex items-center gap-2">
              <UIcon name="i-heroicons-user-group" class="text-purple-500" />
              Spawn New Swarm
            </h3>
            <p class="text-sm text-gray-400">Create a coordinated multi-agent system</p>
          </div>
          <UButton
            color="neutral"
            variant="ghost"
            icon="i-heroicons-x-mark"
            @click="close"
          />
        </div>
      </template>

      <form @submit.prevent="spawn" class="space-y-6">
        <!-- Task Description -->
        <UFormGroup label="Task Description" required>
          <UTextarea
            v-model="form.taskDescription"
            placeholder="Describe the complex task that requires multiple agents to collaborate on..."
            :rows="4"
          />
        </UFormGroup>

        <!-- Swarm Type -->
        <UFormGroup label="Swarm Type" required>
          <div class="grid grid-cols-2 md:grid-cols-4 gap-2">
            <UButton
              v-for="type in swarmTypes"
              :key="type.value"
              :color="form.type === type.value ? 'primary' : 'neutral'"
              :variant="form.type === type.value ? 'solid' : 'soft'"
              block
              @click="form.type = type.value"
            >
              <div class="text-left">
                <p class="font-medium">{{ type.label }}</p>
                <p class="text-xs opacity-75">{{ type.description }}</p>
              </div>
            </UButton>
          </div>
        </UFormGroup>

        <!-- Configuration Grid -->
        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          <!-- Agent Count -->
          <UFormGroup label="Agent Count" required>
            <div class="flex items-center gap-3">
              <URange
                v-model="form.agentCount"
                :min="2"
                :max="20"
                class="flex-1"
              />
              <UInput
                v-model.number="form.agentCount"
                type="number"
                :min="2"
                :max="20"
                class="w-20"
              />
            </div>
            <p class="text-xs text-gray-500 mt-1">
              Recommended: {{ recommendedAgentCount }} for {{ form.type }} tasks
            </p>
          </UFormGroup>

          <!-- Consensus Strategy -->
          <UFormGroup label="Consensus Strategy" required>
            <USelectMenu
              v-model="form.consensusStrategy"
              :options="consensusStrategies"
              option-attribute="label"
              value-attribute="value"
            />
          </UFormGroup>
        </div>

        <!-- Topology Selection -->
        <UFormGroup label="Topology" required>
          <div class="grid grid-cols-2 md:grid-cols-4 gap-2">
            <UButton
              v-for="topo in topologies"
              :key="topo.value"
              :color="form.topology === topo.value ? 'primary' : 'neutral'"
              :variant="form.topology === topo.value ? 'solid' : 'soft'"
              block
              @click="form.topology = topo.value"
            >
              <div class="text-center">
                <UIcon :name="topo.icon" class="w-5 h-5 mx-auto mb-1" />
                <p class="font-medium text-sm">{{ topo.label }}</p>
                <p class="text-xs opacity-75">{{ topo.description }}</p>
              </div>
            </UButton>
          </div>
        </UFormGroup>

        <!-- Task Analysis Preview -->
        <div v-if="taskAnalysis" class="bg-gray-900 rounded-lg p-4 space-y-3">
          <div class="flex items-center justify-between">
            <h4 class="text-sm font-medium text-gray-300 flex items-center gap-2">
              <UIcon name="i-heroicons-light-bulb" class="text-yellow-500" />
              Task Analysis Preview
            </h4>
            <UBadge v-if="analyzing" color="primary" variant="soft">
              <UIcon name="i-heroicons-arrow-path" class="w-3 h-3 animate-spin mr-1" />
              Analyzing...
            </UBadge>
          </div>

          <div class="space-y-2">
            <div class="flex items-center justify-between text-sm">
              <span class="text-gray-400">Complexity</span>
              <UBadge :color="getComplexityColor(taskAnalysis.complexity)">
                {{ taskAnalysis.complexity }}
              </UBadge>
            </div>
            <div class="flex items-center justify-between text-sm">
              <span class="text-gray-400">Estimated Subtasks</span>
              <span class="text-gray-300">{{ taskAnalysis.subtaskCount }}</span>
            </div>
            <div class="flex items-center justify-between text-sm">
              <span class="text-gray-400">Recommended Time</span>
              <span class="text-gray-300">{{ taskAnalysis.estimatedTime }}</span>
            </div>
          </div>

          <div v-if="taskAnalysis.agentMix.length > 0" class="pt-2 border-t border-gray-800">
            <p class="text-xs text-gray-500 mb-2">Suggested Agent Mix:</p>
            <div class="flex flex-wrap gap-2">
              <UBadge
                v-for="agent in taskAnalysis.agentMix"
                :key="agent.type"
                color="neutral"
                variant="soft"
                size="xs"
              >
                {{ agent.count }}x {{ agent.type }}
              </UBadge>
            </div>
          </div>
        </div>

        <!-- Advanced Options Toggle -->
        <div>
          <UButton
            color="neutral"
            variant="ghost"
            size="sm"
            :icon="showAdvanced ? 'i-heroicons-chevron-up' : 'i-heroicons-chevron-down'"
            @click="showAdvanced = !showAdvanced"
          >
            Advanced Options
          </UButton>
        </div>

        <!-- Advanced Options -->
        <div v-if="showAdvanced" class="space-y-4 rounded-lg bg-gray-900 p-4">
          <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
            <!-- Max Rounds -->
            <UFormGroup label="Consensus Max Rounds" hint="Default: 5">
              <UInput
                v-model.number="form.maxRounds"
                type="number"
                min="1"
                max="20"
              />
            </UFormGroup>

            <!-- Timeout -->
            <UFormGroup label="Task Timeout (minutes)" hint="Default: 30">
              <UInput
                v-model.number="form.timeoutMinutes"
                type="number"
                min="5"
                max="180"
              />
            </UFormGroup>
          </div>

          <USeparator />

          <!-- Toggles -->
          <div class="space-y-3">
            <UCheckbox
              v-model="form.autoScale"
              label="Enable auto-scaling"
              help="Automatically add/remove agents based on workload"
            />
            <UCheckbox
              v-model="form.requireQuorum"
              label="Require quorum for decisions"
              help="At least 50% of agents must agree on consensus"
            />
            <UCheckbox
              v-model="form.enableLogging"
              label="Enable detailed logging"
              help="Capture all swarm communication and decisions"
            />
          </div>
        </div>

        <!-- Error Message -->
        <UAlert
          v-if="error"
          color="error"
          variant="soft"
          icon="i-heroicons-exclamation-triangle"
          :title="error"
        />
      </form>

      <template #footer>
        <div class="flex justify-between items-center">
          <UButton
            v-if="!taskAnalysis && !analyzing"
            color="secondary"
            variant="soft"
            icon="i-heroicons-sparkles"
            @click="analyzeTask"
          >
            Analyze Task
          </UButton>
          <div v-else />
          <div class="flex gap-2">
            <UButton color="neutral" variant="soft" @click="close">
              Cancel
            </UButton>
            <UButton
              color="primary"
              :loading="spawning"
              :disabled="!isValid"
              icon="i-heroicons-rocket-launch"
              @click="spawn"
            >
              Spawn Swarm
            </UButton>
          </div>
        </div>
      </template>
    </UCard>
  </UModal>
</template>

<script setup lang="ts">
import { ref, computed, watch } from 'vue';
import type { TopologyType, ConsensusAlgorithm } from '@mroute/core';

type SwarmType = 'research' | 'coding' | 'analysis' | 'review' | 'custom';

interface AgentMix {
  type: string;
  count: number;
}

interface TaskAnalysis {
  complexity: 'low' | 'medium' | 'high' | 'critical';
  subtaskCount: number;
  estimatedTime: string;
  agentMix: AgentMix[];
}

const props = defineProps<{
  modelValue: boolean;
}>();

const emit = defineEmits<{
  'update:modelValue': [value: boolean];
  spawn: [{ id: string; taskName: string; status: string; agentCount: number; progress: number }];
}>();

interface SpawnSwarmConfig {
  taskDescription: string;
  type: SwarmType;
  agentCount: number;
  topology: TopologyType;
  consensusStrategy: ConsensusAlgorithm;
  maxRounds: number;
  timeoutMinutes: number;
  autoScale: boolean;
  requireQuorum: boolean;
  enableLogging: boolean;
}

const isOpen = computed({
  get: () => props.modelValue,
  set: (value) => emit('update:modelValue', value),
});

const swarmTypes: Array<{ label: string; value: SwarmType; description: string }> = [
  { label: 'Research', value: 'research', description: 'Deep investigation & analysis' },
  { label: 'Coding', value: 'coding', description: 'Multi-agent code development' },
  { label: 'Analysis', value: 'analysis', description: 'Data processing & insights' },
  { label: 'Review', value: 'review', description: 'Code review & validation' },
  { label: 'Custom', value: 'custom', description: 'Define your own workflow' },
];

const topologies = [
  { label: 'Hierarchical', value: 'hierarchical' as const, description: 'Queen + Workers', icon: 'i-heroicons-user-group' },
  { label: 'Mesh', value: 'mesh' as const, description: 'All connected', icon: 'i-heroicons-share' },
  { label: 'Centralized', value: 'centralized' as const, description: 'Hub & Spoke', icon: 'i-heroicons-signal' },
  { label: 'Hybrid', value: 'hybrid' as const, description: 'Adaptive', icon: 'i-heroicons-adjustments-horizontal' },
];

const consensusStrategies: Array<{ label: string; value: ConsensusAlgorithm }> = [
  { label: 'Raft (Fast)', value: 'raft' as const },
  { label: 'Byzantine (Secure)', value: 'byzantine' as const },
  { label: 'Gossip (Scalable)', value: 'gossip' as const },
];

const showAdvanced = ref(false);
const spawning = ref(false);
const analyzing = ref(false);
const error = ref('');
const taskAnalysis = ref<TaskAnalysis | null>(null);

const form = ref<SpawnSwarmConfig>({
  taskDescription: '',
  type: 'custom',
  agentCount: 5,
  topology: 'hierarchical',
  consensusStrategy: 'raft',
  maxRounds: 5,
  timeoutMinutes: 30,
  autoScale: true,
  requireQuorum: true,
  enableLogging: true,
});

const recommendedAgentCount = computed(() => {
  const recommendations: Record<SwarmType, number> = {
    research: 7,
    coding: 5,
    analysis: 4,
    review: 3,
    custom: 5,
  };
  return recommendations[form.value.type] ?? 5;
});

const isValid = computed(() => {
  return form.value.taskDescription.trim().length > 10 &&
         form.value.agentCount >= 2 &&
         form.value.agentCount <= 20;
});

function getComplexityColor(complexity: string): 'success' | 'warning' | 'error' | 'neutral' {
  const colors: Record<string, 'success' | 'warning' | 'error' | 'neutral'> = {
    low: 'success',
    medium: 'warning',
    high: 'error',
    critical: 'error',
  };
  return colors[complexity] ?? 'neutral';
}

async function analyzeTask() {
  if (!form.value.taskDescription.trim()) return;

  analyzing.value = true;
  error.value = '';

  try {
    const response = await $fetch<{ analysis: TaskAnalysis }>('/api/swarm/analyze', {
      method: 'POST',
      body: {
        taskDescription: form.value.taskDescription,
        type: form.value.type,
      },
    });

    taskAnalysis.value = response.analysis;

    // Auto-adjust agent count based on analysis
    if (response.analysis.agentMix.length > 0) {
      const totalAgents = response.analysis.agentMix.reduce((sum, a) => sum + a.count, 0);
      form.value.agentCount = Math.min(20, Math.max(2, totalAgents));
    }
  } catch (err: any) {
    error.value = err.message || 'Failed to analyze task';
  } finally {
    analyzing.value = false;
  }
}

async function spawn() {
  if (!isValid.value) return;

  spawning.value = true;
  error.value = '';

  try {
    const response = await $fetch<{ swarm: { id: string; taskName: string; status: string; agentCount: number; progress: number } }>('/api/swarm/spawn', {
      method: 'POST',
      body: {
        taskDescription: form.value.taskDescription,
        type: form.value.type,
        agentCount: form.value.agentCount,
        topology: form.value.topology,
        consensusStrategy: form.value.consensusStrategy,
        maxRounds: form.value.maxRounds,
        timeoutMinutes: form.value.timeoutMinutes,
        autoScale: form.value.autoScale,
        requireQuorum: form.value.requireQuorum,
        enableLogging: form.value.enableLogging,
      },
    });

    emit('spawn', response.swarm);
    close();

    // Reset form
    form.value = {
      taskDescription: '',
      type: 'custom',
      agentCount: 5,
      topology: 'hierarchical',
      consensusStrategy: 'raft',
      maxRounds: 5,
      timeoutMinutes: 30,
      autoScale: true,
      requireQuorum: true,
      enableLogging: true,
    };
    taskAnalysis.value = null;
  } catch (err: any) {
    error.value = err.message || 'Failed to spawn swarm';
  } finally {
    spawning.value = false;
  }
}

function close() {
  isOpen.value = false;
  error.value = '';
}

// Debounced task analysis
let analysisTimeout: ReturnType<typeof setTimeout> | null = null;
watch(() => form.value.taskDescription, () => {
  if (analysisTimeout) {
    clearTimeout(analysisTimeout);
  }
  analysisTimeout = setTimeout(() => {
    if (form.value.taskDescription.trim().length > 20 && !taskAnalysis.value) {
      analyzeTask();
    }
  }, 1000);
});
</script>
