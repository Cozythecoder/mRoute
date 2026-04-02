<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import {
  DialogRoot,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
  DialogClose,
  SelectRoot,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
  Separator
} from 'reka-ui'
import Icon from '~/components/ui/Icon.vue'
import Button from '~/components/ui/Button.vue'

interface Props {
  open?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  open: false
})

const emit = defineEmits<{
  'update:open': [value: boolean]
  add: [config: ProviderConfig]
}>()

interface ProviderType {
  value: string
  label: string
  icon: string
  requiresApiKey: boolean
  requiresUrl: boolean
}

interface ProviderConfig {
  name: string
  displayName: string
  apiKey?: string
  apiUrl?: string
  model?: string
  options: Record<string, string>
  capabilities: {
    streaming: boolean
    toolCalling: boolean
    vision: boolean
    audio: boolean
  }
}

const isOpen = computed({
  get: () => props.open,
  set: (value) => emit('update:open', value)
})

const providerTypes: ProviderType[] = [
  { value: 'anthropic', label: 'Anthropic (Claude)', icon: 'sparkles', requiresApiKey: true, requiresUrl: false },
  { value: 'openai', label: 'OpenAI (GPT)', icon: 'success', requiresApiKey: true, requiresUrl: false },
  { value: 'ollama', label: 'Ollama (Local)', icon: 'server', requiresApiKey: false, requiresUrl: true },
  { value: 'bedrock', label: 'AWS Bedrock', icon: 'warning', requiresApiKey: true, requiresUrl: false },
  { value: 'vertex', label: 'Google Vertex AI', icon: 'check', requiresApiKey: true, requiresUrl: false },
  { value: 'custom', label: 'Custom Provider', icon: 'cog', requiresApiKey: true, requiresUrl: true }
]

const selectedType = ref<string | null>(null)
const adding = ref(false)

const form = ref({
  displayName: '',
  apiKey: '',
  apiUrl: '',
  model: '',
  options: {
    accessKeyId: '',
    secretAccessKey: '',
    region: 'us-east-1',
    projectId: '',
    location: 'us-central1'
  },
  capabilities: {
    streaming: true,
    toolCalling: true,
    vision: false,
    audio: false
  }
})

const selectedProvider = computed(() =>
  providerTypes.find(p => p.value === selectedType.value)
)

const canAdd = computed(() => {
  if (!selectedType.value || !form.value.displayName) return false

  const type = selectedProvider.value
  if (!type) return false

  if (type.requiresApiKey && !form.value.apiKey) return false
  if (type.requiresUrl && !form.value.apiUrl) return false

  // AWS-specific
  if (selectedType.value === 'bedrock') {
    if (!form.value.options.accessKeyId || !form.value.options.secretAccessKey) return false
  }

  // Vertex-specific
  if (selectedType.value === 'vertex') {
    if (!form.value.options.projectId) return false
  }

  return true
})

const getDefaultModel = (type: string): string => {
  const defaults: Record<string, string> = {
    anthropic: 'claude-3-5-sonnet-20241022',
    openai: 'gpt-4o',
    ollama: 'llama3.2',
    bedrock: 'anthropic.claude-3-5-sonnet-20241022-v2:0',
    vertex: 'gemini-1.5-flash',
    custom: 'custom-model'
  }
  return defaults[type] || ''
}

watch(selectedType, (newType) => {
  if (newType) {
    form.value.model = getDefaultModel(newType)

    // Set default capabilities
    if (newType === 'anthropic') {
      form.value.capabilities = { streaming: true, toolCalling: true, vision: true, audio: false }
    } else if (newType === 'openai') {
      form.value.capabilities = { streaming: true, toolCalling: true, vision: true, audio: true }
    } else if (newType === 'ollama') {
      form.value.capabilities = { streaming: true, toolCalling: false, vision: false, audio: false }
    }
  }
})

async function handleAdd() {
  if (!selectedType.value || !canAdd.value) return

  adding.value = true
  try {
    const config: ProviderConfig = {
      name: selectedType.value,
      displayName: form.value.displayName,
      apiKey: form.value.apiKey || undefined,
      apiUrl: form.value.apiUrl || undefined,
      model: form.value.model || undefined,
      options: {},
      capabilities: { ...form.value.capabilities }
    }

    // Add type-specific options
    if (selectedType.value === 'bedrock') {
      config.options = {
        accessKeyId: form.value.options.accessKeyId,
        secretAccessKey: form.value.options.secretAccessKey,
        region: form.value.options.region
      }
    } else if (selectedType.value === 'vertex') {
      config.options = {
        projectId: form.value.options.projectId,
        location: form.value.options.location
      }
    }

    await $fetch(`/api/providers/${selectedType.value}/config`, {
      method: 'POST',
      body: {
        apiKey: config.apiKey,
        apiUrl: config.apiUrl,
        model: config.model,
        enabled: true,
        options: config.options
      }
    })

    emit('add', config)
    isOpen.value = false
    resetForm()
  } catch (error) {
    console.error('Failed to add provider:', error)
  } finally {
    adding.value = false
  }
}

