<!--
  Login Page - Full-page login for redirect scenarios
  Dark theme: bg #0a0a0f, glass rgba(17,17,25,0.6), cyan accent #06b6d4
-->
<template>
  <div class="flex min-h-screen items-center justify-center bg-[var(--surface-primary)] p-4">
    <div class="w-full max-w-md">
      <!-- Logo Header -->
      <div class="mb-8 text-center">
        <div class="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-cyan-500/20 to-blue-500/10 border border-cyan-500/20">
          <UIcon name="i-heroicons-sparkles" class="h-8 w-8 text-cyan-400" />
        </div>
        <h1 class="text-2xl font-bold text-[var(--text-primary)]">mRoute</h1>
        <p class="mt-1 text-sm text-[var(--text-secondary)]">Multi-Provider Agent Gateway</p>
      </div>

      <!-- Login Dialog Content (inline) -->
      <div class="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface-primary)] shadow-2xl">
        <!-- Header -->
        <div class="relative overflow-hidden bg-gradient-to-br from-[var(--surface-secondary)] to-[var(--surface-primary)] p-6">
          <div class="absolute -right-8 -top-8 h-32 w-32 rounded-full bg-cyan-500/10 blur-3xl" />
          <div class="absolute -left-8 -bottom-8 h-24 w-24 rounded-full bg-cyan-500/5 blur-2xl" />

          <div class="relative">
            <h2 class="text-xl font-semibold text-[var(--text-primary)]">
              {{ currentStep === 'login' ? 'Sign In' : currentStep === 'register' ? 'Create Account' : 'Reset Password' }}
            </h2>
            <p class="mt-1 text-sm text-[var(--text-secondary)]">
              {{ currentStep === 'login' ? 'Welcome back' : currentStep === 'register' ? 'Get started with mRoute' : 'Recover your account' }}
            </p>
          </div>
        </div>

        <!-- Content -->
        <div class="p-6">
          <!-- Login Form -->
          <div v-if="currentStep === 'login'" class="space-y-5">
            <!-- Tabs -->
            <div class="flex rounded-lg border border-[var(--border)] bg-[var(--surface-secondary)] p-1">
              <button
                class="flex-1 rounded-md py-2 text-sm font-medium transition-all"
                :class="activeTab === 'credentials' ? 'bg-cyan-500/20 text-cyan-400' : 'text-[var(--text-secondary)]'"
                @click="activeTab = 'credentials'"
              >
                Credentials
              </button>
              <button
                class="flex-1 rounded-md py-2 text-sm font-medium transition-all"
                :class="activeTab === 'apikey' ? 'bg-cyan-500/20 text-cyan-400' : 'text-[var(--text-secondary)]'"
                @click="activeTab = 'apikey'"
              >
                API Key
              </button>
            </div>

            <!-- Credentials -->
            <div v-if="activeTab === 'credentials'" class="space-y-4">
              <div>
                <label class="mb-1.5 block text-sm font-medium text-[var(--text-primary)]">Username or Email</label>
                <div class="relative">
                  <UIcon name="i-heroicons-user" class="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-tertiary)]" />
                  <input
                    v-model="credentials.username"
                    type="text"
                    class="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-secondary)] py-2.5 pl-10 pr-4 text-sm text-[var(--text-primary)] placeholder-[var(--text-tertiary)] transition-all focus:border-cyan-500/50 focus:outline-none"
                    @keyup.enter="login"
                  />
                </div>
              </div>

              <div>
                <div class="mb-1.5 flex items-center justify-between">
                  <label class="text-sm font-medium text-[var(--text-primary)]">Password</label>
                  <NuxtLink to="/forgot-password" class="text-xs text-cyan-400 hover:underline">
                    Forgot password?
                  </NuxtLink>
                </div>
                <div class="relative">
                  <UIcon name="i-heroicons-lock-closed" class="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-tertiary)]" />
                  <input
                    v-model="credentials.password"
                    :type="showPassword ? 'text' : 'password'"
                    class="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-secondary)] py-2.5 pl-10 pr-10 text-sm text-[var(--text-primary)] placeholder-[var(--text-tertiary)] transition-all focus:border-cyan-500/50 focus:outline-none"
                    @keyup.enter="login"
                  />
                  <button class="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-tertiary)]" @click="showPassword = !showPassword">
                    <UIcon :name="showPassword ? 'i-heroicons-eye-slash' : 'i-heroicons-eye'" class="h-4 w-4" />
                  </button>
                </div>
              </div>

              <button
                class="w-full rounded-lg bg-gradient-to-r from-cyan-600 to-cyan-500 py-2.5 font-medium text-white transition-all hover:from-cyan-500 hover:to-cyan-400 disabled:opacity-50"
                :disabled="loading || !credentials.username || !credentials.password"
                @click="login"
              >
                <span v-if="loading" class="flex items-center justify-center gap-2">
                  <UIcon name="i-heroicons-arrow-path" class="h-4 w-4 animate-spin" />
                  Signing in...
                </span>
                <span v-else>Sign In</span>
              </button>

              <p class="text-center text-sm text-[var(--text-tertiary)]">
                Don't have an account?
                <NuxtLink to="/register" class="text-cyan-400 hover:underline">Sign up</NuxtLink>
              </p>
            </div>

            <!-- API Key -->
            <div v-else-if="activeTab === 'apikey'" class="space-y-4">
              <div>
                <label class="mb-1.5 block text-sm font-medium text-[var(--text-primary)]">API Key</label>
                <div class="relative">
                  <UIcon name="i-heroicons-key" class="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-tertiary)]" />
                  <input
                    v-model="apiKey"
                    type="password"
                    placeholder="mroute_..."
                    class="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-secondary)] py-2.5 pl-10 pr-4 text-sm text-[var(--text-primary)] placeholder-[var(--text-tertiary)] transition-all focus:border-cyan-500/50 focus:outline-none"
                    @keyup.enter="loginWithApiKey"
                  />
                </div>
              </div>

              <button
                class="w-full rounded-lg bg-gradient-to-r from-cyan-600 to-cyan-500 py-2.5 font-medium text-white transition-all hover:from-cyan-500 hover:to-cyan-400 disabled:opacity-50"
                :disabled="loading || !apiKey"
                @click="loginWithApiKey"
              >
                <span v-if="loading" class="flex items-center justify-center gap-2">
                  <UIcon name="i-heroicons-arrow-path" class="h-4 w-4 animate-spin" />
                  Signing in...
                </span>
                <span v-else>Sign in with API Key</span>
              </button>
            </div>
          </div>

          <!-- Error -->
          <div v-if="error" class="mt-4 flex items-start gap-3 rounded-lg border border-red-500/30 bg-red-500/10 p-3">
            <UIcon name="i-heroicons-exclamation-triangle" class="h-5 w-5 flex-shrink-0 text-red-400" />
            <p class="text-sm text-red-200">{{ error }}</p>
          </div>
        </div>
      </div>

      <!-- Footer -->
      <p class="mt-8 text-center text-xs text-[var(--text-tertiary)]">
        By signing in, you agree to our
        <a href="#" class="text-cyan-400 hover:underline">Terms</a>
        and
        <a href="#" class="text-cyan-400 hover:underline">Privacy Policy</a>
      </p>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { AuthSession } from '@mroute/core'

