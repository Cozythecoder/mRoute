<!--
  ApiKeysPanel.vue - API Key Management for mRoute Web
  Real implementation with secure key generation and management
  Dark theme: bg #0a0a0f, glass rgba(17,17,25,0.6), cyan accent #06b6d4
-->
<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import {
  DialogRoot,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from 'reka-ui'

// Types
interface ApiKey {
  id: string
  name: string
  prefix: string
  scopes: string[]
  restrictions: {
    allowedEndpoints?: string[]
    blockedEndpoints?: string[]
    allowedProviders?: string[]
  }
  rateLimit: {
    requestsPerMinute: number
    requestsPerHour: number
    requestsPerDay: number
  }
  expiresAt: string | null
  createdAt: string
  revokedAt: string | null
  lastUsedAt: string | null
  totalRequests: number
  usage?: {
    requestsThisHour?: number
    requestsToday?: number
  }
  metadata?: {
    description?: string
  }
}

interface ApiKeyStats {
  totalRequests: number
  lastUsedAt: string | null
  requestsThisMinute: number
  requestsThisHour: number
  requestsToday: number
}

interface AuditEntry {
  id: string
  keyId: string
  action: 'created' | 'used' | 'revoked' | 'rate_limited' | 'expired'
  timestamp: string
  endpoint?: string
  ipAddress?: string
  details?: Record<string, unknown>
}

// State
const apiKeys = ref<ApiKey[]>([])
const loading = ref(false)
const error = ref<string | null>(null)

// Dialog states
const showCreateDialog = ref(false)
const showRevokeDialog = ref(false)
const showNewKeyDialog = ref(false)
const showKeyDetailsDialog = ref(false)
const showAuditDialog = ref(false)

// Selected key
const selectedKey = ref<ApiKey | null>(null)
const selectedKeyStats = ref<ApiKeyStats | null>(null)
const auditEntries = ref<AuditEntry[]>([])

// New key form
const newKeyName = ref('')
const newKeyDescription = ref('')
const newKeyScopes = ref<string[]>(['read'])
const newKeyExpiration = ref<string>('')  // ISO date string or empty for no expiration
const newlyCreatedKey = ref<{
  id: string
  name: string
  fullKey: string
  prefix: string
  scopes: string[]
} | null>(null)

// Form validation
const formErrors = ref<Record<string, string>>({})

// Available scopes
const availableScopes = [
  { id: 'read', label: 'Read', description: 'Read access to chat, models, and settings', icon: 'i-heroicons-eye' },
  { id: 'write', label: 'Write', description: 'Write access including file modifications and commands', icon: 'i-heroicons-pencil' },
  { id: 'admin', label: 'Admin', description: 'Full access including API key management', icon: 'i-heroicons-shield-check' },
]

// Expiration options
const expirationOptions = [
  { label: 'Never', value: '' },
  { label: '30 days', value: '30d' },
  { label: '60 days', value: '60d' },
  { label: '90 days', value: '90d' },
  { label: '1 year', value: '365d' },
  { label: 'Custom', value: 'custom' },
]

const customExpirationDate = ref('')

// Computed
const activeKeys = computed(() => apiKeys.value.filter(k => !k.revokedAt))
const revokedKeys = computed(() => apiKeys.value.filter(k => k.revokedAt))

const sortedKeys = computed(() => {
  return [...activeKeys.value].sort((a, b) =>
    new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  )
})

const canCreateAdminKey = computed(() => {
  // Check if current user has admin permission
  // This would typically come from auth context
  return true // Placeholder - implement based on your auth system
})

const expirationDisplay = computed(() => {
  return (key: ApiKey) => {
    if (key.revokedAt) return 'Revoked'
    if (!key.expiresAt) return 'Never expires'

    const expires = new Date(key.expiresAt)
    const now = new Date()

    if (expires < now) return 'Expired'

    const days = Math.ceil((expires.getTime() - now.getTime()) / (1000 * 60 * 60 * 24))
    if (days <= 7) return `Expires in ${days} days`
    if (days <= 30) return `Expires in ${Math.ceil(days / 7)} weeks`
    return `Expires in ${Math.ceil(days / 30)} months`
  }
})

const scopeBadgeClass = computed(() => {
  return (scope: string) => {
    switch (scope) {
      case 'read': return 'bg-blue-500/10 text-blue-400 border-blue-500/20'
      case 'write': return 'bg-amber-500/10 text-amber-400 border-amber-500/20'
      case 'admin': return 'bg-purple-500/10 text-purple-400 border-purple-500/20'
      default: return 'bg-gray-500/10 text-gray-400 border-gray-500/20'
    }
  }
})

// Methods
async function loadApiKeys() {
  loading.value = true
  error.value = null

  try {
    const response = await $fetch<{ success: boolean; keys: ApiKey[] }>('/api/api-keys')
    if (response.success) {
      apiKeys.value = response.keys
    }
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Failed to load API keys'
    console.error('Failed to load API keys:', err)
  } finally {
    loading.value = false
  }
}

async function createKey() {
  // Validate
  formErrors.value = {}

  if (!newKeyName.value.trim()) {
    formErrors.value.name = 'Name is required'
    return
  }

  if (newKeyScopes.value.length === 0) {
    formErrors.value.scopes = 'At least one scope is required'
    return
  }

  if (newKeyScopes.value.includes('admin') && !canCreateAdminKey.value) {
    formErrors.value.scopes = 'Admin scope requires admin permission'
    return
  }

  // Calculate expiration
  let expiresAt: string | null = null
  if (newKeyExpiration.value && newKeyExpiration.value !== 'custom') {
    const days = parseInt(newKeyExpiration.value)
    const date = new Date()
    date.setDate(date.getDate() + days)
    expiresAt = date.toISOString()
  } else if (newKeyExpiration.value === 'custom' && customExpirationDate.value) {
    expiresAt = new Date(customExpirationDate.value).toISOString()
  }

  try {
    const response = await $fetch<{
      success: boolean
      key: {
        id: string
        name: string
        fullKey: string
        prefix: string
        scopes: string[]
        expiresAt: string | null
        createdAt: string
      }
      warning: string
    }>('/api/api-keys', {
      method: 'POST',
      body: {
        name: newKeyName.value.trim(),
        scopes: newKeyScopes.value,
        expiresAt,
        description: newKeyDescription.value || undefined,
      },
    })

    if (response.success) {
      // Store the new key temporarily (only time we see the full key!)
      newlyCreatedKey.value = {
        id: response.key.id,
        name: response.key.name,
        fullKey: response.key.fullKey,
        prefix: response.key.prefix,
        scopes: response.key.scopes,
      }

      // Close create dialog, open new key dialog
      showCreateDialog.value = false
      showNewKeyDialog.value = true

      // Reset form
      newKeyName.value = ''
      newKeyDescription.value = ''
      newKeyScopes.value = ['read']
      newKeyExpiration.value = ''
      customExpirationDate.value = ''

      // Refresh key list
      await loadApiKeys()

      useToast().add({
        title: 'API Key Created',
        description: 'Your new API key is ready. Copy it now - it won\'t be shown again!',
        color: 'success',
      })
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to create API key'
    formErrors.value.general = message
    console.error('Failed to create API key:', err)
  }
}

async function revokeKey() {
  if (!selectedKey.value) return

  try {
    const response = await $fetch<{ success: boolean; message: string }>(
      `/api/api-keys/${selectedKey.value.id}`,
      { method: 'DELETE' }
    )

    if (response.success) {
      showRevokeDialog.value = false
      selectedKey.value = null
      await loadApiKeys()

      useToast().add({
        title: 'API Key Revoked',
        description: response.message,
        color: 'success',
      })
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to revoke API key'
    useToast().add({
      title: 'Revoke Failed',
      description: message,
      color: 'error',
    })
  }
}

async function viewKeyDetails(key: ApiKey) {
  selectedKey.value = key

  // Load stats
  try {
    const response = await $fetch<{ success: boolean; stats: ApiKeyStats }>(
      `/api/api-keys/${key.id}/stats`
    )
    if (response.success) {
      selectedKeyStats.value = response.stats
    }
  } catch {
    selectedKeyStats.value = null
  }

  showKeyDetailsDialog.value = true
}

async function viewAuditLog() {
  showAuditDialog.value = true
  auditEntries.value = []

  try {
    const response = await $fetch<{ success: boolean; entries: AuditEntry[] }>(
      '/api/api-keys/audit?limit=100'
    )
    if (response.success) {
      auditEntries.value = response.entries
    }
  } catch (err) {
    console.error('Failed to load audit log:', err)
  }
}

function copyToClipboard(text: string) {
  navigator.clipboard.writeText(text).then(() => {
    useToast().add({
      title: 'Copied!',
      description: 'API key copied to clipboard',
      color: 'success',
    })
  }).catch(() => {
    useToast().add({
      title: 'Copy Failed',
      description: 'Please copy manually',
      color: 'error',
    })
  })
}

function confirmRevoke(key: ApiKey) {
  selectedKey.value = key
  showRevokeDialog.value = true
}

function formatDate(date: string | null | undefined): string {
  if (!date) return 'Never'
  return new Date(date).toLocaleString()
}

function formatRelativeTime(date: string | null | undefined): string {
  if (!date) return 'Never'

  const now = new Date()
  const then = new Date(date)
  const diff = now.getTime() - then.getTime()

  const seconds = Math.floor(diff / 1000)
  const minutes = Math.floor(seconds / 60)
  const hours = Math.floor(minutes / 60)
  const days = Math.floor(hours / 24)

  if (days > 30) return `${Math.floor(days / 30)} months ago`
  if (days > 0) return `${days} days ago`
  if (hours > 0) return `${hours} hours ago`
  if (minutes > 0) return `${minutes} minutes ago`
  return 'Just now'
}

function getAuditActionIcon(action: string): string {
  switch (action) {
    case 'created': return 'i-heroicons-plus-circle'
    case 'used': return 'i-heroicons-check-circle'
    case 'revoked': return 'i-heroicons-x-circle'
    case 'rate_limited': return 'i-heroicons-exclamation-triangle'
    case 'expired': return 'i-heroicons-clock'
    default: return 'i-heroicons-information-circle'
  }
}

function getAuditActionClass(action: string): string {
  switch (action) {
    case 'created': return 'text-green-400 bg-green-500/10'
    case 'used': return 'text-blue-400 bg-blue-500/10'
    case 'revoked': return 'text-red-400 bg-red-500/10'
    case 'rate_limited': return 'text-amber-400 bg-amber-500/10'
    case 'expired': return 'text-gray-400 bg-gray-500/10'
    default: return 'text-gray-400 bg-gray-500/10'
  }
}

// Lifecycle
onMounted(() => {
  loadApiKeys()
})
</script>

<template>
  <div class="api-keys-panel h-full">
    <!-- Header -->
    <div class="flex items-center justify-between p-4 border-b border-[var(--border)]">
      <div class="flex items-center gap-3">
        <div class="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-500/20 to-purple-500/10 border border-cyan-500/20">
          <UIcon name="i-heroicons-key" class="h-5 w-5 text-cyan-400" />
        </div>
        <div>
          <h2 class="text-xl font-semibold text-[var(--text-primary)]">API Keys</h2>
          <p class="text-xs text-[var(--text-secondary)]">
            {{ activeKeys.length }} active key{{ activeKeys.length === 1 ? '' : 's' }}
          </p>
        </div>
      </div>
      <div class="flex items-center gap-2">
        <button
          class="flex items-center gap-1.5 rounded-lg bg-[var(--surface-secondary)] px-3 py-2 text-sm font-medium text-[var(--text-secondary)] transition-all hover:bg-[var(--surface-tertiary)] hover:text-[var(--text-primary)] border border-[var(--border)]"
          @click="viewAuditLog"
        >
          <UIcon name="i-heroicons-clipboard-document-list" class="h-4 w-4" />
          Audit Log
        </button>
        <button
          class="flex items-center gap-1.5 rounded-lg bg-cyan-500 px-3 py-2 text-sm font-medium text-white transition-all hover:bg-cyan-400 hover:shadow-lg hover:shadow-cyan-500/25"
          @click="showCreateDialog = true"
        >
          <UIcon name="i-heroicons-plus" class="h-4 w-4" />
          New Key
        </button>
      </div>
    </div>

    <!-- Content -->
    <div class="p-4">
      <!-- Loading State -->
      <div v-if="loading" class="flex items-center justify-center py-12">
        <UIcon name="i-heroicons-arrow-path" class="h-8 w-8 animate-spin text-cyan-400" />
      </div>

      <!-- Error State -->
      <div v-else-if="error" class="rounded-xl border border-red-500/20 bg-red-500/10 p-4">
        <div class="flex items-center gap-3">
          <UIcon name="i-heroicons-exclamation-triangle" class="h-5 w-5 text-red-400" />
          <div>
            <p class="font-medium text-red-400">Failed to Load API Keys</p>
            <p class="text-sm text-red-300">{{ error }}</p>
          </div>
        </div>
        <button
          class="mt-3 rounded-lg bg-red-500/20 px-3 py-1.5 text-sm font-medium text-red-400 transition-all hover:bg-red-500/30"
          @click="loadApiKeys"
        >
          Try Again
        </button>
      </div>

      <!-- Empty State -->
      <div v-else-if="activeKeys.length === 0" class="flex flex-col items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-secondary)]/50 py-16">
        <div class="flex h-16 w-16 items-center justify-center rounded-2xl bg-[var(--surface-tertiary)]">
          <UIcon name="i-heroicons-key" class="h-8 w-8 text-[var(--text-tertiary)]" />
        </div>
        <p class="mt-4 text-lg font-medium text-[var(--text-primary)]">No API Keys</p>
        <p class="mt-1 text-sm text-[var(--text-secondary)]">Create an API key to access mRoute programmatically</p>
        <button
          class="mt-4 flex items-center gap-2 rounded-lg bg-cyan-500/10 px-4 py-2 text-sm font-medium text-cyan-400 transition-all hover:bg-cyan-500/20 border border-cyan-500/20"
          @click="showCreateDialog = true"
        >
          <UIcon name="i-heroicons-plus" class="h-4 w-4" />
          Create Your First Key
        </button>
      </div>

      <!-- API Keys List -->
      <div v-else class="space-y-3">
        <div
          v-for="key in sortedKeys"
          :key="key.id"
          class="group relative overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface-secondary)] p-4 transition-all hover:border-cyan-500/30 cursor-pointer"
          @click="viewKeyDetails(key)"
        >
          <div class="flex items-start justify-between">
            <div class="min-w-0 flex-1">
              <div class="flex items-center gap-2">
                <p class="font-medium text-[var(--text-primary)]">{{ key.name }}</p>
                <span
                  v-for="scope in key.scopes"
                  :key="scope"
                  class="rounded-full px-2 py-0.5 text-xs font-medium border"
                  :class="scopeBadgeClass(scope)"
                >
                  {{ scope }}
                </span>
              </div>

              <div class="mt-2 flex items-center gap-4 text-xs">
                <code class="font-mono text-[var(--text-tertiary)]">{{ key.prefix }}••••••••</code>
                <span class="text-[var(--text-tertiary)]">
                  <UIcon name="i-heroicons-clock" class="inline h-3 w-3 mr-1" />
                  {{ formatRelativeTime(key.createdAt) }}
                </span>
                <span
                  v-if="key.expiresAt"
                  class=""
                  :class="expirationDisplay(key).includes('Expired') ? 'text-red-400' : 'text-[var(--text-tertiary)]'"
                >
                  <UIcon name="i-heroicons-calendar" class="inline h-3 w-3 mr-1" />
                  {{ expirationDisplay(key) }}
                </span>
              </div>

              <p v-if="key.metadata?.description" class="mt-2 text-sm text-[var(--text-secondary)]">
                {{ key.metadata.description }}
              </p>

              <div v-if="key.totalRequests > 0" class="mt-2 flex items-center gap-4 text-xs text-[var(--text-tertiary)]">
                <span>
                  <UIcon name="i-heroicons-arrow-path" class="inline h-3 w-3 mr-1" />
                  {{ key.totalRequests.toLocaleString() }} requests
                </span>
                <span v-if="key.lastUsedAt">
                  Last used {{ formatRelativeTime(key.lastUsedAt) }}
                </span>
              </div>
            </div>

            <div class="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
              <button
                class="rounded-lg p-2 text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-tertiary)] hover:text-[var(--text-primary)]"
                title="View Details"
                @click.stop="viewKeyDetails(key)"
              >
                <UIcon name="i-heroicons-eye" class="h-4 w-4" />
              </button>
              <button
                class="rounded-lg p-2 text-red-400 transition-colors hover:bg-red-500/10"
                title="Revoke Key"
                @click.stop="confirmRevoke(key)"
              >
                <UIcon name="i-heroicons-trash" class="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Create Key Dialog -->
    <DialogRoot :open="showCreateDialog" @update:open="showCreateDialog = $event">
      <DialogContent class="max-w-md border border-[var(--border)] bg-[var(--surface-primary)] p-0">
        <div class="p-6">
          <DialogTitle class="text-lg font-semibold text-[var(--text-primary)]">Create API Key</DialogTitle>
          <DialogDescription class="mt-1 text-sm text-[var(--text-secondary)]">
            Generate a new API key for programmatic access to mRoute
          </DialogDescription>

          <div class="mt-4 space-y-4">
            <!-- Name -->
            <div>
              <label class="mb-1.5 block text-sm font-medium text-[var(--text-primary)]">
                Key Name <span class="text-red-400">*</span>
              </label>
              <input
                v-model="newKeyName"
                type="text"
                placeholder="e.g., Production Server"
                class="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-secondary)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder-[var(--text-tertiary)] transition-all focus:border-cyan-500/50 focus:outline-none focus:ring-1 focus:ring-cyan-500/20"
                :class="{ 'border-red-500/50': formErrors.name }"
              />
              <p v-if="formErrors.name" class="mt-1 text-xs text-red-400">{{ formErrors.name }}</p>
            </div>

            <!-- Description -->
            <div>
              <label class="mb-1.5 block text-sm font-medium text-[var(--text-primary)]">
                Description (optional)
              </label>
              <textarea
                v-model="newKeyDescription"
                rows="2"
                placeholder="What is this key used for?"
                class="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-secondary)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder-[var(--text-tertiary)] transition-all focus:border-cyan-500/50 focus:outline-none focus:ring-1 focus:ring-cyan-500/20 resize-none"
              />
            </div>

            <!-- Scopes -->
            <div>
              <label class="mb-2 block text-sm font-medium text-[var(--text-primary)]">
                Permissions <span class="text-red-400">*</span>
              </label>
              <div class="space-y-2">
                <label
                  v-for="scope in availableScopes"
                  :key="scope.id"
                  class="flex items-start gap-3 rounded-lg border border-[var(--border)] bg-[var(--surface-secondary)] p-3 cursor-pointer transition-all hover:border-cyan-500/30"
                  :class="{ 'border-cyan-500/30 bg-cyan-500/5': newKeyScopes.includes(scope.id) }"
                >
                  <input
                    v-model="newKeyScopes"
                    type="checkbox"
                    :value="scope.id"
                    class="mt-0.5 h-4 w-4 rounded border-[var(--border)] bg-[var(--surface-tertiary)] text-cyan-500 focus:ring-cyan-500/20"
                  />
                  <div class="flex-1">
                    <div class="flex items-center gap-2">
                      <UIcon :name="scope.icon" class="h-4 w-4" :class="newKeyScopes.includes(scope.id) ? 'text-cyan-400' : 'text-[var(--text-tertiary)]'" />
                      <span class="font-medium text-[var(--text-primary)]">{{ scope.label }}</span>
                    </div>
                    <p class="mt-0.5 text-xs text-[var(--text-secondary)]">{{ scope.description }}</p>
                  </div>
                </label>
              </div>
              <p v-if="formErrors.scopes" class="mt-2 text-xs text-red-400">{{ formErrors.scopes }}</p>
            </div>

            <!-- Expiration -->
            <div>
              <label class="mb-1.5 block text-sm font-medium text-[var(--text-primary)]">
                Expiration
              </label>
              <select
                v-model="newKeyExpiration"
                class="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-secondary)] px-3 py-2 text-sm text-[var(--text-primary)] transition-all focus:border-cyan-500/50 focus:outline-none focus:ring-1 focus:ring-cyan-500/20"
              >
                <option v-for="opt in expirationOptions" :key="opt.value" :value="opt.value">
                  {{ opt.label }}
                </option>
              </select>

              <!-- Custom Date Picker -->
              <div v-if="newKeyExpiration === 'custom'" class="mt-2">
                <input
                  v-model="customExpirationDate"
                  type="date"
                  class="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-secondary)] px-3 py-2 text-sm text-[var(--text-primary)] transition-all focus:border-cyan-500/50 focus:outline-none focus:ring-1 focus:ring-cyan-500/20"
                />
              </div>
            </div>

            <!-- Warning -->
            <div class="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3">
              <div class="flex items-start gap-2">
                <UIcon name="i-heroicons-exclamation-triangle" class="mt-0.5 h-4 w-4 flex-shrink-0 text-amber-400" />
                <p class="text-sm text-amber-200">
                  The API key will only be shown once after creation. Store it securely!
                </p>
              </div>
            </div>

            <!-- General Error -->
            <div v-if="formErrors.general" class="rounded-lg border border-red-500/30 bg-red-500/10 p-3">
              <p class="text-sm text-red-400">{{ formErrors.general }}</p>
            </div>
          </div>

          <div class="mt-6 flex justify-end gap-2">
            <button
              class="rounded-lg border border-[var(--border)] bg-transparent px-4 py-2 text-sm font-medium text-[var(--text-secondary)] transition-all hover:bg-[var(--surface-secondary)] hover:text-[var(--text-primary)]"
              @click="showCreateDialog = false"
            >
              Cancel
            </button>
            <button
              class="flex items-center gap-1.5 rounded-lg bg-cyan-500 px-4 py-2 text-sm font-medium text-white transition-all hover:bg-cyan-400 hover:shadow-lg hover:shadow-cyan-500/25 disabled:cursor-not-allowed disabled:opacity-50"
              :disabled="!newKeyName.trim() || newKeyScopes.length === 0"
              @click="createKey"
            >
              <UIcon name="i-heroicons-key" class="h-4 w-4" />
              Create Key
            </button>
          </div>
        </div>
      </DialogContent>
    </DialogRoot>

    <!-- New Key Display Dialog (SHOW KEY ONLY ONCE) -->
    <DialogRoot :open="showNewKeyDialog" @update:open="showNewKeyDialog = $event">
      <DialogContent class="max-w-lg border border-[var(--border)] bg-[var(--surface-primary)] p-0" :closeable="false">
        <div class="p-6">
          <div class="mb-4 flex items-center gap-3">
            <div class="flex h-12 w-12 items-center justify-center rounded-xl bg-amber-500/20 border border-amber-500/30">
              <UIcon name="i-heroicons-key" class="h-6 w-6 text-amber-400" />
            </div>
            <div>
              <DialogTitle class="text-lg font-semibold text-[var(--text-primary)]">Your New API Key</DialogTitle>
              <p class="text-sm text-amber-400">Copy this now - it won't be shown again!</p>
            </div>
          </div>

          <div v-if="newlyCreatedKey" class="space-y-4">
            <!-- Key Display -->
            <div class="rounded-lg border border-amber-500/30 bg-amber-500/10 p-4">
              <label class="mb-1 block text-xs font-medium text-amber-300">API Key</label>
              <div class="flex gap-2">
                <code class="flex-1 break-all rounded bg-[var(--surface-primary)] p-3 text-sm font-mono text-amber-300">
                  {{ newlyCreatedKey.fullKey }}
                </code>
                <button
                  class="flex items-center justify-center rounded-lg bg-amber-500/20 px-3 py-2 text-amber-400 transition-all hover:bg-amber-500/30"
                  @click="copyToClipboard(newlyCreatedKey.fullKey)"
                  title="Copy to Clipboard"
                >
                  <UIcon name="i-heroicons-clipboard" class="h-5 w-5" />
                </button>
              </div>
            </div>

            <!-- Key Info -->
            <div class="space-y-2 text-sm">
              <div class="flex justify-between">
                <span class="text-[var(--text-secondary)]">Name</span>
                <span class="text-[var(--text-primary)]">{{ newlyCreatedKey.name }}</span>
              </div>
              <div class="flex justify-between">
                <span class="text-[var(--text-secondary)]">Prefix</span>
                <code class="font-mono text-[var(--text-primary)]">{{ newlyCreatedKey.prefix }}</code>
              </div>
              <div class="flex justify-between">
                <span class="text-[var(--text-secondary)]">Scopes</span>
                <div class="flex gap-1">
                  <span
                    v-for="scope in newlyCreatedKey.scopes"
                    :key="scope"
                    class="rounded px-1.5 py-0.5 text-xs border"
                    :class="scopeBadgeClass(scope)"
                  >
                    {{ scope }}
                  </span>
                </div>
              </div>
            </div>

            <!-- Warning -->
            <div class="rounded-lg border border-red-500/30 bg-red-500/10 p-3">
              <p class="text-sm text-red-300">
                <UIcon name="i-heroicons-shield-exclamation" class="inline h-4 w-4 mr-1" />
                Store this key securely. For security, the full key is never shown again.
              </p>
            </div>
          </div>

          <button
            class="mt-4 w-full rounded-lg bg-cyan-500 py-2.5 font-medium text-white transition-all hover:bg-cyan-400 hover:shadow-lg hover:shadow-cyan-500/25"
            @click="showNewKeyDialog = false; newlyCreatedKey = null"
          >
            I've Copied It
          </button>
        </div>
      </DialogContent>
    </DialogRoot>

    <!-- Revoke Confirmation Dialog -->
    <DialogRoot :open="showRevokeDialog" @update:open="showRevokeDialog = $event">
      <DialogContent class="max-w-sm border border-[var(--border)] bg-[var(--surface-primary)] p-6">
        <div class="flex items-center gap-3">
          <div class="flex h-10 w-10 items-center justify-center rounded-xl bg-red-500/10">
            <UIcon name="i-heroicons-exclamation-triangle" class="h-5 w-5 text-red-400" />
          </div>
          <div>
            <DialogTitle class="text-lg font-semibold text-[var(--text-primary)]">Revoke API Key</DialogTitle>
            <p class="text-sm text-[var(--text-secondary)]">
              Are you sure you want to revoke "{{ selectedKey?.name }}"?
            </p>
          </div>
        </div>

        <div v-if="selectedKey" class="mt-4 rounded-lg border border-red-500/20 bg-red-500/5 p-3">
          <div class="flex items-center gap-2">
            <code class="font-mono text-xs text-[var(--text-secondary)]">{{ selectedKey.prefix }}</code>
            <span
              v-for="scope in selectedKey.scopes"
              :key="scope"
              class="rounded px-1.5 py-0.5 text-xs border"
              :class="scopeBadgeClass(scope)"
            >
              {{ scope }}
            </span>
          </div>
          <p class="mt-1 text-xs text-[var(--text-tertiary)]">
            {{ selectedKey.totalRequests.toLocaleString() }} requests made
          </p>
        </div>

        <div class="mt-4 flex justify-end gap-2">
          <button
            class="rounded-lg border border-[var(--border)] bg-transparent px-4 py-2 text-sm font-medium text-[var(--text-secondary)] transition-all hover:bg-[var(--surface-secondary)] hover:text-[var(--text-primary)]"
            @click="showRevokeDialog = false; selectedKey = null"
          >
            Cancel
          </button>
          <button
            class="flex items-center gap-1.5 rounded-lg bg-red-500 px-4 py-2 text-sm font-medium text-white transition-all hover:bg-red-400 hover:shadow-lg hover:shadow-red-500/25"
            @click="revokeKey"
          >
            <UIcon name="i-heroicons-trash" class="h-4 w-4" />
            Revoke Key
          </button>
        </div>
      </DialogContent>
    </DialogRoot>

    <!-- Key Details Dialog -->
    <DialogRoot :open="showKeyDetailsDialog" @update:open="showKeyDetailsDialog = $event">
      <DialogContent class="max-w-lg border border-[var(--border)] bg-[var(--surface-primary)] p-0">
        <div class="p-6">
          <div class="flex items-start justify-between">
            <div>
              <DialogTitle class="text-lg font-semibold text-[var(--text-primary)]">
                {{ selectedKey?.name }}
              </DialogTitle>
              <div class="mt-1 flex items-center gap-2">
                <code class="font-mono text-xs text-[var(--text-tertiary)]">{{ selectedKey?.prefix }}••••••••</code>
              </div>
            </div>
            <div class="flex gap-1">
              <span
                v-for="scope in selectedKey?.scopes"
                :key="scope"
                class="rounded-full px-2 py-0.5 text-xs font-medium border"
                :class="scopeBadgeClass(scope)"
              >
                {{ scope }}
              </span>
            </div>
          </div>

          <div v-if="selectedKey" class="mt-4 space-y-4">
            <!-- Usage Stats -->
            <div class="grid grid-cols-3 gap-3">
              <div class="rounded-lg border border-[var(--border)] bg-[var(--surface-secondary)] p-3 text-center">
                <p class="text-2xl font-semibold text-[var(--text-primary)]">
                  {{ selectedKeyStats?.totalRequests ?? selectedKey.totalRequests }}
                </p>
                <p class="text-xs text-[var(--text-secondary)]">Total Requests</p>
              </div>
              <div class="rounded-lg border border-[var(--border)] bg-[var(--surface-secondary)] p-3 text-center">
                <p class="text-2xl font-semibold text-[var(--text-primary)]">
                  {{ selectedKeyStats?.requestsToday ?? selectedKey.usage?.requestsToday ?? 0 }}
                </p>
                <p class="text-xs text-[var(--text-secondary)]">Today</p>
              </div>
              <div class="rounded-lg border border-[var(--border)] bg-[var(--surface-secondary)] p-3 text-center">
                <p class="text-2xl font-semibold text-[var(--text-primary)]">
                  {{ selectedKeyStats?.requestsThisHour ?? selectedKey.usage?.requestsThisHour ?? 0 }}
                </p>
                <p class="text-xs text-[var(--text-secondary)]">This Hour</p>
              </div>
            </div>

            <!-- Details -->
            <div class="space-y-2 text-sm">
              <div class="flex justify-between py-2 border-b border-[var(--border)]">
                <span class="text-[var(--text-secondary)]">Created</span>
                <span class="text-[var(--text-primary)]">{{ formatDate(selectedKey.createdAt) }}</span>
              </div>
              <div class="flex justify-between py-2 border-b border-[var(--border)]">
                <span class="text-[var(--text-secondary)]">Last Used</span>
                <span class="text-[var(--text-primary)]">{{ formatDate(selectedKey.lastUsedAt) }}</span>
              </div>
              <div class="flex justify-between py-2 border-b border-[var(--border)]">
                <span class="text-[var(--text-secondary)]">Expires</span>
                <span class="text-[var(--text-primary)]">{{ formatDate(selectedKey.expiresAt) }}</span>
              </div>
              <div v-if="selectedKey.metadata?.description" class="py-2">
                <span class="text-[var(--text-secondary)]">Description</span>
                <p class="mt-1 text-[var(--text-primary)]">{{ selectedKey.metadata.description }}</p>
              </div>
            </div>

            <!-- Rate Limits -->
            <div class="rounded-lg border border-[var(--border)] bg-[var(--surface-secondary)] p-3">
              <h4 class="text-sm font-medium text-[var(--text-primary)] mb-2">Rate Limits</h4>
              <div class="grid grid-cols-3 gap-2 text-xs">
                <div>
                  <span class="text-[var(--text-tertiary)]">Per Minute</span>
                  <p class="font-mono text-[var(--text-secondary)]">{{ selectedKey.rateLimit.requestsPerMinute }}</p>
                </div>
                <div>
                  <span class="text-[var(--text-tertiary)]">Per Hour</span>
                  <p class="font-mono text-[var(--text-secondary)]">{{ selectedKey.rateLimit.requestsPerHour }}</p>
                </div>
                <div>
                  <span class="text-[var(--text-tertiary)]">Per Day</span>
                  <p class="font-mono text-[var(--text-secondary)]">{{ selectedKey.rateLimit.requestsPerDay }}</p>
                </div>
              </div>
            </div>

            <!-- Restrictions -->
            <div v-if="selectedKey.restrictions.allowedEndpoints?.length || selectedKey.restrictions.allowedProviders?.length" class="rounded-lg border border-[var(--border)] bg-[var(--surface-secondary)] p-3">
              <h4 class="text-sm font-medium text-[var(--text-primary)] mb-2">Restrictions</h4>
              <div v-if="selectedKey.restrictions.allowedEndpoints?.length" class="mb-2">
                <span class="text-xs text-[var(--text-tertiary)]">Allowed Endpoints</span>
                <div class="flex flex-wrap gap-1 mt-1">
                  <code
                    v-for="endpoint in selectedKey.restrictions.allowedEndpoints"
                    :key="endpoint"
                    class="text-xs px-1.5 py-0.5 rounded bg-[var(--surface-tertiary)] text-[var(--text-secondary)]"
                  >
                    {{ endpoint }}
                  </code>
                </div>
              </div>
              <div v-if="selectedKey.restrictions.allowedProviders?.length">
                <span class="text-xs text-[var(--text-tertiary)]">Allowed Providers</span>
                <div class="flex flex-wrap gap-1 mt-1">
                  <span
                    v-for="provider in selectedKey.restrictions.allowedProviders"
                    :key="provider"
                    class="text-xs px-1.5 py-0.5 rounded bg-[var(--surface-tertiary)] text-[var(--text-secondary)]"
                  >
                    {{ provider }}
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div class="mt-6 flex justify-end gap-2">
            <button
              class="rounded-lg border border-[var(--border)] bg-transparent px-4 py-2 text-sm font-medium text-[var(--text-secondary)] transition-all hover:bg-[var(--surface-secondary)] hover:text-[var(--text-primary)]"
              @click="showKeyDetailsDialog = false; selectedKey = null"
            >
              Close
            </button>
            <button
              class="flex items-center gap-1.5 rounded-lg bg-red-500/10 px-4 py-2 text-sm font-medium text-red-400 transition-all hover:bg-red-500/20 border border-red-500/20"
              @click="showKeyDetailsDialog = false; confirmRevoke(selectedKey!)"
            >
              <UIcon name="i-heroicons-trash" class="h-4 w-4" />
              Revoke
            </button>
          </div>
        </div>
      </DialogContent>
    </DialogRoot>

    <!-- Audit Log Dialog -->
    <DialogRoot :open="showAuditDialog" @update:open="showAuditDialog = $event">
      <DialogContent class="max-w-2xl border border-[var(--border)] bg-[var(--surface-primary)] p-0 max-h-[80vh] overflow-hidden">
        <div class="p-6 border-b border-[var(--border)]">
          <DialogTitle class="text-lg font-semibold text-[var(--text-primary)]">Audit Log</DialogTitle>
          <p class="text-sm text-[var(--text-secondary)]">Recent activity for your API keys</p>
        </div>

        <div class="overflow-auto p-6 max-h-[60vh]">
          <div v-if="auditEntries.length === 0" class="text-center py-8">
            <UIcon name="i-heroicons-clipboard-document-list" class="h-12 w-12 mx-auto text-[var(--text-tertiary)]" />
            <p class="mt-2 text-sm text-[var(--text-secondary)]">No audit entries yet</p>
          </div>

          <div v-else class="space-y-2">
            <div
              v-for="entry in auditEntries"
              :key="entry.id"
              class="flex items-start gap-3 rounded-lg border border-[var(--border)] bg-[var(--surface-secondary)] p-3"
            >
              <div
                class="flex h-8 w-8 items-center justify-center rounded-lg flex-shrink-0"
                :class="getAuditActionClass(entry.action)"
              >
                <UIcon :name="getAuditActionIcon(entry.action)" class="h-4 w-4" />
              </div>
              <div class="flex-1 min-w-0">
                <div class="flex items-center justify-between">
                  <span class="font-medium text-[var(--text-primary)] capitalize">
                    {{ entry.action.replace('_', ' ') }}
                  </span>
                  <span class="text-xs text-[var(--text-tertiary)]">
                    {{ formatRelativeTime(entry.timestamp) }}
                  </span>
                </div>
                <p v-if="entry.endpoint" class="text-xs text-[var(--text-secondary)] mt-0.5 font-mono">
                  {{ entry.endpoint }}
                </p>
                <p v-if="entry.details?.limit" class="text-xs text-amber-400 mt-0.5">
                  Limit: {{ entry.details.limit }}
                </p>
                <p v-if="entry.ipAddress" class="text-xs text-[var(--text-tertiary)] mt-1">
                  IP: {{ entry.ipAddress }}
                </p>
              </div>
            </div>
          </div>
        </div>

        <div class="p-4 border-t border-[var(--border)] flex justify-end">
          <button
            class="rounded-lg border border-[var(--border)] bg-transparent px-4 py-2 text-sm font-medium text-[var(--text-secondary)] transition-all hover:bg-[var(--surface-secondary)] hover:text-[var(--text-primary)]"
            @click="showAuditDialog = false"
          >
            Close
          </button>
        </div>
      </DialogContent>
    </DialogRoot>
  </div>
</template>

<style scoped>
.api-keys-panel {
  min-height: 0;
}
</style>
