export default defineNuxtConfig({
  compatibilityDate: "2026-03-27",
  ssr: false,
  colorMode: {
    preference: 'dark',
    fallback: 'dark',
    classSuffix: '',
  },
  runtimeConfig: {
    // Server-side only
    jwtSecret: process.env.JWT_SECRET || '',
    jwtRefreshSecret: process.env.JWT_REFRESH_SECRET || '',
    anthropicClientId: process.env.ANTHROPIC_CLIENT_ID || '',
    anthropicClientSecret: process.env.ANTHROPIC_CLIENT_SECRET || '',
    githubClientId: process.env.GITHUB_CLIENT_ID || '',
    githubClientSecret: process.env.GITHUB_CLIENT_SECRET || '',
    googleClientId: process.env.GOOGLE_CLIENT_ID || '',
    googleClientSecret: process.env.GOOGLE_CLIENT_SECRET || '',
    // Public (client-side)
    public: {
      anthropicAuth: process.env.ANTHROPIC_AUTH_ENABLED || 'false',
      githubAuth: process.env.GITHUB_AUTH_ENABLED || 'false',
      googleAuth: process.env.GOOGLE_AUTH_ENABLED || 'false',
      ssoEnabled: process.env.SSO_ENABLED || 'false',
    }
  },
  nitro: {
    preset: 'node',
    esbuild: {
      options: {
        target: 'es2022'
      }
    },
    experimental: {
      websocket: true
    }
  },
  vite: {
    build: {
      rollupOptions: {
        external: ['@mroute/core', 'child_process', 'readline', 'fs', 'path', 'os']
      }
    }
  },
  modules: ["@nuxt/ui", "@vueuse/nuxt"],
  devtools: {
    enabled: false
  },
  css: ["~/assets/css/main.css"],
  app: {
    head: {
      title: "mRoute | Multi-Provider Agent Gateway",
      meta: [
        {
          name: "description",
          content:
            "mRoute is a local open-source gateway for routing across free tiers and executable provider/model routes, with runtime state, approvals, and scenario workflows."
        }
      ],
      htmlAttrs: {
        class: 'dark',
      }
    }
  },
  // Auto-import components from the components directory
  components: {
    dirs: [
      {
        path: '~/components',
        pathPrefix: false,
      }
    ]
  },
  // Global type definitions
  typescript: {
    typeCheck: false,
    strict: false,
  }
});
