/**
 * Reka UI Theme Configuration
 *
 * Maps our existing CSS variables to Reka UI's theming system.
 * Reka UI uses CSS custom properties for component styling.
 *
 * @see https://www.reka-ui.com/docs/theming
 */

/**
 * Color palette based on our existing design tokens
 * Matches the CSS variables defined in main.css
 */
export const rekaColors = {
  // Base colors
  background: '#020617',
  foreground: '#f8fafc',

  // Surface colors
  surface: {
    primary: '#0f172a',
    secondary: '#1e293b',
    tertiary: '#334155',
  },

  // Text colors
  text: {
    primary: '#f8fafc',
    secondary: '#cbd5e1',
    tertiary: '#94a3b8',
  },

  // Accent/Brand colors
  accent: {
    primary: '#06b6d4',
    secondary: '#a78bfa',
  },

  // Status colors
  status: {
    success: '#10b981',
    warning: '#f59e0b',
    error: '#ef4444',
  },

  // Border color
  border: '#475569',

  // Overlays
  overlay: 'rgba(2, 6, 23, 0.8)',
} as const

/**
 * Reka UI CSS Variable mapping
 * These variables are used by Reka UI components
 */
export const rekaCssVariables = {
  // Base colors (required by Reka)
  '--reka-colors-background': rekaColors.background,
  '--reka-colors-foreground': rekaColors.foreground,

  // Surface colors
  '--reka-colors-surface': rekaColors.surface.primary,
  '--reka-colors-surface-secondary': rekaColors.surface.secondary,
  '--reka-colors-surface-tertiary': rekaColors.surface.tertiary,

  // Text colors
  '--reka-colors-text': rekaColors.text.primary,
  '--reka-colors-text-secondary': rekaColors.text.secondary,
  '--reka-colors-text-muted': rekaColors.text.tertiary,

  // Accent colors
  '--reka-colors-accent': rekaColors.accent.primary,
  '--reka-colors-accent-secondary': rekaColors.accent.secondary,
  '--reka-colors-primary': rekaColors.accent.primary,
  '--reka-colors-secondary': rekaColors.accent.secondary,

  // Status colors
  '--reka-colors-success': rekaColors.status.success,
  '--reka-colors-warning': rekaColors.status.warning,
  '--reka-colors-error': rekaColors.status.error,
  '--reka-colors-danger': rekaColors.status.error,

  // Border
  '--reka-colors-border': rekaColors.border,

  // Component-specific variables
  // Dialog/Popover/Tooltip backgrounds
  '--reka-colors-popover': rekaColors.surface.secondary,
  '--reka-colors-popover-foreground': rekaColors.text.primary,

  // Card backgrounds
  '--reka-colors-card': rekaColors.surface.primary,
  '--reka-colors-card-foreground': rekaColors.text.primary,

  // Input styling
  '--reka-colors-input': rekaColors.surface.secondary,
  '--reka-colors-input-background': rekaColors.surface.secondary,
  '--reka-colors-input-foreground': rekaColors.text.primary,
  '--reka-colors-input-border': rekaColors.border,

  // Button styling
  '--reka-colors-button': rekaColors.accent.primary,
  '--reka-colors-button-foreground': rekaColors.surface.primary,
  '--reka-colors-button-secondary': rekaColors.surface.secondary,
  '--reka-colors-button-secondary-foreground': rekaColors.text.primary,

  // Menu/Dropdown styling
  '--reka-colors-menu': rekaColors.surface.secondary,
  '--reka-colors-menu-foreground': rekaColors.text.primary,
  '--reka-colors-menu-border': rekaColors.border,
  '--reka-colors-menu-highlight': rekaColors.surface.tertiary,
  '--reka-colors-menu-highlight-foreground': rekaColors.text.primary,

  // Select styling
  '--reka-colors-select': rekaColors.surface.secondary,
  '--reka-colors-select-foreground': rekaColors.text.primary,
  '--reka-colors-select-highlight': rekaColors.surface.tertiary,

  // Checkbox/Radio/Switch styling
  '--reka-colors-control': rekaColors.surface.tertiary,
  '--reka-colors-control-foreground': rekaColors.text.primary,
  '--reka-colors-control-checked': rekaColors.accent.primary,
  '--reka-colors-control-checked-foreground': rekaColors.surface.primary,

  // Slider styling
  '--reka-colors-slider-track': rekaColors.surface.tertiary,
  '--reka-colors-slider-range': rekaColors.accent.primary,
  '--reka-colors-slider-thumb': rekaColors.text.primary,

  // Progress styling
  '--reka-colors-progress-track': rekaColors.surface.tertiary,
  '--reka-colors-progress-indicator': rekaColors.accent.primary,

  // Scroll area styling
  '--reka-colors-scrollbar': 'rgba(255, 255, 255, 0.08)',
  '--reka-colors-scrollbar-hover': 'rgba(255, 255, 255, 0.16)',

  // Separator styling
  '--reka-colors-separator': rekaColors.border,

  // Tooltip styling
  '--reka-colors-tooltip': rekaColors.surface.secondary,
  '--reka-colors-tooltip-foreground': rekaColors.text.primary,
} as const

