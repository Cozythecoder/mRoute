<script setup lang="ts">
import {
  CollapsibleRoot,
  CollapsibleTrigger,
  CollapsibleContent
} from 'reka-ui'

interface Props {
  modelValue?: boolean
  defaultOpen?: boolean
  disabled?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  modelValue: undefined,
  defaultOpen: false,
  disabled: false
})

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  openChange: [value: boolean]
}>()

const isControlled = props.modelValue !== undefined

const handleUpdate = (open: boolean) => {
  if (isControlled) {
    emit('update:modelValue', open)
  }
  emit('openChange', open)
}
</script>

<template>
  <CollapsibleRoot
    class="w-full"
    :default-open="defaultOpen"
    :open="modelValue"
    :disabled="disabled"
    @update:open="handleUpdate"
  >
    <CollapsibleTrigger
      class="group flex items-center justify-between w-full px-4 py-3 text-sm font-medium text-text-primary bg-surface-secondary hover:bg-surface-tertiary rounded-lg border border-border transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary/50"
      :class="disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'"
    >
      <slot name="trigger">
        <span>Toggle Content</span>
      </slot>
      <slot name="icon">
        <svg
          class="w-5 h-5 text-text-tertiary transition-transform duration-200 group-data-[state=open]:rotate-180"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7" />
        </svg>
      </slot>
    </CollapsibleTrigger>

    <CollapsibleContent
      class="overflow-hidden data-[state=closed]:animate-collapsible-up data-[state=open]:animate-collapsible-down"
    >
      <div class="mt-2 p-4 bg-surface-primary border border-border rounded-lg text-text-secondary text-sm">
        <slot />
      </div>
    </CollapsibleContent>
  </CollapsibleRoot>
</template>

<style scoped>
@keyframes collapsible-down {
  from {
    height: 0;
    opacity: 0;
  }
  to {
    height: var(--reka-collapsible-content-height);
    opacity: 1;
  }
}

@keyframes collapsible-up {
  from {
    height: var(--reka-collapsible-content-height);
    opacity: 1;
  }
  to {
    height: 0;
    opacity: 0;
  }
}

:deep([data-state='open']) {
  --animate-collapsible-down: collapsible-down 0.2s ease-out;
}

:deep([data-state='closed']) {
  --animate-collapsible-up: collapsible-up 0.2s ease-out;
}
</style>
