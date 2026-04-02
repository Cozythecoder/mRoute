<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import {
  DialogRoot,
  DialogPortal,
  DialogOverlay,
  DialogContent,
  DialogTitle,
  DialogClose
} from 'reka-ui'
import RekaButton from '../reka/RekaButton.vue'
import RekaSelect from '../reka/RekaSelect.vue'
import MemoryList from './MemoryList.vue'
import type { AppMemory } from '~/types/memory'

interface Props {
  sessionId?: string;
  projectPath?: string;
}

const props = defineProps<Props>()

const loading = ref(false)
const memories = ref<AppMemory[]>([])
const stats = ref({
  byType: {} as Record<string, number>,
  bySource: {} as Record<string, number>,
  avgImportance: 0,
  totalMemories: 0,
  totalEmbeddings: 0
})
const searchQuery = ref('')
const selectedTypes = ref<string[]>([])
const selectedSources = ref<string[]>(['session'])
const selectedStatus = ref<string[]>(['active'])
const minImportance = ref(0)
const semanticSearch = ref(true)
const showArchived = ref(false)
const recencyBoost = ref(true)

const showCreateDialog = ref(false)
const showSettings = ref(false)
const showStats = ref(false)
const showImportExport = ref(false)
const creating = ref(false)
const maintenanceRunning = ref(false)
const maintenanceResults = ref<{
  archived: number;
  decayed: {
    totalActive: number;
    totalArchived: number;
    avgImportance: number;
    belowThreshold: number;
    consolidatedGroups: number;
  };
  consolidated: number;
  cleaned: number;
} | null>(null)

const newMemory = ref({
  type: 'user' as const,
  content: '',
  tags: '',
  importance: 0.7
})

const typeOptions = [
  { value: 'user', label: 'User Preference' },
  { value: 'feedback', label: 'Feedback' },
  { value: 'project', label: 'Project Info' },
  { value: 'reference', label: 'Reference' },
  { value: 'auto', label: 'Auto-extracted' },
  { value: 'manual', label: 'Manual' }
]

const sourceOptions = [
  { value: 'session', label: 'Session' },
  { value: 'durable', label: 'Durable' },
  { value: 'team', label: 'Team' }
]

const showMaintenanceResults = computed({
  get: () => !!maintenanceResults.value,
  set: (val: boolean) => {
    if (!val) maintenanceResults.value = null
  }
})

const filteredMemories = computed(() => {
  let result = memories.value

  // Filter by type
  if (selectedTypes.value.length > 0) {
    result = result.filter(m => selectedTypes.value.includes(m.type))
  }

  // Filter by source
  if (selectedSources.value.length > 0) {
    result = result.filter(m => selectedSources.value.includes(m.source))
  }

  // Filter by status
  if (!showArchived.value) {
    result = result.filter(m => m.status === 'active')
  }

  // Filter by importance
  if (minImportance.value > 0) {
    result = result.filter(m => (m.importance ?? 0) >= minImportance.value)
  }

  // Keyword search (client-side fallback)
  if (searchQuery.value.trim() && !semanticSearch.value) {
    const query = searchQuery.value.toLowerCase()
    result = result.filter(m =>
      m.content.toLowerCase().includes(query) ||
      m.tags.some(t => t.toLowerCase().includes(query))
    )
  }

  return result.sort((a, b) => {
    // Sort by importance, then by date
    const impDiff = (b.importance ?? 0) - (a.importance ?? 0)
    if (Math.abs(impDiff) > 0.1) return impDiff
    return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
  })
})

const memoryCount = computed(() => memories.value.length)
const filteredCount = computed(() => filteredMemories.value.length)
const hasActiveFilters = computed(() =>
  selectedTypes.value.length > 0 ||
  minImportance.value > 0 ||
  showArchived.value ||
  searchQuery.value.trim().length > 0
)

