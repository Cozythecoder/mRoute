<!--
  AuthStatus.vue - Authentication status indicator for mRoute Web
  Uses real auth composable for session management
  Dark theme: bg #0a0a0f, glass rgba(17,17,25,0.6), cyan accent #06b6d4
-->
<template>
  <div class="relative">
    <!-- Logged Out State -->
    <button
      v-if="!isAuthenticated"
      class="flex items-center gap-2 rounded-lg bg-cyan-500/10 px-3 py-2 text-sm font-medium text-cyan-400 transition-all hover:bg-cyan-500/20 border border-cyan-500/20"
      @click="showLogin"
    >
      <UIcon name="i-heroicons-user-circle" class="h-4 w-4" />
      <span>Sign In</span>
    </button>

    <!-- Logged In State -->
    <DropdownMenu v-else>
      <DropdownMenuTrigger as-child>
        <button
          class="flex items-center gap-2 rounded-lg bg-[var(--surface-secondary)] px-3 py-2 text-sm font-medium text-[var(--text-primary)] transition-all hover:bg-[var(--surface-tertiary)] border border-[var(--border)]"
        >
          <div class="flex h-6 w-6 items-center justify-center rounded-full bg-gradient-to-br from-cyan-500/20 to-purple-500/10 border border-cyan-500/20">
            <span v-if="!authStatus?.user?.avatar" class="text-xs font-medium text-cyan-400">{{ userInitials }}</span>
            <img v-else :src="authStatus.user.avatar" :alt="authStatus.user.name" class="h-full w-full rounded-full object-cover" />
          </div>
          <span v-if="!isMobile" class="max-w-24 truncate">{{ authStatus?.user?.name }}</span>
          <UIcon name="i-heroicons-chevron-down" class="h-4 w-4 text-[var(--text-tertiary)]" />
        </button>
      </DropdownMenuTrigger>

      <DropdownMenuContent
        align="end"
        class="w-64 border border-[var(--border)] bg-[var(--surface-primary)] p-1"
      >
        <!-- User Header -->
        <div class="px-3 py-2">
          <p class="font-medium text-[var(--text-primary)]">{{ authStatus?.user?.name }}</p>
          <p class="text-xs text-[var(--text-secondary)]">{{ authStatus?.user?.email }}</p>
        </div>

        <DropdownMenuSeparator class="bg-[var(--border)]" />

        <!-- Menu Items -->
        <DropdownMenuItem
          class="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm text-[var(--text-secondary)] outline-none transition-colors hover:bg-[var(--surface-secondary)] hover:text-[var(--text-primary)] focus:bg-[var(--surface-secondary)]"
          @click="showAccountPanel = true"
        >
          <UIcon name="i-heroicons-cog-6-tooth" class="h-4 w-4" />
          Account Settings
        </DropdownMenuItem>

        <DropdownMenuItem
          v-if="hasMultipleAccounts"
          class="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm text-[var(--text-secondary)] outline-none transition-colors hover:bg-[var(--surface-secondary)] hover:text-[var(--text-primary)] focus:bg-[var(--surface-secondary)]"
          @click="handleSwitchAccount"
        >
          <UIcon name="i-heroicons-arrows-right-left" class="h-4 w-4" />
          Switch Account
        </DropdownMenuItem>

        <DropdownMenuItem
          class="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm text-[var(--text-secondary)] outline-none transition-colors hover:bg-[var(--surface-secondary)] hover:text-[var(--text-primary)] focus:bg-[var(--surface-secondary)]"
          @click="goTo('/settings/api-keys')"
        >
          <UIcon name="i-heroicons-key" class="h-4 w-4" />
          API Keys
        </DropdownMenuItem>

        <DropdownMenuItem
          class="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm text-[var(--text-secondary)] outline-none transition-colors hover:bg-[var(--surface-secondary)] hover:text-[var(--text-primary)] focus:bg-[var(--surface-secondary)]"
          @click="goTo('/settings/devices')"
        >
          <UIcon name="i-heroicons-device-phone-mobile" class="h-4 w-4" />
          Devices
        </DropdownMenuItem>

        <DropdownMenuSeparator class="bg-[var(--border)]" />

        <DropdownMenuItem
          class="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm text-red-400 outline-none transition-colors hover:bg-red-500/10 focus:bg-red-500/10"
          @click="handleLogout"
        >
          <UIcon name="i-heroicons-arrow-right-on-rectangle" class="h-4 w-4" />
          Sign Out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>

    <!-- Login Dialog -->
    <LoginDialog
      v-model="showLoginDialog"
      @authenticated="onAuthenticated"
    />

    <!-- Account Panel Modal -->
    <DialogRoot :open="showAccountPanel" @update:open="showAccountPanel = $event">
      <DialogContent class="max-w-2xl border border-[var(--border)] bg-[var(--surface-primary)] p-0">
        <AccountPanel
          :auth-status="authStatus"
          @logout="handleLogout"
          @switch-account="handleSwitchAccount"
          @close="showAccountPanel = false"
        />
      </DialogContent>
    </DialogRoot>
  </div>
