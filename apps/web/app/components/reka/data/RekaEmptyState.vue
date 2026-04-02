<script setup lang="ts">
interface Props {
  title?: string
  description?: string
  icon?: string
  actionText?: string
  compact?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  title: 'No data',
  description: 'There is nothing to display here yet.',
  icon: 'M20 13V6a2 2 0 00-2-2H6a2 2 0 00-2 2v7m16 0v5a2 2 0 01-2 2H6a2 2 0 01-2-2v-5m16 0h-2.586a1 1 0 00-.707.293l-2.414 2.414a1 1 0 01-.707.293h-3.172a1 1 0 01-.707-.293l-2.414-2.414A1 1 0 006.586 13H4',
  actionText: '',
  compact: false
})

const emit = defineEmits<{
  action: []
}>()
</script>

<template>
  <div
    class="flex flex-col items-center justify-center text-center"
    :class="compact ? 'py-8 px-4' : 'py-16 px-6'"
  >
    <div
      class="flex items-center justify-center rounded-full bg-surface-secondary mb-4"
      :class="compact ? 'w-12 h-12' : 'w-16 h-16'"
    >
      <slot name="icon">
        <svg
          class="text-text-tertiary"
          :class="compact ? 'w-6 h-6' : 'w-8 h-8'"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path
            stroke-linecap="round"
            stroke-linejoin="round"
            stroke-width="1.5"
            :d="icon"
          />
        </svg>
      </slot>
    </div>

    <h3
      class="font-semibold text-text-primary mb-1"
      :class="compact ? 'text-base' : 'text-lg'"
    >
      <slot name="title">{{ title }}</slot>
    </h3>

    <p
      class="max-w-sm text-text-secondary"
      :class="compact ? 'text-sm' : 'text-base'"
    >
      <slot name="description">{{ description }}</slot>
    </p>

    <button
      v-if="actionText || $slots.action"
      class="mt-4 px-4 py-2 text-sm font-medium text-accent-primary bg-accent-primary/10 hover:bg-accent-primary/20 rounded-lg transition-colors focus:outline-none focus:ring-2 focus:ring-accent-primary/50"
      @click="emit('action')"
    >
      <slot name="action">{{ actionText }}</slot>
    </button>
  </div>
</template>
