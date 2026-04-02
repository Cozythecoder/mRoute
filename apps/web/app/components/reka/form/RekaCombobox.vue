<script setup lang="ts">
import {
  ComboboxAnchor,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxGroup,
  ComboboxInput,
  ComboboxItem,
  ComboboxItemIndicator,
  ComboboxLabel,
  ComboboxRoot,
  ComboboxTrigger,
  ComboboxViewport,
  type ComboboxRootEmits,
  type ComboboxRootProps,
} from 'reka-ui'
import { useVModel } from '@vueuse/core'
import { computed, ref } from 'vue'

interface Option {
  value: string
  label: string
  disabled?: boolean
  icon?: string
}

interface Group {
  label: string
  options: Option[]
}

interface Props extends ComboboxRootProps {
  options: Option[] | Group[]
  placeholder?: string
  searchPlaceholder?: string
  emptyText?: string
  groups?: boolean
  loading?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  placeholder: 'Select an option...',
  searchPlaceholder: 'Search...',
  emptyText: 'No results found',
  groups: false,
  loading: false,
})

const emit = defineEmits<ComboboxRootEmits>()

const modelValue = useVModel(props, 'modelValue', emit, {
  passive: true,
  defaultValue: props.defaultValue,
})

const open = ref(false)
const searchQuery = ref('')

const flatOptions = computed<Option[]>(() => {
  if (!props.groups) return props.options as Option[]
  return (props.options as Group[]).flatMap(g => g.options)
})

const groupedOptions = computed<Group[]>(() => (
  props.groups ? props.options as Group[] : []
))

const selectedLabel = computed(() => {
  const value = modelValue.value
  if (!value) return ''
  const option = flatOptions.value.find(o => o.value === value)
  return option?.label || value
})

const filterOptions = (options: Option[]) => {
  if (!searchQuery.value) return options
  const query = searchQuery.value.toLowerCase()
  return options.filter(o =>
    o.label.toLowerCase().includes(query) ||
    o.value.toLowerCase().includes(query)
  )
}
</script>

<template>
  <ComboboxRoot
    v-model="modelValue"
    v-model:open="open"
    v-model:search-term="searchQuery"
    :disabled="disabled"
    :required="required"
    :name="name"
    :multiple="multiple"
    :as-child="asChild"
    class="relative"
  >
    <ComboboxAnchor
      :class="[
        'flex w-full items-center justify-between gap-2',
        'px-3 py-2 rounded-lg',
        'bg-surface-secondary border border-border',
        'text-sm text-text-primary',
        'transition-all duration-200',
        'hover:border-text-tertiary',
        'data-[state=open]:border-accent-primary data-[state=open]:bg-surface-tertiary',
        'focus-within:border-accent-primary focus-within:bg-surface-tertiary',
        'disabled:opacity-50 disabled:cursor-not-allowed',
      ]"
    >
      <span v-if="selectedLabel" class="flex-1 truncate">
        {{ selectedLabel }}
      </span>
      <span v-else class="flex-1 text-text-tertiary">
        {{ placeholder }}
      </span>

      <ComboboxTrigger
        :class="[
          'flex items-center justify-center p-1 rounded',
          'text-text-tertiary hover:text-text-primary',
          'transition-colors duration-200',
        ]"
      >
        <svg
          v-if="loading"
          class="h-4 w-4 animate-spin"
          fill="none"
          viewBox="0 0 24 24"
        >
          <circle
            class="opacity-25"
            cx="12"
            cy="12"
            r="10"
            stroke="currentColor"
            stroke-width="4"
          />
          <path
            class="opacity-75"
            fill="currentColor"
            d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
          />
        </svg>
        <svg
          v-else
          class="h-4 w-4 transition-transform duration-200"
          :class="open && 'rotate-180'"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          stroke-width="2"
        >
          <path
            stroke-linecap="round"
            stroke-linejoin="round"
            d="M19 9l-7 7-7-7"
          />
        </svg>
      </ComboboxTrigger>
    </ComboboxAnchor>

    <ComboboxContent
      :class="[
        'absolute z-50 w-full mt-1',
        'bg-surface-secondary border border-border rounded-lg',
        'shadow-lg shadow-black/20',
        'overflow-hidden',
        'animate-scale-in',
      ]"
      position="popper"
      :side-offset="4"
    >
      <div class="p-2 border-b border-border">
        <ComboboxInput
          :placeholder="searchPlaceholder"
          :class="[
            'w-full px-3 py-2 rounded-md',
            'bg-surface-tertiary border border-border',
            'text-sm text-text-primary placeholder:text-text-tertiary',
            'transition-all duration-200',
            'focus:outline-none focus:border-accent-primary',
          ]"
        />
      </div>

      <ComboboxViewport class="max-h-60 overflow-auto p-1 scrollbar-thin">
        <ComboboxEmpty class="px-3 py-8 text-sm text-text-tertiary text-center">
          {{ emptyText }}
        </ComboboxEmpty>

        <template v-if="!groups">
          <ComboboxItem
            v-for="option in filterOptions(options as Option[])"
            :key="option.value"
            :value="option.value"
            :disabled="option.disabled"
            :class="[
              'relative flex items-center gap-2',
              'px-3 py-2 rounded-md',
              'text-sm text-text-primary',
              'cursor-pointer select-none',
              'transition-colors duration-200',
              'data-[highlighted]:bg-surface-tertiary data-[highlighted]:text-text-primary',
              'data-[state=checked]:bg-accent-primary/10 data-[state=checked]:text-accent-primary',
              'disabled:opacity-50 disabled:cursor-not-allowed',
            ]"
          >
            <ComboboxItemIndicator
              :class="[
                'flex items-center justify-center w-4 h-4 rounded-sm',
                'bg-accent-primary text-surface-primary',
              ]"
            >
              <svg class="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="3">
                <path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7" />
              </svg>
            </ComboboxItemIndicator>
            <span v-else class="w-4 h-4 rounded-sm border border-border" />
            <span class="flex-1">{{ option.label }}</span>
          </ComboboxItem>
        </template>

        <template v-else>
          <ComboboxGroup
            v-for="group in groupedOptions"
            :key="group.label"
          >
            <ComboboxLabel
              class="px-3 py-1.5 text-xs font-semibold text-text-tertiary uppercase tracking-wider"
            >
              {{ group.label }}
            </ComboboxLabel>

            <ComboboxItem
              v-for="option in filterOptions(group.options)"
              :key="option.value"
              :value="option.value"
              :disabled="option.disabled"
              :class="[
                'relative flex items-center gap-2',
                'px-3 py-2 rounded-md ml-2',
                'text-sm text-text-primary',
                'cursor-pointer select-none',
                'transition-colors duration-200',
                'data-[highlighted]:bg-surface-tertiary data-[highlighted]:text-text-primary',
                'data-[state=checked]:bg-accent-primary/10 data-[state=checked]:text-accent-primary',
                'disabled:opacity-50 disabled:cursor-not-allowed',
              ]"
            >
              <ComboboxItemIndicator
                :class="[
                  'flex items-center justify-center w-4 h-4 rounded-sm',
                  'bg-accent-primary text-surface-primary',
                ]"
              >
                <svg class="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="3">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7" />
                </svg>
              </ComboboxItemIndicator>
              <span v-else class="w-4 h-4 rounded-sm border border-border" />
              <span class="flex-1">{{ option.label }}</span>
            </ComboboxItem>
          </ComboboxGroup>
        </template>
      </ComboboxViewport>
    </ComboboxContent>
  </ComboboxRoot>
</template>
