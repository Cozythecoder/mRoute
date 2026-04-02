<script setup lang="ts">
import { computed } from 'vue'

interface Props {
  title?: string
  collapsible?: boolean
  defaultCollapsed?: boolean
  variant?: 'default' | 'sidebar' | 'floating'
  width?: string
}

const props = withDefaults(defineProps<Props>(), {
  title: '',
  collapsible: false,
  defaultCollapsed: false,
  variant: 'default',
  width: 'auto'
})

const isCollapsed = defineModel<boolean>('collapsed')

const panelClasses = computed(() => [
  'reka-panel',
  `reka-panel--${props.variant}`,
  {
    'reka-panel--collapsed': isCollapsed.value,
    'reka-panel--collapsible': props.collapsible
  }
])

const toggleCollapse = () => {
  if (props.collapsible) {
    isCollapsed.value = !isCollapsed.value
  }
}
</script>

<template>
  <section
    :class="panelClasses"
    :style="width !== 'auto' ? { width } : undefined"
  >
    <header v-if="title || $slots.header || collapsible" class="reka-panel__header">
      <slot name="header">
        <h3 v-if="title" class="reka-panel__title">{{ title }}</h3>
      </slot>
      <button
        v-if="collapsible"
        class="reka-panel__toggle"
        @click="toggleCollapse"
        aria-label="Toggle panel"
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 20 20"
          fill="currentColor"
          :class="{ 'rotate-180': isCollapsed }"
        >
          <path
            fill-rule="evenodd"
            d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z"
            clip-rule="evenodd"
          />
        </svg>
      </button>
    </header>
    <div v-show="!isCollapsed" class="reka-panel__content">
      <slot />
    </div>
    <footer v-if="$slots.footer && !isCollapsed" class="reka-panel__footer">
      <slot name="footer" />
    </footer>
  </section>
</template>

<style scoped>
.reka-panel {
  display: flex;
  flex-direction: column;
  background: var(--surface-primary);
  border: 1px solid var(--border);
  border-radius: 0.5rem;
  overflow: hidden;
  transition: all 0.2s ease-in-out;
}

.reka-panel--sidebar {
  border-radius: 0;
  border-top: none;
  border-bottom: none;
  border-left: none;
  height: 100%;
}

.reka-panel--floating {
  border-radius: 0.75rem;
  box-shadow: 0 10px 15px -3px rgba(0, 0, 0, 0.3), 0 4px 6px -2px rgba(0, 0, 0, 0.2);
}

.reka-panel--collapsed {
  height: auto;
}

.reka-panel__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0.75rem 1rem;
  background: var(--surface-secondary);
  border-bottom: 1px solid var(--border);
  min-height: 2.75rem;
}

.reka-panel__title {
  font-size: 0.875rem;
  font-weight: 600;
  color: var(--text-primary);
  margin: 0;
}

.reka-panel__toggle {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 1.5rem;
  height: 1.5rem;
  padding: 0.25rem;
  border: none;
  background: transparent;
  color: var(--text-tertiary);
  cursor: pointer;
  border-radius: 0.375rem;
  transition: all 0.2s ease-in-out;
}

.reka-panel__toggle:hover {
  background: var(--surface-tertiary);
  color: var(--text-primary);
}

.reka-panel__toggle svg {
  width: 1rem;
  height: 1rem;
  transition: transform 0.2s ease-in-out;
}

.reka-panel__content {
  flex: 1;
  padding: 1rem;
  overflow: auto;
  min-height: 0;
}

.reka-panel--sidebar .reka-panel__content {
  padding: 0.75rem;
}

.reka-panel__footer {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 0.5rem;
  padding: 0.75rem 1rem;
  background: var(--surface-secondary);
  border-top: 1px solid var(--border);
}
</style>
