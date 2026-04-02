<!--
  LoginDialog.vue - Authentication dialog for mRoute Web
  Supports: Username/Password, OAuth (GitHub, Google), API Key, Device Token
  Dark theme: bg #0a0a0f, glass rgba(17,17,25,0.6), cyan accent #06b6d4
-->
<template>
  <DialogRoot :open="isOpen" @update:open="(v: boolean) => { if (!v) close(); }">
    <DialogContent
      class="max-w-md overflow-hidden border border-[var(--border)] bg-[var(--surface-primary)] p-0"
    >
      <!-- Glass Header -->
      <div class="relative overflow-hidden bg-gradient-to-br from-[var(--surface-secondary)] to-[var(--surface-primary)] p-6">
        <!-- Cyan glow effect -->
        <div class="absolute -right-8 -top-8 h-32 w-32 rounded-full bg-cyan-500/10 blur-3xl" />
        <div class="absolute -left-8 -bottom-8 h-24 w-24 rounded-full bg-cyan-500/5 blur-2xl" />

        <div class="relative flex items-center justify-between">
          <div class="flex items-center gap-3">
            <div class="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-500/20 to-blue-500/10 border border-cyan-500/20">
              <UIcon name="i-heroicons-sparkles" class="h-5 w-5 text-cyan-400" />
            </div>
            <div>
              <DialogTitle class="text-xl font-semibold text-[var(--text-primary)]">
                {{ titleText }}
              </DialogTitle>
              <p class="text-sm text-[var(--text-secondary)]">
                {{ subtitleText }}
              </p>
            </div>
          </div>
          <button
            v-if="!preventClose"
            class="rounded-lg p-2 text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-tertiary)] hover:text-[var(--text-primary)]"
            @click="close"
          >
            <UIcon name="i-heroicons-x-mark" class="h-5 w-5" />
          </button>
        </div>
      </div>

      <!-- Content -->
      <div class="p-6">
        <!-- Login Form -->
        <div v-if="currentStep === 'login'" class="space-y-5">
          <!-- Social Login Options -->
          <div class="space-y-3">
            <button
              v-if="githubEnabled"
              class="group relative flex w-full items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-secondary)] p-4 transition-all duration-200 hover:border-cyan-500/30 hover:bg-[var(--surface-tertiary)]"
              :disabled="loading === 'github'"
              @click="initiateOAuth('github')"
            >
              <div class="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-gray-500/20 to-gray-700/10">
                <UIcon name="i-heroicons-code-bracket" class="h-4 w-4 text-gray-300" />
              </div>
              <span class="flex-1 text-left font-medium text-[var(--text-primary)]">
                {{ loading === 'github' ? 'Connecting...' : 'Continue with GitHub' }}
              </span>
              <UIcon
                v-if="loading === 'github'"
                name="i-heroicons-arrow-path"
                class="h-4 w-4 animate-spin text-cyan-400"
              />
              <UIcon v-else name="i-heroicons-arrow-right" class="h-4 w-4 text-[var(--text-tertiary)] transition-transform group-hover:translate-x-1" />
            </button>

            <button
              v-if="googleEnabled"
              class="group relative flex w-full items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-secondary)] p-4 transition-all duration-200 hover:border-cyan-500/30 hover:bg-[var(--surface-tertiary)]"
              :disabled="loading === 'google'"
              @click="initiateOAuth('google')"
            >
              <div class="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-blue-500/20 to-red-500/10">
                <UIcon name="i-heroicons-globe-alt" class="h-4 w-4 text-blue-400" />
              </div>
              <span class="flex-1 text-left font-medium text-[var(--text-primary)]">
                {{ loading === 'google' ? 'Connecting...' : 'Continue with Google' }}
              </span>
              <UIcon
                v-if="loading === 'google'"
                name="i-heroicons-arrow-path"
                class="h-4 w-4 animate-spin text-cyan-400"
              />
            </button>

            <button
              v-if="anthropicEnabled"
              class="group relative flex w-full items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-secondary)] p-4 transition-all duration-200 hover:border-cyan-500/30 hover:bg-[var(--surface-tertiary)]"
              :disabled="loading === 'anthropic'"
              @click="initiateOAuth('anthropic')"
            >
              <div class="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-cyan-500/20 to-purple-500/10">
                <UIcon name="i-heroicons-sparkles" class="h-4 w-4 text-cyan-400" />
              </div>
              <span class="flex-1 text-left font-medium text-[var(--text-primary)]">
                {{ loading === 'anthropic' ? 'Connecting...' : 'Continue with Anthropic' }}
              </span>
              <UIcon
                v-if="loading === 'anthropic'"
                name="i-heroicons-arrow-path"
                class="h-4 w-4 animate-spin text-cyan-400"
              />
            </button>

            <button
              v-if="ssoEnabled"
              class="group relative flex w-full items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface-secondary)] p-4 transition-all duration-200 hover:border-cyan-500/30 hover:bg-[var(--surface-tertiary)]"
              :disabled="loading === 'sso'"
              @click="initiateOAuth('sso')"
            >
              <div class="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-blue-500/20 to-indigo-500/10">
                <UIcon name="i-heroicons-building-office" class="h-4 w-4 text-blue-400" />
              </div>
              <span class="flex-1 text-left font-medium text-[var(--text-primary)]">
                {{ loading === 'sso' ? 'Connecting...' : 'Sign in with SSO' }}
              </span>
              <UIcon
                v-if="loading === 'sso'"
                name="i-heroicons-arrow-path"
                class="h-4 w-4 animate-spin text-blue-400"
              />
            </button>
          </div>

          <!-- Divider -->
          <div class="relative flex items-center gap-4">
            <div class="h-px flex-1 bg-[var(--border)]" />
            <span class="text-xs font-medium text-[var(--text-tertiary)]">OR</span>
            <div class="h-px flex-1 bg-[var(--border)]" />
          </div>

          <!-- Tab Switcher -->
          <div class="flex rounded-lg border border-[var(--border)] bg-[var(--surface-secondary)] p-1">
            <button
              class="flex-1 rounded-md py-2 text-sm font-medium transition-all"
              :class="activeTab === 'credentials' ? 'bg-cyan-500/20 text-cyan-400' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'"
              @click="activeTab = 'credentials'"
            >
              Credentials
            </button>
            <button
              class="flex-1 rounded-md py-2 text-sm font-medium transition-all"
              :class="activeTab === 'apikey' ? 'bg-cyan-500/20 text-cyan-400' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'"
              @click="activeTab = 'apikey'"
            >
              API Key
            </button>
            <button
              class="flex-1 rounded-md py-2 text-sm font-medium transition-all"
              :class="activeTab === 'device' ? 'bg-cyan-500/20 text-cyan-400' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'"
              @click="activeTab = 'device'"
            >
              Device
            </button>
          </div>

          <!-- Credentials Form -->
          <div v-if="activeTab === 'credentials'" class="space-y-4">
            <div>
              <label class="mb-1.5 block text-sm font-medium text-[var(--text-primary)]">Username or Email</label>
              <div class="relative">
                <UIcon name="i-heroicons-user" class="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-tertiary)]" />
                <input
                  v-model="credentials.username"
                  type="text"
                  placeholder="username or email"
                  class="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-secondary)] py-2.5 pl-10 pr-4 text-sm text-[var(--text-primary)] placeholder-[var(--text-tertiary)] transition-all focus:border-cyan-500/50 focus:outline-none focus:ring-1 focus:ring-cyan-500/20"
                  @keyup.enter="loginWithCredentials"
                />
              </div>
            </div>

            <div>
              <div class="mb-1.5 flex items-center justify-between">
                <label class="text-sm font-medium text-[var(--text-primary)]">Password</label>
                <button
                  class="text-xs text-cyan-400 hover:text-cyan-300 hover:underline"
                  @click="showForgotPassword"
                >
                  Forgot password?
                </button>
              </div>
              <div class="relative">
                <UIcon name="i-heroicons-lock-closed" class="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-tertiary)]" />
                <input
                  v-model="credentials.password"
                  :type="showPassword ? 'text' : 'password'"
                  placeholder="Enter your password"
                  class="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-secondary)] py-2.5 pl-10 pr-10 text-sm text-[var(--text-primary)] placeholder-[var(--text-tertiary)] transition-all focus:border-cyan-500/50 focus:outline-none focus:ring-1 focus:ring-cyan-500/20"
                  @keyup.enter="loginWithCredentials"
                />
                <button
                  class="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-tertiary)] hover:text-[var(--text-primary)]"
                  @click="showPassword = !showPassword"
                >
                  <UIcon :name="showPassword ? 'i-heroicons-eye-slash' : 'i-heroicons-eye'" class="h-4 w-4" />
                </button>
              </div>
            </div>

            <button
              class="w-full rounded-lg bg-gradient-to-r from-cyan-600 to-cyan-500 py-2.5 font-medium text-white transition-all hover:from-cyan-500 hover:to-cyan-400 hover:shadow-lg hover:shadow-cyan-500/25 disabled:cursor-not-allowed disabled:opacity-50"
              :disabled="!canLoginWithCredentials || loading === 'credentials'"
              @click="loginWithCredentials"
            >
              <span v-if="loading === 'credentials'" class="flex items-center justify-center gap-2">
                <UIcon name="i-heroicons-arrow-path" class="h-4 w-4 animate-spin" />
                Signing in...
              </span>
              <span v-else>Sign In</span>
            </button>

            <p class="text-center text-xs text-[var(--text-tertiary)]">
              Don't have an account?
              <button class="text-cyan-400 hover:text-cyan-300 hover:underline" @click="showRegister">
                Sign up
              </button>
            </p>
          </div>

          <!-- API Key Section -->
          <div v-else-if="activeTab === 'apikey'" class="space-y-4">
            <div>
              <label class="mb-1.5 block text-sm font-medium text-[var(--text-primary)]">API Key</label>
              <div class="relative">
                <UIcon name="i-heroicons-key" class="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-tertiary)]" />
                <input
                  v-model="apiKey"
                  type="password"
                  placeholder="mroute_..."
                  class="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-secondary)] py-2.5 pl-10 pr-4 text-sm text-[var(--text-primary)] placeholder-[var(--text-tertiary)] transition-all focus:border-cyan-500/50 focus:outline-none focus:ring-1 focus:ring-cyan-500/20"
                  @keyup.enter="loginWithApiKey"
                />
              </div>
              <p class="mt-1 text-xs text-[var(--text-tertiary)]">Enter your mRoute API key</p>
            </div>

            <button
              class="w-full rounded-lg bg-gradient-to-r from-cyan-600 to-cyan-500 py-2.5 font-medium text-white transition-all hover:from-cyan-500 hover:to-cyan-400 hover:shadow-lg hover:shadow-cyan-500/25 disabled:cursor-not-allowed disabled:opacity-50"
              :disabled="!apiKey.trim() || loading === 'apikey'"
              @click="loginWithApiKey"
            >
              <span v-if="loading === 'apikey'" class="flex items-center justify-center gap-2">
                <UIcon name="i-heroicons-arrow-path" class="h-4 w-4 animate-spin" />
                Signing in...
              </span>
              <span v-else>Sign in with API Key</span>
            </button>
          </div>

          <!-- Device Token Section -->
          <div v-else-if="activeTab === 'device'" class="space-y-4">
            <div>
              <label class="mb-1.5 block text-sm font-medium text-[var(--text-primary)]">Device Token</label>
              <div class="relative">
                <UIcon name="i-heroicons-device-phone-mobile" class="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-tertiary)]" />
                <input
                  v-model="deviceToken"
                  type="password"
                  placeholder="Enter device token"
                  class="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-secondary)] py-2.5 pl-10 pr-4 text-sm text-[var(--text-primary)] placeholder-[var(--text-tertiary)] transition-all focus:border-cyan-500/50 focus:outline-none focus:ring-1 focus:ring-cyan-500/20"
                  @keyup.enter="loginWithDeviceToken"
                />
              </div>
              <p class="mt-1 text-xs text-[var(--text-tertiary)]">Enter your trusted device token</p>
            </div>

            <button
              class="w-full rounded-lg border border-[var(--border)] bg-transparent py-2.5 font-medium text-[var(--text-secondary)] transition-all hover:bg-[var(--surface-secondary)] hover:text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-50"
              :disabled="!deviceToken.trim() || loading === 'device'"
              @click="loginWithDeviceToken"
            >
              <span v-if="loading === 'device'" class="flex items-center justify-center gap-2">
                <UIcon name="i-heroicons-arrow-path" class="h-4 w-4 animate-spin" />
                Signing in...
              </span>
              <span v-else>Sign in with Device Token</span>
            </button>
          </div>
        </div>

        <!-- Registration Form -->
        <div v-else-if="currentStep === 'register'" class="space-y-4">
          <div>
            <label class="mb-1.5 block text-sm font-medium text-[var(--text-primary)]">Username</label>
            <div class="relative">
              <UIcon name="i-heroicons-user" class="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-tertiary)]" />
              <input
                v-model="registerData.username"
                type="text"
                placeholder="Choose a username"
                class="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-secondary)] py-2.5 pl-10 pr-4 text-sm text-[var(--text-primary)] placeholder-[var(--text-tertiary)] transition-all focus:border-cyan-500/50 focus:outline-none focus:ring-1 focus:ring-cyan-500/20"
              />
            </div>
          </div>

          <div>
            <label class="mb-1.5 block text-sm font-medium text-[var(--text-primary)]">Email</label>
            <div class="relative">
              <UIcon name="i-heroicons-envelope" class="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-tertiary)]" />
              <input
                v-model="registerData.email"
                type="email"
                placeholder="your@email.com"
                class="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-secondary)] py-2.5 pl-10 pr-4 text-sm text-[var(--text-primary)] placeholder-[var(--text-tertiary)] transition-all focus:border-cyan-500/50 focus:outline-none focus:ring-1 focus:ring-cyan-500/20"
              />
            </div>
          </div>

          <div>
            <label class="mb-1.5 block text-sm font-medium text-[var(--text-primary)]">Display Name</label>
            <div class="relative">
              <UIcon name="i-heroicons-identification" class="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-tertiary)]" />
              <input
                v-model="registerData.name"
                type="text"
                placeholder="Your name"
                class="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-secondary)] py-2.5 pl-10 pr-4 text-sm text-[var(--text-primary)] placeholder-[var(--text-tertiary)] transition-all focus:border-cyan-500/50 focus:outline-none focus:ring-1 focus:ring-cyan-500/20"
              />
            </div>
          </div>

          <div>
            <label class="mb-1.5 block text-sm font-medium text-[var(--text-primary)]">Password</label>
            <div class="relative">
              <UIcon name="i-heroicons-lock-closed" class="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-tertiary)]" />
              <input
                v-model="registerData.password"
                :type="showPassword ? 'text' : 'password'"
                placeholder="Min 8 chars, uppercase, lowercase, number"
                class="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-secondary)] py-2.5 pl-10 pr-10 text-sm text-[var(--text-primary)] placeholder-[var(--text-tertiary)] transition-all focus:border-cyan-500/50 focus:outline-none focus:ring-1 focus:ring-cyan-500/20"
              />
              <button
                class="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-tertiary)] hover:text-[var(--text-primary)]"
                @click="showPassword = !showPassword"
              >
                <UIcon :name="showPassword ? 'i-heroicons-eye-slash' : 'i-heroicons-eye'" class="h-4 w-4" />
              </button>
            </div>
            <p class="mt-1 text-xs text-[var(--text-tertiary)]">Must be at least 8 characters with uppercase, lowercase, and number</p>
          </div>

          <button
            class="w-full rounded-lg bg-gradient-to-r from-cyan-600 to-cyan-500 py-2.5 font-medium text-white transition-all hover:from-cyan-500 hover:to-cyan-400 hover:shadow-lg hover:shadow-cyan-500/25 disabled:cursor-not-allowed disabled:opacity-50"
            :disabled="!canRegister || loading === 'register'"
            @click="register"
          >
            <span v-if="loading === 'register'" class="flex items-center justify-center gap-2">
              <UIcon name="i-heroicons-arrow-path" class="h-4 w-4 animate-spin" />
              Creating account...
            </span>
            <span v-else>Create Account</span>
          </button>

          <p class="text-center text-xs text-[var(--text-tertiary)]">
            Already have an account?
            <button class="text-cyan-400 hover:text-cyan-300 hover:underline" @click="currentStep = 'login'">
              Sign in
            </button>
          </p>
        </div>

        <!-- Password Reset Form -->
        <div v-else-if="currentStep === 'forgot'" class="space-y-4">
          <p class="text-sm text-[var(--text-secondary)]">
            Enter your email address and we'll send you a link to reset your password.
          </p>

          <div>
            <label class="mb-1.5 block text-sm font-medium text-[var(--text-primary)]">Email</label>
            <div class="relative">
              <UIcon name="i-heroicons-envelope" class="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-tertiary)]" />
              <input
                v-model="resetEmail"
                type="email"
                placeholder="your@email.com"
                class="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-secondary)] py-2.5 pl-10 pr-4 text-sm text-[var(--text-primary)] placeholder-[var(--text-tertiary)] transition-all focus:border-cyan-500/50 focus:outline-none focus:ring-1 focus:ring-cyan-500/20"
                @keyup.enter="requestPasswordReset"
              />
            </div>
          </div>

          <button
            class="w-full rounded-lg bg-gradient-to-r from-cyan-600 to-cyan-500 py-2.5 font-medium text-white transition-all hover:from-cyan-500 hover:to-cyan-400 hover:shadow-lg hover:shadow-cyan-500/25 disabled:cursor-not-allowed disabled:opacity-50"
            :disabled="!resetEmail.trim() || loading === 'forgot'"
            @click="requestPasswordReset"
          >
            <span v-if="loading === 'forgot'" class="flex items-center justify-center gap-2">
              <UIcon name="i-heroicons-arrow-path" class="h-4 w-4 animate-spin" />
              Sending...
            </span>
            <span v-else>Send Reset Link</span>
          </button>

          <button
            class="w-full text-center text-xs text-[var(--text-tertiary)] hover:text-[var(--text-primary)]"
            @click="currentStep = 'login'"
          >
            Back to sign in
          </button>
        </div>

        <!-- Callback/Processing Step -->
        <div v-else-if="currentStep === 'callback'" class="py-12 text-center">
          <div class="relative mx-auto mb-6 h-16 w-16">
            <div class="absolute inset-0 rounded-full bg-cyan-500/20 blur-xl" />
            <UIcon name="i-heroicons-arrow-path" class="relative h-16 w-16 animate-spin text-cyan-400" />
          </div>
          <p class="text-lg font-medium text-[var(--text-primary)]">Completing sign in...</p>
          <p class="mt-2 text-sm text-[var(--text-secondary)]">Please wait while we authenticate you</p>
        </div>

        <!-- Success Message -->
        <div v-else-if="currentStep === 'success'" class="py-8 text-center">
          <div class="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-green-500/20">
            <UIcon name="i-heroicons-check-circle" class="h-10 w-10 text-green-400" />
          </div>
          <p class="text-lg font-medium text-[var(--text-primary)]">{{ successMessage }}</p>
          <p class="mt-2 text-sm text-[var(--text-secondary)]">Redirecting...</p>
        </div>

        <!-- Error Alert -->
        <div
          v-if="error"
          class="mt-4 flex items-start gap-3 rounded-lg border border-red-500/30 bg-red-500/10 p-3"
        >
          <UIcon name="i-heroicons-exclamation-triangle" class="h-5 w-5 flex-shrink-0 text-red-400" />
          <p class="text-sm text-red-200">{{ error }}</p>
        </div>
      </div>

      <!-- Footer -->
      <div class="border-t border-[var(--border)] bg-[var(--surface-secondary)]/50 p-4 text-center">
        <p class="text-xs text-[var(--text-tertiary)]">
          By signing in, you agree to our
          <a href="#" class="text-cyan-400 hover:text-cyan-300 hover:underline">Terms</a>
          and
          <a href="#" class="text-cyan-400 hover:text-cyan-300 hover:underline">Privacy Policy</a>
        </p>
      </div>
    </DialogContent>
  </DialogRoot>
