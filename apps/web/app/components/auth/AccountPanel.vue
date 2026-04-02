<!--
  AccountPanel.vue - Account settings panel for mRoute Web
  Redesigned with modern enterprise glassmorphism aesthetics
  Dark theme: bg #0a0a0f, glass rgba(17,17,25,0.6), cyan accent #06b6d4
-->
<template>
  <div class="w-full max-w-2xl overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface-primary)]">
    <!-- Glass Header -->
    <div class="relative overflow-hidden bg-gradient-to-br from-[var(--surface-secondary)] to-[var(--surface-primary)] p-6">
      <!-- Decorative glow -->
      <div class="absolute -right-8 -top-8 h-32 w-32 rounded-full bg-cyan-500/10 blur-3xl" />

      <div class="relative flex items-start justify-between">
        <div class="flex items-start gap-4">
          <!-- Avatar -->
          <div class="relative">
            <div class="flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-cyan-500/20 to-purple-500/10 border border-cyan-500/20">
              <span v-if="!authStatus?.user?.avatar" class="text-2xl font-semibold text-cyan-400">{{ userInitials }}</span>
              <img v-else :src="authStatus.user.avatar" :alt="authStatus.user.name" class="h-full w-full rounded-2xl object-cover" />
            </div>
            <div v-if="authStatus?.authenticated" class="absolute -bottom-1 -right-1 h-4 w-4 rounded-full bg-green-500 border-2 border-[var(--surface-primary)]" />
          </div>

          <div>
            <h2 class="text-xl font-semibold text-[var(--text-primary)]">{{ authStatus?.user?.name }}</h2>
            <p class="text-sm text-[var(--text-secondary)]">{{ authStatus?.user?.email }}</p>
            <div class="mt-2 flex items-center gap-2">
              <span class="inline-flex items-center gap-1.5 rounded-full bg-cyan-500/10 px-2.5 py-0.5 text-xs font-medium text-cyan-400 border border-cyan-500/20">
                <UIcon name="i-heroicons-sparkles" class="h-3 w-3" />
                {{ authStatus?.session?.provider }}
              </span>
              <span v-if="authStatus?.organization" class="inline-flex items-center gap-1.5 rounded-full bg-purple-500/10 px-2.5 py-0.5 text-xs font-medium text-purple-400 border border-purple-500/20">
                <UIcon name="i-heroicons-building-office" class="h-3 w-3" />
                {{ authStatus.organization.name }}
              </span>
            </div>
          </div>
        </div>

        <button
          class="flex items-center gap-1.5 rounded-lg bg-red-500/10 px-3 py-2 text-sm font-medium text-red-400 transition-all hover:bg-red-500/20 border border-red-500/20"
          @click="$emit('logout')"
        >
          <UIcon name="i-heroicons-arrow-right-on-rectangle" class="h-4 w-4" />
          Sign Out
        </button>
      </div>
    </div>

    <!-- Content -->
    <div class="p-6">
      <!-- Session Info -->
      <div class="mb-6 grid gap-4 rounded-xl border border-[var(--border)] bg-[var(--surface-secondary)]/50 p-4 sm:grid-cols-2">
        <div class="flex items-center gap-3">
          <div class="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--surface-tertiary)]">
            <UIcon name="i-heroicons-clock" class="h-4 w-4 text-[var(--text-secondary)]" />
          </div>
          <div>
            <p class="text-xs text-[var(--text-tertiary)]">Session Expires</p>
            <p class="text-sm font-medium text-[var(--text-primary)]">{{ formattedExpiry }}</p>
          </div>
        </div>
        <div class="flex items-center gap-3">
          <div class="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--surface-tertiary)]">
            <UIcon name="i-heroicons-shield-check" class="h-4 w-4 text-[var(--text-secondary)]" />
          </div>
          <div>
            <p class="text-xs text-[var(--text-tertiary)]">Permissions</p>
            <div class="flex flex-wrap gap-1">
              <span
                v-for="permission in limitedPermissions"
                :key="permission"
                class="text-xs text-[var(--text-secondary)]"
              >
                {{ permission }}<span v-if="permission !== limitedPermissions[limitedPermissions.length - 1]" class="text-[var(--text-tertiary)]">,</span>
              </span>
              <span v-if="(authStatus?.permissions?.length || 0) > 3" class="text-xs text-[var(--text-tertiary)]">
                +{{ (authStatus?.permissions?.length || 0) - 3 }}
              </span>
            </div>
          </div>
        </div>
      </div>

      <!-- Tabs -->
      <div class="border-b border-[var(--border)]">
        <div class="flex gap-1">
          <button
            v-for="tab in tabs"
            :key="tab.key"
            class="relative flex items-center gap-2 px-4 py-3 text-sm font-medium transition-all"
            :class="activeTab === tab.key ? 'text-cyan-400' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'"
            @click="activeTab = tab.key"
          >
            <UIcon :name="tab.icon" class="h-4 w-4" />
            {{ tab.label }}
            <span
              v-if="tab.key === 'apikeys' && apiKeys.length > 0"
              class="ml-1 rounded-full bg-cyan-500/10 px-1.5 py-0.5 text-xs text-cyan-400"
            >
              {{ apiKeys.length }}
            </span>
            <div
              v-if="activeTab === tab.key"
              class="absolute bottom-0 left-0 right-0 h-0.5 bg-gradient-to-r from-cyan-500 to-cyan-400"
            />
          </button>
        </div>
      </div>

      <!-- Tab Content -->
      <div class="mt-4">
        <!-- API Keys Tab -->
        <div v-if="activeTab === 'apikeys'" class="space-y-4">
          <div class="flex items-center justify-between">
            <h3 class="font-medium text-[var(--text-primary)]">API Keys</h3>
            <button
              class="flex items-center gap-1.5 rounded-lg bg-cyan-500/10 px-3 py-1.5 text-sm font-medium text-cyan-400 transition-all hover:bg-cyan-500/20 border border-cyan-500/20"
              @click="showCreateApiKey = true"
            >
              <UIcon name="i-heroicons-plus" class="h-4 w-4" />
              New Key
            </button>
          </div>

          <div v-if="apiKeys.length === 0" class="flex flex-col items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-secondary)]/50 py-12">
            <div class="flex h-12 w-12 items-center justify-center rounded-xl bg-[var(--surface-tertiary)]">
              <UIcon name="i-heroicons-key" class="h-6 w-6 text-[var(--text-tertiary)]" />
            </div>
            <p class="mt-3 text-sm text-[var(--text-secondary)]">No API keys created yet</p>
            <p class="mt-1 text-xs text-[var(--text-tertiary)]">Create a key to access the API programmatically</p>
          </div>

          <div v-else class="space-y-3">
            <div
              v-for="key in apiKeys"
              :key="key.id"
              class="group relative overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface-secondary)] p-4 transition-all hover:border-cyan-500/30"
            >
              <div class="flex items-start justify-between">
                <div class="min-w-0 flex-1">
                  <div class="flex items-center gap-2">
                    <p class="font-medium text-[var(--text-primary)]">{{ key.name }}</p>
                    <span
                      v-if="key.revokedAt"
                      class="rounded-full bg-red-500/10 px-2 py-0.5 text-xs font-medium text-red-400 border border-red-500/20"
                    >
                      Revoked
                    </span>
                  </div>
                  <p class="mt-1 font-mono text-xs text-[var(--text-tertiary)]">{{ key.prefix }}••••••••</p>
                  <p class="mt-2 text-xs text-[var(--text-tertiary)]">
                    Created {{ formatDate(key.createdAt) }}
                    <span v-if="key.lastUsedAt">• Last used {{ formatDate(key.lastUsedAt) }}</span>
                  </p>
                </div>
                <button
                  v-if="!key.revokedAt"
                  class="rounded-lg p-2 text-red-400 transition-colors hover:bg-red-500/10 opacity-0 group-hover:opacity-100"
                  @click="revokeApiKey(key.id)"
                >
                  <UIcon name="i-heroicons-trash" class="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>
        </div>

        <!-- Devices Tab -->
        <div v-else-if="activeTab === 'devices'" class="space-y-4">
          <div class="flex items-center justify-between">
            <h3 class="font-medium text-[var(--text-primary)]">Trusted Devices</h3>
            <button
              class="flex items-center gap-1.5 rounded-lg bg-cyan-500/10 px-3 py-1.5 text-sm font-medium text-cyan-400 transition-all hover:bg-cyan-500/20 border border-cyan-500/20"
              @click="showCreateDevice = true"
            >
              <UIcon name="i-heroicons-plus" class="h-4 w-4" />
              Add Device
            </button>
          </div>

          <div v-if="devices.length === 0" class="flex flex-col items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-secondary)]/50 py-12">
            <div class="flex h-12 w-12 items-center justify-center rounded-xl bg-[var(--surface-tertiary)]">
              <UIcon name="i-heroicons-device-phone-mobile" class="h-6 w-6 text-[var(--text-tertiary)]" />
            </div>
            <p class="mt-3 text-sm text-[var(--text-secondary)]">No trusted devices</p>
            <p class="mt-1 text-xs text-[var(--text-tertiary)]">Add a device to generate a token for CLI access</p>
          </div>

          <div v-else class="space-y-3">
            <div
              v-for="device in devices"
              :key="device.id"
              class="group flex items-center justify-between rounded-xl border border-[var(--border)] bg-[var(--surface-secondary)] p-4 transition-all hover:border-cyan-500/30"
            >
              <div class="flex items-center gap-3">
                <div class="flex h-10 w-10 items-center justify-center rounded-lg bg-[var(--surface-tertiary)]">
                  <UIcon name="i-heroicons-device-phone-mobile" class="h-5 w-5 text-[var(--text-secondary)]" />
                </div>
                <div>
                  <p class="font-medium text-[var(--text-primary)]">{{ device.name }}</p>
                  <p class="text-xs text-[var(--text-tertiary)]">
                    Added {{ formatDate(device.createdAt) }}
                    <span v-if="device.lastUsedAt">• Last active {{ formatDate(device.lastUsedAt) }}</span>
                  </p>
                </div>
              </div>
              <button
                class="rounded-lg p-2 text-red-400 transition-colors hover:bg-red-500/10 opacity-0 group-hover:opacity-100"
                @click="revokeDevice(device.id)"
              >
                <UIcon name="i-heroicons-trash" class="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>

        <!-- Accounts Tab -->
        <div v-else-if="activeTab === 'accounts'" class="space-y-4">
          <h3 class="font-medium text-[var(--text-primary)]">Connected Accounts</h3>

          <div v-if="accounts.length === 0" class="flex flex-col items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-secondary)]/50 py-12">
            <div class="flex h-12 w-12 items-center justify-center rounded-xl bg-[var(--surface-tertiary)]">
              <UIcon name="i-heroicons-users" class="h-6 w-6 text-[var(--text-tertiary)]" />
            </div>
            <p class="mt-3 text-sm text-[var(--text-secondary)]">No additional accounts</p>
          </div>

          <div v-else class="space-y-3">
            <div
              v-for="account in accounts"
              :key="account.id"
              class="flex items-center justify-between rounded-xl border p-4 transition-all"
              :class="account.isPrimary ? 'border-cyan-500/30 bg-cyan-500/5' : 'border-[var(--border)] bg-[var(--surface-secondary)]'"
            >
              <div class="flex items-center gap-3">
                <div class="flex h-10 w-10 items-center justify-center rounded-lg bg-[var(--surface-tertiary)]">
                  <UIcon :name="getProviderIcon(account.provider)" class="h-5 w-5 text-[var(--text-secondary)]" />
                </div>
                <div>
                  <div class="flex items-center gap-2">
                    <p class="font-medium text-[var(--text-primary)]">{{ account.name }}</p>
                    <span
                      v-if="account.isPrimary"
                      class="rounded-full bg-cyan-500/10 px-2 py-0.5 text-xs font-medium text-cyan-400 border border-cyan-500/20"
                    >
                      Primary
                    </span>
                  </div>
                  <p class="text-sm text-[var(--text-secondary)]">{{ account.email }}</p>
                  <span class="mt-1 inline-block rounded-full bg-[var(--surface-tertiary)] px-2 py-0.5 text-xs text-[var(--text-tertiary)]">
                    {{ account.provider }}
                  </span>
                </div>
              </div>
              <div v-if="!account.isPrimary" class="flex items-center gap-2">
                <button
                  class="rounded-lg bg-[var(--surface-tertiary)] px-3 py-1.5 text-sm text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
                  @click="$emit('switch-account', account.id)"
                >
                  Switch
                </button>
                <button
                  class="rounded-lg p-2 text-red-400 transition-colors hover:bg-red-500/10"
                  @click="disconnectAccount(account.id)"
                >
                  <UIcon name="i-heroicons-trash" class="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>

          <button
            class="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-[var(--border)] bg-[var(--surface-secondary)]/50 py-3 text-sm font-medium text-[var(--text-secondary)] transition-all hover:border-cyan-500/30 hover:text-[var(--text-primary)]"
            @click="showAddAccount = true"
          >
            <UIcon name="i-heroicons-plus" class="h-4 w-4" />
            Connect Another Account
          </button>
        </div>

        <!-- Organization Tab -->
        <div v-else-if="activeTab === 'org'" class="space-y-4">
          <div v-if="authStatus?.organization" class="space-y-4">
            <div class="flex items-center gap-4 rounded-xl border border-[var(--border)] bg-[var(--surface-secondary)] p-4">
              <div class="flex h-14 w-14 items-center justify-center rounded-xl bg-gradient-to-br from-purple-500/20 to-pink-500/10 border border-purple-500/20">
                <UIcon name="i-heroicons-building-office" class="h-7 w-7 text-purple-400" />
              </div>
              <div>
                <h4 class="font-medium text-[var(--text-primary)]">{{ authStatus.organization.name }}</h4>
                <span class="inline-flex items-center rounded-full bg-purple-500/10 px-2.5 py-0.5 text-xs font-medium text-purple-400 border border-purple-500/20">
                  {{ authStatus.organization.plan }}
                </span>
              </div>
            </div>

            <div v-if="authStatus.organization.policies" class="rounded-xl border border-[var(--border)] bg-[var(--surface-secondary)] p-4">
              <h5 class="mb-3 text-sm font-medium text-[var(--text-primary)]">Organization Policies</h5>
              <ul class="space-y-2">
                <li v-if="authStatus.organization.policies.requireSso" class="flex items-center gap-2 text-sm text-[var(--text-secondary)]">
                  <UIcon name="i-heroicons-shield-check" class="h-4 w-4 text-green-400" />
                  SSO Required
                </li>
                <li v-if="authStatus.organization.policies.requireMfa" class="flex items-center gap-2 text-sm text-[var(--text-secondary)]">
                  <UIcon name="i-heroicons-shield-check" class="h-4 w-4 text-green-400" />
                  MFA Required
                </li>
                <li class="flex items-center gap-2 text-sm text-[var(--text-secondary)]">
                  <UIcon name="i-heroicons-clock" class="h-4 w-4 text-[var(--text-tertiary)]" />
                  Session timeout: {{ authStatus.organization.policies.sessionTimeoutMinutes || 60 }} minutes
                </li>
                <li class="flex items-center gap-2 text-sm text-[var(--text-secondary)]">
                  <UIcon name="i-heroicons-device-phone-mobile" class="h-4 w-4 text-[var(--text-tertiary)]" />
                  Max devices: {{ authStatus.organization.policies.maxDevicesPerUser || 5 }}
                </li>
              </ul>
            </div>
          </div>

          <div v-else class="flex flex-col items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-secondary)]/50 py-12">
            <div class="flex h-12 w-12 items-center justify-center rounded-xl bg-[var(--surface-tertiary)]">
              <UIcon name="i-heroicons-building-office" class="h-6 w-6 text-[var(--text-tertiary)]" />
            </div>
            <p class="mt-3 text-sm text-[var(--text-secondary)]">No organization assigned</p>
            <p class="mt-1 text-xs text-[var(--text-tertiary)]">Contact your administrator to join an organization</p>
          </div>
        </div>

        <!-- Security Tab -->
        <div v-else-if="activeTab === 'security'" class="space-y-4">
          <h3 class="font-medium text-[var(--text-primary)]">Security Settings</h3>

          <!-- Password Change Section -->
          <div class="rounded-xl border border-[var(--border)] bg-[var(--surface-secondary)] p-4">
            <div class="flex items-center justify-between">
              <div>
                <h4 class="font-medium text-[var(--text-primary)]">Password</h4>
                <p class="text-xs text-[var(--text-tertiary)]">Change your account password</p>
              </div>
              <button
                class="rounded-lg bg-cyan-500/10 px-3 py-1.5 text-sm font-medium text-cyan-400 transition-all hover:bg-cyan-500/20 border border-cyan-500/20"
                @click="showChangePassword = true"
              >
                Change
              </button>
            </div>
          </div>

          <!-- Active Sessions -->
          <div class="rounded-xl border border-[var(--border)] bg-[var(--surface-secondary)] p-4">
            <h4 class="font-medium text-[var(--text-primary)]">Active Sessions</h4>
            <p class="text-xs text-[var(--text-tertiary)]">Manage your active login sessions</p>
            <div class="mt-3 flex items-center justify-between">
              <div class="flex items-center gap-2">
                <UIcon name="i-heroicons-computer-desktop" class="h-4 w-4 text-[var(--text-secondary)]" />
                <span class="text-sm text-[var(--text-secondary)]">Current session</span>
              </div>
              <span class="text-xs text-green-400">Active now</span>
            </div>
            <button
              class="mt-3 w-full rounded-lg border border-red-500/30 bg-red-500/10 py-2 text-sm font-medium text-red-400 transition-all hover:bg-red-500/20"
              @click="logoutAllDevices"
            >
              Sign out all devices
            </button>
          </div>

          <!-- Two Factor Auth -->
          <div class="rounded-xl border border-[var(--border)] bg-[var(--surface-secondary)] p-4 opacity-50">
            <div class="flex items-center justify-between">
              <div>
                <h4 class="font-medium text-[var(--text-primary)]">Two-Factor Authentication</h4>
                <p class="text-xs text-[var(--text-tertiary)]">Add an extra layer of security (Coming soon)</p>
              </div>
              <span class="rounded-full bg-[var(--surface-tertiary)] px-2 py-0.5 text-xs text-[var(--text-tertiary)]">Disabled</span>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Create API Key Modal -->
    <DialogRoot :open="showCreateApiKey" @update:open="showCreateApiKey = $event">
      <DialogContent class="max-w-md border border-[var(--border)] bg-[var(--surface-primary)] p-0">
        <div class="p-6">
          <DialogTitle class="text-lg font-semibold text-[var(--text-primary)]">Create API Key</DialogTitle>
          <p class="mt-1 text-sm text-[var(--text-secondary)]">Generate a new API key for programmatic access</p>

          <div class="mt-4 space-y-4">
            <div>
              <label class="mb-1.5 block text-sm font-medium text-[var(--text-primary)]">Name</label>
              <input
                v-model="newApiKeyName"
                type="text"
                placeholder="e.g., Development Key"
                class="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-secondary)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder-[var(--text-tertiary)] transition-all focus:border-cyan-500/50 focus:outline-none focus:ring-1 focus:ring-cyan-500/20"
              />
            </div>

            <div>
              <label class="mb-1.5 block text-sm font-medium text-[var(--text-primary)]">Permissions</label>
              <div class="space-y-2">
                <label
                  v-for="perm in availablePermissions"
                  :key="perm"
                  class="flex items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface-secondary)] p-3 cursor-pointer transition-all hover:border-cyan-500/30"
                >
                  <input
                    v-model="newApiKeyPermissions"
                    type="checkbox"
                    :value="perm"
                    class="h-4 w-4 rounded border-[var(--border)] bg-[var(--surface-tertiary)] text-cyan-500 focus:ring-cyan-500/20"
                  />
                  <span class="text-sm text-[var(--text-secondary)]">{{ perm }}</span>
                </label>
              </div>
            </div>

            <div class="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3">
              <div class="flex items-start gap-2">
                <UIcon name="i-heroicons-exclamation-triangle" class="h-4 w-4 flex-shrink-0 text-amber-400" />
                <p class="text-sm text-amber-200">Copy the key now - it won't be shown again!</p>
              </div>
            </div>
          </div>

          <div class="mt-6 flex justify-end gap-2">
            <button
              class="rounded-lg border border-[var(--border)] bg-transparent px-4 py-2 text-sm font-medium text-[var(--text-secondary)] transition-all hover:bg-[var(--surface-secondary)] hover:text-[var(--text-primary)]"
              @click="showCreateApiKey = false"
            >
              Cancel
            </button>
            <button
              class="rounded-lg bg-cyan-500 px-4 py-2 text-sm font-medium text-white transition-all hover:bg-cyan-400 hover:shadow-lg hover:shadow-cyan-500/25 disabled:cursor-not-allowed disabled:opacity-50"
              :disabled="!newApiKeyName.trim()"
              @click="createApiKey"
            >
              Create Key
            </button>
          </div>
        </div>
      </DialogContent>
    </DialogRoot>

    <!-- Create Device Modal -->
    <DialogRoot :open="showCreateDevice" @update:open="showCreateDevice = $event">
      <DialogContent class="max-w-md border border-[var(--border)] bg-[var(--surface-primary)] p-0">
        <div class="p-6">
          <DialogTitle class="text-lg font-semibold text-[var(--text-primary)]">Add Trusted Device</DialogTitle>
          <p class="mt-1 text-sm text-[var(--text-secondary)]">Generate a token for device authentication</p>

          <div class="mt-4 space-y-4">
            <div>
              <label class="mb-1.5 block text-sm font-medium text-[var(--text-primary)]">Device Name</label>
              <input
                v-model="newDeviceName"
                type="text"
                placeholder="e.g., MacBook Pro"
                class="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-secondary)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder-[var(--text-tertiary)] transition-all focus:border-cyan-500/50 focus:outline-none focus:ring-1 focus:ring-cyan-500/20"
              />
            </div>

            <div v-if="newDeviceToken" class="rounded-lg border border-green-500/30 bg-green-500/10 p-4">
              <div class="flex items-start gap-2">
                <UIcon name="i-heroicons-check-circle" class="h-5 w-5 flex-shrink-0 text-green-400" />
                <div>
                  <p class="font-medium text-green-200">Device Token Created</p>
                  <code class="mt-2 block break-all rounded bg-[var(--surface-primary)] p-2 text-sm font-mono text-green-300">{{ newDeviceToken }}</code>
                  <p class="mt-2 text-xs text-green-200/70">Copy this token now - it won't be shown again!</p>
                </div>
              </div>
            </div>
          </div>

          <div class="mt-6 flex justify-end gap-2">
            <button
              class="rounded-lg border border-[var(--border)] bg-transparent px-4 py-2 text-sm font-medium text-[var(--text-secondary)] transition-all hover:bg-[var(--surface-secondary)] hover:text-[var(--text-primary)]"
              @click="showCreateDevice = false"
            >
              {{ newDeviceToken ? 'Close' : 'Cancel' }}
            </button>
            <button
              v-if="!newDeviceToken"
              class="rounded-lg bg-cyan-500 px-4 py-2 text-sm font-medium text-white transition-all hover:bg-cyan-400 hover:shadow-lg hover:shadow-cyan-500/25 disabled:cursor-not-allowed disabled:opacity-50"
              :disabled="!newDeviceName.trim()"
              @click="createDevice"
            >
              Create Token
            </button>
          </div>
        </div>
      </DialogContent>
    </DialogRoot>

    <!-- Change Password Modal -->
    <DialogRoot :open="showChangePassword" @update:open="showChangePassword = $event">
      <DialogContent class="max-w-md border border-[var(--border)] bg-[var(--surface-primary)] p-0">
        <div class="p-6">
          <DialogTitle class="text-lg font-semibold text-[var(--text-primary)]">Change Password</DialogTitle>
          <p class="mt-1 text-sm text-[var(--text-secondary)]">Update your account password</p>

          <div class="mt-4 space-y-4">
            <div>
              <label class="mb-1.5 block text-sm font-medium text-[var(--text-primary)]">Current Password</label>
              <input
                v-model="passwordForm.currentPassword"
                type="password"
                class="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-secondary)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder-[var(--text-tertiary)] transition-all focus:border-cyan-500/50 focus:outline-none"
              />
            </div>

            <div>
              <label class="mb-1.5 block text-sm font-medium text-[var(--text-primary)]">New Password</label>
              <input
                v-model="passwordForm.newPassword"
                type="password"
                placeholder="Min 8 chars, uppercase, lowercase, number"
                class="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-secondary)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder-[var(--text-tertiary)] transition-all focus:border-cyan-500/50 focus:outline-none"
              />
            </div>

            <div>
              <label class="mb-1.5 block text-sm font-medium text-[var(--text-primary)]">Confirm New Password</label>
              <input
                v-model="passwordForm.confirmPassword"
                type="password"
                class="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-secondary)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder-[var(--text-tertiary)] transition-all focus:border-cyan-500/50 focus:outline-none"
              />
            </div>

            <div v-if="passwordForm.newPassword !== passwordForm.confirmPassword && passwordForm.confirmPassword" class="text-sm text-red-400">
              Passwords do not match
            </div>
          </div>

          <div class="mt-6 flex justify-end gap-2">
            <button
              class="rounded-lg border border-[var(--border)] bg-transparent px-4 py-2 text-sm font-medium text-[var(--text-secondary)] transition-all hover:bg-[var(--surface-secondary)] hover:text-[var(--text-primary)]"
              @click="showChangePassword = false; resetPasswordForm()"
            >
              Cancel
            </button>
            <button
              class="rounded-lg bg-cyan-500 px-4 py-2 text-sm font-medium text-white transition-all hover:bg-cyan-400 hover:shadow-lg hover:shadow-cyan-500/25 disabled:cursor-not-allowed disabled:opacity-50"
              :disabled="!canChangePassword || changingPassword"
              @click="changePassword"
            >
              <span v-if="changingPassword" class="flex items-center gap-2">
                <UIcon name="i-heroicons-arrow-path" class="h-4 w-4 animate-spin" />
                Changing...
              </span>
              <span v-else>Change Password</span>
            </button>
          </div>
        </div>
      </DialogContent>
    </DialogRoot>

    <!-- Add Account Modal -->
    <LoginDialog
      v-model="showAddAccount"
      @authenticated="onAccountAdded"
    />

    <!-- Display New API Key Modal -->
    <DialogRoot :open="showNewApiKey" @update:open="showNewApiKey = $event">
      <DialogContent class="max-w-md border border-[var(--border)] bg-[var(--surface-primary)] p-0" :closeable="false">
        <div class="p-6">
          <div class="mb-4 flex items-center gap-3">
            <div class="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/20">
              <UIcon name="i-heroicons-key" class="h-5 w-5 text-amber-400" />
            </div>
            <div>
              <DialogTitle class="text-lg font-semibold text-[var(--text-primary)]">Your New API Key</DialogTitle>
              <p class="text-sm text-amber-400">Copy this now!</p>
            </div>
          </div>

          <div class="rounded-lg border border-amber-500/30 bg-amber-500/10 p-4">
            <p class="mb-2 text-sm text-amber-200">This key will not be shown again.</p>
            <code class="block break-all rounded bg-[var(--surface-primary)] p-3 text-sm font-mono text-amber-300">{{ newlyCreatedApiKey }}</code>
          </div>

          <button
            class="mt-4 w-full rounded-lg bg-cyan-500 py-2.5 font-medium text-white transition-all hover:bg-cyan-400 hover:shadow-lg hover:shadow-cyan-500/25"
            @click="showNewApiKey = false; newlyCreatedApiKey = ''"
          >
            I've Copied It
          </button>
        </div>
      </DialogContent>
    </DialogRoot>
  </div>
