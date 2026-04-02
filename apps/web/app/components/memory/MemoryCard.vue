<script setup lang="ts">
import { computed } from 'vue'
import { Primitive } from 'reka-ui'
import type { MemoryType, MemorySource } from '@mroute/core'
import type { AppMemory } from '~/types/memory'

interface Props {
  memory: AppMemory;
  compact?: boolean;
  selected?: boolean;
  showImportance?: boolean;
  showScore?: boolean;
  similarityScore?: number;
}

const props = withDefaults(defineProps<Props>(), {
  compact: false,
  selected: false,
  showImportance: true,
  showScore: false
})

const emit = defineEmits<{
  click: [memory: AppMemory];
  promote: [memory: AppMemory];
  delete: [memory: AppMemory];
  edit: [memory: AppMemory];
}>()

const typeConfig: Record<MemoryType, { color: string; icon: string; label: string }> = {
  user: { color: 'bg-blue-500/10 text-blue-400 border-blue-500/20', icon: 'M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z', label: 'User' },
  feedback: { color: 'bg-green-500/10 text-green-400 border-green-500/20', icon: 'M14 10h4.764a2 2 0 011.789 2.894l-3.5 7A2 2 0 0115.263 21h-4.017c-.163 0-.326-.02-.485-.06L7 20m7-10V5a2 2 0 00-2-2h-.095c-.5 0-.905.405-.905.905 0 .714-.211 1.412-.608 2.006L7 11v9m7-10h-2M7 20H5a2 2 0 01-2-2v-6a2 2 0 012-2h2.5', label: 'Feedback' },
  project: { color: 'bg-violet-500/10 text-violet-400 border-violet-500/20', icon: 'M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10', label: 'Project' },
  reference: { color: 'bg-amber-500/10 text-amber-400 border-amber-500/20', icon: 'M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253', label: 'Reference' },
  auto: { color: 'bg-slate-500/10 text-slate-400 border-slate-500/20', icon: 'M13 10V3L4 14h7v7l9-11h-7z', label: 'Auto' },
  manual: { color: 'bg-rose-500/10 text-rose-400 border-rose-500/20', icon: 'M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z', label: 'Manual' }
}

const sourceConfig: Record<MemorySource, { color: string; label: string }> = {
  session: { color: 'bg-cyan-500/10 text-cyan-400', label: 'Session' },
  durable: { color: 'bg-violet-500/10 text-violet-400', label: 'Durable' },
  team: { color: 'bg-emerald-500/10 text-emerald-400', label: 'Team' }
}

const statusConfig: Record<string, { color: string }> = {
  active: { color: 'bg-emerald-500/10 text-emerald-400' },
  archived: { color: 'bg-slate-500/10 text-slate-400' },
  promoted: { color: 'bg-violet-500/10 text-violet-400' },
  synced: { color: 'bg-cyan-500/10 text-cyan-400' }
}

const typeInfo = computed(() => typeConfig[props.memory.type] || typeConfig.manual)
const sourceInfo = computed(() => sourceConfig[props.memory.source] || sourceConfig.session)
const statusInfo = computed(() => statusConfig[props.memory.status] || statusConfig.active)

const formattedDate = computed(() => {
  const date = new Date(props.memory.createdAt)
  const now = new Date()
  const diff = now.getTime() - date.getTime()
  const days = Math.floor(diff / 86400000)
  const hours = Math.floor(diff / 3600000)
  const minutes = Math.floor(diff / 60000)

  if (minutes < 60) return `${minutes}m ago`
  if (hours < 24) return `${hours}h ago`
  if (days < 7) return `${days}d ago`
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
})

const isPromotable = computed(() => props.memory.source === 'session')
const isArchived = computed(() => props.memory.status === 'archived')
const isConsolidated = computed(() => props.memory.isConsolidated)

const importance = computed(() => props.memory.importance ?? 0.5)
const recallCount = computed(() => props.memory.recallCount ?? 0)

const importanceColor = computed(() => {
  if (importance.value >= 0.8) return 'bg-emerald-500'
  if (importance.value >= 0.6) return 'bg-blue-500'
  if (importance.value >= 0.4) return 'bg-amber-500'
  return 'bg-slate-500'
})

const importanceLabel = computed(() => {
  if (importance.value >= 0.8) return 'High'
  if (importance.value >= 0.6) return 'Medium'
  if (importance.value >= 0.4) return 'Low'
  return 'Very Low'
})

const handleClick = () => emit('click', props.memory)
const handlePromote = (e: Event) => {
  e.stopPropagation()
  emit('promote', props.memory)
}
const handleDelete = (e: Event) => {
  e.stopPropagation()
  emit('delete', props.memory)
}
const handleEdit = (e: Event) => {
  e.stopPropagation()
  emit('edit', props.memory)
}
</script>