</template>

<script setup lang="ts">
import {
  DialogRoot,
  DialogContent,
  DialogTitle,
} from 'reka-ui'
import type { AuthSession } from '@mroute/core'

interface Props {
  modelValue: boolean
  preventClose?: boolean
}

const props = defineProps<Props>()
const emit = defineEmits<{
  (e: 'update:modelValue', value: boolean): void
  (e: 'authenticated', session: AuthSession): void
}>()

const config = useRuntimeConfig()

// State
const isOpen = computed({
  get: () => props.modelValue,
  set: (value) => emit('update:modelValue', value),
})

type Step = 'login' | 'register' | 'forgot' | 'callback' | 'success'
const currentStep = ref<Step>('login')
const activeTab = ref<'credentials' | 'apikey' | 'device'>('credentials')
const loading = ref<string | null>(null)
const error = ref<string | null>(null)
const successMessage = ref('Success!')
const showPassword = ref(false)

// Feature flags
const githubEnabled = computed(() => config.public.githubAuth === 'true')
const googleEnabled = computed(() => config.public.googleAuth === 'true')
const anthropicEnabled = computed(() => config.public.anthropicAuth === 'true')
const ssoEnabled = computed(() => config.public.ssoEnabled === 'true')

// Form data
const credentials = ref({ username: '', password: '' })
const registerData = ref({ username: '', email: '', name: '', password: '' })
const resetEmail = ref('')
const apiKey = ref('')
const deviceToken = ref('')

