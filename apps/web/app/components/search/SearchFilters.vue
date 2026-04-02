<script setup lang="ts">
import {
  TagsInputRoot,
  TagsInputInput,
  TagsInputItem,
  TagsInputItemText,
  TagsInputItemDelete,
  PopoverRoot,
  PopoverTrigger,
  PopoverContent,
  PopoverAnchor,
  ListboxRoot,
  ListboxContent,
  ListboxItem,
  ListboxItemIndicator,
  Separator,
  SwitchRoot,
  SwitchThumb,
  CheckboxRoot,
  CheckboxIndicator,
} from 'reka-ui'
import { ref, computed, watch } from 'vue'

type SearchType = 'files' | 'content' | 'transcript' | 'tools'

interface FilterOption {
  value: string
  label: string
  icon?: string
  type?: 'include' | 'exclude'
}

interface FilterGroup {
  id: string
  label: string
  options: FilterOption[]
}

interface Props {
  modelValue: string[]
  type: SearchType
}

const props = defineProps<Props>()

const emit = defineEmits<{
  'update:modelValue': [value: string[]]
}>()

const filtersOpen = ref(false)
const searchTerm = ref('')

// Available filters based on search type
const filterGroups = computed<FilterGroup[]>(() => {
  const groups: Record<SearchType, FilterGroup[]> = {
    files: [
      {
        id: 'extensions',
        label: 'File Extensions',
        options: [
          { value: 'ext:ts', label: 'TypeScript', icon: 'M10 20l4-16m4 4l4 4-4 4M6 16l-4-4 4-4' },
          { value: 'ext:js', label: 'JavaScript', icon: 'M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z' },
          { value: 'ext:vue', label: 'Vue', icon: 'M14 10l-2 1m0 0l-2-1m2 1v2.5M20 7l-2 1m2-1l-2-1m2 1v2.5M14 4l-2-1-2 1M4 7l2-1M4 7l2 1M4 7v2.5M12 21l-2-1m2 1l2-1m-2 1v-2.5M6 18l-2-1v-2.5M18 18l2-1v-2.5' },
          { value: 'ext:json', label: 'JSON', icon: 'M10 20l4-16m4 4l4 4-4 4M6 16l-4-4 4-4' },
          { value: 'ext:md', label: 'Markdown', icon: 'M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z' },
        ],
      },
      {
        id: 'directories',
        label: 'Directories',
        options: [
          { value: 'dir:src', label: 'Source (src/)' },
          { value: 'dir:test', label: 'Tests (test/)' },
          { value: 'dir:components', label: 'Components' },
          { value: 'dir:pages', label: 'Pages' },
        ],
      },
    ],
    content: [
      {
        id: 'case',
        label: 'Case Sensitivity',
        options: [
          { value: 'case:sensitive', label: 'Case Sensitive' },
          { value: 'case:insensitive', label: 'Case Insensitive' },
        ],
      },
      {
        id: 'context',
        label: 'Context Lines',
        options: [
          { value: 'context:0', label: 'No Context' },
          { value: 'context:2', label: '2 Lines' },
          { value: 'context:5', label: '5 Lines' },
          { value: 'context:10', label: '10 Lines' },
        ],
      },
    ],
    transcript: [
      {
        id: 'role',
        label: 'Message Role',
        options: [
          { value: 'role:user', label: 'User' },
          { value: 'role:assistant', label: 'Assistant' },
          { value: 'role:system', label: 'System' },
          { value: 'role:tool', label: 'Tool' },
        ],
      },
      {
        id: 'time',
        label: 'Time Range',
        options: [
          { value: 'time:today', label: 'Today' },
          { value: 'time:week', label: 'This Week' },
          { value: 'time:month', label: 'This Month' },
        ],
      },
    ],
    tools: [
      {
        id: 'category',
        label: 'Category',
        options: [
          { value: 'cat:core', label: 'Core' },
          { value: 'cat:utility', label: 'Utility' },
          { value: 'cat:file', label: 'File Operations' },
          { value: 'cat:git', label: 'Git' },
          { value: 'cat:mcp', label: 'MCP' },
        ],
      },
    ],
  }

  return groups[props.type] || []
})

const allOptions = computed(() => {
  return filterGroups.value.flatMap(group => group.options)
})

const filteredOptions = computed(() => {
  if (!searchTerm.value) return allOptions.value
  const term = searchTerm.value.toLowerCase()
  return allOptions.value.filter(opt =>
    opt.label.toLowerCase().includes(term) ||
    opt.value.toLowerCase().includes(term)
  )
})

function toggleFilter(value: string) {
  const current = [...props.modelValue]
  const index = current.indexOf(value)
  if (index > -1) {
    current.splice(index, 1)
  } else {
    current.push(value)
  }
  emit('update:modelValue', current)
}

function removeFilter(value: string) {
  const current = props.modelValue.filter(v => v !== value)
  emit('update:modelValue', current)
}

function clearFilters() {
  emit('update:modelValue', [])
}

const hasActiveFilters = computed(() => props.modelValue.length > 0)
</script>