<template>
  <Primitive
    as="div"
    :class="[
      'group relative rounded-xl border transition-all duration-200 cursor-pointer',
      'bg-surface-secondary border-border hover:border-accent-primary/50',
      selected ? 'ring-1 ring-accent-primary border-accent-primary' : '',
      isArchived ? 'opacity-60' : ''
    ]"
    @click="handleClick"
  >
    <div class="p-4">
      <!-- Header Row -->
      <div class="flex items-start justify-between gap-3">
        <div class="flex items-center gap-2 min-w-0 flex-1">
          <!-- Type Icon -->
          <div :class="[
            'flex-shrink-0 w-8 h-8 rounded-lg border flex items-center justify-center',
            typeInfo.color
          ]">
            <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" :d="typeInfo.icon" />
            </svg>
          </div>

          <!-- Type & Source Badges -->
          <div class="flex items-center gap-1.5 flex-shrink-0">
            <span :class="[
              'px-2 py-0.5 text-xs font-medium rounded-md border',
              typeInfo.color
            ]">
              {{ typeInfo.label }}
            </span>
            <span :class="[
              'px-2 py-0.5 text-xs font-medium rounded-md',
              sourceInfo.color
            ]">
              {{ sourceInfo.label }}
            </span>

            <!-- Consolidated Badge -->
            <span v-if="isConsolidated" class="px-2 py-0.5 text-xs font-medium rounded-md bg-indigo-500/10 text-indigo-400">
              Consolidated
            </span>
          </div>
        </div>

        <!-- Date -->
        <span class="text-xs text-text-tertiary flex-shrink-0">
          {{ formattedDate }}
        </span>
      </div>

      <!-- Content -->
      <div class="mt-3">
        <p :class="[
          'text-sm leading-relaxed',
          isArchived ? 'text-text-tertiary line-through' : 'text-text-primary'
        ]">
          {{ memory.content }}
        </p>

        <!-- Summary for consolidated memories -->
        <p v-if="memory.summary" class="mt-2 text-xs text-text-tertiary italic">
          {{ memory.summary }}
        </p>
      </div>

      <!-- Metadata Bar -->
      <div v-if="!compact" class="mt-3 space-y-2">
        <!-- Importance & Score Row -->
        <div class="flex items-center gap-4">
          <!-- Importance Bar -->
          <div v-if="showImportance" class="flex items-center gap-2 flex-1">
            <span class="text-xs text-text-tertiary">Importance:</span>
            <div class="flex-1 h-1.5 bg-surface-tertiary rounded-full overflow-hidden max-w-24">
              <div
                :class="['h-full rounded-full transition-all', importanceColor]"
                :style="{ width: `${importance * 100}%` }"
              />
            </div>
            <span class="text-xs font-medium text-text-secondary">{{ importanceLabel }}</span>
          </div>

          <!-- Similarity Score -->
          <div v-if="showScore && similarityScore !== undefined" class="flex items-center gap-2">
            <span class="text-xs text-text-tertiary">Similarity:</span>
            <span class="text-xs font-medium text-accent-primary">{{ (similarityScore * 100).toFixed(1) }}%</span>
          </div>

          <!-- Recall Count -->
          <div v-if="recallCount > 0" class="flex items-center gap-1 text-text-tertiary">
            <svg class="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
            </svg>
            <span class="text-xs">{{ recallCount }}</span>
          </div>
        </div>

        <!-- Tags & Status Row -->
        <div class="flex items-center justify-between">
          <div class="flex items-center gap-1.5 flex-wrap">
            <!-- Status Badge -->
            <span v-if="memory.status !== 'active'" :class="[
              'px-2 py-0.5 text-xs font-medium rounded-md',
              statusInfo.color
            ]">
              {{ memory.status }}
            </span>

            <!-- Tags -->
            <span
              v-for="tag in memory.tags.slice(0, 3)"
              :key="tag"
              class="px-2 py-0.5 text-xs rounded-md bg-surface-tertiary text-text-secondary"
            >
              {{ tag }}
            </span>
            <span v-if="memory.tags.length > 3" class="text-xs text-text-tertiary">
              +{{ memory.tags.length - 3 }}
            </span>
          </div>

          <!-- Actions -->
          <div class="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
            <button
              class="p-1.5 rounded-md text-text-tertiary hover:text-accent-primary hover:bg-accent-primary/10 transition-colors"
              title="Edit"
              @click="handleEdit"
            >
              <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
              </svg>
            </button>
            <button
              v-if="isPromotable"
              class="p-1.5 rounded-md text-text-tertiary hover:text-accent-primary hover:bg-accent-primary/10 transition-colors"
              title="Promote to durable"
              @click="handlePromote"
            >
              <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 10l7-7m0 0l7 7m-7-7v18" />
              </svg>
            </button>
            <button
              class="p-1.5 rounded-md text-text-tertiary hover:text-status-error hover:bg-status-error/10 transition-colors"
              title="Delete"
              @click="handleDelete"
            >
              <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
              </svg>
            </button>
          </div>
        </div>
      </div>
    </div>
  </Primitive>
</template>
