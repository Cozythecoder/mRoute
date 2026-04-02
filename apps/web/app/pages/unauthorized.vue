<!--
  Unauthorized Page - Access denied
-->
<template>
  <div class="flex min-h-screen flex-col items-center justify-center bg-[var(--surface-primary)] p-4">
    <div class="text-center">
      <div class="mx-auto mb-6 flex h-20 w-20 items-center justify-center rounded-2xl bg-red-500/20">
        <UIcon name="i-heroicons-shield-exclamation" class="h-10 w-10 text-red-400" />
      </div>
      <h1 class="text-3xl font-bold text-[var(--text-primary)]">Access Denied</h1>
      <p class="mt-2 text-[var(--text-secondary)]">
        You don't have permission to access this page.
      </p>
      <div class="mt-6 flex justify-center gap-3">
        <NuxtLink to="/">
          <UButton variant="soft">Go Home</UButton>
        </NuxtLink>
        <UButton @click="router.back()">Go Back</UButton>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
const router = useRouter()

definePageMeta({
  layout: false,
})
</script>
