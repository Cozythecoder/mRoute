<script setup lang="ts">
import {
  ComboboxRoot,
  ComboboxInput,
  ComboboxAnchor,
  ComboboxContent,
  ComboboxViewport,
  ComboboxItem,
  ComboboxItemIndicator,
  ComboboxSeparator,
  ComboboxEmpty,
  PopoverRoot,
  PopoverTrigger,
  PopoverContent,
  PopoverAnchor,
  ListboxRoot,
  ListboxContent,
  ListboxItem,
  ListboxItemIndicator,
} from 'reka-ui'
import { ref, computed, watch } from 'vue'

interface Props {
  modelValue: string
  placeholder?: string
  loading?: boolean
  suggestions?: string[]
}

const props = withDefaults(defineProps<Props>(), {
  placeholder: 'Search...',
  loading: false,
  suggestions: () => [],
})

const emit = defineEmits<{
  'update:modelValue': [value: string]
  clear: []
  focus: []
  blur: []
  submit: []
  'select-suggestion': [value: string]
}>()

const inputValue = computed({
  get: () => props.modelValue,
  set: (val) => emit('update:modelValue', val),
})

const inputRef = ref<HTMLInputElement | null>(null)
const showSuggestions = ref(false)
const hasFocus = ref(false)

function handleFocus() {
  hasFocus.value = true
  showSuggestions.value = props.suggestions.length > 0 && props.modelValue.length > 0
  emit('focus')
}

function handleBlur() {
  hasFocus.value = false
  // Delay hiding suggestions to allow click events
  setTimeout(() => {
    showSuggestions.value = false
  }, 150)
  emit('blur')
}

function handleClear() {
  inputValue.value = ''
  emit('clear')
  inputRef.value?.focus()
}

function handleKeydown(event: KeyboardEvent) {
  if (event.key === 'Enter') {
    emit('submit')
  } else if (event.key === 'Escape') {
    showSuggestions.value = false
    inputRef.value?.blur()
  }
}

function selectSuggestion(suggestion: string) {
  inputValue.value = suggestion
  showSuggestions.value = false
  emit('select-suggestion', suggestion)
  emit('submit')
}

// Watch for external changes to suggestions
watch(() => props.suggestions, (newSuggestions) => {
  showSuggestions.value = newSuggestions.length > 0 && hasFocus.value && props.modelValue.length > 0
})

defineExpose({
  focus: () => inputRef.value?.focus(),
  blur: () => inputRef.value?.blur(),
  input: inputRef,
})
</script>

<template>
  <div class="relative">
    <ComboboxRoot
      v-model="inputValue"
      class="w-full"
    >
      <ComboboxAnchor class="relative flex items-center">
        <!-- Search Icon -->
        <span class="absolute left-3 text-text-tertiary pointer-events-none">
          <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
        </span>

        <!-- Input -->
        <ComboboxInput
          ref="inputRef"
          :placeholder="placeholder"
          class="w-full pl-10 pr-10 py-3 bg-surface-tertiary/50 border border-border rounded-lg text-text-primary placeholder:text-text-tertiary focus:outline-none focus:ring-2 focus:ring-accent-primary/50 focus:border-accent-primary transition-all"
          @focus="handleFocus"
          @blur="handleBlur"
          @keydown="handleKeydown"
        />

        <!-- Clear Button / Loading Spinner -->
        <div class="absolute right-3 flex items-center gap-2">
          <!-- Loading Spinner -->
          <svg
            v-if="loading"
            class="w-4 h-4 animate-spin text-text-tertiary"
            fill="none"
            viewBox="0 0 24 24"
          >
            <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
            <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
          </svg>

          <!-- Clear Button -->
          <button
            v-else-if="modelValue"
            class="p-1 rounded-md text-text-tertiary hover:text-text-primary hover:bg-surface-tertiary transition-colors"
            @click.prevent="handleClear"
          >
            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
      </ComboboxAnchor>

      <!-- Autocomplete Suggestions -->
      <ComboboxContent
        v-if="showSuggestions && suggestions.length > 0"
        class="absolute z-50 w-full mt-1 p-1 bg-surface-secondary border border-border rounded-lg shadow-xl max-h-60 overflow-y-auto"
      >
        <ComboboxViewport>
          <ComboboxEmpty class="px-3 py-2 text-sm text-text-tertiary">
            No suggestions
          </ComboboxEmpty>

          <ComboboxItem
            v-for="suggestion in suggestions"
            :key="suggestion"
            :value="suggestion"
            class="flex items-center justify-between px-3 py-2 text-sm rounded-md cursor-pointer text-text-secondary hover:bg-surface-tertiary hover:text-text-primary data-[highlighted]:bg-surface-tertiary data-[highlighted]:text-text-primary transition-colors"
            @click="selectSuggestion(suggestion)"
          >
            <span class="flex items-center gap-2">
              <svg class="w-4 h-4 text-text-tertiary" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              {{ suggestion }}
            </span>
            <ComboboxItemIndicator class="text-accent-primary">
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
              </svg>
            </ComboboxItemIndicator>
          </ComboboxItem>
        </ComboboxViewport>
      </ComboboxContent>
    </ComboboxRoot>
  </div>
</template>
