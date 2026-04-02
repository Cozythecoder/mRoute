<script setup lang="ts">
import { computed } from 'vue'
import MemoryCard from './MemoryCard.vue'
import type { AppMemory } from '~/types/memory'

interface Props {
  memories: AppMemory[];
  loading?: boolean;
  selectedId?: string;
  showImportance?: boolean;
  showScores?: boolean;
  scores?: Record<string, number>;
  emptyTitle?: string;
  emptyDescription?: string;
}

const props = withDefaults(defineProps<Props>(), {
  loading: false,
  showImportance: true,
  showScores: false,
  emptyTitle: 'No memories yet',
  emptyDescription: 'Memories will appear here when created or extracted from conversations'
})

const emit = defineEmits<{
  select: [memory: AppMemory];
  promote: [memory: AppMemory];
  delete: [memory: AppMemory];
  edit: [memory: AppMemory];
}>()

const hasMemories = computed(() => props.memories.length > 0)

const getScore = (memoryId: string): number | undefined => {
  return props.scores?.[memoryId]
}
</script>

<template>
  <div class="h-full">
    <!-- Loading State -->
    <div v-if="loading" class="space-y-3">
      <div
        v-for="i in 3"
        :key="i"
        class="animate-pulse rounded-xl bg-surface-secondary border border-border p-4"
      >
        <div class="flex items-center gap-3 mb-3">
          <div class="w-8 h-8 rounded-lg bg-surface-tertiary" />
          <div class="flex gap-2">
            <div class="w-16 h-5 rounded-md bg-surface-tertiary" />
            <div class="w-14 h-5 rounded-md bg-surface-tertiary" />
          </div>
        </div>
        <div class="space-y-2">
          <div class="h-4 rounded bg-surface-tertiary w-full" />
          <div class="h-4 rounded bg-surface-tertiary w-3/4" />
        </div>
      </div>
    </div>

    <!-- Empty State -->
    <div
      v-else-if="!hasMemories"
      class="flex flex-col items-center justify-center py-12 text-center"
    >
      <div class="w-16 h-16 rounded-2xl bg-surface-secondary border border-border flex items-center justify-center mb-4">
        <svg class="w-8 h-8 text-text-tertiary" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
        </svg>
      </div>
      <h3 class="text-base font-medium text-text-primary mb-1">{{ emptyTitle }}</h3>
      <p class="text-sm text-text-tertiary max-w-xs">{{ emptyDescription }}</p>
    </div>

    <!-- Memory List -->
    <div v-else class="space-y-3">
      <MemoryCard
        v-for="memory in memories"
        :key="memory.id"
        :memory="memory"
        :selected="selectedId === memory.id"
        :show-importance="showImportance"
        :show-score="showScores"
        :similarity-score="getScore(memory.id)"
        @click="emit('select', memory)"
        @promote="emit('promote', memory)"
        @delete="emit('delete', memory)"
        @edit="emit('edit', memory)"
      />
    </div>
  </div>
</template>
