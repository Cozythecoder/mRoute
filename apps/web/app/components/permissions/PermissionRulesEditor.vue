<script setup lang="ts">
import {
  DialogRoot,
  DialogPortal,
  DialogOverlay,
  DialogContent,
  DialogTitle,
} from 'reka-ui'
import {
  AccordionRoot,
  AccordionItem,
  AccordionTrigger,
  AccordionContent,
} from 'reka-ui'
import { ref, computed, reactive, watch, onMounted } from 'vue'
import type { PermissionRule, PermissionDecision, PermissionRuleType } from '@mroute/core'
import RekaCard from '../reka/layout/RekaCard.vue'
import RekaButton from '../reka/RekaButton.vue'

interface PermissionRulesResponse {
  count: number
  rules: PermissionRule[]
}

interface FormState {
  name: string
  type: PermissionRuleType
  pattern: string
  decision: PermissionDecision
  description: string
  enabled: boolean
  priority: number
  scope: 'global' | 'project' | 'session'
}

const rules = ref<PermissionRule[]>([])
const showAddModal = ref(false)
const showDeleteModal = ref(false)
const saving = ref(false)
const deleting = ref(false)
const editingRule = ref<PermissionRule | null>(null)
const ruleToDelete = ref<PermissionRule | null>(null)

const form = reactive<FormState>({
  name: '',
  type: 'tool',
  pattern: '',
  decision: 'ask',
  description: '',
  enabled: true,
  priority: 0,
  scope: 'project',
})

const sortedRules = computed(() => {
  return [...rules.value].sort((a, b) => b.priority - a.priority)
})

const patternHelp = computed(() => {
  switch (form.type) {
    case 'tool':
      return 'Tool name (e.g., "Edit", "Bash", "Write") or "*" for all'
    case 'path':
      return 'File/directory path (e.g., "/src" or "/home/user/project")'
    case 'glob':
      return 'Glob pattern (e.g., "src/**/*.ts" or "*.config.js")'
    case 'command':
      return 'Command pattern for Bash tool (e.g., "git*", "npm run*")'
    default:
      return ''
  }
})

function decisionColor(decision: PermissionDecision): string {
  switch (decision) {
    case 'allow': return 'badge-success'
    case 'deny': return 'badge-error'
    case 'ask': return 'badge-warning'
    default: return 'badge-neutral'
  }
}

function typeColor(type: PermissionRuleType): string {
  switch (type) {
    case 'tool': return 'text-accent-primary'
    case 'path': return 'text-accent-secondary'
    case 'glob': return 'text-accent-secondary'
    case 'command': return 'text-accent-primary'
    default: return 'text-text-secondary'
  }
}

function formatDate(dateString: string): string {
  return new Date(dateString).toLocaleDateString()
}

async function fetchRules() {
  try {
    const response = await fetch('/api/permissions/rules')
    if (!response.ok) {
      throw new Error(`Failed to fetch permission rules: ${response.status}`)
    }
    const data = await response.json() as PermissionRulesResponse
    rules.value = data.rules
  } catch (error) {
    console.error('Failed to fetch rules:', error)
  }
}

function resetForm() {
  form.name = ''
  form.type = 'tool'
  form.pattern = ''
  form.decision = 'ask'
  form.description = ''
  form.enabled = true
  form.priority = 0
  form.scope = 'project'
  editingRule.value = null
}

function editRule(rule: PermissionRule) {
  editingRule.value = rule
  form.name = rule.name
  form.type = rule.type
  form.pattern = rule.pattern
  form.decision = rule.decision
  form.description = rule.description || ''
  form.enabled = rule.enabled
  form.priority = rule.priority
  form.scope = rule.scope || 'project'
  showAddModal.value = true
}

function confirmDelete(rule: PermissionRule) {
  ruleToDelete.value = rule
  showDeleteModal.value = true
}

