<!--
  Auth Callback Page - Handles OAuth callbacks
  Dark theme: bg #0a0a0f
-->
<template>
  <div class="flex min-h-screen items-center justify-center bg-[var(--surface-primary)] p-4">
    <div class="text-center">
      <div class="relative mx-auto mb-6 h-16 w-16">
        <div class="absolute inset-0 rounded-full bg-cyan-500/20 blur-xl" />
        <UIcon name="i-heroicons-arrow-path" class="relative h-16 w-16 animate-spin text-cyan-400" />
      </div>
      <h1 class="text-xl font-semibold text-[var(--text-primary)]">Completing sign in...</h1>
      <p class="mt-2 text-sm text-[var(--text-secondary)]">Please wait while we authenticate you</p>

      <div v-if="error" class="mt-6 rounded-lg border border-red-500/30 bg-red-500/10 p-4">
        <UIcon name="i-heroicons-exclamation-triangle" class="mx-auto mb-2 h-6 w-6 text-red-400" />
        <p class="text-sm text-red-200">{{ error }}</p>
        <NuxtLink to="/login" class="mt-3 inline-block text-sm text-cyan-400 hover:underline">
          Back to login
        </NuxtLink>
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
const route = useRoute()

const error = ref('')

onMounted(async () => {
  const code = route.query.code as string
  const state = route.query.state as string
  const oauthError = route.query.error as string

  if (oauthError) {
    error.value = `OAuth error: ${oauthError}`
    return
  }

  if (!code || !state) {
    error.value = 'Missing authentication parameters'
    return
  }

  // Verify state matches stored state
  const storedState = localStorage.getItem('oauth_state')
  if (state !== storedState) {
    error.value = 'Invalid session state. Please try again.'
    return
  }

  try {
    const response = await $fetch<{ success: boolean; session: AuthSession }>('/api/auth/callback', {
      method: 'GET',
      params: { code, state },
    })

    if (response.success && response.session) {
      // Store session
      localStorage.setItem('mroute_session', JSON.stringify({
        id: response.session.id,
        accessToken: response.session.accessToken,
        refreshToken: response.session.refreshToken,
        expiresAt: response.session.expiresAt,
        provider: response.session.provider,
      }))
      localStorage.setItem('mroute_user', JSON.stringify(response.session.user))

      // Clean up OAuth state
      localStorage.removeItem('oauth_state')
      localStorage.removeItem('oauth_verifier')
      localStorage.removeItem('oauth_provider')

      // Redirect
      router.push('/')
    } else {
      error.value = 'Authentication failed'
    }
  } catch (err: any) {
    error.value = err?.message || 'Authentication failed. Please try again.'
  }
})
</script>
