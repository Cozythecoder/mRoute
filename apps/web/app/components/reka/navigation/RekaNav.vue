<script setup lang="ts">
import { NavigationMenuRoot, NavigationMenuList, NavigationMenuItem, NavigationMenuTrigger, NavigationMenuContent, NavigationMenuLink, NavigationMenuIndicator, NavigationMenuViewport } from 'reka-ui'
import { computed } from 'vue'

export interface NavItem {
  id: string
  label: string
  href?: string
  icon?: string
  children?: NavItem[]
  disabled?: boolean
}

interface Props {
  items: NavItem[]
  orientation?: 'horizontal' | 'vertical'
  showIndicator?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  orientation: 'horizontal',
  showIndicator: false
})

const emit = defineEmits<{
  select: [item: NavItem]
}>()

const handleSelect = (item: NavItem) => {
  if (!item.disabled) {
    emit('select', item)
  }
}

const rootClasses = computed(() => {
  return props.orientation === 'vertical'
    ? 'flex-col items-start gap-1'
    : 'flex-row items-center gap-1'
})
</script>

<template>
  <NavigationMenuRoot
    :class="['reka-nav', rootClasses]"
    :orientation="orientation"
  >
    <NavigationMenuList :class="['reka-nav__list', rootClasses]">
      <NavigationMenuItem
        v-for="item in items"
        :key="item.id"
        :value="item.id"
        :disabled="item.disabled"
        class="reka-nav__item"
      >
        <!-- Item with children (dropdown) -->
        <template v-if="item.children?.length">
          <NavigationMenuTrigger
            class="reka-nav__trigger"
            @click="handleSelect(item)"
          >
            <span v-if="item.icon" class="reka-nav__icon">{{ item.icon }}</span>
            <span class="reka-nav__label">{{ item.label }}</span>
            <svg
              class="reka-nav__chevron"
              width="12"
              height="12"
              viewBox="0 0 12 12"
              fill="none"
            >
              <path
                d="M2.5 4.5L6 8L9.5 4.5"
                stroke="currentColor"
                stroke-width="1.5"
                stroke-linecap="round"
                stroke-linejoin="round"
              />
            </svg>
          </NavigationMenuTrigger>
          <NavigationMenuContent class="reka-nav__content">
            <ul class="reka-nav__submenu">
              <li
                v-for="child in item.children"
                :key="child.id"
                class="reka-nav__submenu-item"
              >
                <NavigationMenuLink
                  v-if="child.href"
                  :href="child.href"
                  class="reka-nav__link"
                  @click="handleSelect(child)"
                >
                  <span v-if="child.icon" class="reka-nav__icon">{{ child.icon }}</span>
                  <span class="reka-nav__label">{{ child.label }}</span>
                </NavigationMenuLink>
                <button
                  v-else
                  class="reka-nav__link"
                  :disabled="child.disabled"
                  @click="handleSelect(child)"
                >
                  <span v-if="child.icon" class="reka-nav__icon">{{ child.icon }}</span>
                  <span class="reka-nav__label">{{ child.label }}</span>
                </button>
              </li>
            </ul>
          </NavigationMenuContent>
        </template>

        <!-- Simple item -->
        <template v-else>
          <NavigationMenuLink
            v-if="item.href"
            :href="item.href"
            class="reka-nav__trigger"
            @click="handleSelect(item)"
          >
            <span v-if="item.icon" class="reka-nav__icon">{{ item.icon }}</span>
            <span class="reka-nav__label">{{ item.label }}</span>
          </NavigationMenuLink>
          <button
            v-else
            class="reka-nav__trigger"
            :disabled="item.disabled"
            @click="handleSelect(item)"
          >
            <span v-if="item.icon" class="reka-nav__icon">{{ item.icon }}</span>
            <span class="reka-nav__label">{{ item.label }}</span>
          </button>
        </template>
      </NavigationMenuItem>

      <NavigationMenuIndicator
        v-if="showIndicator"
        class="reka-nav__indicator"
      >
        <div class="reka-nav__indicator-inner" />
      </NavigationMenuIndicator>
    </NavigationMenuList>

    <NavigationMenuViewport v-if="showIndicator" class="reka-nav__viewport" />
  </NavigationMenuRoot>
</template>

<style scoped>
.reka-nav {
  display: flex;
  position: relative;
}