function resetForm() {
  selectedType.value = null
  form.value = {
    displayName: '',
    apiKey: '',
    apiUrl: '',
    model: '',
    options: {
      accessKeyId: '',
      secretAccessKey: '',
      region: 'us-east-1',
      projectId: '',
      location: 'us-central1'
    },
    capabilities: {
      streaming: true,
      toolCalling: true,
      vision: false,
      audio: false
    }
  }
}
</script>

<template>
  <DialogRoot v-model:open="isOpen">
    <DialogRootTrigger as-child>
      <slot name="trigger">
        <Button variant="primary">
          <Icon icon="plus" :size="16" />
          Add Provider
        </Button>
      </slot>
    </DialogRootTrigger>

    <DialogContent
      class="w-full max-w-lg bg-surface-primary border border-border rounded-xl shadow-xl shadow-black/30 p-0 overflow-hidden"
    >
      <div class="p-6 pb-4">
        <DialogTitle class="text-lg font-semibold text-text-primary">
          Add New Provider
        </DialogTitle>
        <DialogDescription class="text-sm text-text-secondary mt-1">
          Configure a new AI provider for mRoute
        </DialogDescription>
      </div>

      <div class="px-6 py-2 space-y-4 max-h-[60vh] overflow-y-auto scrollbar-thin">
        <!-- Provider Type -->
        <div class="space-y-2">
          <label class="text-sm font-medium text-text-primary">Provider Type</label>
          <SelectRoot v-model="selectedType">
            <SelectTrigger
              class="w-full h-10 px-3 rounded-lg bg-surface-secondary border border-border text-text-primary text-sm hover:border-text-tertiary focus:border-accent-primary focus:outline-none focus:ring-1 focus:ring-accent-primary"
            >
              <SelectValue placeholder="Select provider type..." />
            </SelectTrigger>
            <SelectContent
              class="w-[var(--reka-select-trigger-width)] bg-surface-primary border border-border rounded-lg shadow-lg z-50"
            >
              <SelectGroup>
                <SelectLabel class="px-3 py-2 text-xs font-medium text-text-tertiary">
                  Provider Types
                </SelectLabel>
                <SelectItem
                  v-for="type in providerTypes"
                  :key="type.value"
                  :value="type.value"
                  class="flex items-center gap-2 px-3 py-2 text-sm text-text-primary cursor-pointer transition-colors hover:bg-surface-secondary focus:bg-surface-secondary focus:outline-none data-[state=checked]:bg-accent-primary/10 data-[state=checked]:text-accent-primary"
                >
                  <Icon :icon="type.icon" :size="14" />
                  <span>{{ type.label }}</span>
                </SelectItem>
              </SelectGroup>
            </SelectContent>
          </SelectRoot>
        </div>

        <!-- Display Name -->
        <div class="space-y-2">
          <label class="text-sm font-medium text-text-primary">Display Name</label>
          <input
            v-model="form.displayName"
            type="text"
            placeholder="e.g., My Claude Provider"
            class="w-full px-3 py-2 rounded-lg bg-surface-secondary border border-border text-text-primary text-sm placeholder:text-text-tertiary focus:border-accent-primary focus:outline-none focus:ring-1 focus:ring-accent-primary"
          />
        </div>

        <template v-if="selectedType">
          <!-- API Key -->
          <div v-if="selectedProvider?.requiresApiKey" class="space-y-2">
            <label class="text-sm font-medium text-text-primary">
              API Key
              <span v-if="selectedType === 'bedrock'" class="text-text-tertiary font-normal">(optional for AWS)</span>
            </label>
            <input
              v-model="form.apiKey"
              type="password"
              placeholder="Enter API key"
              class="w-full px-3 py-2 rounded-lg bg-surface-secondary border border-border text-text-primary text-sm placeholder:text-text-tertiary focus:border-accent-primary focus:outline-none focus:ring-1 focus:ring-accent-primary"
            />
          </div>

          <!-- API URL -->
          <div v-if="selectedProvider?.requiresUrl" class="space-y-2">
            <label class="text-sm font-medium text-text-primary">API URL</label>
            <input
              v-model="form.apiUrl"
              type="text"
              placeholder="https://api.example.com/v1"
              class="w-full px-3 py-2 rounded-lg bg-surface-secondary border border-border text-text-primary text-sm placeholder:text-text-tertiary focus:border-accent-primary focus:outline-none focus:ring-1 focus:ring-accent-primary"
            />
          </div>

          <!-- Default Model -->
          <div class="space-y-2">
            <label class="text-sm font-medium text-text-primary">Default Model</label>
            <input
              v-model="form.model"
              type="text"
              :placeholder="getDefaultModel(selectedType)"
              class="w-full px-3 py-2 rounded-lg bg-surface-secondary border border-border text-text-primary text-sm placeholder:text-text-tertiary focus:border-accent-primary focus:outline-none focus:ring-1 focus:ring-accent-primary"
            />
          </div>

          <!-- AWS-specific -->
          <template v-if="selectedType === 'bedrock'">
            <Separator class="bg-border" />
            <p class="text-sm font-medium text-text-secondary">AWS Credentials</p>
            <div class="space-y-2">
              <label class="text-sm font-medium text-text-primary">Access Key ID</label>
              <input
                v-model="form.options.accessKeyId"
                type="text"
                placeholder="AKIA..."
                class="w-full px-3 py-2 rounded-lg bg-surface-secondary border border-border text-text-primary text-sm placeholder:text-text-tertiary focus:border-accent-primary focus:outline-none focus:ring-1 focus:ring-accent-primary"
              />
            </div>
            <div class="space-y-2">
              <label class="text-sm font-medium text-text-primary">Secret Access Key</label>
              <input
                v-model="form.options.secretAccessKey"
                type="password"
                class="w-full px-3 py-2 rounded-lg bg-surface-secondary border border-border text-text-primary text-sm placeholder:text-text-tertiary focus:border-accent-primary focus:outline-none focus:ring-1 focus:ring-accent-primary"
              />
            </div>
            <div class="space-y-2">
              <label class="text-sm font-medium text-text-primary">Region</label>
              <input
                v-model="form.options.region"
                type="text"
                placeholder="us-east-1"
                class="w-full px-3 py-2 rounded-lg bg-surface-secondary border border-border text-text-primary text-sm placeholder:text-text-tertiary focus:border-accent-primary focus:outline-none focus:ring-1 focus:ring-accent-primary"
              />
            </div>
          </template>

          <!-- Vertex-specific -->
          <template v-if="selectedType === 'vertex'">
            <Separator class="bg-border" />
            <p class="text-sm font-medium text-text-secondary">Google Cloud Configuration</p>
            <div class="space-y-2">
              <label class="text-sm font-medium text-text-primary">Project ID</label>
              <input
                v-model="form.options.projectId"
                type="text"
                placeholder="my-project-123"
                class="w-full px-3 py-2 rounded-lg bg-surface-secondary border border-border text-text-primary text-sm placeholder:text-text-tertiary focus:border-accent-primary focus:outline-none focus:ring-1 focus:ring-accent-primary"
              />
            </div>
            <div class="space-y-2">
              <label class="text-sm font-medium text-text-primary">Location</label>
              <input
                v-model="form.options.location"
                type="text"
                placeholder="us-central1"
                class="w-full px-3 py-2 rounded-lg bg-surface-secondary border border-border text-text-primary text-sm placeholder:text-text-tertiary focus:border-accent-primary focus:outline-none focus:ring-1 focus:ring-accent-primary"
              />
            </div>
          </template>

          <!-- Capabilities -->
          <div class="space-y-2">
            <label class="text-sm font-medium text-text-primary">Capabilities</label>
            <div class="flex flex-wrap gap-3">
              <label class="flex items-center gap-2 cursor-pointer">
                <input
                  v-model="form.capabilities.streaming"
                  type="checkbox"
                  class="w-4 h-4 rounded border-border bg-surface-secondary text-accent-primary focus:ring-accent-primary"
                />
                <span class="text-sm text-text-secondary">Streaming</span>
              </label>
              <label class="flex items-center gap-2 cursor-pointer">
                <input
                  v-model="form.capabilities.toolCalling"
                  type="checkbox"
                  class="w-4 h-4 rounded border-border bg-surface-secondary text-accent-primary focus:ring-accent-primary"
                />
                <span class="text-sm text-text-secondary">Tool Calling</span>
              </label>
              <label class="flex items-center gap-2 cursor-pointer">
                <input
                  v-model="form.capabilities.vision"
                  type="checkbox"
                  class="w-4 h-4 rounded border-border bg-surface-secondary text-accent-primary focus:ring-accent-primary"
                />
                <span class="text-sm text-text-secondary">Vision</span>
              </label>
              <label class="flex items-center gap-2 cursor-pointer">
                <input
                  v-model="form.capabilities.audio"
                  type="checkbox"
                  class="w-4 h-4 rounded border-border bg-surface-secondary text-accent-primary focus:ring-accent-primary"
                />
                <span class="text-sm text-text-secondary">Audio</span>
              </label>
            </div>
          </div>
        </template>
      </div>

      <div class="p-6 pt-4 flex justify-end gap-2 border-t border-border mt-4">
        <DialogRootClose as-child>
          <Button variant="ghost">Cancel</Button>
        </DialogRootClose>
        <Button
          variant="primary"
          :disabled="!canAdd || adding"
          @click="handleAdd"
        >
          <span v-if="adding" class="animate-spin mr-1">
            <Icon icon="refresh" :size="14" />
          </span>
          {{ adding ? 'Adding...' : 'Add Provider' }}
        </Button>
      </div>
    </DialogContent>
  </DialogRoot>
</template>
