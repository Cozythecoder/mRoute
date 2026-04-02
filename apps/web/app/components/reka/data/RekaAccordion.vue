<script setup lang="ts">
import {
  AccordionRoot,
  AccordionItem,
  AccordionHeader,
  AccordionTrigger,
  AccordionContent
} from 'reka-ui'

interface AccordionItemData {
  value: string
  title: string
  content?: string
  disabled?: boolean
}

interface Props {
  items: AccordionItemData[]
  modelValue?: string | string[]
  type?: 'single' | 'multiple'
  collapsible?: boolean
  bordered?: boolean
  divided?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  type: 'single',
  collapsible: true,
  bordered: true,
  divided: false
})

const emit = defineEmits<{
  'update:modelValue': [value: string | string[]]
}>()

const handleUpdate = (value: string | string[]) => {
  emit('update:modelValue', value)
}
</script>

<template>
  <AccordionRoot
    class="w-full"
    :class="[
      bordered ? 'border border-border rounded-lg overflow-hidden' : '',
      divided ? 'divide-y divide-border' : ''
    ]"
    :type="type"
    :collapsible="collapsible"
    :model-value="modelValue"
    @update:model-value="handleUpdate"
  >
    <AccordionItem
      v-for="item in items"
      :key="item.value"
      :value="item.value"
      :disabled="item.disabled"
      class="group"
      :class="[
        !bordered && !divided ? 'border-b border-border last:border-b-0' : '',
        bordered && !divided ? 'border-b border-border last:border-b-0' : ''
      ]"
    >
      <AccordionHeader class="flex">
        <AccordionTrigger
          class="flex flex-1 items-center justify-between w-full px-4 py-3 text-sm font-medium text-text-primary bg-surface-primary hover:bg-surface-secondary transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary/50"
          :class="item.disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'"
        >
          <slot name="title" :item="item">
            {{ item.title }}
          </slot>
          <slot name="trigger" :item="item">
            <svg
              class="w-5 h-5 text-text-tertiary transition-transform duration-200 group-data-[state=open]:rotate-180"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7" />
            </svg>
          </slot>
        </AccordionTrigger>
      </AccordionHeader>

      <AccordionContent
        class="overflow-hidden data-[state=closed]:animate-accordion-up data-[state=open]:animate-accordion-down"
      >
        <div class="px-4 py-3 bg-surface-primary text-text-secondary text-sm">
          <slot name="content" :item="item">
            {{ item.content }}
          </slot>
        </div>
      </AccordionContent>
    </AccordionItem>
  </AccordionRoot>
</template>

<style scoped>
@keyframes accordion-down {
  from {
    height: 0;
  }
  to {
    height: var(--reka-accordion-content-height);
  }
}

@keyframes accordion-up {
  from {
    height: var(--reka-accordion-content-height);
  }
  to {
    height: 0;
  }
}

:deep([data-state='open']) {
  --animate-accordion-down: accordion-down 0.2s ease-out;
}

:deep([data-state='closed']) {
  --animate-accordion-up: accordion-up 0.2s ease-out;
}
</style>
