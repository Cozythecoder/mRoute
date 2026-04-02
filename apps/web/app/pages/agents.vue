<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import RealAgentDetail from '../components/agents/RealAgentDetail.vue'
import RealAgentPanel from '../components/agents/RealAgentPanel.vue'
import ActivityFeed from '../components/activity/ActivityFeed.vue'
import type { SystemActivity } from '~/types/activity'

definePageMeta({
  layout: 'default',
})

const loading = ref(false)
const activityLoading = ref(false)
const showSpawnDialog = ref(false)
const selectedAgentId = ref<string>()
const isSubmitting = ref(false)
const error = ref<string | null>(null)
const healthSummary = ref({
  total: 0,
  healthy: 0,
  unhealthy: 0,
})
const agentSummary = ref({
  total: 0,
  running: 0,
  byType: {
    local: 0,
    docker: 0,
    swarm: 0,
    remote: 0,
  },
})
const activities = ref<SystemActivity[]>([])

const spawnForm = ref({
  type: 'local' as 'local' | 'docker' | 'swarm',
  name: '',
  role: 'coder',
  prompt: '',
  memoryMB: 512,
  dockerImage: 'node:20-alpine',
  minWorkers: 3,
})

const statsCards = computed(() => [
  { label: 'Tracked agents', value: agentSummary.value.total, tone: 'text-white' },
  { label: 'Running', value: agentSummary.value.running, tone: 'text-emerald-300' },
  { label: 'Healthy', value: healthSummary.value.healthy, tone: 'text-cyan-200' },
  { label: 'Swarm members', value: agentSummary.value.byType.swarm, tone: 'text-violet-200' },
])

async function loadActivities() {
  activityLoading.value = true

  try {
    const response = await $fetch<{ activities: SystemActivity[] }>('/api/activity?limit=20&types=agent_spawn,agent_complete,agent_error,agent_kill')
    activities.value = response.activities || []
  } finally {
    activityLoading.value = false
  }
}

async function loadSummary() {
  loading.value = true
  error.value = null

  try {
    const [agentsResponse, healthResponse] = await Promise.all([
      $fetch<{
        total: number
        running: number
        byType: { local: number; docker: number; swarm: number; remote: number }
      }>('/api/agents/list'),
      $fetch<{
        summary: { total: number; healthy: number; unhealthy: number }
      }>('/api/agents/health'),
    ])

    agentSummary.value = {
      total: agentsResponse.total,
      running: agentsResponse.running,
      byType: agentsResponse.byType,
    }
    healthSummary.value = healthResponse.summary
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Failed to load agent summary'
  } finally {
    loading.value = false
  }
}

async function refreshAll() {
  await Promise.all([
    loadSummary(),
    loadActivities(),
  ])
}

function openSpawnDialog(type?: 'local' | 'docker' | 'swarm') {
  if (type) {
    spawnForm.value.type = type
  }
  showSpawnDialog.value = true
}

async function submitSpawn() {
  isSubmitting.value = true
  error.value = null

  try {
    if (spawnForm.value.type === 'swarm') {
      await $fetch('/api/agents/swarm', {
        method: 'POST',
        body: {
          name: spawnForm.value.name || `swarm-${Date.now()}`,
          task: spawnForm.value.prompt,
          minWorkers: spawnForm.value.minWorkers,
        },
      })
    } else {
      await $fetch('/api/agents/spawn', {
        method: 'POST',
        body: {
          name: spawnForm.value.name || `${spawnForm.value.role}-${spawnForm.value.type}`,
          type: spawnForm.value.type,
          role: spawnForm.value.role,
          prompt: spawnForm.value.prompt,
          resources: {
            memoryMB: spawnForm.value.memoryMB,
          },
          docker: spawnForm.value.type === 'docker'
            ? { image: spawnForm.value.dockerImage }
            : undefined,
        },
      })
    }

    showSpawnDialog.value = false
    spawnForm.value = {
      type: 'local',
      name: '',
      role: 'coder',
      prompt: '',
      memoryMB: 512,
      dockerImage: 'node:20-alpine',
      minWorkers: 3,
    }
    await refreshAll()
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Failed to spawn agent'
  } finally {
    isSubmitting.value = false
  }
}

async function killAgent(agentId: string, force = false) {
  try {
    await $fetch(`/api/agents/${agentId}/kill`, {
      method: 'POST',
      body: { force },
    })

    if (selectedAgentId.value === agentId) {
      selectedAgentId.value = undefined
    }

    await refreshAll()
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Failed to kill agent'
  }
}

onMounted(() => {
  refreshAll()
})
</script>

