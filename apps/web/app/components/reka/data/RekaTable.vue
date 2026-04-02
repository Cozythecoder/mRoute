<script setup lang="ts">
import { ref, computed } from 'vue'
import RekaIcon from '../RekaIcon.vue'

type SortDirection = 'asc' | 'desc' | null

interface Column {
  key: string
  title: string
  sortable?: boolean
  width?: string
  align?: 'left' | 'center' | 'right'
}

interface Row {
  [key: string]: unknown
  id: string | number
}

interface Props {
  columns: Column[]
  data: Row[]
  striped?: boolean
  bordered?: boolean
  selectable?: boolean
  loading?: boolean
  emptyText?: string
  pageSize?: number
  showPagination?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  striped: true,
  bordered: true,
  selectable: false,
  loading: false,
  emptyText: 'No data available',
  pageSize: 10,
  showPagination: true
})

const emit = defineEmits<{
  rowClick: [row: Row]
  selectionChange: [selectedIds: (string | number)[]]
}>()

const sortKey = ref<string | null>(null)
const sortDirection = ref<SortDirection>(null)
const selectedIds = ref<(string | number)[]>([])
const currentPage = ref(1)

const totalPages = computed(() => Math.ceil(props.data.length / props.pageSize))

const paginatedData = computed(() => {
  let sorted = props.data

  if (sortKey.value && sortDirection.value) {
    sorted = [...props.data].sort((a, b) => {
      const aVal = a[sortKey.value!]
      const bVal = b[sortKey.value!]

      if (aVal === null || aVal === undefined) return 1
      if (bVal === null || bVal === undefined) return -1

      if (typeof aVal === 'number' && typeof bVal === 'number') {
        return sortDirection.value === 'asc' ? aVal - bVal : bVal - aVal
      }

      const aStr = String(aVal).toLowerCase()
      const bStr = String(bVal).toLowerCase()

      if (sortDirection.value === 'asc') {
        return aStr.localeCompare(bStr)
      }
      return bStr.localeCompare(aStr)
    })
  }

  if (!props.showPagination) return sorted

  const start = (currentPage.value - 1) * props.pageSize
  const end = start + props.pageSize
  return sorted.slice(start, end)
})

const handleSort = (column: Column) => {
  if (!column.sortable) return

  if (sortKey.value === column.key) {
    if (sortDirection.value === 'asc') {
      sortDirection.value = 'desc'
    } else if (sortDirection.value === 'desc') {
      sortKey.value = null
      sortDirection.value = null
    } else {
      sortDirection.value = 'asc'
    }
  } else {
    sortKey.value = column.key
    sortDirection.value = 'asc'
  }
}

const toggleAll = () => {
  const pageIds = paginatedData.value.map(row => row.id)
  const allPageSelected = pageIds.every(id => selectedIds.value.includes(id))

  if (allPageSelected) {
    selectedIds.value = selectedIds.value.filter(id => !pageIds.includes(id))
  } else {
    selectedIds.value = [...new Set([...selectedIds.value, ...pageIds])]
  }
  emit('selectionChange', selectedIds.value)
}

const toggleRow = (id: string | number) => {
  const index = selectedIds.value.indexOf(id)
  if (index === -1) {
    selectedIds.value.push(id)
  } else {
    selectedIds.value.splice(index, 1)
  }
  emit('selectionChange', selectedIds.value)
}

const isSelected = (id: string | number) => selectedIds.value.includes(id)

const allSelected = computed(() => {
  const pageIds = paginatedData.value.map(row => row.id)
  return pageIds.length > 0 && pageIds.every(id => selectedIds.value.includes(id))
})

const someSelected = computed(() => {
  const pageIds = paginatedData.value.map(row => row.id)
  const selectedCount = pageIds.filter(id => selectedIds.value.includes(id)).length
  return selectedCount > 0 && selectedCount < pageIds.length
})

const getCellAlign = (column: Column) => {
  switch (column.align) {
    case 'center': return 'text-center'
    case 'right': return 'text-right'
    default: return 'text-left'
  }
}

const goToPage = (page: number) => {
  if (page >= 1 && page <= totalPages.value) {
    currentPage.value = page
  }
}
</script>

