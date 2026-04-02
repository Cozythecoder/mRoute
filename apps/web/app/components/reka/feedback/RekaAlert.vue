<script setup lang="ts">
import { ref } from 'vue'

export type AlertVariant = 'info' | 'success' | 'warning' | 'error'

interface Props {
  title?: string
  description?: string
  variant?: AlertVariant
  dismissible?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  variant: 'info',
  dismissible: false,
})

const emit = defineEmits<{
  dismiss: []
}>()

const isVisible = ref(true)

const handleDismiss = () => {
  isVisible.value = false
  emit('dismiss')
}

const variantStyles: Record<AlertVariant, string> = {
  info: 'bg-[#06b6d4]/10 border-[#06b6d4] text-[#06b6d4]',
  success: 'bg-[#10b981]/10 border-[#10b981] text-[#10b981]',
  warning: 'bg-[#f59e0b]/10 border-[#f59e0b] text-[#f59e0b]',
  error: 'bg-[#ef4444]/10 border-[#ef4444] text-[#ef4444]',
}

const iconMap: Record<AlertVariant, string> = {
  info: 'i-lucide-info',
  success: 'i-lucide-check-circle',
  warning: 'i-lucide-alert-triangle',
  error: 'i-lucide-x-circle',
}
</script>

<template>
  <div
    v-if="isVisible"
    :class="[
      'relative flex items-start gap-3 rounded-lg border p-4',
      variantStyles[variant],
    ]"
    role="alert"
  >
    <div :class="['h-5 w-5 shrink-0 mt-0.5', iconMap[variant]]" />

    <div class="flex-1 min-w-0">
      <div
        v-if="title"
        class="text-sm font-semibold"
      >
        {{ title }}
      </div>
      <div
        v-if="description"
        :class="['text-sm opacity-90', title && 'mt-1']"
      >
        {{ description }}
      </div>
      <slot />
    </div>

    <button
      v-if="dismissible"
      type="button"
      class="absolute right-2 top-2 rounded p-1.5 hover:bg-black/10 transition-colors"
      aria-label="Dismiss"
      @click="handleDismiss"
    >
      <div class="i-lucide-x h-4 w-4" />
    </button>
  </div>
</template>