<template>
  <div class="mx-auto max-w-7xl space-y-6 p-6">
    <header class="flex flex-col gap-4 rounded-2xl border border-white/10 bg-slate-950/70 p-6 shadow-glass backdrop-blur-xl md:flex-row md:items-center md:justify-between">
      <div>
        <p class="text-xs font-semibold uppercase tracking-[0.24em] text-cyan-300/80">Agents</p>
        <h1 class="mt-2 text-3xl font-semibold text-white">Real agent execution</h1>
        <p class="mt-2 max-w-3xl text-sm text-slate-400">Inspect the live agent registry, spawn new workers, and review recent agent events from the activity store.</p>
      </div>

      <div class="flex flex-wrap items-center gap-3">
        <UButton color="primary" icon="i-heroicons-plus" @click="openSpawnDialog('local')">
          Spawn agent
        </UButton>
        <UButton color="neutral" variant="soft" icon="i-heroicons-arrow-path" :loading="loading || activityLoading" @click="refreshAll">
          Refresh
        </UButton>
      </div>
    </header>

    <UAlert
      v-if="error"
      color="error"
      variant="soft"
      icon="i-heroicons-exclamation-triangle"
      :title="error"
    />

    <div class="grid gap-4 md:grid-cols-4">
      <UCard v-for="card in statsCards" :key="card.label">
        <div class="text-sm text-slate-400">{{ card.label }}</div>
        <div class="mt-2 text-3xl font-semibold" :class="card.tone">{{ card.value }}</div>
      </UCard>
    </div>

    <div class="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
      <UCard>
        <RealAgentPanel
          :selected-agent-id="selectedAgentId"
          @select="selectedAgentId = $event.id"
          @spawn="openSpawnDialog()"
          @kill="killAgent"
        />
      </UCard>

      <UCard>
        <template #header>
          <div class="flex items-center gap-2">
            <UIcon name="i-heroicons-command-line" class="h-5 w-5 text-cyan-300" />
            <span class="font-semibold text-white">Quick actions</span>
          </div>
        </template>

        <div class="space-y-3">
          <UButton block color="primary" variant="soft" icon="i-heroicons-computer-desktop" @click="openSpawnDialog('local')">
            Local agent
          </UButton>
          <UButton block color="primary" variant="soft" icon="i-heroicons-cube" @click="openSpawnDialog('docker')">
            Docker agent
          </UButton>
          <UButton block color="primary" variant="soft" icon="i-heroicons-user-group" @click="openSpawnDialog('swarm')">
            Spawn swarm
          </UButton>

          <div class="rounded-xl border border-white/10 bg-slate-950/60 p-4 text-sm text-slate-300">
            <div class="flex items-center justify-between">
              <span>Healthy agents</span>
              <span class="font-semibold text-emerald-300">{{ healthSummary.healthy }}</span>
            </div>
            <div class="mt-2 flex items-center justify-between">
              <span>Unhealthy agents</span>
              <span class="font-semibold text-amber-200">{{ healthSummary.unhealthy }}</span>
            </div>
          </div>
        </div>
      </UCard>
    </div>

    <UCard>
      <ActivityFeed
        title="Recent agent activity"
        :activities="activities"
        :loading="activityLoading"
        :show-filters="false"
        :show-refresh="true"
        :show-live-indicator="false"
        @refresh="loadActivities"
      />
    </UCard>

    <RealAgentDetail
      :agent-id="selectedAgentId"
      @close="selectedAgentId = undefined"
      @kill="killAgent"
    />

    <UModal v-model="showSpawnDialog">
      <UCard>
        <template #header>
          <div class="flex items-center gap-2">
            <UIcon name="i-heroicons-plus-circle" class="h-5 w-5 text-cyan-300" />
            <span class="font-semibold text-white">Spawn agent</span>
          </div>
        </template>

        <div class="space-y-4">
          <div>
            <label class="mb-2 block text-sm text-slate-300">Agent type</label>
            <select v-model="spawnForm.type" class="h-11 w-full rounded-md border border-white/10 bg-slate-950 px-3 text-sm text-white">
              <option value="local">Local</option>
              <option value="docker">Docker</option>
              <option value="swarm">Swarm</option>
            </select>
          </div>

          <div>
            <label class="mb-2 block text-sm text-slate-300">Name</label>
            <input v-model="spawnForm.name" class="h-11 w-full rounded-md border border-white/10 bg-slate-950 px-3 text-sm text-white" placeholder="Optional custom name">
          </div>

          <div v-if="spawnForm.type !== 'swarm'">
            <label class="mb-2 block text-sm text-slate-300">Role</label>
            <input v-model="spawnForm.role" class="h-11 w-full rounded-md border border-white/10 bg-slate-950 px-3 text-sm text-white" placeholder="coder">
          </div>

          <div>
            <label class="mb-2 block text-sm text-slate-300">{{ spawnForm.type === 'swarm' ? 'Task' : 'Initial prompt' }}</label>
            <textarea v-model="spawnForm.prompt" rows="4" class="w-full rounded-md border border-white/10 bg-slate-950 px-3 py-3 text-sm text-white" placeholder="Describe what the agent should do"></textarea>
          </div>

          <div v-if="spawnForm.type === 'docker'">
            <label class="mb-2 block text-sm text-slate-300">Docker image</label>
            <input v-model="spawnForm.dockerImage" class="h-11 w-full rounded-md border border-white/10 bg-slate-950 px-3 text-sm text-white">
          </div>

          <div v-if="spawnForm.type === 'swarm'">
            <label class="mb-2 block text-sm text-slate-300">Minimum workers</label>
            <input v-model.number="spawnForm.minWorkers" type="number" min="2" class="h-11 w-full rounded-md border border-white/10 bg-slate-950 px-3 text-sm text-white">
          </div>

          <div v-else>
            <label class="mb-2 block text-sm text-slate-300">Memory limit (MB)</label>
            <input v-model.number="spawnForm.memoryMB" type="number" min="128" class="h-11 w-full rounded-md border border-white/10 bg-slate-950 px-3 text-sm text-white">
          </div>
        </div>

        <template #footer>
          <div class="flex justify-end gap-3">
            <UButton color="neutral" variant="ghost" @click="showSpawnDialog = false">
              Cancel
            </UButton>
            <UButton color="primary" :loading="isSubmitting" :disabled="!spawnForm.prompt.trim()" @click="submitSpawn">
              Spawn
            </UButton>
          </div>
        </template>
      </UCard>
    </UModal>
  </div>
</template>
