<script setup lang="ts">
import {
  PopoverRoot,
  PopoverTrigger,
  PopoverPortal,
  PopoverContent,
  PopoverArrow,
  PopoverClose
} from 'reka-ui'

interface Props {
  side?: 'top' | 'right' | 'bottom' | 'left'
  align?: 'start' | 'center' | 'end'
  sideOffset?: number
  alignOffset?: number
  avoidCollisions?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  side: 'bottom',
  align: 'center',
  sideOffset: 4,
  alignOffset: 0,
  avoidCollisions: true
})

const emit = defineEmits<{
  open: []
  close: []
}>()

const handleOpen = () => emit('open')
const handleClose = () => emit('close')
</script>

<template>
  <PopoverRoot @open-change="(open) => open ? handleOpen() : handleClose()">
    <PopoverTrigger as-child>
      <slot name="trigger" />
    </PopoverTrigger>

    <PopoverPortal>
      <PopoverContent
        :side="side"
        :align="align"
        :side-offset="sideOffset"
        :align-offset="alignOffset"
        :avoid-collisions="avoidCollisions"
        :class="[
          'z-50 w-72 p-4',
          'bg-surface-secondary border border-border rounded-xl shadow-xl',
          'data-[state=open]:animate-fadeIn data-[state=closed]:animate-fadeOut',
          'focus:outline-none'
        ]"
      >
        <div class="text-text-primary">
          <slot />
        </div>

        <PopoverArrow
          class="fill-surface-secondary stroke-border"
          :width="8"
          :height="4"
        />

        <PopoverClose
          v-if="$slots.close"
          as-child
          class="absolute top-2 right-2"
        >
          <slot name="close" />
        </PopoverClose>
      </PopoverContent>
    </PopoverPortal>
  </PopoverRoot>
</template>