const loadMemories = async () => {
  loading.value = true
  try {
    const params = new URLSearchParams()
    if (props.sessionId) params.append('sessionId', props.sessionId)
    if (props.projectPath) params.append('project', props.projectPath)

    // If semantic search is enabled and we have a query, use the search endpoint
    if (semanticSearch.value && searchQuery.value.trim()) {
      params.append('q', searchQuery.value)
      params.append('threshold', '0.5')
      params.append('limit', '50')
      if (minImportance.value > 0) params.append('minImportance', String(minImportance.value))
      if (recencyBoost.value) params.append('recency', 'true')
      if (showArchived.value) params.append('archived', 'true')
      if (selectedTypes.value.length > 0) params.append('types', selectedTypes.value.join(','))
      if (selectedSources.value.length > 0) params.append('sources', selectedSources.value.join(','))

      const response = await fetch(`/api/memory/search?${params}`)
      const data = await response.json()
      memories.value = data.results?.map((r: any) => r.memory) || []
    } else {
      // Regular list endpoint
      if (selectedSources.value.length > 0) params.append('sources', selectedSources.value.join(','))
      if (showArchived.value) params.append('status', 'active,archived,promoted')
      params.append('limit', '100')

      const response = await fetch(`/api/memory?${params}`)
      const data = await response.json()
      memories.value = data.memories || []
      stats.value = {
        byType: data.stats?.byType || {},
        bySource: data.stats?.bySource || {},
        avgImportance: data.stats?.avgImportance || 0,
        totalMemories: data.total || 0,
        totalEmbeddings: data.stats?.totalEmbeddings || 0
      }
    }
  } catch (error) {
    console.error('Failed to load memories:', error)
  } finally {
    loading.value = false
  }
}

const loadStats = async () => {
  try {
    const params = new URLSearchParams()
    if (props.projectPath) params.append('project', props.projectPath)

    const response = await fetch(`/api/memory/stats?${params}`)
    const data = await response.json()
    stats.value = {
      byType: data.stats?.byType || {},
      bySource: data.stats?.bySource || {},
      avgImportance: data.stats?.avgImportance || 0,
      totalMemories: data.stats?.totalMemories || 0,
      totalEmbeddings: data.stats?.totalEmbeddings || 0
    }
  } catch (error) {
    console.error('Failed to load stats:', error)
  }
}

const createMemory = async () => {
  if (!newMemory.value.content.trim()) return

  creating.value = true
  try {
    const response = await fetch('/api/memory', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        content: newMemory.value.content,
        type: newMemory.value.type,
        source: 'durable',
        sessionId: props.sessionId,
        projectPath: props.projectPath,
        tags: newMemory.value.tags.split(',').map(t => t.trim()).filter(Boolean),
        importance: newMemory.value.importance
      })
    })

    if (response.ok) {
      showCreateDialog.value = false
      newMemory.value = { type: 'user', content: '', tags: '', importance: 0.7 }
      await loadMemories()
    }
  } catch (error) {
    console.error('Failed to create memory:', error)
  } finally {
    creating.value = false
  }
}

async function handleImportFile(event: Event) {
  const file = (event.target as HTMLInputElement).files?.[0]
  if (!file) return

  try {
    const text = await file.text()
    const data = JSON.parse(text)
    const response = await fetch('/api/memory/import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        memories: data.memories || data,
        projectPath: props.projectPath
      })
    })

    if (response.ok) {
      await loadMemories()
      showImportExport.value = false
    }
  } catch (error) {
    console.error('Failed to import memories:', error)
  }
}

const promoteMemory = async (memory: AppMemory) => {
  try {
    const response = await fetch('/api/memory/promote', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        memoryId: memory.id,
        projectPath: props.projectPath
      })
    })

    if (response.ok) {
      await loadMemories()
    }
  } catch (error) {
    console.error('Failed to promote memory:', error)
  }
}

const deleteMemory = async (memory: AppMemory) => {
  if (!confirm(`Delete this memory?\n\n${memory.content.slice(0, 100)}...`)) return

  try {
    const params = new URLSearchParams()
    if (props.projectPath) params.append('project', props.projectPath)

    const response = await fetch(`/api/memory/${memory.id}?${params}`, {
      method: 'DELETE'
    })

    if (response.ok) {
      memories.value = memories.value.filter(m => m.id !== memory.id)
    }
  } catch (error) {
    console.error('Failed to delete memory:', error)
  }
}

