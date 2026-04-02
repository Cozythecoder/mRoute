<script setup lang="ts">
import { TabsRoot, TabsList, TabsTrigger, TabsContent } from 'reka-ui'
import { computed } from 'vue'

export interface TabItem {
  id: string
  label: string
  icon?: string
  disabled?: boolean
  content?: string
}

interface Props {
  items: TabItem[]
  defaultTab?: string
  modelValue?: string
  orientation?: 'horizontal' | 'vertical'
  variant?: 'default' | 'pills' | 'underline'
}

const props = withDefaults(defineProps<Props>(), {
  orientation: 'horizontal',
  variant: 'default'
})

const emit = defineEmits<{
  'update:modelValue': [value: string]
  change: [tabId: string]
}>()

const activeTab = computed({
  get: () => props.modelValue,
  set: (value) => {
    if (value) {
      emit('update:modelValue', value)
      emit('change', value)
    }
  }
})

const listClasses = computed(() => {
  const base = 'reka-tabs__list'
  const orientation = props.orientation === 'vertical' ? 'reka-tabs__list--vertical' : 'reka-tabs__list--horizontal'
  const variant = `reka-tabs__list--${props.variant}`
  return [base, orientation, variant]
})

const getTriggerClasses = (item: TabItem) => {
  return [
    'reka-tabs__trigger',
    `reka-tabs__trigger--${props.variant}`,
    { 'reka-tabs__trigger--disabled': item.disabled }
  ]
}
</script>

<template>
  <TabsRoot
    v-model="activeTab"
    :default-value="defaultTab || items[0]?.id"
    :orientation="orientation"
    class="reka-tabs"
    :dir="'ltr'"
  >
    <TabsList :class="listClasses">
      <TabsTrigger
        v-for="item in items"
        :key="item.id"
        :value="item.id"
        :disabled="item.disabled"
        :class="getTriggerClasses(item)"
      >
        <span v-if="item.icon" class="reka-tabs__icon">{{ item.icon }}</span>
        <span class="reka-tabs__label">{{ item.label }}</span>
      </TabsTrigger>
    </TabsList>

    <div :class="['reka-tabs__content-wrapper', `reka-tabs__content-wrapper--${orientation}`]">
      <TabsContent
        v-for="item in items"
        :key="item.id"
        :value="item.id"
        class="reka-tabs__content"
      >
        <slot :name="item.id" :item="item">
          <p v-if="item.content" class="reka-tabs__text">{{ item.content }}</p>
        </slot>
      </TabsContent>
    </div>
  </TabsRoot>
</template>

<style scoped>
.reka-tabs {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.reka-tabs__list {
  display: flex;
  flex-shrink: 0;
  gap: 0.25rem;
}

.reka-tabs__list--horizontal {
  flex-direction: row;
  border-bottom: 1px solid var(--border);
  padding-bottom: 0;
}

.reka-tabs__list--horizontal.reka-tabs__list--pills {
  border-bottom: none;
  padding: 0.25rem;
  background: var(--surface-secondary);
  border-radius: 0.5rem;
  width: fit-content;
}

.reka-tabs__list--horizontal.reka-tabs__list--underline {
  border-bottom: 1px solid var(--border);
  gap: 0;
}

.reka-tabs__list--vertical {
  flex-direction: column;
  border-right: 1px solid var(--border);
  padding-right: 0;
  min-width: 10rem;
}

.reka-tabs__list--vertical.reka-tabs__list--pills {
  border-right: none;
  padding: 0.25rem;
  background: var(--surface-secondary);
  border-radius: 0.5rem;
}

.reka-tabs__list--vertical.reka-tabs__list--underline {
  border-right: 1px solid var(--border);
  gap: 0;
}

.reka-tabs__trigger {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.5rem 1rem;
  font-size: 0.875rem;
  font-weight: 500;
  color: var(--text-secondary);
  background: transparent;
  border: none;
  cursor: pointer;
  transition: all 0.2s ease-in-out;
  white-space: nowrap;
  position: relative;
}

.reka-tabs__trigger:hover:not(:disabled) {
  color: var(--text-primary);
}

.reka-tabs__trigger:focus-visible {
  outline: 2px solid var(--accent-primary);
  outline-offset: -2px;
  border-radius: 0.25rem;
}

.reka-tabs__trigger--disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

/* Default variant */
.reka-tabs__trigger--default[data-state="active"] {
  color: var(--accent-primary);
  background: rgba(6, 182, 212, 0.1);
  border-radius: 0.375rem;
}

/* Pills variant */
.reka-tabs__trigger--pills {
  border-radius: 0.375rem;
}

.reka-tabs__trigger--pills[data-state="active"] {
  color: var(--text-primary);
  background: var(--accent-primary);
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.2);
}

/* Underline variant */
.reka-tabs__trigger--underline {
  border-bottom: 2px solid transparent;
  margin-bottom: -1px;
}

.reka-tabs__trigger--underline[data-state="active"] {
  color: var(--accent-primary);
  border-bottom-color: var(--accent-primary);
}

/* Vertical underline specific */
.reka-tabs__list--vertical .reka-tabs__trigger--underline {
  border-bottom: none;
  border-right: 2px solid transparent;
  margin-bottom: 0;
  margin-right: -1px;
}

.reka-tabs__list--vertical .reka-tabs__trigger--underline[data-state="active"] {
  border-right-color: var(--accent-primary);
  border-bottom-color: transparent;
}

.reka-tabs__icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 1rem;
  height: 1rem;
  flex-shrink: 0;
}

.reka-tabs__content-wrapper {
  flex: 1;
}

.reka-tabs__content-wrapper--horizontal {
  padding-top: 1rem;
}

.reka-tabs__content-wrapper--vertical {
  padding-left: 1rem;
}

.reka-tabs__content {
  outline: none;
}

.reka-tabs__content[data-state="inactive"] {
  display: none;
}

.reka-tabs__text {
  color: var(--text-secondary);
  font-size: 0.875rem;
  line-height: 1.5;
}

/* Combined layout for vertical tabs */
:deep(.reka-tabs[data-orientation="vertical"]) {
  flex-direction: row;
}
</style>
