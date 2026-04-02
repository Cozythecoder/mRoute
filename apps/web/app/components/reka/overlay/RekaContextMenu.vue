<script setup lang="ts">
import {
  ContextMenuRoot,
  ContextMenuTrigger,
  ContextMenuPortal,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuGroup,
  ContextMenuLabel,
  ContextMenuSeparator,
  ContextMenuCheckboxItem,
  ContextMenuRadioGroup,
  ContextMenuRadioItem,
  ContextMenuSub,
  ContextMenuSubTrigger,
  ContextMenuSubContent
} from 'reka-ui'

const emit = defineEmits<{
  open: []
  close: []
}>()

const handleOpen = () => emit('open')
const handleClose = () => emit('close')
</script>

<template>
  <ContextMenuRoot @open-change="(open) => open ? handleOpen() : handleClose()">
    <ContextMenuTrigger as-child>
      <slot name="trigger" />
    </ContextMenuTrigger>

    <ContextMenuPortal>
      <ContextMenuContent
        :class="[
          'z-50 min-w-[12rem] p-1',
          'bg-surface-secondary border border-border rounded-xl shadow-xl',
          'data-[state=open]:animate-fadeIn data-[state=closed]:animate-fadeOut',
          'focus:outline-none'
        ]"
      >
        <slot />
      </ContextMenuContent>
    </ContextMenuPortal>
  </ContextMenuRoot>
</template>

<script lang="ts">
// Export child components for convenience
export {
  ContextMenuItem as RekaContextMenuItem,
  ContextMenuGroup as RekaContextMenuGroup,
  ContextMenuLabel as RekaContextMenuLabel,
  ContextMenuSeparator as RekaContextMenuSeparator,
  ContextMenuCheckboxItem as RekaContextMenuCheckboxItem,
  ContextMenuRadioGroup as RekaContextMenuRadioGroup,
  ContextMenuRadioItem as RekaContextMenuRadioItem,
  ContextMenuSub as RekaContextMenuSub,
  ContextMenuSubTrigger as RekaContextMenuSubTrigger,
  ContextMenuSubContent as RekaContextMenuSubContent
}
</script>
