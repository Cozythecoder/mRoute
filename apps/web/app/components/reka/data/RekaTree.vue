<script setup lang="ts">
import { ref, computed } from 'vue'
import {
  CollapsibleRoot,
  CollapsibleTrigger,
  CollapsibleContent
} from 'reka-ui'

type TreeItem = {
  id: string | number
  label: string
  icon?: string
  children?: TreeItem[]
  disabled?: boolean
  expanded?: boolean
}

interface Props {
  items: TreeItem[]
  modelValue?: string | number | (string | number)[]
  multiple?: boolean
  selectable?: boolean
  defaultExpanded?: boolean
  indentSize?: number
}

const props = withDefaults(defineProps<Props>(), {
  multiple: false,
  selectable: true,
  defaultExpanded: false,
  indentSize: 16
})

const emit = defineEmits<{
  'update:modelValue': [value: string | number | (string | number)[]]
  itemClick: [item: TreeItem]
  itemToggle: [item: TreeItem, expanded: boolean]
}>()

const expandedIds = ref<Set<string | number>>(new Set())

const isExpanded = (item: TreeItem) => {
  if (item.expanded !== undefined) return item.expanded
  return expandedIds.value.has(item.id) || props.defaultExpanded
}

const isSelected = (id: string | number) => {
  if (!props.selectable) return false
  if (props.multiple && Array.isArray(props.modelValue)) {
    return props.modelValue.includes(id)
  }
  return props.modelValue === id
}

const toggleExpand = (item: TreeItem) => {
  if (item.disabled) return

  const currentlyExpanded = isExpanded(item)
  if (currentlyExpanded) {
    expandedIds.value.delete(item.id)
  } else {
    expandedIds.value.add(item.id)
  }

  emit('itemToggle', item, !currentlyExpanded)
}

const handleSelect = (item: TreeItem) => {
  if (!props.selectable || item.disabled) return

  if (props.multiple) {
    const current = Array.isArray(props.modelValue) ? [...props.modelValue] : []
    const index = current.indexOf(item.id)

    if (index === -1) {
      current.push(item.id)
    } else {
      current.splice(index, 1)
    }
    emit('update:modelValue', current)
  } else {
    emit('update:modelValue', item.id)
  }

  emit('itemClick', item)
}

const hasChildren = (item: TreeItem) => {
  return item.children && item.children.length > 0
}
</script>

<template>
  <ul class="w-full list-none">
    <li
      v-for="item in items"
      :key="item.id"
      class="select-none"
    >
      <CollapsibleRoot
        :open="isExpanded(item)"
        @update:open="() => toggleExpand(item)"
      >
        <div
          class="flex items-center gap-2 py-2 px-2 rounded-lg cursor-pointer transition-colors"
          :class="[
            isSelected(item.id) ? 'bg-accent-primary/10' : 'hover:bg-surface-secondary',
            item.disabled ? 'opacity-50 cursor-not-allowed' : ''
          ]"
          @click="handleSelect(item)"
        >
          <CollapsibleTrigger
            v-if="hasChildren(item)"
            class="p-0.5 rounded hover:bg-surface-tertiary transition-colors focus:outline-none"
            @click.stop
          >
            <svg
              class="w-4 h-4 text-text-tertiary transition-transform duration-200"
              :class="{ 'rotate-90': isExpanded(item) }"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7" />
            </svg>
          </CollapsibleTrigger>
          <span v-else class="w-5" />

          <slot name="icon" :item="item">
            <svg
              v-if="item.icon"
              class="w-5 h-5 text-text-tertiary flex-shrink-0"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" :d="item.icon" />
            </svg>
            <svg
              v-else-if="hasChildren(item)"
              class="w-5 h-5 text-text-tertiary flex-shrink-0"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z" />
            </svg>
            <svg
              v-else
              class="w-5 h-5 text-text-tertiary flex-shrink-0"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
            </svg>
          </slot>

          <span
            class="flex-1 text-sm truncate"
            :class="isSelected(item.id) ? 'text-accent-primary font-medium' : 'text-text-primary'"
          >
            {{ item.label }}
          </span>

          <slot name="actions" :item="item" />
        </div>

        <CollapsibleContent v-if="hasChildren(item)">
          <div
            class="ml-4 pl-2 border-l border-border"
            :style="{ marginLeft: `${indentSize}px` }"
          >
            <RekaTree
              :items="item.children!"
              :model-value="modelValue"
              :multiple="multiple"
              :selectable="selectable"
              :default-expanded="defaultExpanded"
              :indent-size="indentSize"
              @update:model-value="(value) => $emit('update:modelValue', value)"
              @item-click="(treeItem) => $emit('itemClick', treeItem)"
              @item-toggle="(treeItem, expanded) => $emit('itemToggle', treeItem, expanded)"
            >
              <template #icon="{ item }">
                <slot name="icon" :item="item" />
              </template>
              <template #actions="{ item }">
                <slot name="actions" :item="item" />
              </template>
            </RekaTree>
          </div>
        </CollapsibleContent>
      </CollapsibleRoot>
    </li>
  </ul>
</template>