// OAuth state storage
const oauthState = ref<string | null>(null)
const oauthCodeVerifier = ref<string | null>(null)

// Computed
const titleText = computed(() => {
  switch (currentStep.value) {
    case 'login': return 'Welcome Back'
    case 'register': return 'Create Account'
    case 'forgot': return 'Reset Password'
    case 'callback': return 'Verifying...'
    case 'success': return ''
    default: return 'Welcome'
  }
})

const subtitleText = computed(() => {
  switch (currentStep.value) {
    case 'login': return 'Sign in to mRoute'
    case 'register': return 'Create your mRoute account'
    case 'forgot': return 'Recover your account'
    case 'callback': return 'Completing authentication'
    default: return ''
  }
})

const canLoginWithCredentials = computed(() => {
  return credentials.value.username.trim() && credentials.value.password.length > 0
})

const canRegister = computed(() => {
  return registerData.value.username.length >= 3 &&
    registerData.value.email.includes('@') &&
    registerData.value.name.trim() &&
    registerData.value.password.length >= 8
})

// Methods
function close() {
  if (!props.preventClose) {
    isOpen.value = false
    reset()
  }
}

function reset() {
  currentStep.value = 'login'
  activeTab.value = 'credentials'
  loading.value = null
  error.value = null
  credentials.value = { username: '', password: '' }
  registerData.value = { username: '', email: '', name: '', password: '' }
  resetEmail.value = ''
  apiKey.value = ''
  deviceToken.value = ''
  oauthState.value = null
  oauthCodeVerifier.value = null
}

