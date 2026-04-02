import { defineNuxtPlugin } from '#app'

interface RekaConfig {
  dir?: 'ltr' | 'rtl'
}

/**
 * Reka UI Plugin
 * Configures Reka UI with our custom theme settings
 * @see https://www.reka-ui.com/
 */
export default defineNuxtPlugin(() => {
  // Configure Reka UI global settings
  const config: Partial<RekaConfig> = {
    // Global configuration options
    dir: 'ltr',
  }

  // Provide Reka UI configuration to the app
  return {
    provide: {
      rekaConfig: config,
    },
  }
})

// Type augmentation for Nuxt
declare module '#app' {
  interface NuxtApp {
    $rekaConfig: Partial<RekaConfig>
  }
}

declare module '@vue/runtime-core' {
  interface ComponentCustomProperties {
    $rekaConfig: Partial<RekaConfig>
  }
}