definePageMeta({
  layout: false,
  auth: false,
})

const router = useRouter()
const route = useRoute()

const currentStep = ref<'login' | 'register' | 'forgot'>('login')
const activeTab = ref<'credentials' | 'apikey'>('credentials')
const loading = ref(false)
const error = ref('')
const showPassword = ref(false)

const credentials = ref({ username: '', password: '' })
const apiKey = ref('')

async function login() {
  if (!credentials.value.username || !credentials.value.password) return

  loading.value = true
  error.value = ''

  try {
    const isEmail = credentials.value.username.includes('@')
    const response = await $fetch<{ success: boolean; session: AuthSession }>('/api/auth/login', {
      method: 'POST',
      body: {
        ...(isEmail ? { email: credentials.value.username } : { username: credentials.value.username }),
        password: credentials.value.password,
      },
    })

    if (response.success) {
      // Store session
      localStorage.setItem('mroute_session', JSON.stringify({
        id: response.session.id,
        accessToken: response.session.accessToken,
        refreshToken: response.session.refreshToken,
        expiresAt: response.session.expiresAt,
        provider: response.session.provider,
      }))
      localStorage.setItem('mroute_user', JSON.stringify(response.session.user))

      // Redirect
      const redirect = route.query.redirect as string || '/'
      router.push(redirect)
    }
  } catch (err: any) {
    error.value = err?.message || 'Invalid credentials'
  } finally {
    loading.value = false
  }
}

async function loginWithApiKey() {
  if (!apiKey.value) return

  loading.value = true
  error.value = ''

  try {
    const response = await $fetch<{ success: boolean; session: AuthSession }>('/api/auth/apikey/login', {
      method: 'POST',
      body: { apiKey: apiKey.value },
    })

    if (response.success) {
      localStorage.setItem('mroute_session', JSON.stringify({
        id: response.session.id,
        accessToken: response.session.accessToken,
        refreshToken: response.session.refreshToken,
        expiresAt: response.session.expiresAt,
        provider: response.session.provider,
      }))
      localStorage.setItem('mroute_user', JSON.stringify(response.session.user))

      const redirect = route.query.redirect as string || '/'
      router.push(redirect)
    }
  } catch (err: any) {
    error.value = err?.message || 'Invalid API key'
  } finally {
    loading.value = false
  }
}
</script>
