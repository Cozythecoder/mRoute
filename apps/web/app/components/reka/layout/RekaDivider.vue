<script setup lang="ts">
import { Separator } from 'reka-ui'
import { computed } from 'vue'

interface Props {
  orientation?: 'horizontal' | 'vertical'
  decorative?: boolean
  size?: 'sm' | 'md' | 'lg'
  variant?: 'solid' | 'dashed' | 'dotted'
  spacing?: 'none' | 'sm' | 'md' | 'lg'
}

const props = withDefaults(defineProps<Props>(), {
  orientation: 'horizontal',
  decorative: true,
  size: 'sm',
  variant: 'solid',
  spacing: 'md'
})

const dividerClasses = computed(() => [
  'reka-divider',
  `reka-divider--${props.orientation}`,
  `reka-divider--${props.size}`,
  `reka-divider--${props.variant}`,
  `reka-divider--spacing-${props.spacing}`
])

const labelClasses = computed(() => [
  'reka-divider__label',
  `reka-divider__label--${props.orientation}`
])
</script>

<template>
  <div :class="dividerClasses" role="separator" :aria-orientation="orientation">
    <Separator
      :orientation="orientation"
      :decorative="decorative"
      class="reka-divider__line"
    />
    <span v-if="$slots.default" :class="labelClasses">
      <slot />
    </span>
    <Separator
      v-if="$slots.default"
      :orientation="orientation"
      :decorative="decorative"
      class="reka-divider__line"
    />
  </div>
</template>

<style scoped>
.reka-divider {
  display: flex;
  align-items: center;
  color: var(--text-tertiary);
}

/* Orientation */
.reka-divider--horizontal {
  width: 100%;
  flex-direction: row;
}

.reka-divider--vertical {
  height: 100%;
  flex-direction: column;
}

/* Size */
.reka-divider--sm .reka-divider__line {
  background: var(--border);
}

.reka-divider--md .reka-divider__line {
  background: var(--border);
}

.reka-divider--lg .reka-divider__line {
  background: var(--text-tertiary);
}

/* Variant styles applied to the line */
.reka-divider--solid .reka-divider__line {
  border-style: none;
}

.reka-divider--dashed .reka-divider__line {
  background: repeating-linear-gradient(
    to right,
    var(--border) 0,
    var(--border) 6px,
    transparent 6px,
    transparent 12px
  ) !important;
}

.reka-divider--dashed.reka-divider--vertical .reka-divider__line {
  background: repeating-linear-gradient(
    to bottom,
    var(--border) 0,
    var(--border) 6px,
    transparent 6px,
    transparent 12px
  ) !important;
}

.reka-divider--dotted .reka-divider__line {
  background: repeating-linear-gradient(
    to right,
    var(--border) 0,
    var(--border) 2px,
    transparent 2px,
    transparent 8px
  ) !important;
}

.reka-divider--dotted.reka-divider--vertical .reka-divider__line {
  background: repeating-linear-gradient(
    to bottom,
    var(--border) 0,
    var(--border) 2px,
    transparent 2px,
    transparent 8px
  ) !important;
}

/* Spacing */
.reka-divider--spacing-none {
  margin: 0;
}

.reka-divider--spacing-sm {
  margin: 0.5rem 0;
}

.reka-divider--spacing-md {
  margin: 1rem 0;
}

.reka-divider--spacing-lg {
  margin: 1.5rem 0;
}

.reka-divider--vertical.reka-divider--spacing-none {
  margin: 0;
}

.reka-divider--vertical.reka-divider--spacing-sm {
  margin: 0 0.5rem;
}

.reka-divider--vertical.reka-divider--spacing-md {
  margin: 0 1rem;
}

.reka-divider--vertical.reka-divider--spacing-lg {
  margin: 0 1.5rem;
}

/* Line element sizing */
.reka-divider__line {
  flex: 1;
  border: none;
}

.reka-divider--horizontal.reka-divider--sm .reka-divider__line {
  height: 1px;
}

.reka-divider--horizontal.reka-divider--md .reka-divider__line {
  height: 1px;
}

.reka-divider--horizontal.reka-divider--lg .reka-divider__line {
  height: 2px;
}

.reka-divider--vertical.reka-divider--sm .reka-divider__line {
  width: 1px;
}

.reka-divider--vertical.reka-divider--md .reka-divider__line {
  width: 1px;
}

.reka-divider--vertical.reka-divider--lg .reka-divider__line {
  width: 2px;
}

/* Label */
.reka-divider__label {
  display: flex;
  align-items: center;
  font-size: 0.75rem;
  font-weight: 500;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--text-tertiary);
  white-space: nowrap;
}

.reka-divider__label--horizontal {
  padding: 0 0.75rem;
}

.reka-divider__label--vertical {
  padding: 0.75rem 0;
  writing-mode: vertical-rl;
  text-orientation: mixed;
}
</style>
