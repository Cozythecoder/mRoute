<script setup lang="ts">
import { ref, computed } from 'vue'
import {
  SelectRoot,
  SelectContent,
  SelectItem,
  SelectItemIndicator,
  SelectItemText,
  SelectTrigger,
  SelectValue,
  SelectGroup,
  SelectLabel,
  SelectSeparator,
  SelectPortal
} from 'reka-ui'

interface SelectOption {
  value: string
  label: string
  disabled?: boolean
  group?: string
}

interface SelectGroup {
  label: string
  options: SelectOption[]
}

interface Props {
  modelValue?: string
  options: SelectOption[]
  groups?: SelectGroup[]
  placeholder?: string
  label?: string
  description?: string
  error?: string
  disabled?: boolean
  required?: boolean
  size?: 'sm' | 'md' | 'lg'
}

const props = withDefaults(defineProps<Props>(), {
  placeholder: 'Select an option...',
  size: 'md'
})

const emit = defineEmits<{
  'update:modelValue': [value: string]
}>()

const open = ref(false)

const selectedLabel = computed(() => {
  const allOptions = props.groups
    ? props.groups.flatMap(g => g.options)
    : props.options
  const option = allOptions.find(opt => opt.value === props.modelValue)
  return option?.label || ''
})

const handleUpdate = (value: string) => {
  emit('update:modelValue', value)
}

const sizeClasses = {
  sm: 'px-3 py-1.5 text-xs min-h-[32px]',
  md: 'px-4 py-2 text-sm min-h-[40px]',
  lg: 'px-4 py-2.5 text-base min-h-[48px]'
}
</script>

<template>
  <div class="w-full">
    <!-- Label -->
    <label v-if="label" class="block text-sm font-medium text-slate-200 mb-1.5">
      {{ label }}
      <span v-if="required" class="text-red-400 ml-0.5">*</span>
    </label>

    <SelectRoot
      :model-value="modelValue"
      :disabled="disabled"
      @update:model-value="handleUpdate"
    >
      <!-- Trigger Button -->
      <SelectTrigger
        :class="[
          'w-full flex items-center justify-between gap-2 rounded-lg transition-all duration-200',
          'bg-white/[0.03] backdrop-blur-sm border border-white/[0.08]',
          'text-slate-100',
          'focus:outline-none focus:border-cyan-500/50 focus:bg-white/[0.05]',
          'focus:shadow-[0_0_20px_rgba(6,182,212,0.15)]',
          'hover:border-white/[0.12]',
          'disabled:opacity-50 disabled:cursor-not-allowed',
          'data-[state=open]:border-cyan-500/50 data-[state=open]:shadow-[0_0_20px_rgba(6,182,212,0.15)]',
          error ? 'border-red-500/50' : '',
          sizeClasses[size]
        ]"
      >
        <SelectValue :placeholder="placeholder" class="flex-1 text-left truncate">
          {{ selectedLabel }}
        </SelectValue>
        <svg
          class="w-4 h-4 text-slate-500 transition-transform duration-200 shrink-0"
          :class="{ 'rotate-180': open }"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7" />
        </svg>
      </SelectTrigger>

      <!-- Dropdown Content -->
      <SelectPortal>
        <SelectContent
          :class="[
            'z-50 min-w-[var(--reka-select-trigger-width)] max-h-60 overflow-auto',
            'rounded-lg border border-white/[0.08]',
            'bg-slate-900/95 backdrop-blur-xl',
            'shadow-2xl shadow-black/50',
            'animate-scale-in'
          ]"
          position="popper"
          :side-offset="4"
          align="start"
        >
          <div class="p-1">
            <!-- Flat Options -->
            <template v-if="!groups">
              <SelectItem
                v-for="option in options"
                :key="option.value"
                :value="option.value"
                :disabled="option.disabled"
                :class="[
                  'relative flex items-center px-3 py-2 rounded-md text-sm cursor-pointer',
                  'text-slate-300 hover:text-slate-100',
                  'hover:bg-white/[0.05]',
                  'focus:outline-none focus:bg-white/[0.05]',
                  'data-[disabled]:opacity-40 data-[disabled]:cursor-not-allowed',
                  'data-[state=checked]:bg-cyan-500/10 data-[state=checked]:text-cyan-400',
                  'transition-colors duration-150'
                ]"
              >
                <SelectItemText class="flex-1">{{ option.label }}</SelectItemText>
                <SelectItemIndicator class="ml-2 text-cyan-400">
                  <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
                  </svg>
                </SelectItemIndicator>
              </SelectItem>
            </template>

            <!-- Grouped Options -->
            <template v-else>
              <template v-for="(group, groupIndex) in groups" :key="group.label">
                <SelectGroup>
                  <SelectLabel
                    :class="[
                      'px-3 py-1.5 text-xs font-semibold text-slate-500 uppercase tracking-wider',
                      groupIndex > 0 ? 'mt-2' : ''
                    ]"
                  >
                    {{ group.label }}
                  </SelectLabel>
                  <SelectItem
                    v-for="option in group.options"
                    :key="option.value"
                    :value="option.value"
                    :disabled="option.disabled"
                    :class="[
                      'relative flex items-center px-3 py-2 rounded-md text-sm cursor-pointer',
                      'text-slate-300 hover:text-slate-100',
                      'hover:bg-white/[0.05]',
                      'focus:outline-none focus:bg-white/[0.05]',
                      'data-[disabled]:opacity-40 data-[disabled]:cursor-not-allowed',
                      'data-[state=checked]:bg-cyan-500/10 data-[state=checked]:text-cyan-400',
                      'transition-colors duration-150'
                    ]"
                  >
                    <SelectItemText class="flex-1">{{ option.label }}</SelectItemText>
                    <SelectItemIndicator class="ml-2 text-cyan-400">
                      <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
                      </svg>
                    </SelectItemIndicator>
                  </SelectItem>
                </SelectGroup>
                <SelectSeparator
                  v-if="groupIndex < groups.length - 1"
                  class="h-px bg-white/[0.08] my-1"
                />
              </template>
            </template>
          </div>
        </SelectContent>
      </SelectPortal>
    </SelectRoot>

    <!-- Description -->
    <p v-if="description && !error" class="mt-1.5 text-xs text-slate-500">
      {{ description }}
    </p>

    <!-- Error -->
    <p v-if="error" class="mt-1.5 text-xs text-red-400 flex items-center gap-1">
      <svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4m0 4h.01" />
      </svg>
      {{ error }}
    </p>
  </div>
</template>
