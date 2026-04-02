<script setup lang="ts">
// Breadcrumb components don't exist in reka-ui, building with native HTML elements
import { computed } from 'vue'

export interface BreadcrumbItemData {
  id: string
  label: string
  href?: string
  icon?: string
  isCurrent?: boolean
  isEllipsis?: boolean
}

interface Props {
  items: BreadcrumbItemData[]
  maxItems?: number
  showEllipsis?: boolean
  separator?: string
}

const props = withDefaults(defineProps<Props>(), {
  maxItems: 5,
  showEllipsis: true,
  separator: '/'
})

const emit = defineEmits<{
  select: [item: BreadcrumbItemData]
}>()

const visibleItems = computed(() => {
  if (props.items.length <= props.maxItems || !props.showEllipsis) {
    return props.items
  }

  // Show first item, ellipsis, and last (maxItems - 2) items
  const first = props.items[0]
  const last = props.items.slice(-(props.maxItems - 2))

  return [
    first,
    { id: 'ellipsis', label: '...', isEllipsis: true },
    ...last
  ]
})

const handleClick = (item: BreadcrumbItemData) => {
  if (!item.isCurrent && !item.isEllipsis) {
    emit('select', item)
  }
}
</script>

<template>
  <nav aria-label="Breadcrumb" class="reka-breadcrumb">
    <ol class="reka-breadcrumb__list">
      <template v-for="(item, index) in visibleItems" :key="item.id">
        <li
          :class="[
            'reka-breadcrumb__item',
            { 'reka-breadcrumb__item--current': item.isCurrent }
          ]"
        >
          <span
            v-if="item.isEllipsis"
            class="reka-breadcrumb__ellipsis"
          >
            <span class="reka-breadcrumb__ellipsis-text">{{ item.label }}</span>
          </span>

          <span
            v-else-if="item.isCurrent"
            class="reka-breadcrumb__page"
            aria-current="page"
          >
            <span v-if="item.icon" class="reka-breadcrumb__icon">{{ item.icon }}</span>
            <span class="reka-breadcrumb__label">{{ item.label }}</span>
          </span>

          <a
            v-else-if="item.href"
            :href="item.href"
            class="reka-breadcrumb__link"
            @click.prevent="handleClick(item)"
          >
            <span v-if="item.icon" class="reka-breadcrumb__icon">{{ item.icon }}</span>
            <span class="reka-breadcrumb__label">{{ item.label }}</span>
          </a>

          <button
            v-else
            type="button"
            class="reka-breadcrumb__link"
            @click="handleClick(item)"
          >
            <span v-if="item.icon" class="reka-breadcrumb__icon">{{ item.icon }}</span>
            <span class="reka-breadcrumb__label">{{ item.label }}</span>
          </button>
        </li>

        <li
          v-if="index < visibleItems.length - 1"
          class="reka-breadcrumb__separator"
          aria-hidden="true"
        >
          <slot name="separator">
            <span v-if="separator === '/'" class="reka-breadcrumb__slash">/</span>
            <svg
              v-else-if="separator === 'arrow'"
              class="reka-breadcrumb__arrow"
              width="12"
              height="12"
              viewBox="0 0 12 12"
              fill="none"
            >
              <path
                d="M4.5 2L8.5 6L4.5 10"
                stroke="currentColor"
                stroke-width="1.5"
                stroke-linecap="round"
                stroke-linejoin="round"
              />
            </svg>
            <svg
              v-else-if="separator === 'chevron'"
              class="reka-breadcrumb__chevron"
              width="12"
              height="12"
              viewBox="0 0 12 12"
              fill="none"
            >
              <path
                d="M4.5 8.5L7.5 6L4.5 3.5"
                stroke="currentColor"
                stroke-width="1.5"
                stroke-linecap="round"
                stroke-linejoin="round"
              />
            </svg>
            <span v-else class="reka-breadcrumb__custom">{{ separator }}</span>
          </slot>
        </li>
      </template>
    </ol>
  </nav>
</template>

<style scoped>
.reka-breadcrumb {
  display: flex;
  align-items: center;
}

.reka-breadcrumb__list {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  list-style: none;
  margin: 0;
  padding: 0;
  gap: 0.5rem;
}

.reka-breadcrumb__item {
  display: flex;
  align-items: center;
}

.reka-breadcrumb__link {
  display: flex;
  align-items: center;
  gap: 0.375rem;
  padding: 0.25rem 0.5rem;
  border-radius: 0.375rem;
  font-size: 0.875rem;
  font-weight: 500;
  color: var(--text-secondary);
  background: transparent;
  border: none;
  cursor: pointer;
  text-decoration: none;
  transition: all 0.2s ease-in-out;
}

.reka-breadcrumb__link:hover {
  color: var(--text-primary);
  background: var(--surface-tertiary);
}

.reka-breadcrumb__link:focus-visible {
  outline: 2px solid var(--accent-primary);
  outline-offset: 0;
}

.reka-breadcrumb__page {
  display: flex;
  align-items: center;
  gap: 0.375rem;
  padding: 0.25rem 0.5rem;
  font-size: 0.875rem;
  font-weight: 600;
  color: var(--text-primary);
}

.reka-breadcrumb__item--current .reka-breadcrumb__page {
  color: var(--accent-primary);
}

.reka-breadcrumb__icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 1rem;
  height: 1rem;
  flex-shrink: 0;
}

.reka-breadcrumb__separator {
  display: flex;
  align-items: center;
  color: var(--text-tertiary);
  user-select: none;
}

.reka-breadcrumb__slash {
  font-size: 0.875rem;
  font-weight: 400;
  padding: 0 0.25rem;
}

.reka-breadcrumb__arrow,
.reka-breadcrumb__chevron {
  width: 0.75rem;
  height: 0.75rem;
}

.reka-breadcrumb__ellipsis {
  display: flex;
  align-items: center;
}

.reka-breadcrumb__ellipsis-text {
  font-size: 0.875rem;
  color: var(--text-tertiary);
  padding: 0.25rem 0.5rem;
  letter-spacing: 0.1em;
}

/* Compact mode for small spaces */
.reka-breadcrumb--compact .reka-breadcrumb__list {
  gap: 0.25rem;
}

.reka-breadcrumb--compact .reka-breadcrumb__link,
.reka-breadcrumb--compact .reka-breadcrumb__page {
  padding: 0.125rem 0.375rem;
  font-size: 0.8125rem;
}
</style>