</template>

<script setup lang="ts">
import {
  DialogRoot,
  DialogContent,
  DialogTitle,
} from 'reka-ui'
import type { AuthStatus, ApiKey, DeviceToken, Account, Permission } from '@mroute/core'
import type { DeepReadonly } from 'vue'
import LoginDialog from './LoginDialog.vue'

interface Props {
  authStatus: DeepReadonly<AuthStatus> | null
}

const props = defineProps<Props>()
const authStatus = computed(() => props.authStatus)

const emit = defineEmits<{
  (e: 'logout'): void
  (e: 'switch-account', accountId: string): void
  (e: 'close'): void
}>()

// Tabs
const tabs = [
  { key: 'apikeys', label: 'API Keys', icon: 'i-heroicons-key' },
  { key: 'devices', label: 'Devices', icon: 'i-heroicons-device-phone-mobile' },
  { key: 'security', label: 'Security', icon: 'i-heroicons-shield-check' },
  { key: 'accounts', label: 'Accounts', icon: 'i-heroicons-users' },
  { key: 'org', label: 'Organization', icon: 'i-heroicons-building-office' },
]

const activeTab = ref('apikeys')

// State
const apiKeys = ref<ApiKey[]>([])
const devices = ref<DeviceToken[]>([])
const accounts = ref<Account[]>([])

