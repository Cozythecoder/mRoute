<script setup lang="ts">
interface Props {
  lines?: number
  width?: string | string[]
  height?: string
  circle?: boolean
  circleSize?: string
  animated?: boolean
  className?: string
}

const props = withDefaults(defineProps<Props>(), {
  lines: 3,
  height: 'h-4',
  circle: false,
  circleSize: 'h-12 w-12',
  animated: true,
})

const getLineWidth = (index: number): string => {
  if (typeof props.width === 'string') {
    return props.width
  }
  if (Array.isArray(props.width) && index < props.width.length) {
    return props.width[index]
  }
  // Default alternating widths
  const defaults = ['w-full', 'w-5/6', 'w-4/6', 'w-3/4', 'w-2/3']
  return defaults[index % defaults.length]
}

const baseClasses = 'bg-gray-200 dark:bg-gray-700 rounded'
const animatedClasses = 'motion-safe:animate-pulse'
</script>

<template>
  <!-- Circle Skeleton -->
  <div
    v-if="circle"
    :class="[
      baseClasses,
      animated && animatedClasses,
      circleSize,
      'rounded-full',
      className,
    ]"
  />

  <!-- Lines Skeleton -->
  <div
    v-else
    class="space-y-3"
    :class="className"
  >
    <div
      v-for="i in lines"
      :key="i"
      :class="[
        baseClasses,
        animated && animatedClasses,
        height,
        getLineWidth(i - 1),
      ]"
    />
  </div>
</template>