<template>
  <div class="flex flex-col gap-2">
    <!-- Active Filters Tags -->
    <div v-if="hasActiveFilters" class="flex items-center gap-2 flex-wrap">
      <TagsInputRoot
        :model-value="modelValue"
        class="flex flex-wrap gap-1.5"
      >
        <TagsInputItem
          v-for="filter in modelValue"
          :key="filter"
          :value="filter"
          class="inline-flex items-center gap-1 px-2 py-1 text-xs rounded-full bg-accent-primary/10 text-accent-primary border border-accent-primary/20"
        >
          <TagsInputItemText>{{ filter }}</TagsInputItemText>
          <TagsInputItemDelete
            class="p-0.5 hover:bg-accent-primary/20 rounded transition-colors cursor-pointer"
            @click="removeFilter(filter)"
          >
            <svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </TagsInputItemDelete>
        </TagsInputItem>
      </TagsInputRoot>

      <button
        class="text-xs text-text-tertiary hover:text-status-error transition-colors"
        @click="clearFilters"
      >
        Clear all
      </button>
    </div>

    <!-- Filter Popover -->
    <PopoverRoot v-model:open="filtersOpen">
      <PopoverTrigger as-child>
        <button
          class="inline-flex items-center gap-2 text-xs text-text-secondary hover:text-text-primary transition-colors"
          :class="{ 'text-accent-primary': hasActiveFilters }"
        >
          <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z" />
          </svg>
          <span v-if="hasActiveFilters">{{ modelValue.length }} filters</span>
          <span v-else>Add filters</span>
        </button>
      </PopoverTrigger>

      <PopoverContent
        align="start"
        class="w-64 bg-surface-secondary border border-border rounded-lg shadow-xl z-50"
      >
        <!-- Search in filters -->
        <div class="p-3 border-b border-border">
          <div class="relative">
            <svg class="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-text-tertiary" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
            <input
              v-model="searchTerm"
              type="text"
              placeholder="Search filters..."
              class="w-full pl-9 pr-3 py-1.5 text-sm bg-surface-tertiary/50 border border-border rounded-md text-text-primary placeholder:text-text-tertiary focus:outline-none focus:border-accent-primary"
            >
          </div>
        </div>

        <!-- Filter Groups -->
        <div class="max-h-64 overflow-y-auto scrollbar-thin">
          <div
            v-for="(group, groupIndex) in filterGroups"
            :key="group.id"
          >
            <div class="px-3 py-2 text-xs font-semibold text-text-secondary uppercase tracking-wider">
              {{ group.label }}
            </div>

            <ListboxRoot class="px-2 pb-2">
              <ListboxContent class="space-y-0.5">
                <ListboxItem
                  v-for="option in group.options.filter(opt =>
                    !searchTerm ||
                    opt.label.toLowerCase().includes(searchTerm.toLowerCase()) ||
                    opt.value.toLowerCase().includes(searchTerm.toLowerCase())
                  )"
                  :key="option.value"
                  :value="option.value"
                  class="flex items-center gap-2 px-2 py-1.5 text-sm rounded-md cursor-pointer text-text-secondary hover:bg-surface-tertiary/50 transition-colors"
                  :class="{ 'bg-accent-primary/10 text-accent-primary': modelValue.includes(option.value) }"
                  @click="toggleFilter(option.value)"
                >
                  <CheckboxRoot
                    :checked="modelValue.includes(option.value)"
                    class="flex items-center justify-center w-4 h-4 rounded border border-border bg-surface-tertiary data-[state=checked]:bg-accent-primary data-[state=checked]:border-accent-primary transition-colors"
                  >
                    <CheckboxIndicator class="text-surface-primary">
                      <svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M5 13l4 4L19 7" />
                      </svg>
                    </CheckboxIndicator>
                  </CheckboxRoot>

                  <svg
                    v-if="option.icon"
                    class="w-4 h-4"
                    :class="modelValue.includes(option.value) ? 'text-accent-primary' : 'text-text-tertiary'"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" :d="option.icon" />
                  </svg>

                  <span>{{ option.label }}</span>

                  <ListboxItemIndicator class="ml-auto text-accent-primary">
                    <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
                    </svg>
                  </ListboxItemIndicator>
                </ListboxItem>
              </ListboxContent>
            </ListboxRoot>

            <Separator v-if="groupIndex < filterGroups.length - 1" class="h-px bg-border mx-3 my-2" />
          </div>

          <!-- No results -->
          <div v-if="filteredOptions.length === 0 && searchTerm" class="px-3 py-4 text-center text-sm text-text-tertiary">
            No filters match "{{ searchTerm }}"
          </div>
        </div>

        <!-- Footer -->
        <div class="flex items-center justify-between px-3 py-2 border-t border-border bg-surface-primary/50 rounded-b-lg">
          <span class="text-xs text-text-tertiary">
            {{ filteredOptions.length }} available
          </span>
          <button
            v-if="hasActiveFilters"
            class="text-xs text-status-error hover:text-status-error/80 transition-colors"
            @click="clearFilters"
          >
            Clear all
          </button>
        </div>
      </PopoverContent>
    </PopoverRoot>
  </div>
</template>