/**
 * Reka UI component configuration
 * Default props and styling for components
 */
export const rekaComponentConfig = {
  // Dialog configuration
  dialog: {
    overlay: {
      class: 'fixed inset-0 z-50 bg-black/50 backdrop-blur-sm data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0',
    },
    content: {
      class: 'fixed left-[50%] top-[50%] z-50 grid w-full max-w-lg translate-x-[-50%] translate-y-[-50%] gap-4 border border-[var(--border)] bg-[var(--surface-primary)] p-6 shadow-lg duration-200 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 data-[state=closed]:slide-out-to-left-1/2 data-[state=closed]:slide-out-to-top-[48%] data-[state=open]:slide-in-from-left-1/2 data-[state=open]:slide-in-from-top-[48%] rounded-lg',
    },
    title: {
      class: 'text-lg font-semibold text-[var(--text-primary)]',
    },
    description: {
      class: 'text-sm text-[var(--text-secondary)]',
    },
    close: {
      class: 'absolute right-4 top-4 rounded-sm opacity-70 ring-offset-background transition-opacity hover:opacity-100 focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)] focus:ring-offset-2 disabled:pointer-events-none data-[state=open]:bg-[var(--surface-secondary)] data-[state=open]:text-[var(--text-secondary)]',
    },
  },

  // Popover configuration
  popover: {
    content: {
      class: 'z-50 w-72 rounded-md border border-[var(--border)] bg-[var(--surface-secondary)] p-4 text-[var(--text-primary)] shadow-md outline-none data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2',
    },
  },

  // Tooltip configuration
  tooltip: {
    content: {
      class: 'z-50 overflow-hidden rounded-md border border-[var(--border)] bg-[var(--surface-secondary)] px-3 py-1.5 text-sm text-[var(--text-primary)] shadow-md animate-in fade-in-0 zoom-in-95 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95 data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2',
    },
  },

  // Dropdown menu configuration
  dropdownMenu: {
    content: {
      class: 'z-50 min-w-[8rem] overflow-hidden rounded-md border border-[var(--border)] bg-[var(--surface-secondary)] p-1 text-[var(--text-primary)] shadow-md data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2',
    },
    item: {
      class: 'relative flex cursor-default select-none items-center rounded-sm px-2 py-1.5 text-sm outline-none transition-colors focus:bg-[var(--surface-tertiary)] focus:text-[var(--text-primary)] data-[disabled]:pointer-events-none data-[disabled]:opacity-50',
    },
    separator: {
      class: '-mx-1 my-1 h-px bg-[var(--border)]',
    },
  },

  // Select configuration
  select: {
    trigger: {
      class: 'flex h-10 w-full items-center justify-between rounded-md border border-[var(--border)] bg-[var(--surface-secondary)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)] focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50',
    },
    content: {
      class: 'relative z-50 max-h-96 min-w-[8rem] overflow-hidden rounded-md border border-[var(--border)] bg-[var(--surface-secondary)] text-[var(--text-primary)] shadow-md data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2',
    },
    item: {
      class: 'relative flex w-full cursor-default select-none items-center rounded-sm py-1.5 pl-8 pr-2 text-sm outline-none focus:bg-[var(--surface-tertiary)] focus:text-[var(--text-primary)] data-[disabled]:pointer-events-none data-[disabled]:opacity-50',
    },
    itemIndicator: {
      class: 'absolute left-2 flex h-3.5 w-3.5 items-center justify-center',
    },
  },

  // Checkbox configuration
  checkbox: {
    root: {
      class: 'peer h-4 w-4 shrink-0 rounded-sm border border-[var(--border)] ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:bg-[var(--accent-primary)] data-[state=checked]:text-[var(--surface-primary)]',
    },
    indicator: {
      class: 'flex items-center justify-center text-current',
    },
  },

  // Switch configuration
  switch: {
    root: {
      class: 'peer inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)] focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:bg-[var(--accent-primary)] data-[state=unchecked]:bg-[var(--surface-tertiary)]',
    },
    thumb: {
      class: 'pointer-events-none block h-5 w-5 rounded-full bg-[var(--text-primary)] shadow-lg ring-0 transition-transform data-[state=checked]:translate-x-5 data-[state=unchecked]:translate-x-0',
    },
  },

  // Radio group configuration
  radioGroup: {
    item: {
      class: 'aspect-square h-4 w-4 rounded-full border border-[var(--border)] text-[var(--accent-primary)] ring-offset-background focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50',
    },
    indicator: {
      class: 'flex items-center justify-center',
    },
  },

  // Slider configuration
  slider: {
    root: {
      class: 'relative flex w-full touch-none select-none items-center',
    },
    track: {
      class: 'relative h-2 w-full grow overflow-hidden rounded-full bg-[var(--surface-tertiary)]',
    },
    range: {
      class: 'absolute h-full bg-[var(--accent-primary)]',
    },
    thumb: {
      class: 'block h-5 w-5 rounded-full border-2 border-[var(--accent-primary)] bg-[var(--background)] ring-offset-background transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)] focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50',
    },
  },

  // Tabs configuration
  tabs: {
    list: {
      class: 'inline-flex h-10 items-center justify-center rounded-md bg-[var(--surface-secondary)] p-1 text-[var(--text-secondary)]',
    },
    trigger: {
      class: 'inline-flex items-center justify-center whitespace-nowrap rounded-sm px-3 py-1.5 text-sm font-medium ring-offset-background transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)] focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 data-[state=active]:bg-[var(--surface-primary)] data-[state=active]:text-[var(--text-primary)] data-[state=active]:shadow-sm',
    },
    content: {
      class: 'mt-2 ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)] focus-visible:ring-offset-2',
    },
  },

  // Accordion configuration
  accordion: {
    item: {
      class: 'border-b border-[var(--border)]',
    },
    trigger: {
      class: 'flex flex-1 items-center justify-between py-4 font-medium transition-all hover:underline [&[data-state=open]>svg]:rotate-180',
    },
    content: {
      class: 'overflow-hidden text-sm transition-all data-[state=closed]:animate-accordion-up data-[state=open]:animate-accordion-down',
    },
  },

  // Collapsible configuration
  collapsible: {
    content: {
      class: 'overflow-hidden transition-all data-[state=closed]:animate-collapsible-up data-[state=open]:animate-collapsible-down',
    },
  },

  // Scroll area configuration
  scrollArea: {
    viewport: {
      class: 'h-full w-full rounded-[inherit]',
    },
    scrollbar: {
      class: 'flex touch-none select-none transition-colors',
    },
    thumb: {
      class: 'relative flex-1 rounded-full bg-[var(--reka-colors-scrollbar)] hover:bg-[var(--reka-colors-scrollbar-hover)]',
    },
  },

  // Separator configuration
  separator: {
    class: 'shrink-0 bg-[var(--border)]',
  },

  // Progress configuration
  progress: {
    root: {
      class: 'relative h-4 w-full overflow-hidden rounded-full bg-[var(--surface-tertiary)]',
    },
    indicator: {
      class: 'h-full w-full flex-1 bg-[var(--accent-primary)] transition-all',
    },
  },

  // Avatar configuration
  avatar: {
    root: {
      class: 'relative flex h-10 w-10 shrink-0 overflow-hidden rounded-full',
    },
    image: {
      class: 'aspect-square h-full w-full',
    },
    fallback: {
      class: 'flex h-full w-full items-center justify-center rounded-full bg-[var(--surface-secondary)] text-[var(--text-primary)]',
    },
  },
} as const