const showCreateApiKey = ref(false)
const showCreateDevice = ref(false)
const showAddAccount = ref(false)
const showNewApiKey = ref(false)
const showChangePassword = ref(false)

const newApiKeyName = ref('')
const newApiKeyPermissions = ref<string[]>(['chat', 'models:read'])
const newlyCreatedApiKey = ref('')

const newDeviceName = ref('')
const newDeviceToken = ref('')

// Password change form
const passwordForm = ref({
  currentPassword: '',
  newPassword: '',
  confirmPassword: '',
})
const changingPassword = ref(false)

// Available permissions
const availablePermissions: Permission[] = [
  'chat',
  'models:read',
  'providers:read',
  'providers:write',
  'admin',
  'billing:read',
]

// Computed
const canChangePassword = computed(() => {
  return passwordForm.value.currentPassword.length > 0 &&
    passwordForm.value.newPassword.length >= 8 &&
    passwordForm.value.newPassword === passwordForm.value.confirmPassword
})

const userInitials = computed(() => {
  const name = authStatus.value?.user?.name
  if (!name) return '?'
  return name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2)
})

const formattedExpiry = computed(() => {
  const expiresAt = authStatus.value?.session?.expiresAt
  if (!expiresAt) return 'Unknown'
  return new Date(expiresAt).toLocaleString()
})

