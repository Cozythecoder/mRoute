<script setup lang="ts">
import { ref, watch, computed } from 'vue'
import { Primitive, type PrimitiveProps } from 'reka-ui'

interface Props extends PrimitiveProps {
  modelValue?: string
  placeholder?: string
  label?: string
  description?: string
  error?: string
  disabled?: boolean
  required?: boolean
  rows?: number
  maxRows?: number
  resize?: 'none' | 'vertical' | 'horizontal' | 'both'
  autoResize?: boolean
  maxLength?: number
  showCounter?: boolean
  size?: 'sm' | 'md' | 'lg'
}

const props = withDefaults(defineProps<Props>(), {
  as: 'textarea',
  rows: 4,
  resize: 'vertical',
  autoResize: false,
  showCounter: false,
  size: 'md'
})

const emit = defineEmits<{
  'update:modelValue': [value: string]
  blur: [event: FocusEvent]
  focus: [event: FocusEvent]
  keydown: [event: KeyboardEvent]
}>()

const textareaRef = ref<HTMLTextAreaElement | null>(null)

const sizeClasses = {
  sm: 'px-3 py-2 text-xs',
  md: 'px-4 py-3 text-sm',
  lg: 'px-4 py-3 text-base'
}

const resizeClasses = {
  none: 'resize-none',
  vertical: 'resize-y',
  horizontal: 'resize-x',
  both: 'resize'
}

const characterCount = computed(() => props.modelValue?.length || 0)
const isNearLimit = computed(() => props.maxLength && characterCount.value > props.maxLength * 0.9)
const isOverLimit = computed(() => props.maxLength && characterCount.value > props.maxLength)

const handleInput = (event: Event) => {
  const target = event.target as HTMLTextAreaElement
  emit('update:modelValue', target.value)

  // Auto-resize
  if (props.autoResize && textareaRef.value) {
    textareaRef.value.style.height = 'auto'
    const newHeight = textareaRef.value.scrollHeight
    textareaRef.value.style.height = `${newHeight}px`
  }
}

const handleBlur = (event: FocusEvent) => {
  emit('blur', event)
}

const handleFocus = (event: FocusEvent) => {
  emit('focus', event)
}

const handleKeydown = (event: KeyboardEvent) => {
  emit('keydown', event)
}

watch(() => props.modelValue, (newValue) => {
  if (textareaRef.value && textareaRef.value.value !== newValue) {
    textareaRef.value.value = newValue || ''
    // Recalculate height if autoResize is enabled
    if (props.autoResize && textareaRef.value) {
      textareaRef.value.style.height = 'auto'
      const newHeight = textareaRef.value.scrollHeight
      textareaRef.value.style.height = `${newHeight}px`
    }
  }
})

defineExpose({
  focus: () => textareaRef.value?.focus(),
  blur: () => textareaRef.value?.blur(),
  textarea: textareaRef
})
</script>

<template>
  <div class="w-full">
    <!-- Label -->
    <label v-if="label" class="block text-sm font-medium text-slate-200 mb-1.5">
      {{ label }}
      <span v-if="required" class="text-red-400 ml-0.5">*</span>
    </label>

    <div class="relative">
      <Primitive
        :as="as"
        ref="textareaRef"
        :value="modelValue"
        :placeholder="placeholder"
        :disabled="disabled"
        :required="required"
        :rows="rows"
        :maxlength="maxLength"
        :class="[
          'w-full rounded-lg transition-all duration-200',
          'bg-white/[0.03] backdrop-blur-sm',
          'border border-white/[0.08]',
          'placeholder:text-slate-500',
          'text-slate-100',
          'focus:outline-none focus:border-cyan-500/50 focus:bg-white/[0.05]',
          'focus:shadow-[0_0_20px_rgba(6,182,212,0.15)]',
          'hover:border-white/[0.12]',
          'disabled:opacity-50 disabled:cursor-not-allowed',
          error || isOverLimit ? 'border-red-500/50 focus:border-red-500/50 focus:shadow-[0_0_20px_rgba(248,113,113,0.15)]' : '',
          resizeClasses[resize],
          sizeClasses[size]
        ]"
        @input="handleInput"
        @blur="handleBlur"
        @focus="handleFocus"
        @keydown="handleKeydown"
      />
    </div>

    <!-- Footer with description and/or counter -->
    <div class="mt-1.5 flex items-center justify-between">
      <!-- Description -->
      <p v-if="description && !error" class="text-xs text-slate-500">
        {{ description }}
      </p>

      <!-- Error -->
      <p v-if="error" class="text-xs text-red-400 flex items-center gap-1">
        <svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4m0 4h.01" />
        </svg>
        {{ error }}
      </p>

      <!-- Character Counter -->
      <p
        v-if="showCounter && maxLength"
        class="text-xs ml-auto"
        :class="[
          isOverLimit ? 'text-red-400' :
          isNearLimit ? 'text-amber-400' :
          'text-slate-500'
        ]"
      >
        {{ characterCount }} / {{ maxLength }}
      </p>
      <p
        v-else-if="showCounter"
        class="text-xs text-slate-500 ml-auto"
      >
        {{ characterCount }}
      </p>
    </div>
  </div>
</template>