function showRegister() {
  currentStep.value = 'register'
  error.value = null
}

function showForgotPassword() {
  currentStep.value = 'forgot'
  error.value = null
}

async function loginWithCredentials() {
  if (!canLoginWithCredentials.value) return

  loading.value = 'credentials'
  error.value = null

  try {
    const isEmail = credentials.value.username.includes('@')

    const result = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...(isEmail ? { email: credentials.value.username } : { username: credentials.value.username }),
        password: credentials.value.password,
      }),
    })

    const response = await result.json() as {
      success: boolean
      session: AuthSession
    }

    if (response.success && response.session) {
      saveSession(response.session)
      successMessage.value = 'Signed in successfully!'
      currentStep.value = 'success'
      emit('authenticated', response.session)
      setTimeout(() => close(), 1500)
    }
  } catch (err: any) {
    error.value = err?.message || 'Invalid username or password'
    loading.value = null
  }
}

async function register() {
  if (!canRegister.value) return

  loading.value = 'register'
  error.value = null

  try {
    const result = await fetch('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: registerData.value.username,
        email: registerData.value.email,
        name: registerData.value.name,
        password: registerData.value.password,
      }),
    })

    const response = await result.json() as {
      success: boolean
      session: AuthSession
    }

    if (response.success && response.session) {
      saveSession(response.session)
      successMessage.value = 'Account created!'
      currentStep.value = 'success'
      emit('authenticated', response.session)
      setTimeout(() => close(), 1500)
    }
  } catch (err: any) {
    error.value = err?.message || 'Registration failed'
    loading.value = null
  }
}