async function saveRule() {
  saving.value = true
  try {
    if (editingRule.value) {
      const response = await fetch(`/api/permissions/rules/${editingRule.value.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          name: form.name,
          pattern: form.pattern,
          decision: form.decision,
          description: form.description,
          enabled: form.enabled,
          priority: form.priority,
        }),
      })
      if (!response.ok) {
        throw new Error(`Failed to update rule: ${response.status}`)
      }

      useToast().add({
        title: 'Rule Updated',
        description: `Rule "${form.name}" has been updated`,
        color: 'success',
      })
    } else {
      const response = await fetch('/api/permissions/rules', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ ...form }),
      })
      if (!response.ok) {
        throw new Error(`Failed to create rule: ${response.status}`)
      }

      useToast().add({
        title: 'Rule Created',
        description: `Rule "${form.name}" has been created`,
        color: 'success',
      })
    }

    await fetchRules()
    showAddModal.value = false
    resetForm()
  } catch (error) {
    useToast().add({
      title: 'Error',
      description: error instanceof Error ? error.message : 'Failed to save rule',
      color: 'error',
    })
  } finally {
    saving.value = false
  }
}

async function deleteRule() {
  if (!ruleToDelete.value) return

  deleting.value = true
  try {
    const response = await fetch(`/api/permissions/rules/${ruleToDelete.value.id}`, {
      method: 'DELETE',
    })
    if (!response.ok) {
      throw new Error(`Failed to delete rule: ${response.status}`)
    }

    useToast().add({
      title: 'Rule Deleted',
      description: `Rule "${ruleToDelete.value.name}" has been deleted`,
      color: 'success',
    })

    await fetchRules()
    showDeleteModal.value = false
    ruleToDelete.value = null
  } catch (error) {
    useToast().add({
      title: 'Error',
      description: error instanceof Error ? error.message : 'Failed to delete rule',
      color: 'error',
    })
  } finally {
    deleting.value = false
  }
}

async function toggleRule(rule: PermissionRule) {
  try {
    const response = await fetch(`/api/permissions/rules/${rule.id}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ enabled: rule.enabled }),
    })
    if (!response.ok) {
      throw new Error(`Failed to update rule: ${response.status}`)
    }

    useToast().add({
      title: rule.enabled ? 'Rule Enabled' : 'Rule Disabled',
      description: `Rule "${rule.name}" is now ${rule.enabled ? 'enabled' : 'disabled'}`,
      color: rule.enabled ? 'success' : 'neutral',
    })
  } catch (error) {
    useToast().add({
      title: 'Error',
      description: error instanceof Error ? error.message : 'Failed to update rule',
      color: 'error',
    })
    // Revert the toggle
    rule.enabled = !rule.enabled
  }
}

watch(showAddModal, (value) => {
  if (!value) {
    resetForm()
  }
})

onMounted(() => {
  fetchRules()
})
</script>

