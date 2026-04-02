<!--
  SettingsSection.vue - Collapsible settings section component
  Redesigned with modern enterprise glassmorphism aesthetics
  Dark theme: bg #0a0a0f, glass rgba(17,17,25,0.6), cyan accent #06b6d4
-->
<script setup lang="ts">
import { computed } from 'vue'
import RekaCard from '../reka/layout/RekaCard.vue'

interface Props {
  title: string
  description?: string
  icon?: string
  collapsible?: boolean
  defaultExpanded?: boolean
  badge?: string | number
  badgeVariant?: 'default' | 'info' | 'success' | 'warning' | 'error'
}

const props = withDefaults(defineProps<Props>(), {
  description: '',
  collapsible: false,
  defaultExpanded: true,
  badgeVariant: 'default'
})

const emit = defineEmits<{
  (e: 'toggle', expanded: boolean): void
}>()

const isExpanded = defineModel<boolean>('expanded', { default: true })

const badgeClasses = computed(() => {
  const variants = {
    default: 'bg-[var(--surface-tertiary)] text-[var(--text-secondary)]',
    info: 'bg-cyan-500/10 text-cyan-400 border border-cyan-500/20',
    success: 'bg-green-500/10 text-green-400 border border-green-500/20',
    warning: 'bg-amber-500/10 text-amber-400 border border-amber-500/20',
    error: 'bg-red-500/10 text-red-400 border border-red-500/20'
  }
  return variants[props.badgeVariant]
})

const toggleExpand = () => {
  if (props.collapsible) {
    isExpanded.value = !isExpanded.value
    emit('toggle', isExpanded.value)
  }
}
</script>

<template>
  <RekaCard
    variant="glass"
    padding="none"
    class="settings-section"
    :class="{ 'settings-section--collapsible': collapsible }"
  >
    <template #header>
      <div
        class="flex items-center justify-between cursor-pointer select-none"
        :class="{ 'cursor-default': !collapsible }"
        @click="toggleExpand"
      >
        <div class="flex items-center gap-3">
          <div
            v-if="icon"
            class="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-500/20 to-purple-500/10 border border-cyan-500/20"
          >
            <UIcon :name="icon" class="h-5 w-5 text-cyan-400" />
          </div>
          <div>
            <h3 class="font-semibold text-[var(--text-primary)] flex items-center gap-2">
              {{ title }}
              <span v-if="badge !== undefined" :class="['badge rounded-full px-2 py-0.5 text-xs', badgeClasses]">
                {{ badge }}
              </span>
            </h3>
            <p v-if="description" class="text-sm text-[var(--text-secondary)]">
              {{ description }}
            </p>
          </div>
        </div>

        <!-- Expand/Collapse Icon -->
        <button
          v-if="collapsible"
          type="button"
          class="p-1.5 rounded-lg text-[var(--text-tertiary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-tertiary)] transition-all"
          :class="{ 'rotate-180': isExpanded }"
        >
          <UIcon name="i-heroicons-chevron-down" class="h-5 w-5" />
        </button>
      </div>
    </template>

    <div
      v-show="isExpanded"
      class="settings-section__content"
    >
      <slot />
    </div>

    <div v-if="$slots.footer" class="settings-section__footer">
      <slot name="footer" />
    </div>
  </RekaCard>
</template>

<style scoped>
.settings-section :deep(.reka-card__header) {
  padding: 1rem 1.25rem;
}

.settings-section :deep(.reka-card__body) {
  padding: 0;
}

.settings-section__content {
  padding: 1rem 1.25rem;
}

.settings-section__content:empty {
  display: none;
}

.settings-section__footer {
  padding: 1rem 1.25rem;
  border-top: 1px solid var(--border);
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 0.5rem;
}

.settings-section--collapsible :deep(.reka-card__header) {
  cursor: pointer;
}
</style>
