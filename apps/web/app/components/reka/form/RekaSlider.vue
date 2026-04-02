<script setup lang="ts">
import {
  SliderRange,
  SliderRoot,
  SliderThumb,
  SliderTrack,
  type SliderRootEmits,
  type SliderRootProps,
} from 'reka-ui'
import { useVModel } from '@vueuse/core'

interface Props extends SliderRootProps {
  showValue?: boolean
  formatValue?: (value: number) => string
}

const props = withDefaults(defineProps<Props>(), {
  showValue: true,
  step: 1,
  min: 0,
  max: 100,
})

const emit = defineEmits<SliderRootEmits>()

const modelValue = useVModel(props, 'modelValue', emit, {
  passive: true,
  defaultValue: props.defaultValue,
})

const defaultFormat = (value: number) => String(value)
const format = props.formatValue || defaultFormat
</script>

<template>
  <div class="flex items-center gap-4">
    <SliderRoot
      v-model="modelValue"
      :disabled="disabled"
      :name="name"
      :min="min"
      :max="max"
      :step="step"
      :orientation="orientation"
      :dir="dir"
      :inverted="inverted"
      :min-steps-between-thumbs="minStepsBetweenThumbs"
      :as-child="asChild"
      :class="[
        'relative flex touch-none select-none items-center',
        orientation === 'vertical' ? 'h-full w-2 flex-col' : 'h-5 w-full',
      ]"
    >
      <SliderTrack
        :class="[
          'relative grow overflow-hidden rounded-full bg-surface-tertiary',
          orientation === 'vertical' ? 'h-full w-2' : 'h-2 w-full',
        ]"
      >
        <SliderRange
          :class="[
            'absolute rounded-full bg-accent-primary',
            orientation === 'vertical'
              ? 'w-full data-[orientation=vertical]:bottom-0'
              : 'h-full',
          ]"
        />
      </SliderTrack>

      <SliderThumb
        v-for="(_, index) in (Array.isArray(modelValue) ? modelValue : [modelValue || min])"
        :key="index"
        :class="[
          'block h-5 w-5 rounded-full bg-surface-primary border-2 border-accent-primary',
          'shadow-sm transition-transform duration-100',
          'hover:scale-110 focus:scale-110',
          'focus:outline-none focus:ring-2 focus:ring-accent-primary/50',
          'disabled:opacity-50 disabled:cursor-not-allowed',
        ]"
      />
    </SliderRoot>

    <span
      v-if="showValue"
      class="min-w-[3rem] text-sm font-medium text-text-secondary tabular-nums"
    >
      <template v-if="Array.isArray(modelValue)">
        {{ format(modelValue[0] ?? min) }} - {{ format(modelValue[1] ?? max) }}
      </template>
      <template v-else>
        {{ format(modelValue ?? min) }}
      </template>
    </span>
  </div>
</template>