</template>

<script setup lang="ts">
import { useMediaQuery } from '@vueuse/core'
import {
  DropdownMenuRoot as DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  DialogRoot,
  DialogContent,
} from 'reka-ui'
import type { AuthSession } from '@mroute/core'
import LoginDialog from './LoginDialog.vue'
import AccountPanel from './AccountPanel.vue'

interface Props {
  modelValue?: boolean
}

defineProps<Props>()
const emit = defineEmits<{
  (e: 'update:modelValue', value: boolean): void
}>()

// Use new auth composable
const auth = useAuth()

// State
const showLoginDialog = ref(false)
const showAccountPanel = ref(false)
const isMobile = useMediaQuery('(max-width: 768px)')
const hasMultipleAccounts = ref(false)

// Get auth status from composable
const authStatus = auth.authStatus
const userInitials = auth.userInitials
const isAuthenticated = auth.isAuthenticated

function goTo(path: string) {
  return navigateTo(path)
}

// Methods
function showLogin() {
  showLoginDialog.value = true
}

function onAuthenticated(_session: AuthSession) {
  // Auth composable already handles session storage
  emit('update:modelValue', true)
}

async function handleLogout() {
  await auth.logout()
  showAccountPanel.value = false
  emit('update:modelValue', false)
}

async function handleSwitchAccount(accountId?: string) {
  if (!accountId) {
    // Show account switcher
    try {
      const accountsResult = await fetch('/api/auth/accounts')
      const accounts = await accountsResult.json() as { accounts: Array<{ id: string; name: string }> }
      if (accounts.accounts.length <= 1) {
        useToast().add({
          title: 'No other accounts',
          description: 'You only have one account connected.',
          color: 'warning',
        })
        return
      }
      // TODO: Show account selector modal
    } catch {
      useToast().add({
        title: 'Switch Failed',
        description: 'Could not load accounts',
        color: 'error',
      })
    }
    return
  }

  try {
    const result = await fetch('/api/auth/switch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accountId }),
    })

    const response = await result.json() as {
      success: boolean
      session: AuthSession
    }

    if (response.success && response.session) {
      auth.saveSession(response.session)

      useToast().add({
        title: 'Account Switched',
        description: `Now signed in as ${response.session.user.name}`,
        color: 'success',
      })

      showAccountPanel.value = false
    }
  } catch (err) {
    useToast().add({
      title: 'Switch Failed',
      description: err instanceof Error ? err.message : 'Failed to switch account',
      color: 'error',
    })
  }
}

// Check auth status on mount
onMounted(async () => {
  await auth.checkAuthStatus()

  // Check for multiple accounts
  if (auth.isAuthenticated.value) {
    try {
      const accountsResult = await fetch('/api/auth/accounts')
      const accounts = await accountsResult.json() as { accounts: unknown[] }
      hasMultipleAccounts.value = accounts.accounts.length > 1
    } catch {
      hasMultipleAccounts.value = false
    }
  }
})

// Expose for parent components
defineExpose({
  authStatus,
  isAuthenticated,
  showLogin,
  handleLogout,
})
</script>
