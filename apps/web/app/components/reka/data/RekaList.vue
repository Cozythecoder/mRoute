<script setup lang="ts">
import { computed } from 'vue'

interface ListItem {
  id: string | number
  title: string
  subtitle?: string
  icon?: string
  disabled?: boolean
}

interface Props {
  items: ListItem[]
  modelValue?: string | number | (string | number)[]
  multiple?: boolean
  bordered?: boolean
  divided?: boolean
  hoverable?: boolean
  size?: 'sm' | 'md' | 'lg'
}

const props = withDefaults(defineProps<Props>(), {
  multiple: false,
  bordered: false,
  divided: true,
  hoverable: true,
  size: 'md'
})

const emit = defineEmits<{
  'update:modelValue': [value: string | number | (string | number)[]]
  itemClick: [item: ListItem]
}>()

const isSelected = (id: string | number) => {
  if (props.multiple && Array.isArray(props.modelValue)) {
    return props.modelValue.includes(id)
  }
  return props.modelValue === id
}

const handleClick = (item: ListItem) => {
  if (item.disabled) return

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

const sizeClasses = {
  sm: {
    item: 'px-3 py-2 text-sm',
    icon: 'w-4 h-4',
    title: 'text-sm',
    subtitle: 'text-xs'
  },
  md: {
    item: 'px-4 py-3 text-sm',
    icon: 'w-5 h-5',
    title: 'text-sm',
    subtitle: 'text-xs'
  },
  lg: {
    item: 'px-4 py-4 text-base',
    icon: 'w-6 h-6',
    title: 'text-base',
    subtitle: 'text-sm'
  }
}
</script>

<template>
  <ul
    class="w-full list-none"
    :class="[
      bordered ? 'border border-border rounded-lg overflow-hidden' : '',
      divided ? 'divide-y divide-border' : ''
    ]"
  >
    <li
      v-for="item in items"
      :key="item.id"
      class="flex items-center gap-3 cursor-pointer transition-colors"
      :class="[
        sizeClasses[size].item,
        hoverable && !item.disabled ? 'hover:bg-surface-secondary' : '',
        isSelected(item.id) ? 'bg-accent-primary/10 text-accent-primary' : 'text-text-primary',
        item.disabled ? 'opacity-50 cursor-not-allowed' : ''
      ]"
      @click="handleClick(item)"
    >
      <slot name="before" :item="item">
        <svg
          v-if="item.icon"
          class="text-text-tertiary flex-shrink-0"
          :class="sizeClasses[size].icon"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" :d="item.icon" />
        </svg>
      </slot>

      <div class="flex-1 min-w-0">
        <div
          class="font-medium truncate"
          :class="[
            sizeClasses[size].title,
            isSelected(item.id) ? 'text-accent-primary' : 'text-text-primary'
          ]"
        >
          {{ item.title }}
        </div>
        <div
          v-if="item.subtitle"
          class="truncate text-text-tertiary"
          :class="sizeClasses[size].subtitle"
        >
          {{ item.subtitle }}
        </div>
      </div>

      <slot name="after" :item="item" :selected="isSelected(item.id)">
        <svg
          v-if="isSelected(item.id)"
          class="w-5 h-5 text-accent-primary flex-shrink-0"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
        </svg>
      </slot>
    </li>
  </ul>
</template>