<template>
  <div class="w-full">
    <!-- Table Container -->
    <div
      :class="[
        'overflow-hidden rounded-xl',
        bordered ? 'border border-white/[0.08]' : ''
      ]"
    >
      <div class="overflow-x-auto">
        <table class="w-full text-sm">
          <!-- Header -->
          <thead>
            <tr class="bg-white/[0.03] border-b border-white/[0.06]">
              <!-- Select all checkbox -->
              <th
                v-if="selectable"
                class="px-4 py-3 text-left w-12"
              >
                <input
                  type="checkbox"
                  :checked="allSelected"
                  :indeterminate="someSelected"
                  class="w-4 h-4 rounded border-white/20 bg-white/5 text-cyan-500
                         focus:ring-2 focus:ring-cyan-500/30 focus:ring-offset-0
                         cursor-pointer"
                  @change="toggleAll"
                >
              </th>

              <!-- Column headers -->
              <th
                v-for="column in columns"
                :key="column.key"
                class="px-4 py-3 font-semibold text-slate-300 text-xs uppercase tracking-wider whitespace-nowrap"
                :class="[
                  column.sortable ? 'cursor-pointer select-none hover:text-slate-100 transition-colors' : '',
                  getCellAlign(column)
                ]"
                :style="column.width ? { width: column.width } : undefined"
                @click="handleSort(column)"
              >
                <div
                  class="flex items-center gap-1.5"
                  :class="[
                    column.align === 'right' ? 'justify-end' :
                    column.align === 'center' ? 'justify-center' : 'justify-start'
                  ]"
                >
                  {{ column.title }}
                  <!-- Sort indicator -->
                  <span
                    v-if="column.sortable"
                    class="transition-all duration-200"
                    :class="{
                      'text-cyan-400': sortKey === column.key,
                      'text-slate-600': sortKey !== column.key
                    }"
                  >
                    <RekaIcon
                      name="chevron-up"
                      size="xs"
                      :class="[
                        'transition-transform duration-200',
                        sortKey === column.key && sortDirection === 'desc' ? 'rotate-180' : ''
                      ]"
                    />
                  </span>
                </div>
              </th>
            </tr>
          </thead>

          <!-- Body -->
          <tbody class="divide-y divide-white/[0.04]">
            <!-- Loading state -->
            <tr v-if="loading">
              <td
                :colspan="selectable ? columns.length + 1 : columns.length"
                class="px-4 py-12 text-center"
              >
                <div class="flex items-center justify-center gap-3 text-slate-500">
                  <svg class="w-5 h-5 animate-spin text-cyan-500" fill="none" viewBox="0 0 24 24">
                    <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" />
                    <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                  </svg>
                  <span class="text-sm">Loading...</span>
                </div>
              </td>
            </tr>

            <!-- Empty state -->
            <tr v-else-if="data.length === 0">
              <td
                :colspan="selectable ? columns.length + 1 : columns.length"
                class="px-4 py-12 text-center"
              >
                <div class="flex flex-col items-center gap-3 text-slate-500">
                  <RekaIcon name="inbox" size="lg" class="text-slate-600" />
                  <span class="text-sm">{{ emptyText }}</span>
                </div>
              </td>
            </tr>

            <!-- Data rows -->
            <tr
              v-for="(row, index) in paginatedData"
              v-else
              :key="row.id"
              class="group transition-all duration-150"
              :class="[
                'hover:bg-white/[0.03]',
                striped && index % 2 === 0 ? 'bg-transparent' : 'bg-white/[0.01]',
                selectable && isSelected(row.id) ? 'bg-cyan-500/5' : ''
              ]"
              @click="emit('rowClick', row)"
            >
              <!-- Row checkbox -->
              <td v-if="selectable" class="px-4 py-3">
                <input
                  type="checkbox"
                  :checked="isSelected(row.id)"
                  class="w-4 h-4 rounded border-white/20 bg-white/5 text-cyan-500
                         focus:ring-2 focus:ring-cyan-500/30 focus:ring-offset-0
                         cursor-pointer"
                  @click.stop
                  @change="toggleRow(row.id)"
                >
              </td>

              <!-- Cell data -->
              <td
                v-for="column in columns"
                :key="column.key"
                class="px-4 py-3 text-slate-400 whitespace-nowrap"
                :class="getCellAlign(column)"
              >
                <slot :name="`cell-${column.key}`" :row="row" :value="row[column.key]">
                  {{ row[column.key] }}
                </slot>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- Pagination -->
    <div
      v-if="showPagination && data.length > pageSize"
      class="flex items-center justify-between mt-4 px-2"
    >
      <span class="text-xs text-slate-500">
        Showing {{ (currentPage - 1) * pageSize + 1 }} - {{ Math.min(currentPage * pageSize, data.length) }} of {{ data.length }}
      </span>

      <div class="flex items-center gap-1">
        <!-- Previous -->
        <button
          :disabled="currentPage === 1"
          class="p-1.5 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-white/5
                 disabled:opacity-40 disabled:cursor-not-allowed transition-all duration-200"
          @click="goToPage(currentPage - 1)"
        >
          <RekaIcon name="chevron-left" size="sm" />
        </button>

        <!-- Page numbers -->
        <div class="flex items-center gap-1">
          <button
            v-for="page in totalPages"
            :key="page"
            :class="[
              'min-w-[2rem] h-8 px-2 rounded-lg text-xs font-medium transition-all duration-200',
              currentPage === page
                ? 'bg-cyan-500/10 text-cyan-400 border border-cyan-500/20'
                : 'text-slate-400 hover:text-slate-200 hover:bg-white/5'
            ]"
            @click="goToPage(page)"
          >
            {{ page }}
          </button>
        </div>

        <!-- Next -->
        <button
          :disabled="currentPage === totalPages"
          class="p-1.5 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-white/5
                 disabled:opacity-40 disabled:cursor-not-allowed transition-all duration-200"
          @click="goToPage(currentPage + 1)"
        >
          <RekaIcon name="chevron-right" size="sm" />
        </button>
      </div>
    </div>
  </div>
</template>
