<script setup lang="ts">
import { computed } from 'vue'
import {
  TooltipRoot,
  TooltipTrigger,
  TooltipContent,
  TooltipProvider
} from 'reka-ui'

interface BreadcrumbItemData {
  label: string
  path: string
  isEllipsis?: boolean
  hiddenItems?: BreadcrumbItemData[]
}

interface Props {
  items: BreadcrumbItemData[]
  maxItems?: number
}

const props = withDefaults(defineProps<Props>(), {
  maxItems: 6
})

const emit = defineEmits<{
  navigate: [path: string]
}>()

const visibleItems = computed(() => {
  if (props.items.length <= props.maxItems) {
    return props.items
  }

  // Show first, ellipsis, and last items
  const first = props.items[0]
  const last = props.items[props.items.length - 1]
  const middle = props.items.slice(1, -1)

  return [
    first,
    { label: '...', path: '', isEllipsis: true, hiddenItems: middle },
    last
  ]
})

function handleNavigate(item: BreadcrumbItemData) {
  if (!item.isEllipsis) {
    emit('navigate', item.path)
  }
}
</script>

<template>
  <TooltipProvider>
    <nav class="file-breadcrumb flex items-center min-w-0">
      <ol class="flex items-center gap-1 text-sm">
        <template v-for="(item, index) in visibleItems" :key="item.path + index">
          <li class="flex items-center">
            <!-- Separator -->
            <span
              v-if="index > 0"
              class="mx-1 text-text-tertiary"
            >
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7" />
              </svg>
            </span>

            <!-- Ellipsis Dropdown -->
            <TooltipRoot v-if="item.isEllipsis">
              <TooltipTrigger as-child>
                <button
                  type="button"
                  class="px-2 py-0.5 text-text-tertiary hover:text-text-primary hover:bg-surface-tertiary rounded transition-colors"
                >
                  {{ item.label }}
                </button>
              </TooltipTrigger>
              <TooltipContent
                side="bottom"
                class="z-50 p-2 bg-surface-primary border border-border rounded-lg shadow-xl max-w-[200px]"
              >
                <div class="space-y-1">
                  <button
                    v-for="hiddenItem in item.hiddenItems"
                    :key="hiddenItem.path"
                    type="button"
                    class="block w-full text-left px-2 py-1 text-sm text-text-secondary hover:text-text-primary hover:bg-surface-secondary rounded transition-colors"
                    @click="emit('navigate', hiddenItem.path)"
                  >
                    {{ hiddenItem.label }}
                  </button>
                </div>
              </TooltipContent>
            </TooltipRoot>

            <!-- Regular Item -->
            <button
              v-else-if="index < visibleItems.length - 1"
              type="button"
              class="px-2 py-0.5 text-text-secondary hover:text-text-primary hover:bg-surface-tertiary rounded transition-colors truncate max-w-[150px]"
              @click="handleNavigate(item)"
            >
              <TooltipRoot v-if="item.label.length > 15">
                <TooltipTrigger as-child>
                  <span class="truncate">{{ item.label }}</span>
                </TooltipTrigger>
                <TooltipContent
                  side="bottom"
                  class="z-50 px-2 py-1 text-xs bg-surface-secondary border border-border rounded shadow-lg"
                >
                  {{ item.path || 'Root' }}
                </TooltipContent>
              </TooltipRoot>
              <span v-else>{{ item.label }}</span>
            </button>

            <!-- Current Page (Last Item) -->
            <TooltipRoot v-else>
              <TooltipTrigger as-child>
                <span
                  class="px-2 py-0.5 text-text-primary font-medium truncate max-w-[200px]"
                  :title="item.path"
                >
                  {{ item.label }}
                </span>
              </TooltipTrigger>
              <TooltipContent
                v-if="item.path"
                side="bottom"
                class="z-50 px-2 py-1 text-xs bg-surface-secondary border border-border rounded shadow-lg"
              >
                {{ item.path }}
              </TooltipContent>
            </TooltipRoot>
          </li>
        </template>
      </ol>
    </nav>
  </TooltipProvider>
</template>

<style scoped>
.file-breadcrumb :deep([data-orientation="horizontal"]) {
  display: flex;
  align-items: center;
}
</style>
