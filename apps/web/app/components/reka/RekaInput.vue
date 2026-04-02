<script setup lang="ts">
import { ref, watch, computed, useSlots } from 'vue'
import { Primitive, type PrimitiveProps } from 'reka-ui'

interface Props extends PrimitiveProps {
  modelValue?: string
  type?: 'text' | 'email' | 'password' | 'number' | 'search' | 'url'
  placeholder?: string
  label?: string
  description?: string
  error?: string
  disabled?: boolean
  required?: boolean
  size?: 'sm' | 'md' | 'lg'
}

const props = withDefaults(defineProps<Props>(), {
  type: 'text',
  as: 'input',
  size: 'md'
})

const emit = defineEmits<{
  'update:modelValue': [value: string]
  blur: [event: FocusEvent]
  focus: [event: FocusEvent]
  keydown: [event: KeyboardEvent]
}>()

const inputRef = ref<HTMLInputElement | null>(null)
const slots = useSlots()

const sizeClasses = {
  sm: 'px-3 py-1.5 text-xs',
  md: 'px-4 py-2 text-sm',
  lg: 'px-4 py-2.5 text-base'
}

const iconSizeClasses = {
  sm: 'w-4 h-4',
  md: 'w-4 h-4',
  lg: 'w-5 h-5'
}

const hasIconLeft = computed(() => !!slots.iconLeft)
const hasIconRight = computed(() => !!slots.iconRight || !!props.error)

const handleInput = (event: Event) => {
  const target = event.target as HTMLInputElement
  emit('update:modelValue', target.value)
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
  if (inputRef.value && inputRef.value.value !== newValue) {
    inputRef.value.value = newValue || ''
  }
})

defineExpose({
  focus: () => inputRef.value?.focus(),
  blur: () => inputRef.value?.blur(),
  input: inputRef
})
</script>

<template>
  <div class="w-full">
    <!-- Label -->
    <label v-if="label" class="block text-sm font-medium text-slate-200 mb-1.5">
      {{ label }}
      <span v-if="required" class="text-red-400 ml-0.5">*</span>
    </label>

    <div class="relative group">
      <!-- Left Icon Slot -->
      <span
        v-if="hasIconLeft"
        class="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none transition-colors duration-200 group-focus-within:text-cyan-400"
        :class="iconSizeClasses[size]"
      >
        <slot name="iconLeft" />
      </span>

      <!-- Input -->
      <Primitive
        :as="as"
        ref="inputRef"
        :type="type"
        :value="modelValue"
        :placeholder="placeholder"
        :disabled="disabled"
        :required="required"
        :class="[
          'w-full rounded-lg transition-all duration-200',
          'bg-white/[0.03] backdrop-blur-sm',
          'border border-white/[0.08]',
          'placeholder:text-slate-500',
          'text-slate-100',
          'focus:outline-none focus:border-cyan-500/50 focus:bg-white/[0.05]',
          'focus:shadow-[0_0_20px_rgba(6,182,212,0.15)]',
          'hover:border-white/[0.12]',
          'disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:border-white/[0.08]',
          error ? 'border-red-500/50 focus:border-red-500/50 focus:shadow-[0_0_20px_rgba(248,113,113,0.15)]' : '',
          hasIconLeft ? 'pl-10' : '',
          hasIconRight ? 'pr-10' : '',
          sizeClasses[size]
        ]"
        @input="handleInput"
        @blur="handleBlur"
        @focus="handleFocus"
        @keydown="handleKeydown"
      />

      <!-- Right Icon / Error Indicator -->
      <span
        v-if="hasIconRight"
        class="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
        :class="[iconSizeClasses[size], error ? 'text-red-400' : 'text-slate-500 group-focus-within:text-cyan-400']"
      >
        <slot v-if="!error" name="iconRight" />
        <svg v-else class="w-full h-full" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
      </span>
    </div>

    <!-- Description -->
    <p v-if="description && !error" class="mt-1.5 text-xs text-slate-500">
      {{ description }}
    </p>

    <!-- Error Message -->
    <p v-if="error" class="mt-1.5 text-xs text-red-400 flex items-center gap-1">
      <svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4m0 4h.01" />
      </svg>
      {{ error }}
    </p>
  </div>
</template>
