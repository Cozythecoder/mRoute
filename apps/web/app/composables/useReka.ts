import { ref, computed } from 'vue'

type OpenableProps = {
  defaultOpen?: boolean
  [key: string]: unknown
}

type ValueProps<T> = {
  defaultValue?: T
  [key: string]: unknown
}

type ScrollAreaProps = Record<string, unknown>
type ScrollbarProps = {
  orientation?: 'vertical' | 'horizontal'
}

/**
 * Composable for Reka UI Dialog component
 * Provides reactive state management for dialogs
 */
export function useRekaDialog(props?: OpenableProps) {
  const open = ref(props?.defaultOpen ?? false)

  const handlers = {
    'onUpdate:open': (value: boolean) => {
      open.value = value
    },
  }

  const dialogProps = computed(() => ({
    open: open.value,
    ...props,
    ...handlers,
  }))

  return {
    open,
    dialogProps,
    openDialog: () => (open.value = true),
    closeDialog: () => (open.value = false),
    toggleDialog: () => (open.value = !open.value),
  }
}

/**
 * Composable for Reka UI Popover component
 */
export function useRekaPopover(props?: OpenableProps) {
  const open = ref(props?.defaultOpen ?? false)

  const handlers = {
    'onUpdate:open': (value: boolean) => {
      open.value = value
    },
  }

  const popoverProps = computed(() => ({
    open: open.value,
    ...props,
    ...handlers,
  }))

  return {
    open,
    popoverProps,
    openPopover: () => (open.value = true),
    closePopover: () => (open.value = false),
    togglePopover: () => (open.value = !open.value),
  }
}

/**
 * Composable for Reka UI Tooltip component
 */
export function useRekaTooltip(props?: OpenableProps) {
  const open = ref(props?.defaultOpen ?? false)

  const handlers = {
    'onUpdate:open': (value: boolean) => {
      open.value = value
    },
  }

  const tooltipProps = computed(() => ({
    open: open.value,
    ...props,
    ...handlers,
  }))

  return {
    open,
    tooltipProps,
    showTooltip: () => (open.value = true),
    hideTooltip: () => (open.value = false),
  }
}

/**
 * Composable for Reka UI Dropdown Menu component
 */
export function useRekaDropdownMenu(props?: OpenableProps) {
  const open = ref(props?.defaultOpen ?? false)

  const handlers = {
    'onUpdate:open': (value: boolean) => {
      open.value = value
    },
  }

  const dropdownMenuProps = computed(() => ({
    open: open.value,
    ...props,
    ...handlers,
  }))

  return {
    open,
    dropdownMenuProps,
    openMenu: () => (open.value = true),
    closeMenu: () => (open.value = false),
    toggleMenu: () => (open.value = !open.value),
  }
}

/**
 * Composable for Reka UI Context Menu component
 */
export function useRekaContextMenu(props?: OpenableProps) {
  const open = ref(props?.defaultOpen ?? false)

  const handlers = {
    'onUpdate:open': (value: boolean) => {
      open.value = value
    },
  }

  const contextMenuProps = computed(() => ({
    open: open.value,
    ...props,
    ...handlers,
  }))

  return {
    open,
    contextMenuProps,
    openMenu: () => (open.value = true),
    closeMenu: () => (open.value = false),
  }
}

/**
 * Composable for Reka UI Hover Card component
 */
export function useRekaHoverCard(props?: OpenableProps) {
  const open = ref(props?.defaultOpen ?? false)

  const handlers = {
    'onUpdate:open': (value: boolean) => {
      open.value = value
    },
  }

  const hoverCardProps = computed(() => ({
    open: open.value,
    ...props,
    ...handlers,
  }))

  return {
    open,
    hoverCardProps,
    showCard: () => (open.value = true),
    hideCard: () => (open.value = false),
  }
}

/**
 * Composable for Reka UI Accordion component
 */