const limitedPermissions = computed(() => {
  return (authStatus.value?.permissions || []).slice(0, 3)
})

// Methods
function getProviderIcon(provider: string): string {
  const icons: Record<string, string> = {
    anthropic: 'i-heroicons-sparkles',
    sso: 'i-heroicons-building-office',
    api_key: 'i-heroicons-key',
    device_token: 'i-heroicons-device-phone-mobile',
  }
  return icons[provider] || 'i-heroicons-user'
}

function formatDate(date: string | Date | undefined): string {
  if (!date) return 'Never'
  return new Date(date).toLocaleDateString()
}

async function loadData() {
  try {
    // Load API keys
    const keysResult = await fetch('/api/auth/apikeys')
    const keysResponse = await keysResult.json() as { keys: ApiKey[] }
    apiKeys.value = keysResponse.keys || []
  } catch {
    apiKeys.value = []
  }

  try {
    // Load devices
    const devicesResult = await fetch('/api/auth/devices')
    const devicesResponse = await devicesResult.json() as { devices: DeviceToken[] }
    devices.value = devicesResponse.devices || []
  } catch {
    devices.value = []
  }

  try {
    // Load accounts
    const accountsResult = await fetch('/api/auth/accounts')
    const accountsResponse = await accountsResult.json() as { accounts: Account[] }
    accounts.value = accountsResponse.accounts || []
  } catch {
    accounts.value = []
  }
}

