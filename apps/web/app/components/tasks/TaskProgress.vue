<script setup lang="ts">
import { ProgressRoot, ProgressIndicator } from 'reka-ui';
import { computed } from 'vue';

interface Progress {
  current: number;
  total: number;
  message?: string;
  toolUses?: number;
  toolName?: string;
}

const props = withDefaults(defineProps<{
  progress: Progress;
  size?: 'sm' | 'md' | 'lg';
  showLabel?: boolean;
  color?: 'blue' | 'green' | 'purple' | 'orange';
}>(), {
  size: 'md',
  showLabel: true,
  color: 'blue'
});

const percentage = computed(() => {
  const { current, total } = props.progress;
  if (total <= 0) return 0;
  return Math.min(100, Math.round((current / total) * 100));
});

const containerClasses = computed(() => {
  return {
    sm: 'w-24',
    md: 'w-full',
    lg: 'w-full'
  }[props.size];
});

const barHeight = computed(() => {
  return {
    sm: 'h-1.5',
    md: 'h-2',
    lg: 'h-3'
  }[props.size];
});

const progressColor = computed(() => {
  const colors = {
    blue: 'bg-blue-500',
    green: 'bg-[var(--status-success)]',
    purple: 'bg-purple-500',
    orange: 'bg-[var(--status-warning)]'
  };
  return colors[props.color];
});
</script>

<template>
  <div :class="containerClasses">
    <div class="flex items-center justify-between" :class="{ 'mb-1': showLabel }">
      <span v-if="showLabel" class="text-sm font-medium text-[var(--text-secondary)]">
        {{ progress.message || 'Progress' }}
      </span>
      <span class="text-sm text-[var(--text-tertiary)]">{{ percentage }}%</span>
    </div>

    <ProgressRoot
      :value="percentage"
      class="relative overflow-hidden rounded-full bg-[var(--surface-tertiary)]"
      :class="barHeight"
    >
      <ProgressIndicator
        :style="{ width: `${percentage}%` }"
        class="h-full transition-all duration-300 ease-out"
        :class="progressColor"
      />
    </ProgressRoot>

    <!-- Tool use info -->
    <div
      v-if="progress.toolUses !== undefined && progress.toolUses > 0"
      class="mt-1 text-xs text-[var(--text-tertiary)]"
    >
      Tool uses: {{ progress.toolUses }}
      <span v-if="progress.toolName">({{ progress.toolName }})</span>
    </div>
  </div>
</template>