async function requestPasswordReset() {
  if (!resetEmail.value.trim()) return

  loading.value = 'forgot'
  error.value = null

  try {
    await fetch('/api/auth/password/reset-request', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: resetEmail.value }),
    })

    successMessage.value = 'Reset link sent!'
    currentStep.value = 'success'
    setTimeout(() => {
      currentStep.value = 'login'
      resetEmail.value = ''
    }, 2000)
  } catch (err: any) {
    error.value = err?.message || 'Failed to send reset link'
    loading.value = null
  }
}

async function initiateOAuth(provider: 'github' | 'google' | 'anthropic' | 'sso') {
  loading.value = provider
  error.value = null

  try {
    const result = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        provider,
        redirectUri: `${window.location.origin}/auth/callback`,
      }),
    })

    const response = await result.json() as {
      authUrl: string
      state: string
      pkce?: { codeVerifier: string; codeChallenge: string }
    }

    if (response.authUrl) {
      oauthState.value = response.state
      if (response.pkce) {
        oauthCodeVerifier.value = response.pkce.codeVerifier
        localStorage.setItem('oauth_state', response.state)
        localStorage.setItem('oauth_verifier', response.pkce.codeVerifier)
        localStorage.setItem('oauth_provider', provider)
      }

      window.location.href = response.authUrl
    }
  } catch (err: any) {
    error.value = err?.message || 'Failed to initiate login'
    loading.value = null
  }
}