async function createApiKey() {
  if (!newApiKeyName.value) return

  try {
    const result = await fetch('/api/auth/apikey', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: newApiKeyName.value,
        permissions: newApiKeyPermissions.value,
      }),
    })
    const response = await result.json() as { key: string }

    newlyCreatedApiKey.value = response.key
    showCreateApiKey.value = false
    showNewApiKey.value = true

    // Reset form
    newApiKeyName.value = ''
    newApiKeyPermissions.value = ['chat', 'models:read']

    // Reload keys
    await loadData()
  } catch (err) {
    useToast().add({
      title: 'Failed to create API key',
      description: err instanceof Error ? err.message : 'Unknown error',
      color: 'error',
    })
  }
}

async function revokeApiKey(keyId: string) {
  if (!confirm('Are you sure you want to revoke this API key?')) return

  try {
    await fetch(`/api/auth/apikeys/${keyId}/revoke`, {
      method: 'POST',
    })

    useToast().add({
      title: 'API Key Revoked',
      description: 'The key has been revoked successfully.',
      color: 'success',
    })

    await loadData()
  } catch (err) {
    useToast().add({
      title: 'Failed to revoke API key',
      description: err instanceof Error ? err.message : 'Unknown error',
      color: 'error',
    })
  }
}

async function createDevice() {
  if (!newDeviceName.value) return

  try {
    const result = await fetch('/api/auth/device', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: newDeviceName.value }),
    })
    const response = await result.json() as { token: string }

    newDeviceToken.value = response.token
    newDeviceName.value = ''

    // Reload devices
    await loadData()
  } catch (err) {
    useToast().add({
      title: 'Failed to create device token',
      description: err instanceof Error ? err.message : 'Unknown error',
      color: 'error',
    })
  }
}

