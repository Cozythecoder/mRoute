<!--
  Reset Password Page - Complete password reset
-->
<template>
  <div class="flex min-h-screen items-center justify-center bg-[var(--surface-primary)] p-4">
    <div class="w-full max-w-md">
      <!-- Logo -->
      <div class="mb-8 text-center">
        <div class="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-cyan-500/20 to-blue-500/10 border border-cyan-500/20">
          <UIcon name="i-heroicons-sparkles" class="h-8 w-8 text-cyan-400" />
        </div>
        <h1 class="text-2xl font-bold text-[var(--text-primary)]">Reset Password</h1>
        <p class="mt-1 text-sm text-[var(--text-secondary)]">Create a new password</p>
      </div>

      <!-- Form -->
      <div class="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface-primary)] shadow-2xl p-6">
        <div v-if="!complete" class="space-y-4">
          <div>
            <label class="mb-1.5 block text-sm font-medium text-[var(--text-primary)]">New Password</label>
            <div class="relative">
              <input
                v-model="password"
                :type="showPassword ? 'text' : 'password'"
                placeholder="Min 8 chars, uppercase, lowercase, number"
                class="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-secondary)] px-4 py-2.5 pr-10 text-sm text-[var(--text-primary)] transition-all focus:border-cyan-500/50 focus:outline-none"
              />
              <button class="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-tertiary)]" @click="showPassword = !showPassword">
                <UIcon :name="showPassword ? 'i-heroicons-eye-slash' : 'i-heroicons-eye'" class="h-4 w-4" />
              </button>
            </div>
          </div>

          <div>
            <label class="mb-1.5 block text-sm font-medium text-[var(--text-primary)]">Confirm Password</label>
            <input
              v-model="confirmPassword"
              :type="showPassword ? 'text' : 'password'"
              placeholder="Confirm your new password"
              class="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-secondary)] px-4 py-2.5 text-sm text-[var(--text-primary)] transition-all focus:border-cyan-500/50 focus:outline-none"
            />
          </div>

          <div v-if="passwordMismatch" class="text-sm text-red-400">
            Passwords do not match
          </div>

          <button
            class="w-full rounded-lg bg-gradient-to-r from-cyan-600 to-cyan-500 py-2.5 font-medium text-white transition-all hover:from-cyan-500 hover:to-cyan-400 disabled:opacity-50"
            :disabled="loading || !canSubmit"
            @click="submit"
          >
            <span v-if="loading" class="flex items-center justify-center gap-2">
              <UIcon name="i-heroicons-arrow-path" class="h-4 w-4 animate-spin" />
              Resetting...
            </span>
            <span v-else>Reset Password</span>
          </button>

          <!-- Error -->
          <div v-if="error" class="flex items-start gap-3 rounded-lg border border-red-500/30 bg-red-500/10 p-3">
            <UIcon name="i-heroicons-exclamation-triangle" class="h-5 w-5 flex-shrink-0 text-red-400" />
            <p class="text-sm text-red-200">{{ error }}</p>
          </div>
        </div>

        <!-- Success -->
        <div v-else class="text-center py-4">
          <div class="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-green-500/20">
            <UIcon name="i-heroicons-check-circle" class="h-10 w-10 text-green-400" />
          </div>
          <h3 class="text-lg font-semibold text-[var(--text-primary)]">Password Reset!</h3>
          <p class="mt-2 text-sm text-[var(--text-secondary)]">
            Your password has been reset successfully. Please sign in with your new password.
          </p>
          <NuxtLink to="/login" class="mt-4 inline-block text-cyan-400 hover:underline">
            Sign In
          </NuxtLink>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
definePageMeta({
  layout: false,
  auth: false,
})

const route = useRoute()
const router = useRouter()

const token = route.query.token as string

// Redirect if no token
if (!token) {
  router.push('/login')
}

const password = ref('')
const confirmPassword = ref('')
const loading = ref(false)
const error = ref('')
const complete = ref(false)
const showPassword = ref(false)

const passwordMismatch = computed(() => {
  return confirmPassword.value && password.value !== confirmPassword.value
})

const canSubmit = computed(() => {
  return password.value.length >= 8 &&
    password.value === confirmPassword.value
})

async function submit() {
  if (!canSubmit.value) return

  loading.value = true
  error.value = ''

  try {
    await $fetch('/api/auth/password/reset', {
      method: 'POST',
      body: {
        token,
        newPassword: password.value,
      },
    })

    complete.value = true
  } catch (err: any) {
    error.value = err?.message || 'Failed to reset password'
  } finally {
    loading.value = false
  }
}
</script>