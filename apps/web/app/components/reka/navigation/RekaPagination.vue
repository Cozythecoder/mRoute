<script setup lang="ts">
// Pagination components don't exist in reka-ui, building with native HTML elements
import { computed } from 'vue'

interface Props {
  total: number
  page?: number
  itemsPerPage?: number
  siblingCount?: number
  showEdges?: boolean
  showFirstLast?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  page: 1,
  itemsPerPage: 10,
  siblingCount: 1,
  showEdges: true,
  showFirstLast: true
})

const emit = defineEmits<{
  'update:page': [page: number]
  change: [page: number]
}>()

const currentPage = computed({
  get: () => props.page,
  set: (value) => {
    emit('update:page', value)
    emit('change', value)
  }
})

const totalPages = computed(() => Math.ceil(props.total / props.itemsPerPage))

const handlePageChange = (page: number) => {
  if (page >= 1 && page <= totalPages.value) {
    currentPage.value = page
  }
}

// Generate pagination items based on siblingCount
const paginationItems = computed(() => {
  const items: Array<{ type: 'page' | 'ellipsis'; value?: number }> = []
  const total = totalPages.value
  const current = currentPage.value
  const siblings = props.siblingCount

  if (total <= (siblings * 2) + 3) {
    // Show all pages
    for (let i = 1; i <= total; i++) {
      items.push({ type: 'page', value: i })
    }
  } else {
    // Show with ellipsis
    const leftSibling = Math.max(current - siblings, 1)
    const rightSibling = Math.min(current + siblings, total)

    // Left edge
    items.push({ type: 'page', value: 1 })

    if (leftSibling > 2) {
      items.push({ type: 'ellipsis' })
    } else if (leftSibling === 2) {
      items.push({ type: 'page', value: 2 })
    }

    // Middle pages
    for (let i = Math.max(2, leftSibling); i <= Math.min(total - 1, rightSibling); i++) {
      items.push({ type: 'page', value: i })
    }

    // Right edge
    if (rightSibling < total - 1) {
      items.push({ type: 'ellipsis' })
    } else if (rightSibling === total - 1) {
      items.push({ type: 'page', value: total - 1 })
    }

    if (total > 1) {
      items.push({ type: 'page', value: total })
    }
  }

  return items
})
</script>

<template>
  <nav
    role="navigation"
    aria-label="Pagination"
    class="reka-pagination"
  >
    <ul class="reka-pagination__list">
      <!-- First Button -->
      <li v-if="showFirstLast">
        <button
          type="button"
          class="reka-pagination__button reka-pagination__button--edge"
          :class="{ 'reka-pagination__button--disabled': currentPage === 1 }"
          :disabled="currentPage === 1"
          @click="handlePageChange(1)"
        >
          <svg
            width="14"
            height="14"
            viewBox="0 0 14 14"
            fill="none"
          >
            <path
              d="M9.5 3.5L5.5 7L9.5 10.5"
              stroke="currentColor"
              stroke-width="1.5"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
            <path
              d="M4 3.5V10.5"
              stroke="currentColor"
              stroke-width="1.5"
              stroke-linecap="round"
            />
          </svg>
        </button>
      </li>

      <!-- Previous Button -->
      <li>
        <button
          type="button"
          class="reka-pagination__button reka-pagination__button--prev"
          :class="{ 'reka-pagination__button--disabled': currentPage === 1 }"
          :disabled="currentPage === 1"
          @click="handlePageChange(currentPage - 1)"
        >
          <svg
            width="14"
            height="14"
            viewBox="0 0 14 14"
            fill="none"
          >
            <path
              d="M8.5 3.5L4.5 7L8.5 10.5"
              stroke="currentColor"
              stroke-width="1.5"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
          </svg>
          <span class="reka-pagination__label">Prev</span>
        </button>
      </li>

      <!-- Page Numbers -->
      <template v-for="(item, index) in paginationItems" :key="index">
        <li v-if="item.type === 'page'">
          <button
            type="button"
            class="reka-pagination__button"
            :class="{
              'reka-pagination__button--active': item.value === currentPage,
              'reka-pagination__button--page': true
            }"
            @click="handlePageChange(item.value!)"
          >
            {{ item.value }}
          </button>
        </li>

        <li v-else class="reka-pagination__ellipsis">
          <span class="reka-pagination__ellipsis-text">...</span>
        </li>
      </template>

      <!-- Next Button -->
      <li>
        <button
          type="button"
          class="reka-pagination__button reka-pagination__button--next"
          :class="{ 'reka-pagination__button--disabled': currentPage === totalPages }"
          :disabled="currentPage === totalPages"
          @click="handlePageChange(currentPage + 1)"
        >
          <span class="reka-pagination__label">Next</span>
          <svg
            width="14"
            height="14"
            viewBox="0 0 14 14"
            fill="none"
          >
            <path
              d="M5.5 3.5L9.5 7L5.5 10.5"
              stroke="currentColor"
              stroke-width="1.5"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
          </svg>
        </button>
      </li>

      <!-- Last Button -->
      <li v-if="showFirstLast">
        <button
          type="button"
          class="reka-pagination__button reka-pagination__button--edge"
          :class="{ 'reka-pagination__button--disabled': currentPage === totalPages }"
          :disabled="currentPage === totalPages"
          @click="handlePageChange(totalPages)"
        >
          <svg
            width="14"
            height="14"
            viewBox="0 0 14 14"
            fill="none"
          >
            <path
              d="M4.5 3.5L8.5 7L4.5 10.5"
              stroke="currentColor"
              stroke-width="1.5"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
            <path
              d="M10 3.5V10.5"
              stroke="currentColor"
              stroke-width="1.5"
              stroke-linecap="round"
            />
          </svg>
        </button>
      </li>
    </ul>

    <!-- Page Info -->
    <div class="reka-pagination__info">
      <span class="reka-pagination__info-text">
        Page {{ currentPage }} of {{ totalPages }}
      </span>
      <span class="reka-pagination__info-total">
        ({{ total }} items)
      </span>
    </div>
  </nav>
