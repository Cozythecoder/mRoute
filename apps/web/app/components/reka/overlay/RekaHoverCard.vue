<script setup lang="ts">
import {
  HoverCardRoot,
  HoverCardTrigger,
  HoverCardPortal,
  HoverCardContent,
  HoverCardArrow
} from 'reka-ui'

interface Props {
  side?: 'top' | 'right' | 'bottom' | 'left'
  align?: 'start' | 'center' | 'end'
  sideOffset?: number
  alignOffset?: number
  openDelay?: number
  closeDelay?: number
}

const props = withDefaults(defineProps<Props>(), {
  side: 'bottom',
  align: 'center',
  sideOffset: 4,
  alignOffset: 0,
  openDelay: 200,
  closeDelay: 200
})
</script>

<template>
  <HoverCardRoot :open-delay="openDelay" :close-delay="closeDelay">
    <HoverCardTrigger as-child>
      <slot name="trigger" />
    </HoverCardTrigger>

    <HoverCardPortal>
      <HoverCardContent
        :side="side"
        :align="align"
        :side-offset="sideOffset"
        :align-offset="alignOffset"
        :class="[
          'z-50 w-80',
          'bg-surface-secondary border border-border rounded-xl shadow-xl',
          'data-[state=open]:animate-fadeIn data-[state=closed]:animate-fadeOut',
          'focus:outline-none'
        ]"
      >
        <div class="p-4 text-text-primary">
          <slot />
        </div>

        <HoverCardArrow
          class="fill-surface-secondary stroke-border"
          :width="8"
          :height="4"
        />
      </HoverCardContent>
    </HoverCardPortal>
  </HoverCardRoot>
</template>