export function useRekaAccordion(props?: ValueProps<string | string[] | undefined>) {
  const value = ref<string | string[] | undefined>(props?.defaultValue)

  const handlers = {
    'onUpdate:value': (newValue: string | string[]) => {
      value.value = newValue
    },
  }

  const accordionProps = computed(() => ({
    value: value.value,
    ...props,
    ...handlers,
  }))

  return {
    value,
    accordionProps,
    setValue: (newValue: string | string[]) => (value.value = newValue),
    getValue: () => value.value,
  }
}

/**
 * Composable for Reka UI Collapsible component
 */
export function useRekaCollapsible(props?: OpenableProps) {
  const open = ref(props?.defaultOpen ?? false)

  const handlers = {
    'onUpdate:open': (value: boolean) => {
      open.value = value
    },
  }

  const collapsibleProps = computed(() => ({
    open: open.value,
    ...props,
    ...handlers,
  }))

  return {
    open,
    collapsibleProps,
    expand: () => (open.value = true),
    collapse: () => (open.value = false),
    toggle: () => (open.value = !open.value),
  }
}

/**
 * Composable for Reka UI Tabs component
 */
export function useRekaTabs(props?: ValueProps<string | undefined>) {
  const value = ref<string | undefined>(props?.defaultValue)

  const handlers = {
    'onUpdate:value': (newValue: string) => {
      value.value = newValue
    },
  }

  const tabsProps = computed(() => ({
    value: value.value,
    ...props,
    ...handlers,
  }))

  return {
    value,
    tabsProps,
    setTab: (tabValue: string) => (value.value = tabValue),
    getTab: () => value.value,
  }
}

/**
 * Composable for Reka UI Select component
 */
export function useRekaSelect(props?: ValueProps<string | undefined>) {
  const value = ref<string | undefined>(props?.defaultValue)
  const open = ref(false)

  const handlers = {
    'onUpdate:value': (newValue: string) => {
      value.value = newValue
    },
    'onUpdate:open': (isOpen: boolean) => {
      open.value = isOpen
    },
  }

  const selectProps = computed(() => ({
    value: value.value,
    open: open.value,
    ...props,
    ...handlers,
  }))

  return {
    value,
    open,
    selectProps,
    setValue: (newValue: string) => (value.value = newValue),
    getValue: () => value.value,
    openSelect: () => (open.value = true),
    closeSelect: () => (open.value = false),
  }
}

/**
 * Composable for Reka UI Checkbox component
 */
export function useRekaCheckbox(props?: ValueProps<boolean>) {
  const checked = ref(props?.defaultValue ?? false)

  const handlers = {
    'onUpdate:checked': (value: boolean | 'indeterminate') => {
      checked.value = value as boolean
    },
  }

  const checkboxProps = computed(() => ({
    checked: checked.value,
    ...props,
    ...handlers,
  }))

  return {
    checked,
    checkboxProps,
    check: () => (checked.value = true),
    uncheck: () => (checked.value = false),
    toggle: () => (checked.value = !checked.value),
  }
}

/**
 * Composable for Reka UI Radio Group component
 */
export function useRekaRadioGroup(props?: ValueProps<string | undefined>) {
  const value = ref<string | undefined>(props?.defaultValue)

  const handlers = {
    'onUpdate:value': (newValue: string) => {
      value.value = newValue
    },
  }

  const radioGroupProps = computed(() => ({
    value: value.value,
    ...props,
    ...handlers,
  }))

  return {
    value,
    radioGroupProps,
    setValue: (newValue: string) => (value.value = newValue),
    getValue: () => value.value,
  }
}

/**
 * Composable for Reka UI Switch component
 */
export function useRekaSwitch(props?: ValueProps<boolean>) {
  const checked = ref(props?.defaultValue ?? false)

  const handlers = {
    'onUpdate:checked': (value: boolean) => {
      checked.value = value
    },
  }

  const switchProps = computed(() => ({
    checked: checked.value,
    ...props,
    ...handlers,
  }))

  return {
    checked,
    switchProps,
    turnOn: () => (checked.value = true),
    turnOff: () => (checked.value = false),
    toggle: () => (checked.value = !checked.value),
  }
}

/**
 * Composable for Reka UI Toggle Group component
 */
