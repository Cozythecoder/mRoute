<!--
  Forgot Password Page - Password reset request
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
        <h1 class="text-2xl font-bold text-[var(--text-primary)]">Reset Password</h1>
        <p class="mt-1 text-sm text-[var(--text-secondary)]">Recover your account</p>
      </div>

      <!-- Form -->
      <div class="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface-primary)] shadow-2xl p-6">
        <div v-if="!sent" class="space-y-4">
          <p class="text-sm text-[var(--text-secondary)]">
            Enter your email address and we'll send you a link to reset your password.
          </p>

          <div>
            <label class="mb-1.5 block text-sm font-medium text-[var(--text-primary)]">Email</label>
            <input
              v-model="email"
              type="email"
              placeholder="your@email.com"
              class="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-secondary)] px-4 py-2.5 text-sm text-[var(--text-primary)] transition-all focus:border-cyan-500/50 focus:outline-none"
              @keyup.enter="submit"
            />
          </div>

          <button
            class="w-full rounded-lg bg-gradient-to-r from-cyan-600 to-cyan-500 py-2.5 font-medium text-white transition-all hover:from-cyan-500 hover:to-cyan-400 disabled:opacity-50"
            :disabled="loading || !email.trim()"
            @click="submit"
          >
            <span v-if="loading" class="flex items-center justify-center gap-2">
              <UIcon name="i-heroicons-arrow-path" class="h-4 w-4 animate-spin" />
              Sending...
            </span>
            <span v-else>Send Reset Link</span>
          </button>

          <p class="text-center text-sm text-[var(--text-tertiary)]">
            Remember your password?
            <NuxtLink to="/login" class="text-cyan-400 hover:underline">Sign in</NuxtLink>
          </p>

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
          <h3 class="text-lg font-semibold text-[var(--text-primary)]">Check your email</h3>
          <p class="mt-2 text-sm text-[var(--text-secondary)]">
            If an account exists with this email, a password reset link has been sent.
          </p>
          <NuxtLink to="/login" class="mt-4 inline-block text-cyan-400 hover:underline">
            Back to login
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

const email = ref('')
const loading = ref(false)
const error = ref('')
const sent = ref(false)

async function submit() {
  if (!email.value.trim()) return

  loading.value = true
  error.value = ''

  try {
    await $fetch('/api/auth/password/reset-request', {
      method: 'POST',
      body: { email: email.value },
    })

    sent.value = true
  } catch (err: any) {
    error.value = err?.message || 'Failed to send reset link'
  } finally {
    loading.value = false
  }
}
</script>
