<script setup lang="ts">
import { computed } from 'vue'

interface Props {
  maxWidth?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl' | 'full' | 'none'
  padding?: 'none' | 'sm' | 'md' | 'lg'
  centered?: boolean
  fluid?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  maxWidth: 'lg',
  padding: 'md',
  centered: true,
  fluid: false
})

const containerClasses = computed(() => [
  'reka-container',
  `reka-container--${props.maxWidth}`,
  `reka-container--padding-${props.padding}`,
  {
    'reka-container--centered': props.centered,
    'reka-container--fluid': props.fluid
  }
])
</script>

<template>
  <div :class="containerClasses">
    <slot />
  </div>
</template>

<style scoped>
.reka-container {
  width: 100%;
  min-height: 0;
  flex: 1;
}

/* Max width variants */
.reka-container--xs {
  max-width: 480px;
}

.reka-container--sm {
  max-width: 640px;
}

.reka-container--md {
  max-width: 768px;
}

.reka-container--lg {
  max-width: 1024px;
}

.reka-container--xl {
  max-width: 1280px;
}

.reka-container--2xl {
  max-width: 1536px;
}

.reka-container--full {
  max-width: 100%;
}

.reka-container--none {
  max-width: none;
}

/* Padding variants */
.reka-container--padding-none {
  padding: 0;
}

.reka-container--padding-sm {
  padding: 0.75rem;
}

.reka-container--padding-md {
  padding: 1rem;
}

.reka-container--padding-lg {
  padding: 1.5rem;
}

@media (min-width: 640px) {
  .reka-container--padding-sm {
    padding: 1rem;
  }

  .reka-container--padding-md {
    padding: 1.5rem;
  }

  .reka-container--padding-lg {
    padding: 2rem;
  }
}

@media (min-width: 1024px) {
  .reka-container--padding-sm {
    padding: 1.25rem;
  }

  .reka-container--padding-md {
    padding: 2rem;
  }

  .reka-container--padding-lg {
    padding: 3rem;
  }
}

/* Centered - adds auto margins */
.reka-container--centered {
  margin-left: auto;
  margin-right: auto;
}

/* Fluid - full width but with padding */
.reka-container--fluid {
  max-width: none;
}
</style>
