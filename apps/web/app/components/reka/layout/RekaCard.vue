<script setup lang="ts">
import { computed } from 'vue'

interface Props {
  variant?: 'default' | 'glass' | 'elevated' | 'outlined'
  padding?: 'none' | 'sm' | 'md' | 'lg'
  radius?: 'none' | 'sm' | 'md' | 'lg' | 'xl'
  gradientBorder?: boolean
  hover?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  variant: 'glass',
  padding: 'md',
  radius: 'lg',
  gradientBorder: false,
  hover: true
})

const cardClasses = computed(() => [
  'reka-card',
  `reka-card--${props.variant}`,
  `reka-card--padding-${props.padding}`,
  `reka-card--radius-${props.radius}`,
  {
    'reka-card--gradient-border': props.gradientBorder,
    'reka-card--hover': props.hover
  }
])
</script>

<template>
  <div :class="cardClasses">
    <!-- Gradient border overlay -->
    <div v-if="gradientBorder" class="reka-card__gradient-border" />

    <!-- Header slot -->
    <div v-if="$slots.header" class="reka-card__header">
      <slot name="header" />
    </div>

    <!-- Default slot (body) -->
    <div class="reka-card__body">
      <slot />
    </div>

    <!-- Footer slot -->
    <div v-if="$slots.footer" class="reka-card__footer">
      <slot name="footer" />
    </div>
  </div>
</template>

<style scoped>
.reka-card {
  position: relative;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
}

/* Variant: Glass (default) */
.reka-card--glass {
  background: rgba(17, 17, 25, 0.7);
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
  border: 1px solid rgba(255, 255, 255, 0.08);
}

/* Variant: Default (subtle) */
.reka-card--default {
  background: rgba(26, 26, 37, 0.6);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  border: 1px solid rgba(255, 255, 255, 0.06);
}

/* Variant: Elevated */
.reka-card--elevated {
  background: rgba(10, 10, 15, 0.85);
  backdrop-filter: blur(24px);
  -webkit-backdrop-filter: blur(24px);
  border: 1px solid rgba(255, 255, 255, 0.1);
  box-shadow:
    0 25px 50px -12px rgba(0, 0, 0, 0.5),
    0 0 0 1px rgba(255, 255, 255, 0.05) inset;
}

/* Variant: Outlined */
.reka-card--outlined {
  background: transparent;
  border: 1px solid rgba(255, 255, 255, 0.12);
}

/* Radius variants */
.reka-card--radius-none {
  border-radius: 0;
}

.reka-card--radius-sm {
  border-radius: 0.5rem;
}

.reka-card--radius-md {
  border-radius: 0.75rem;
}

.reka-card--radius-lg {
  border-radius: 1rem;
}

.reka-card--radius-xl {
  border-radius: 1.25rem;
}

/* Padding variants */
.reka-card--padding-none .reka-card__body {
  padding: 0;
}

.reka-card--padding-sm .reka-card__body {
  padding: 0.75rem;
}

.reka-card--padding-md .reka-card__body {
  padding: 1.25rem;
}

.reka-card--padding-lg .reka-card__body {
  padding: 1.75rem;
}

/* Header */
.reka-card__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  padding: 1rem 1.25rem;
  border-bottom: 1px solid rgba(255, 255, 255, 0.06);
  flex-shrink: 0;
}

.reka-card--padding-sm .reka-card__header {
  padding: 0.75rem;
}

.reka-card--padding-lg .reka-card__header {
  padding: 1.25rem 1.75rem;
}

/* Body */
.reka-card__body {
  flex: 1;
  min-width: 0;
  color: #a1a1aa;
}

/* Footer */
.reka-card__footer {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 0.75rem;
  padding: 1rem 1.25rem;
  border-top: 1px solid rgba(255, 255, 255, 0.06);
  flex-shrink: 0;
}

.reka-card--padding-sm .reka-card__footer {
  padding: 0.75rem;
}

.reka-card--padding-lg .reka-card__footer {
  padding: 1.25rem 1.75rem;
}

/* Hover effects */
.reka-card--hover.reka-card--glass:hover {
  border-color: rgba(255, 255, 255, 0.12);
  box-shadow:
    0 10px 40px -10px rgba(0, 0, 0, 0.5),
    0 0 0 1px rgba(6, 182, 212, 0.1) inset;
  transform: translateY(-2px);
}

.reka-card--hover.reka-card--elevated:hover {
  box-shadow:
    0 30px 60px -12px rgba(0, 0, 0, 0.6),
    0 0 0 1px rgba(6, 182, 212, 0.1) inset;
  transform: translateY(-2px);
}

.reka-card--hover.reka-card--outlined:hover {
  border-color: rgba(6, 182, 212, 0.3);
  box-shadow: 0 0 20px rgba(6, 182, 212, 0.1);
}

/* Gradient border effect */
.reka-card--gradient-border {
  border: none;
}

.reka-card__gradient-border {
  position: absolute;
  inset: 0;
  border-radius: inherit;
  padding: 1px;
  background: linear-gradient(135deg, rgba(6, 182, 212, 0.5), rgba(59, 130, 246, 0.5));
  -webkit-mask:
    linear-gradient(#fff 0 0) content-box,
    linear-gradient(#fff 0 0);
  mask:
    linear-gradient(#fff 0 0) content-box,
    linear-gradient(#fff 0 0);
  -webkit-mask-composite: xor;
  mask-composite: exclude;
  pointer-events: none;
  opacity: 0;
  transition: opacity 0.3s ease;
}

.reka-card--hover.reka-card--gradient-border:hover .reka-card__gradient-border {
  opacity: 1;
}
</style>
