<!--
  Register Page - User registration
  Dark theme: bg #0a0a0f
-->
<template>
  <div class="flex min-h-screen items-center justify-center bg-[var(--surface-primary)] p-4">
    <div class="w-full max-w-md">
      <!-- Logo -->
      <div class="mb-8 text-center">
        <div class="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-cyan-500/20 to-blue-500/10 border border-cyan-500/20">
          <UIcon name="i-heroicons-sparkles" class="h-8 w-8 text-cyan-400" />
        </div>
        <h1 class="text-2xl font-bold text-[var(--text-primary)]">Create Account</h1>
        <p class="mt-1 text-sm text-[var(--text-secondary)]">Get started with mRoute</p>
      </div>

      <!-- Form -->
      <div class="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface-primary)] shadow-2xl p-6">
        <div class="space-y-4">
          <div>
            <label class="mb-1.5 block text-sm font-medium text-[var(--text-primary)]">Username</label>
            <input
              v-model="form.username"
              type="text"
              placeholder="Choose a username"
              class="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-secondary)] px-4 py-2.5 text-sm text-[var(--text-primary)] transition-all focus:border-cyan-500/50 focus:outline-none"
            />
          </div>

          <div>
            <label class="mb-1.5 block text-sm font-medium text-[var(--text-primary)]">Email</label>
            <input
              v-model="form.email"
              type="email"
              placeholder="your@email.com"
              class="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-secondary)] px-4 py-2.5 text-sm text-[var(--text-primary)] transition-all focus:border-cyan-500/50 focus:outline-none"
            />
          </div>

          <div>
            <label class="mb-1.5 block text-sm font-medium text-[var(--text-primary)]">Display Name</label>
            <input
              v-model="form.name"
              type="text"
              placeholder="Your name"
              class="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-secondary)] px-4 py-2.5 text-sm text-[var(--text-primary)] transition-all focus:border-cyan-500/50 focus:outline-none"
            />
          </div>

          <div>
            <label class="mb-1.5 block text-sm font-medium text-[var(--text-primary)]">Password</label>
            <div class="relative">
              <input
                v-model="form.password"
                :type="showPassword ? 'text' : 'password'"
                placeholder="Min 8 chars, uppercase, lowercase, number"
                class="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-secondary)] px-4 py-2.5 pr-10 text-sm text-[var(--text-primary)] transition-all focus:border-cyan-500/50 focus:outline-none"
              />
              <button class="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-tertiary)]" @click="showPassword = !showPassword">
                <UIcon :name="showPassword ? 'i-heroicons-eye-slash' : 'i-heroicons-eye'" class="h-4 w-4" />
              </button>
            </div>
            <p class="mt-1 text-xs text-[var(--text-tertiary)]">Must be at least 8 characters with uppercase, lowercase, and number</p>
          </div>

          <button
            class="w-full rounded-lg bg-gradient-to-r from-cyan-600 to-cyan-500 py-2.5 font-medium text-white transition-all hover:from-cyan-500 hover:to-cyan-400 disabled:opacity-50"
            :disabled="loading || !canSubmit"
            @click="register"
          >
            <span v-if="loading" class="flex items-center justify-center gap-2">
              <UIcon name="i-heroicons-arrow-path" class="h-4 w-4 animate-spin" />
              Creating account...
            </span>
            <span v-else>Create Account</span>
          </button>

          <p class="text-center text-sm text-[var(--text-tertiary)]">
            Already have an account?
            <NuxtLink to="/login" class="text-cyan-400 hover:underline">Sign in</NuxtLink>
          </p>

          <!-- Error -->
          <div v-if="error" class="flex items-start gap-3 rounded-lg border border-red-500/30 bg-red-500/10 p-3">
            <UIcon name="i-heroicons-exclamation-triangle" class="h-5 w-5 flex-shrink-0 text-red-400" />
            <p class="text-sm text-red-200">{{ error }}</p>
          </div>
        </div>
      </div>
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

const form = ref({
  username: '',
  email: '',
  name: '',
  password: '',
})
const loading = ref(false)
const error = ref('')
const showPassword = ref(false)

const canSubmit = computed(() => {
  return form.value.username.length >= 3 &&
    form.value.email.includes('@') &&
    form.value.name.trim() &&
    form.value.password.length >= 8
})

async function register() {
  if (!canSubmit.value) return

  loading.value = true
  error.value = ''

  try {
    const response = await $fetch<{ success: boolean; session: AuthSession }>('/api/auth/register', {
      method: 'POST',
      body: {
        username: form.value.username,
        email: form.value.email,
        name: form.value.name,
        password: form.value.password,
      },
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

      router.push('/')
    }
  } catch (err: any) {
    error.value = err?.message || 'Registration failed'
  } finally {
    loading.value = false
  }
}
</script>