</template>

<style scoped>
.reka-pagination {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.75rem;
}

.reka-pagination__list {
  display: flex;
  align-items: center;
  gap: 0.25rem;
  list-style: none;
  margin: 0;
  padding: 0;
}

.reka-pagination__button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.25rem;
  min-width: 2rem;
  height: 2rem;
  padding: 0 0.5rem;
  border-radius: 0.375rem;
  font-size: 0.875rem;
  font-weight: 500;
  color: var(--text-secondary);
  background: var(--surface-secondary);
  border: 1px solid var(--border);
  cursor: pointer;
  transition: all 0.2s ease-in-out;
}

.reka-pagination__button:hover:not(:disabled) {
  background: var(--surface-tertiary);
  color: var(--text-primary);
  border-color: var(--text-tertiary);
}

.reka-pagination__button:focus-visible {
  outline: 2px solid var(--accent-primary);
  outline-offset: 0;
}

.reka-pagination__button--active {
  background: var(--accent-primary);
  color: #0f172a;
  border-color: var(--accent-primary);
}

.reka-pagination__button--active:hover {
  background: rgba(6, 182, 212, 0.9);
  border-color: var(--accent-primary);
}

.reka-pagination__button--disabled {
  opacity: 0.5;
  cursor: not-allowed;
  background: var(--surface-secondary);
}

.reka-pagination__button--disabled:hover {
  background: var(--surface-secondary);
  border-color: var(--border);
}

.reka-pagination__button--page {
  min-width: 2rem;
}

.reka-pagination__button--prev,
.reka-pagination__button--next {
  padding: 0 0.75rem;
}

.reka-pagination__button--edge {
  padding: 0 0.5rem;
}

.reka-pagination__label {
  font-size: 0.8125rem;
}

.reka-pagination__ellipsis {
  display: flex;
  align-items: center;
  justify-content: center;
  min-width: 2rem;
  height: 2rem;
}

.reka-pagination__ellipsis-text {
  font-size: 0.875rem;
  color: var(--text-tertiary);
  letter-spacing: 0.1em;
}

.reka-pagination__info {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 0.8125rem;
}

.reka-pagination__info-text {
  color: var(--text-secondary);
}

.reka-pagination__info-total {
  color: var(--text-tertiary);
}

/* Compact variant */
.reka-pagination--compact .reka-pagination__button {
  min-width: 1.75rem;
  height: 1.75rem;
  font-size: 0.8125rem;
}

.reka-pagination--compact .reka-pagination__label {
  display: none;
}

/* Simple variant - just arrows and page number */
.reka-pagination--simple .reka-pagination__button--edge {
  display: none;
}

.reka-pagination--simple .reka-pagination__button--page:not(.reka-pagination__button--active) {
  display: none;
}
</style>