const runMaintenance = async () => {
  maintenanceRunning.value = true
  try {
    const params = new URLSearchParams()
    if (props.projectPath) params.append('project', props.projectPath)

    const response = await fetch(`/api/memory/maintenance?${params}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ archive: true, decay: true, consolidate: true })
    })

    if (response.ok) {
      const data = await response.json()
      maintenanceResults.value = data.results
      await loadMemories()
      await loadStats()
    }
  } catch (error) {
    console.error('Failed to run maintenance:', error)
  } finally {
    maintenanceRunning.value = false
  }
}

const exportMemories = async () => {
  try {
    const params = new URLSearchParams()
    if (props.projectPath) params.append('project', props.projectPath)
    params.append('sources', selectedSources.value.join(','))

    const response = await fetch(`/api/memory/export?${params}`)
    const blob = await response.blob()

    // Download file
    const url = window.URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `memories-${new Date().toISOString().slice(0, 10)}.json`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    window.URL.revokeObjectURL(url)
  } catch (error) {
    console.error('Failed to export memories:', error)
  }
}

const clearFilters = () => {
  selectedTypes.value = []
  selectedSources.value = ['session']
  minImportance.value = 0
  showArchived.value = false
  searchQuery.value = ''
  semanticSearch.value = true
}

const toggleTypeFilter = (type: string) => {
  const index = selectedTypes.value.indexOf(type)
  if (index > -1) {
    selectedTypes.value.splice(index, 1)
  } else {
    selectedTypes.value.push(type)
  }
}

const toggleSourceFilter = (source: string) => {
  const index = selectedSources.value.indexOf(source)
  if (index > -1 && selectedSources.value.length > 1) {
    selectedSources.value.splice(index, 1)
  } else if (index === -1) {
    selectedSources.value.push(source)
  }
}

const importanceLabel = (value: number) => {
  if (value === 0) return 'Any'
  if (value >= 0.8) return 'High (0.8+)'
  if (value >= 0.6) return 'Medium (0.6+)'
  if (value >= 0.4) return 'Low (0.4+)'
  return 'Very Low'
}

onMounted(() => {
  loadMemories()
})
</script>

<template>
  <div class="h-full flex flex-col">
    <!-- Header -->
    <div class="flex items-center justify-between mb-4">
      <div class="flex items-center gap-3">
        <div class="w-10 h-10 rounded-xl bg-surface-secondary border border-border flex items-center justify-center">
          <svg class="w-5 h-5 text-accent-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
        </div>
        <div>
          <div class="flex items-center gap-2">
            <h3 class="text-lg font-semibold text-text-primary">Memories</h3>
            <span v-if="memoryCount > 0" class="px-2 py-0.5 text-xs font-medium bg-surface-tertiary text-text-secondary rounded-full">
              {{ memoryCount }}
            </span>
          </div>
          <p class="text-sm text-text-tertiary">AI-powered semantic memory system</p>
        </div>
      </div>

      <div class="flex items-center gap-2">
        <button
          class="p-2 rounded-lg text-text-tertiary hover:text-text-primary hover:bg-surface-secondary transition-colors"
          title="Statistics"
          @click="showStats = true; loadStats()"
        >
          <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
          </svg>
        </button>
        <button
          class="p-2 rounded-lg text-text-tertiary hover:text-text-primary hover:bg-surface-secondary transition-colors"
          title="Import/Export"
          @click="showImportExport = true"
        >
          <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
          </svg>
        </button>
        <button
          class="p-2 rounded-lg text-text-tertiary hover:text-text-primary hover:bg-surface-secondary transition-colors"
          title="Refresh"
          @click="loadMemories"
        >
          <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" :class="{ 'animate-spin': loading }">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
          </svg>
        </button>
        <button
          class="p-2 rounded-lg text-text-tertiary hover:text-text-primary hover:bg-surface-secondary transition-colors"
          title="Settings"
          @click="showSettings = true"
        >
          <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
          </svg>
        </button>
        <RekaButton variant="primary" @click="showCreateDialog = true">
          <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4" />
          </svg>
          Remember
        </RekaButton>
      </div>
    </div>

    <!-- Search Bar -->
    <div class="flex items-center gap-2 mb-4">
      <div class="flex-1 relative">
        <svg class="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-tertiary" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
        </svg>
        <input
          v-model="searchQuery"
          type="text"
          placeholder="Search memories... (semantic search enabled)"
          class="w-full pl-9 pr-3 py-2 text-sm bg-surface-secondary border border-border rounded-lg text-text-primary placeholder:text-text-tertiary focus:outline-none focus:ring-2 focus:ring-accent-primary/50 focus:border-accent-primary transition-all"
          @keyup.enter="loadMemories"
        />
      </div>
      <button
        :class="[
          'px-3 py-2 text-sm font-medium rounded-lg border transition-colors flex items-center gap-2',
          semanticSearch
            ? 'bg-accent-primary/10 text-accent-primary border-accent-primary/30'
            : 'bg-surface-secondary text-text-secondary border-border hover:border-accent-primary/30'
        ]"
        @click="semanticSearch = !semanticSearch"
      >
        <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 10V3L4 14h7v7l9-11h-7z" v-if="semanticSearch" />
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" v-else />
        </svg>
        {{ semanticSearch ? 'Semantic' : 'Keyword' }}
      </button>
    </div>

    <!-- Filters -->
    <div class="flex items-center gap-3 mb-4 flex-wrap">
      <!-- Type Filters -->
      <div class="flex items-center gap-1.5">
        <button
          v-for="type in ['user', 'feedback', 'project', 'reference', 'auto']"
          :key="type"
          :class="[
            'px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors capitalize',
            selectedTypes.includes(type)
              ? 'bg-accent-primary/10 text-accent-primary border-accent-primary/30'
              : 'bg-surface-secondary text-text-secondary border-border hover:border-accent-primary/30'
          ]"
          @click="toggleTypeFilter(type)"
        >
          {{ type }}
        </button>
      </div>

      <div class="h-4 w-px bg-border" />

      <!-- Source Filters -->
      <div class="flex items-center gap-1.5">
        <button
          v-for="source in ['session', 'durable', 'team']"
          :key="source"
          :class="[
            'px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors capitalize',
            selectedSources.includes(source)
              ? 'bg-violet-500/10 text-violet-400 border-violet-500/30'
              : 'bg-surface-secondary text-text-secondary border-border hover:border-violet-500/30'
          ]"
          @click="toggleSourceFilter(source)"
        >
          {{ source }}
        </button>
      </div>

      <div class="h-4 w-px bg-border" />

      <!-- Importance Filter -->
      <div class="flex items-center gap-2">
        <span class="text-xs text-text-tertiary">Importance:</span>
        <select
          v-model="minImportance"
          class="px-2 py-1.5 text-xs bg-surface-secondary border border-border rounded-lg text-text-primary focus:outline-none focus:ring-2 focus:ring-accent-primary/50"
        >
          <option :value="0">Any</option>
          <option :value="0.8">High (0.8+)</option>
          <option :value="0.6">Medium (0.6+)</option>
          <option :value="0.4">Low (0.4+)</option>
        </select>
      </div>

      <div class="h-4 w-px bg-border" />

      <!-- Archived Toggle -->
      <label class="flex items-center gap-2 cursor-pointer">
        <input
          v-model="showArchived"
          type="checkbox"
          class="w-4 h-4 rounded border-border bg-surface-secondary text-accent-primary focus:ring-accent-primary"
        />
        <span class="text-xs text-text-secondary">Show archived</span>
      </label>

      <div class="flex-1" />

      <!-- Clear Filters -->
      <button
        v-if="hasActiveFilters"
        class="text-xs text-accent-primary hover:text-accent-primary/80 transition-colors"
        @click="clearFilters"
      >
        Clear filters
      </button>
    </div>

    <!-- Memory List -->
    <div class="flex-1 overflow-auto min-h-0">
      <MemoryList
        :memories="filteredMemories"
        :loading="loading"
        :show-importance="true"
        :empty-title="searchQuery || hasActiveFilters ? 'No matching memories' : 'No memories yet'"
        :empty-description="searchQuery || hasActiveFilters ? 'Try adjusting your filters' : 'Memories are automatically extracted from your conversations'"
        @promote="promoteMemory"
        @delete="deleteMemory"
      />
    </div>

    <!-- Footer -->
    <div class="mt-4 pt-4 border-t border-border flex items-center justify-between text-sm">
      <div class="flex items-center gap-4 text-text-tertiary">
        <span class="flex items-center gap-1.5">
          <span class="w-2 h-2 rounded-full" :class="semanticSearch ? 'bg-emerald-400' : 'bg-slate-400'" />
          {{ semanticSearch ? 'Semantic search' : 'Keyword search' }}
        </span>
        <span v-if="filteredCount !== memoryCount">
          Showing {{ filteredCount }} of {{ memoryCount }}
        </span>
        <span v-if="stats.totalEmbeddings > 0">
          {{ stats.totalEmbeddings }} embeddings
        </span>
      </div>
      <div class="flex items-center gap-2">
        <button
          class="text-xs text-text-tertiary hover:text-text-primary transition-colors"
          :disabled="maintenanceRunning"
          @click="runMaintenance"
        >
          {{ maintenanceRunning ? 'Running maintenance...' : 'Run maintenance' }}
        </button>
      </div>
    </div>

    <!-- Create Dialog -->
    <DialogRoot v-model:open="showCreateDialog">
      <DialogPortal>
        <DialogOverlay class="fixed inset-0 z-50 bg-surface-primary/80 backdrop-blur-sm" />
        <DialogContent class="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-50 w-full max-w-lg p-6 bg-surface-secondary border border-border rounded-xl shadow-2xl focus:outline-none">
          <DialogTitle class="text-lg font-semibold text-text-primary mb-4">
            Create Memory
          </DialogTitle>

          <div class="space-y-4">
            <RekaSelect
              v-model="newMemory.type"
              label="Type"
              :options="typeOptions"
              required
            />

            <div>
              <label class="block text-sm font-medium text-text-primary mb-1.5">
                Content <span class="text-status-error">*</span>
              </label>
              <textarea
                v-model="newMemory.content"
                rows="4"
                placeholder="What should I remember?"
                class="w-full px-4 py-2 text-sm bg-surface-secondary border border-border rounded-lg text-text-primary placeholder:text-text-tertiary focus:outline-none focus:ring-2 focus:ring-accent-primary/50 focus:border-accent-primary resize-none"
              />
            </div>

            <div>
              <label class="block text-sm font-medium text-text-primary mb-1.5">
                Tags (comma-separated)
              </label>
              <input
                v-model="newMemory.tags"
                type="text"
                placeholder="tag1, tag2, tag3"
                class="w-full px-4 py-2 text-sm bg-surface-secondary border border-border rounded-lg text-text-primary placeholder:text-text-tertiary focus:outline-none focus:ring-2 focus:ring-accent-primary/50 focus:border-accent-primary"
              />
            </div>

            <div>
              <label class="block text-sm font-medium text-text-primary mb-1.5">
                Importance: {{ newMemory.importance.toFixed(1) }}
              </label>
              <input
                v-model.number="newMemory.importance"
                type="range"
                min="0"
                max="1"
                step="0.1"
                class="w-full h-2 bg-surface-tertiary rounded-lg appearance-none cursor-pointer accent-accent-primary"
              />
            </div>
          </div>

          <div class="mt-6 flex justify-end gap-3">
            <RekaButton variant="secondary" @click="showCreateDialog = false">
              Cancel
            </RekaButton>
            <RekaButton variant="primary" :loading="creating" @click="createMemory">
              Remember
            </RekaButton>
          </div>

          <DialogClose class="absolute top-4 right-4 p-2 rounded-lg text-text-tertiary hover:text-text-primary hover:bg-surface-tertiary transition-colors">
            <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </DialogClose>
        </DialogContent>
      </DialogPortal>
    </DialogRoot>

    <!-- Settings Dialog -->
    <DialogRoot v-model:open="showSettings">
      <DialogPortal>
        <DialogOverlay class="fixed inset-0 z-50 bg-surface-primary/80 backdrop-blur-sm" />
        <DialogContent class="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-50 w-full max-w-md p-6 bg-surface-secondary border border-border rounded-xl shadow-2xl focus:outline-none">
          <DialogTitle class="text-lg font-semibold text-text-primary mb-4">
            Memory Settings
          </DialogTitle>

          <div class="space-y-4">
            <div class="flex items-center justify-between">
              <div>
                <p class="text-sm font-medium text-text-primary">Semantic search</p>
                <p class="text-xs text-text-tertiary">Use vector embeddings for search</p>
              </div>
              <button
                :class="[
                  'relative w-11 h-6 rounded-full transition-colors',
                  semanticSearch ? 'bg-accent-primary' : 'bg-surface-tertiary'
                ]"
                @click="semanticSearch = !semanticSearch"
              >
                <span
                  :class="[
                    'absolute top-1 left-1 w-4 h-4 rounded-full bg-white transition-transform',
                    semanticSearch ? 'translate-x-5' : 'translate-x-0'
                  ]"
                />
              </button>
            </div>

            <div class="flex items-center justify-between">
              <div>
                <p class="text-sm font-medium text-text-primary">Recency boost</p>
                <p class="text-xs text-text-tertiary">Prioritize recent memories in search</p>
              </div>
              <button
                :class="[
                  'relative w-11 h-6 rounded-full transition-colors',
                  recencyBoost ? 'bg-accent-primary' : 'bg-surface-tertiary'
                ]"
                @click="recencyBoost = !recencyBoost"
              >
                <span
                  :class="[
                    'absolute top-1 left-1 w-4 h-4 rounded-full bg-white transition-transform',
                    recencyBoost ? 'translate-x-5' : 'translate-x-0'
                  ]"
                />
              </button>
            </div>
          </div>

          <div class="mt-6 flex justify-end gap-3">
            <RekaButton variant="secondary" @click="showSettings = false">
              Close
            </RekaButton>
          </div>

          <DialogClose class="absolute top-4 right-4 p-2 rounded-lg text-text-tertiary hover:text-text-primary hover:bg-surface-tertiary transition-colors">
            <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </DialogClose>
        </DialogContent>
      </DialogPortal>
    </DialogRoot>

    <!-- Stats Dialog -->
    <DialogRoot v-model:open="showStats">
      <DialogPortal>
        <DialogOverlay class="fixed inset-0 z-50 bg-surface-primary/80 backdrop-blur-sm" />
        <DialogContent class="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-50 w-full max-w-md p-6 bg-surface-secondary border border-border rounded-xl shadow-2xl focus:outline-none">
          <DialogTitle class="text-lg font-semibold text-text-primary mb-4">
            Memory Statistics
          </DialogTitle>

          <div class="space-y-6">
            <!-- Overview -->
            <div class="grid grid-cols-2 gap-4">
              <div class="p-3 bg-surface-tertiary rounded-lg">
                <p class="text-2xl font-semibold text-text-primary">{{ stats.totalMemories }}</p>
                <p class="text-xs text-text-tertiary">Total memories</p>
              </div>
              <div class="p-3 bg-surface-tertiary rounded-lg">
                <p class="text-2xl font-semibold text-text-primary">{{ stats.totalEmbeddings }}</p>
                <p class="text-xs text-text-tertiary">Embeddings</p>
              </div>
            </div>

            <!-- By Type -->
            <div>
              <h4 class="text-sm font-medium text-text-secondary mb-2">By Type</h4>
              <div class="space-y-1">
                <div
                  v-for="(count, type) in stats.byType"
                  :key="type"
                  class="flex items-center justify-between py-1"
                >
                  <span class="text-sm text-text-primary capitalize">{{ type }}</span>
                  <span class="text-sm font-medium text-text-secondary">{{ count }}</span>
                </div>
              </div>
            </div>

            <!-- By Source -->
            <div>
              <h4 class="text-sm font-medium text-text-secondary mb-2">By Source</h4>
              <div class="space-y-1">
                <div
                  v-for="(count, source) in stats.bySource"
                  :key="source"
                  class="flex items-center justify-between py-1"
                >
                  <span class="text-sm text-text-primary capitalize">{{ source }}</span>
                  <span class="text-sm font-medium text-text-secondary">{{ count }}</span>
                </div>
              </div>
            </div>

            <!-- Average Importance -->
            <div class="p-3 bg-surface-tertiary rounded-lg">
              <div class="flex items-center justify-between mb-2">
                <span class="text-sm text-text-secondary">Average Importance</span>
                <span class="text-lg font-semibold text-text-primary">
                  {{ (stats.avgImportance * 100).toFixed(0) }}%
                </span>
              </div>
              <div class="h-2 bg-surface-secondary rounded-full overflow-hidden">
                <div
                  class="h-full bg-accent-primary rounded-full transition-all"
                  :style="{ width: `${stats.avgImportance * 100}%` }"
                />
              </div>
            </div>
          </div>

          <div class="mt-6 flex justify-end">
            <RekaButton variant="secondary" @click="showStats = false">
              Close
            </RekaButton>
          </div>

          <DialogClose class="absolute top-4 right-4 p-2 rounded-lg text-text-tertiary hover:text-text-primary hover:bg-surface-tertiary transition-colors">
            <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </DialogClose>
        </DialogContent>
      </DialogPortal>
    </DialogRoot>

    <!-- Import/Export Dialog -->
    <DialogRoot v-model:open="showImportExport">
      <DialogPortal>
        <DialogOverlay class="fixed inset-0 z-50 bg-surface-primary/80 backdrop-blur-sm" />
        <DialogContent class="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-50 w-full max-w-md p-6 bg-surface-secondary border border-border rounded-xl shadow-2xl focus:outline-none">
          <DialogTitle class="text-lg font-semibold text-text-primary mb-4">
            Import / Export
          </DialogTitle>

          <div class="space-y-6">
            <!-- Export -->
            <div>
              <h4 class="text-sm font-medium text-text-secondary mb-3">Export Memories</h4>
              <p class="text-xs text-text-tertiary mb-3">
                Download all memories as JSON. You can filter by source before exporting.
              </p>
              <RekaButton variant="secondary" @click="exportMemories">
                <svg class="w-4 h-4 mr-2" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                </svg>
                Export JSON
              </RekaButton>
            </div>

            <div class="border-t border-border" />

            <!-- Import -->
            <div>
              <h4 class="text-sm font-medium text-text-secondary mb-3">Import Memories</h4>
              <p class="text-xs text-text-tertiary mb-3">
                Import memories from a JSON file. Duplicates will be skipped.
              </p>
              <input
                type="file"
                accept=".json"
                class="block w-full text-sm text-text-secondary file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-medium file:bg-accent-primary file:text-white hover:file:bg-accent-primary/90"
                @change="handleImportFile"
              />
            </div>
          </div>

          <div class="mt-6 flex justify-end">
            <RekaButton variant="secondary" @click="showImportExport = false">
              Close
            </RekaButton>
          </div>

          <DialogClose class="absolute top-4 right-4 p-2 rounded-lg text-text-tertiary hover:text-text-primary hover:bg-surface-tertiary transition-colors">
            <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </DialogClose>
        </DialogContent>
      </DialogPortal>
    </DialogRoot>

    <!-- Maintenance Results Dialog -->
    <DialogRoot v-model:open="showMaintenanceResults">
      <DialogPortal>
        <DialogOverlay class="fixed inset-0 z-50 bg-surface-primary/80 backdrop-blur-sm" />
        <DialogContent class="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-50 w-full max-w-md p-6 bg-surface-secondary border border-border rounded-xl shadow-2xl focus:outline-none">
          <DialogTitle class="text-lg font-semibold text-text-primary mb-4">
            Maintenance Complete
          </DialogTitle>

          <div v-if="maintenanceResults" class="space-y-3">
            <div class="flex items-center justify-between p-3 bg-surface-tertiary rounded-lg">
              <span class="text-sm text-text-secondary">Memories archived</span>
              <span class="text-sm font-semibold text-text-primary">{{ maintenanceResults.archived }}</span>
            </div>
            <div class="flex items-center justify-between p-3 bg-surface-tertiary rounded-lg">
              <span class="text-sm text-text-secondary">Groups consolidated</span>
              <span class="text-sm font-semibold text-text-primary">{{ maintenanceResults.consolidated }}</span>
            </div>
            <div class="flex items-center justify-between p-3 bg-surface-tertiary rounded-lg">
              <span class="text-sm text-text-secondary">Old embeddings cleaned</span>
              <span class="text-sm font-semibold text-text-primary">{{ maintenanceResults.cleaned }}</span>
            </div>
            <div class="flex items-center justify-between p-3 bg-surface-tertiary rounded-lg">
              <span class="text-sm text-text-secondary">Active memories</span>
              <span class="text-sm font-semibold text-text-primary">{{ maintenanceResults.decayed.totalActive }}</span>
            </div>
            <div class="flex items-center justify-between p-3 bg-surface-tertiary rounded-lg">
              <span class="text-sm text-text-secondary">Below threshold</span>
              <span class="text-sm font-semibold text-status-error">{{ maintenanceResults.decayed.belowThreshold }}</span>
            </div>
          </div>

          <div class="mt-6 flex justify-end">
            <RekaButton variant="secondary" @click="maintenanceResults = null">
              Close
            </RekaButton>
          </div>

          <DialogClose class="absolute top-4 right-4 p-2 rounded-lg text-text-tertiary hover:text-text-primary hover:bg-surface-tertiary transition-colors">
            <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </DialogClose>
        </DialogContent>
      </DialogPortal>
    </DialogRoot>
  </div>
</template>