/**
 * Animation timing configuration for Reka UI transitions
 */
export const rekaAnimationConfig = {
  durations: {
    instant: '0ms',
    fast: '100ms',
    normal: '200ms',
    slow: '300ms',
  },
  easings: {
    default: 'cubic-bezier(0.4, 0, 0.2, 1)',
    in: 'cubic-bezier(0.4, 0, 1, 1)',
    out: 'cubic-bezier(0, 0, 0.2, 1)',
    inOut: 'cubic-bezier(0.4, 0, 0.2, 1)',
    spring: 'cubic-bezier(0.34, 1.56, 0.64, 1)',
  },
} as const

/**
 * Helper function to apply CSS variables to document
 * Call this in your app initialization to set up Reka UI theming
 */
export function applyRekaTheme(element: HTMLElement = document.documentElement): void {
  Object.entries(rekaCssVariables).forEach(([key, value]) => {
    element.style.setProperty(key, value)
  })
}

/**
 * Helper function to generate CSS string for Reka UI theme
 * Can be used in style blocks or CSS-in-JS
 */
export function generateRekaThemeCss(): string {
  return Object.entries(rekaCssVariables)
    .map(([key, value]) => `${key}: ${value};`)
    .join('\n')
}

/**
 * Export all theme configuration
 */
export const rekaTheme = {
  colors: rekaColors,
  cssVariables: rekaCssVariables,
  components: rekaComponentConfig,
  animations: rekaAnimationConfig,
  applyTheme: applyRekaTheme,
  generateCss: generateRekaThemeCss,
} as const

export default rekaTheme