.reka-nav__list {
  display: flex;
  list-style: none;
  margin: 0;
  padding: 0;
}

.reka-nav__item {
  position: relative;
}

.reka-nav__trigger {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.5rem 0.75rem;
  border-radius: 0.5rem;
  font-size: 0.875rem;
  font-weight: 500;
  color: var(--text-secondary);
  background: transparent;
  border: none;
  cursor: pointer;
  transition: all 0.2s ease-in-out;
  white-space: nowrap;
}

.reka-nav__trigger:hover:not(:disabled) {
  background: var(--surface-tertiary);
  color: var(--text-primary);
}

.reka-nav__trigger:focus-visible {
  outline: 2px solid var(--accent-primary);
  outline-offset: -2px;
}

.reka-nav__trigger:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.reka-nav__trigger[data-active] {
  background: rgba(6, 182, 212, 0.1);
  color: var(--accent-primary);
}

.reka-nav__trigger[data-state="open"] {
  background: var(--surface-tertiary);
  color: var(--text-primary);
}

.reka-nav__chevron {
  transition: transform 0.2s ease-in-out;
}

.reka-nav__trigger[data-state="open"] .reka-nav__chevron {
  transform: rotate(180deg);
}

.reka-nav__icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 1rem;
  height: 1rem;
  flex-shrink: 0;
}

.reka-nav__content {
  position: absolute;
  top: 100%;
  left: 0;
  margin-top: 0.5rem;
  min-width: 12rem;
  background: var(--surface-primary);
  border: 1px solid var(--border);
  border-radius: 0.5rem;
  padding: 0.5rem;
  box-shadow: 0 10px 15px -3px rgba(0, 0, 0, 0.3);
  z-index: 50;
  animation: scaleIn 0.15s ease-out;
}

.reka-nav__submenu {
  list-style: none;
  margin: 0;
  padding: 0;
}

.reka-nav__submenu-item {
  margin: 0;
}

.reka-nav__link {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  width: 100%;
  padding: 0.5rem 0.75rem;
  border-radius: 0.375rem;
  font-size: 0.875rem;
  font-weight: 500;
  color: var(--text-secondary);
  background: transparent;
  border: none;
  cursor: pointer;
  text-decoration: none;
  transition: all 0.2s ease-in-out;
  text-align: left;
}

.reka-nav__link:hover:not(:disabled) {
  background: var(--surface-tertiary);
  color: var(--text-primary);
}

.reka-nav__link:focus-visible {
  outline: 2px solid var(--accent-primary);
  outline-offset: -2px;
}

.reka-nav__link:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.reka-nav__indicator {
  position: absolute;
  bottom: 0;
  height: 2px;
  background: var(--accent-primary);
  transition: all 0.2s ease-in-out;
}

.reka-nav__indicator-inner {
  width: 100%;
  height: 100%;
  background: var(--accent-primary);
  border-radius: 9999px;
}

.reka-nav__viewport {
  position: absolute;
  top: 100%;
  left: 0;
  margin-top: 0.5rem;
  background: var(--surface-primary);
  border: 1px solid var(--border);
  border-radius: 0.5rem;
  box-shadow: 0 10px 15px -3px rgba(0, 0, 0, 0.3);
  z-index: 50;
  overflow: hidden;
}

/* Vertical orientation styles */
.reka-nav[data-orientation="vertical"] .reka-nav__list {
  flex-direction: column;
  width: 100%;
}

.reka-nav[data-orientation="vertical"] .reka-nav__trigger {
  width: 100%;
  justify-content: flex-start;
}

.reka-nav[data-orientation="vertical"] .reka-nav__content {
  position: static;
  margin-top: 0.25rem;
  margin-left: 1rem;
  box-shadow: none;
  border: none;
  background: transparent;
  padding-left: 0.5rem;
  border-left: 1px solid var(--border);
  animation: slideIn 0.2s ease-out;
}

@keyframes scaleIn {
  from {
    opacity: 0;
    transform: scale(0.95);
  }
  to {
    opacity: 1;
    transform: scale(1);
  }
}

@keyframes slideIn {
  from {
    opacity: 0;
    transform: translateX(-10px);
  }
  to {
    opacity: 1;
    transform: translateX(0);
  }
}
</style>