async function loginWithApiKey() {
  if (!apiKey.value.trim()) return

  loading.value = 'apikey'
  error.value = null

  try {
    const result = await fetch('/api/auth/apikey/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ apiKey: apiKey.value.trim() }),
    })

    const response = await result.json() as {
      success: boolean
      session: AuthSession
    }

    if (response.success && response.session) {
      saveSession(response.session)
      successMessage.value = 'Signed in with API key!'
      currentStep.value = 'success'
      emit('authenticated', response.session)
      setTimeout(() => close(), 1500)
    }
  } catch (err: any) {
    error.value = err?.message || 'Invalid API key'
    loading.value = null
  }
}

async function loginWithDeviceToken() {
  if (!deviceToken.value.trim()) return

  loading.value = 'device'
  error.value = null

  try {
    const result = await fetch('/api/auth/device/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ deviceToken: deviceToken.value.trim() }),
    })

    const response = await result.json() as {
      success: boolean
      session: AuthSession
    }

    if (response.success && response.session) {
      saveSession(response.session)
      successMessage.value = 'Signed in with device!'
      currentStep.value = 'success'
      emit('authenticated', response.session)
      setTimeout(() => close(), 1500)
    }
  } catch (err: any) {
    error.value = err?.message || 'Invalid device token'
    loading.value = null
  }
}

