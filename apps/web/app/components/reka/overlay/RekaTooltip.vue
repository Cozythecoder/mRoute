<script setup lang="ts">
import {
  TooltipProvider,
  TooltipRoot,
  TooltipTrigger,
  TooltipPortal,
  TooltipContent,
  TooltipArrow
} from 'reka-ui'

interface Props {
  content: string
  side?: 'top' | 'right' | 'bottom' | 'left'
  align?: 'start' | 'center' | 'end'
  sideOffset?: number
  delayDuration?: number
  disableHoverableContent?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  side: 'top',
  align: 'center',
  sideOffset: 4,
  delayDuration: 200,
  disableHoverableContent: false
})
</script>

<template>
  <TooltipProvider :delay-duration="delayDuration" :disable-hoverable-content="disableHoverableContent">
    <TooltipRoot>
      <TooltipTrigger as-child>
        <slot />
      </TooltipTrigger>

      <TooltipPortal>
        <TooltipContent
          :side="side"
          :align="align"
          :side-offset="sideOffset"
          :class="[
            'z-50 px-3 py-1.5',
            'bg-surface-inverse text-text-inverse text-sm',
            'rounded-lg shadow-lg',
            'data-[state=delayed-open]:animate-fadeIn data-[state=closed]:animate-fadeOut',
            'select-none'
          ]"
        >
          {{ content }}
          <TooltipArrow
            class="fill-surface-inverse"
            :width="8"
            :height="4"
          />
        </TooltipContent>
      </TooltipPortal>
    </TooltipRoot>
  </TooltipProvider>
</template>