export function useRekaToggleGroup(props?: ValueProps<string | string[] | undefined>) {
  const value = ref<string | string[] | undefined>(props?.defaultValue)

  const handlers = {
    'onUpdate:value': (newValue: string | string[]) => {
      value.value = newValue
    },
  }

  const toggleGroupProps = computed(() => ({
    value: value.value,
    ...props,
    ...handlers,
  }))

  return {
    value,
    toggleGroupProps,
    setValue: (newValue: string | string[]) => (value.value = newValue),
    getValue: () => value.value,
  }
}

/**
 * Composable for Reka UI Slider component
 */
export function useRekaSlider(props?: ValueProps<number | number[] | undefined>) {
  const value = ref<number | number[] | undefined>(props?.defaultValue)

  const handlers = {
    'onUpdate:value': (newValue: number | number[]) => {
      value.value = newValue
    },
  }

  const sliderProps = computed(() => ({
    value: value.value,
    ...props,
    ...handlers,
  }))

  return {
    value,
    sliderProps,
    setValue: (newValue: number | number[]) => (value.value = newValue),
    getValue: () => value.value,
  }
}

/**
 * Composable for Reka UI Menubar component
 */
export function useRekaMenubar(props?: ValueProps<string | undefined>) {
  const value = ref<string | undefined>(props?.defaultValue)

  const handlers = {
    'onUpdate:value': (newValue: string) => {
      value.value = newValue
    },
  }

  const menubarProps = computed(() => ({
    value: value.value,
    ...props,
    ...handlers,
  }))

  return {
    value,
    menubarProps,
    setValue: (newValue: string) => (value.value = newValue),
    getValue: () => value.value,
  }
}

/**
 * Composable for Reka UI Navigation Menu component
 */
export function useRekaNavigationMenu(props?: ValueProps<string | undefined>) {
  const value = ref<string | undefined>(props?.defaultValue)

  const handlers = {
    'onUpdate:value': (newValue: string) => {
      value.value = newValue
    },
  }

  const navigationMenuProps = computed(() => ({
    value: value.value,
    ...props,
    ...handlers,
  }))

  return {
    value,
    navigationMenuProps,
    setValue: (newValue: string) => (value.value = newValue),
    getValue: () => value.value,
  }
}

/**
 * Composable for Reka UI Scroll Area component
 */
export function useRekaScrollArea(props?: ScrollAreaProps) {
  const scrollbarProps: ScrollbarProps = {
    orientation: 'vertical',
  }

  const scrollAreaProps = computed(() => ({
    ...props,
  }))

  return {
    scrollAreaProps,
    scrollbarProps,
  }
}

/**
 * Composable for Reka UI Progress component
 */
export function useRekaProgress(props?: ValueProps<number>) {
  const value = ref<number | undefined>(props?.defaultValue ?? 0)

  const handlers = {
    'onUpdate:value': (newValue: number) => {
      value.value = newValue
    },
  }

  const progressProps = computed(() => ({
    value: value.value,
    ...props,
    ...handlers,
  }))

  return {
    value,
    progressProps,
    setValue: (newValue: number) => (value.value = newValue),
    getValue: () => value.value,
  }
}

/**
 * Global Reka UI composable that provides all component composables
 * Useful for importing multiple composables at once
 */
export function useReka() {
  return {
    // Primitive composables
    useDialog: useRekaDialog,
    usePopover: useRekaPopover,
    useTooltip: useRekaTooltip,
    useDropdownMenu: useRekaDropdownMenu,
    useContextMenu: useRekaContextMenu,
    useHoverCard: useRekaHoverCard,
    useAccordion: useRekaAccordion,
    useCollapsible: useRekaCollapsible,
    useTabs: useRekaTabs,
    useSelect: useRekaSelect,
    useCheckbox: useRekaCheckbox,
    useRadioGroup: useRekaRadioGroup,
    useSwitch: useRekaSwitch,
    useToggleGroup: useRekaToggleGroup,
    useSlider: useRekaSlider,
    useMenubar: useRekaMenubar,
    useNavigationMenu: useRekaNavigationMenu,
    useScrollArea: useRekaScrollArea,
    useProgress: useRekaProgress,
  }
}