function saveSession(session: AuthSession) {
  localStorage.setItem('mroute_session', JSON.stringify({
    id: session.id,
    accessToken: session.accessToken,
    refreshToken: session.refreshToken,
    expiresAt: session.expiresAt,
    provider: session.provider,
  }))
  localStorage.setItem('mroute_user', JSON.stringify(session.user))
}

async function handleOAuthCallback() {
  const urlParams = new URLSearchParams(window.location.search)
  const code = urlParams.get('code')
  const state = urlParams.get('state')
  const errorMessage = urlParams.get('error')

  if (errorMessage) {
    throw new Error(`OAuth error: ${errorMessage}`)
  }

  if (!code || !state) {
    return
  }

  const storedState = localStorage.getItem('oauth_state')
  if (state !== storedState) {
    throw new Error('Invalid OAuth state')
  }

  currentStep.value = 'callback'
  isOpen.value = true

  try {
    const result = await fetch(`/api/auth/callback?${new URLSearchParams({ code, state })}`)
    const response = await result.json() as {
      success: boolean
      session: AuthSession
    }

    if (response.success && response.session) {
      saveSession(response.session)
      emit('authenticated', response.session)

      localStorage.removeItem('oauth_state')
      localStorage.removeItem('oauth_verifier')
      localStorage.removeItem('oauth_provider')

      close()
    }
  } catch (err: any) {
    error.value = err?.message || 'Authentication failed'
    currentStep.value = 'login'
  }
}

// Check for OAuth callback on mount
onMounted(() => {
  if (window.location.pathname === '/auth/callback') {
    handleOAuthCallback()
  }
})
</script>