async function revokeDevice(deviceId: string) {
  if (!confirm('Are you sure you want to remove this device?')) return

  try {
    await fetch(`/api/auth/devices/${deviceId}/revoke`, {
      method: 'POST',
    })

    useToast().add({
      title: 'Device Removed',
      description: 'The device has been removed successfully.',
      color: 'success',
    })

    await loadData()
  } catch (err) {
    useToast().add({
      title: 'Failed to remove device',
      description: err instanceof Error ? err.message : 'Unknown error',
      color: 'error',
    })
  }
}

async function disconnectAccount(accountId: string) {
  if (!confirm('Are you sure you want to disconnect this account?')) return

  try {
    await fetch(`/api/auth/accounts/${accountId}/disconnect`, {
      method: 'POST',
    })

    useToast().add({
      title: 'Account Disconnected',
      description: 'The account has been disconnected.',
      color: 'success',
    })

    await loadData()
  } catch (err) {
    useToast().add({
      title: 'Failed to disconnect account',
      description: err instanceof Error ? err.message : 'Unknown error',
      color: 'error',
    })
  }
}

function onAccountAdded() {
  showAddAccount.value = false
  loadData()
  useToast().add({
    title: 'Account Connected',
    description: 'Your new account has been connected successfully.',
    color: 'success',
  })
}

