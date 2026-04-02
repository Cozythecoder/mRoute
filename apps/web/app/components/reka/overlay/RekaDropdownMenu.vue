<script setup lang="ts">
import {
  DropdownMenuRoot,
  DropdownMenuTrigger,
  DropdownMenuPortal,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuCheckboxItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSub,
  DropdownMenuSubTrigger,
  DropdownMenuSubContent,
  DropdownMenuArrow
} from 'reka-ui'

interface Props {
  side?: 'top' | 'right' | 'bottom' | 'left'
  align?: 'start' | 'center' | 'end'
  sideOffset?: number
  alignOffset?: number
}

const props = withDefaults(defineProps<Props>(), {
  side: 'bottom',
  align: 'start',
  sideOffset: 4,
  alignOffset: 0
})

const emit = defineEmits<{
  open: []
  close: []
}>()

const handleOpen = () => emit('open')
const handleClose = () => emit('close')
</script>

<template>
  <DropdownMenuRoot @open-change="(open) => open ? handleOpen() : handleClose()">
    <DropdownMenuTrigger as-child>
      <slot name="trigger" />
    </DropdownMenuTrigger>

    <DropdownMenuPortal>
      <DropdownMenuContent
        :side="side"
        :align="align"
        :side-offset="sideOffset"
        :align-offset="alignOffset"
        :class="[
          'z-50 min-w-[12rem] p-1',
          'bg-surface-secondary border border-border rounded-xl shadow-xl',
          'data-[state=open]:animate-fadeIn data-[state=closed]:animate-fadeOut',
          'focus:outline-none'
        ]"
      >
        <slot />
        <DropdownMenuArrow class="fill-surface-secondary" />
      </DropdownMenuContent>
    </DropdownMenuPortal>
  </DropdownMenuRoot>
</template>

<script lang="ts">
// Export child components for convenience
export {
  DropdownMenuItem as RekaDropdownMenuItem,
  DropdownMenuGroup as RekaDropdownMenuGroup,
  DropdownMenuLabel as RekaDropdownMenuLabel,
  DropdownMenuSeparator as RekaDropdownMenuSeparator,
  DropdownMenuCheckboxItem as RekaDropdownMenuCheckboxItem,
  DropdownMenuRadioGroup as RekaDropdownMenuRadioGroup,
  DropdownMenuRadioItem as RekaDropdownMenuRadioItem,
  DropdownMenuSub as RekaDropdownMenuSub,
  DropdownMenuSubTrigger as RekaDropdownMenuSubTrigger,
  DropdownMenuSubContent as RekaDropdownMenuSubContent
}
</script>