<template>
  <div class="space-y-4">
    <!-- Header with Add Button -->
    <div class="flex items-center justify-between">
      <h3 class="font-semibold text-text-primary">Permission Rules</h3>
      <RekaButton size="sm" @click="showAddModal = true">
        <svg class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4" />
        </svg>
        Add Rule
      </RekaButton>
    </div>

    <!-- Rules List -->
    <RekaCard v-if="rules.length === 0" variant="outlined">
      <div class="py-8 text-center text-text-tertiary">
        <svg class="mx-auto mb-2 h-12 w-12" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 6h16M4 10h16M4 14h16M4 18h16" />
        </svg>
        <p class="text-text-secondary">No permission rules configured</p>
        <p class="mt-1 text-xs">Rules allow you to automatically allow, deny, or ask for specific operations</p>
      </div>
    </RekaCard>

    <AccordionRoot v-else type="multiple" class="space-y-2">
      <AccordionItem
        v-for="rule in sortedRules"
        :key="rule.id"
        :value="rule.id"
        class="border border-border rounded-lg bg-surface-primary overflow-hidden transition-opacity"
        :class="{ 'opacity-50': !rule.enabled }"
      >
        <AccordionTrigger class="w-full">
          <div class="flex items-start justify-between gap-4 p-4 text-left hover:bg-surface-secondary transition-colors">
            <div class="flex-1 space-y-1">
              <div class="flex items-center gap-2">
                <span :class="['badge', decisionColor(rule.decision)]">
                  {{ rule.decision }}
                </span>
                <span :class="['badge badge-neutral', typeColor(rule.type)]">
                  {{ rule.type }}
                </span>
                <span class="font-medium text-text-primary">{{ rule.name }}</span>
              </div>

              <div class="flex items-center gap-2 text-sm">
                <svg class="h-3 w-3 text-text-tertiary" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 8l4 4m0 0l-4 4m4-4H3" />
                </svg>
                <code class="rounded bg-surface-tertiary px-1.5 py-0.5 text-xs text-text-secondary">{{ rule.pattern }}</code>
              </div>
            </div>

            <div class="flex items-center gap-1">
              <div class="relative inline-flex h-5 w-9 items-center rounded-full transition-colors"
                :class="rule.enabled ? 'bg-accent-primary' : 'bg-surface-tertiary'"
                @click.stop="toggleRule(rule)">
                <span
                  class="inline-block h-4 w-4 transform rounded-full bg-white transition-transform"
                  :class="rule.enabled ? 'translate-x-5' : 'translate-x-1'"
                />
              </div>
              <button
                class="p-1.5 rounded hover:bg-surface-tertiary text-text-tertiary hover:text-text-primary transition-colors"
                @click.stop="editRule(rule)"
              >
                <svg class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                </svg>
              </button>
              <button
                class="p-1.5 rounded hover:bg-surface-tertiary text-text-tertiary hover:text-status-error transition-colors"
                @click.stop="confirmDelete(rule)"
              >
                <svg class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                </svg>
              </button>
            </div>
          </div>
        </AccordionTrigger>

        <AccordionContent class="px-4 pb-4">
          <div class="pt-2 border-t border-border space-y-2">
            <p v-if="rule.description" class="text-sm text-text-secondary">
              {{ rule.description }}
            </p>
            <div class="flex items-center gap-3 text-xs text-text-tertiary">
              <span>Priority: {{ rule.priority }}</span>
              <span v-if="rule.scope">• {{ rule.scope }}</span>
              <span v-if="rule.expiresAt">• Expires {{ formatDate(rule.expiresAt) }}</span>
            </div>
          </div>
        </AccordionContent>
      </AccordionItem>
    </AccordionRoot>

    <!-- Add/Edit Modal -->
    <DialogRoot v-model:open="showAddModal">
      <DialogRootPortal>
        <DialogRootOverlay class="fixed inset-0 z-50 bg-surface-primary/80 backdrop-blur-sm" />
        <DialogContent class="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-50 w-full max-w-lg p-6 bg-surface-secondary border border-border rounded-xl shadow-2xl max-h-[90vh] overflow-y-auto">
          <DialogTitle class="text-lg font-semibold text-text-primary mb-4">
            {{ editingRule ? 'Edit Rule' : 'Add Permission Rule' }}
          </DialogTitle>

          <div class="space-y-4">
            <div>
              <label class="block text-sm font-medium text-text-primary mb-1.5">
                Rule Name <span class="text-status-error">*</span>
              </label>
              <input
                v-model="form.name"
                type="text"
                placeholder="e.g., Allow file edits in src"
                class="input-base"
              />
            </div>

            <div class="grid gap-4 sm:grid-cols-2">
              <div>
                <label class="block text-sm font-medium text-text-primary mb-1.5">
                  Rule Type <span class="text-status-error">*</span>
                </label>
                <select v-model="form.type" class="input-base">
                  <option value="tool">Tool</option>
                  <option value="path">Path</option>
                  <option value="glob">Glob Pattern</option>
                  <option value="command">Command</option>
                </select>
              </div>

              <div>
                <label class="block text-sm font-medium text-text-primary mb-1.5">
                  Decision <span class="text-status-error">*</span>
                </label>
                <select v-model="form.decision" class="input-base">
                  <option value="allow">Allow</option>
                  <option value="deny">Deny</option>
                  <option value="ask">Ask</option>
                </select>
              </div>
            </div>

            <div>
              <label class="block text-sm font-medium text-text-primary mb-1.5">
                Pattern <span class="text-status-error">*</span>
              </label>
              <input
                v-model="form.pattern"
                type="text"
                placeholder="e.g., Edit or src/**/*.ts"
                class="input-base"
              />
              <p class="mt-1 text-xs text-text-tertiary">
                {{ patternHelp }}
              </p>
            </div>

            <div>
              <label class="block text-sm font-medium text-text-primary mb-1.5">
                Description
              </label>
              <textarea
                v-model="form.description"
                rows="2"
                class="input-base"
              />
            </div>

            <div class="grid gap-4 sm:grid-cols-2">
              <div>
                <label class="block text-sm font-medium text-text-primary mb-1.5">
                  Priority
                </label>
                <input
                  v-model="form.priority"
                  type="number"
                  class="input-base"
                />
              </div>

              <div>
                <label class="block text-sm font-medium text-text-primary mb-1.5">
                  Scope
                </label>
                <select v-model="form.scope" class="input-base">
                  <option value="global">Global</option>
                  <option value="project">Project</option>
                  <option value="session">Session</option>
                </select>
              </div>
            </div>

            <label class="flex items-center gap-2 cursor-pointer">
              <input
                v-model="form.enabled"
                type="checkbox"
                class="rounded border-border bg-surface-tertiary text-accent-primary focus:ring-accent-primary/50"
              />
              <span class="text-sm text-text-secondary">Rule enabled</span>
            </label>
          </div>

          <div class="flex justify-end gap-2 mt-6">
            <RekaButton variant="secondary" @click="showAddModal = false">
              Cancel
            </RekaButton>
            <RekaButton :loading="saving" @click="saveRule">
              {{ editingRule ? 'Update' : 'Create' }}
            </RekaButton>
          </div>
        </DialogContent>
      </DialogPortal>
    </DialogRoot>

    <!-- Delete Confirmation -->
    <DialogRoot v-model:open="showDeleteModal">
      <DialogRootPortal>
        <DialogRootOverlay class="fixed inset-0 z-50 bg-surface-primary/80 backdrop-blur-sm" />
        <DialogContent class="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-50 w-full max-w-md p-6 bg-surface-secondary border border-border rounded-xl shadow-2xl">
          <DialogTitle class="text-lg font-semibold text-status-error mb-4">
            Delete Rule
          </DialogTitle>

          <p class="text-text-secondary mb-6">
            Are you sure you want to delete the rule "{{ ruleToDelete?.name }}"? This action cannot be undone.
          </p>

          <div class="flex justify-end gap-2">
            <RekaButton variant="secondary" @click="showDeleteModal = false">
              Cancel
            </RekaButton>
            <RekaButton variant="danger" :loading="deleting" @click="deleteRule">
              Delete
            </RekaButton>
          </div>
        </DialogContent>
      </DialogPortal>
    </DialogRoot>
  </div>
</template>