function resetPasswordForm() {
  passwordForm.value = {
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  }
}

async function changePassword() {
  if (!canChangePassword.value) return

  changingPassword.value = true

  try {
    await fetch('/api/auth/password/change', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        currentPassword: passwordForm.value.currentPassword,
        newPassword: passwordForm.value.newPassword,
      }),
    })

    useToast().add({
      title: 'Password Changed',
      description: 'Your password has been updated successfully.',
      color: 'success',
    })

    showChangePassword.value = false
    resetPasswordForm()
  } catch (err) {
    useToast().add({
      title: 'Failed to Change Password',
      description: err instanceof Error ? err.message : 'Unknown error',
      color: 'error',
    })
  } finally {
    changingPassword.value = false
  }
}

async function logoutAllDevices() {
  if (!confirm('Are you sure you want to sign out of all devices? You will need to sign in again on all devices.')) return

  try {
    await fetch('/api/auth/logout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ allDevices: true }),
    })

    useToast().add({
      title: 'Signed Out',
      description: 'You have been signed out of all devices.',
      color: 'success',
    })

    // Clear local storage and reload
    localStorage.removeItem('mroute_session')
    localStorage.removeItem('mroute_user')
    window.location.href = '/login'
  } catch (err) {
    useToast().add({
      title: 'Failed to Sign Out',
      description: err instanceof Error ? err.message : 'Unknown error',
      color: 'error',
    })
  }
}

// Lifecycle
onMounted(() => {
  loadData()
})
</script>
