import { computed, ref } from 'vue'
import type {
  ChatConversation,
  ChatConversationMetadata,
  ChatConversationSummary,
  ChatMessage,
  ChatModelOption,
  ChatProviderOption,
  ChatStreamEvent,
} from '../../types/chat'

const providers = ref<ChatProviderOption[]>([])
const models = ref<ChatModelOption[]>([])
const conversations = ref<ChatConversationSummary[]>([])
const currentConversation = ref<ChatConversation | null>(null)
const selectedProvider = ref<string | null>(null)
const selectedModel = ref<string | null>(null)
const isInitializing = ref(false)
const isLoadingProviders = ref(false)
const isLoadingModels = ref(false)
const isLoadingConversations = ref(false)
const isLoadingConversation = ref(false)
const isSending = ref(false)
const isStreaming = ref(false)
const error = ref<string | null>(null)

function createLocalId(prefix: string) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

function parseErrorMessage(value: unknown) {
  if (value instanceof Error) {
    return value.message
  }

  return typeof value === 'string' ? value : 'Something went wrong.'
}

function groupConversationSummaries(items: ChatConversationSummary[]) {
  const now = Date.now()
  const oneDay = 24 * 60 * 60 * 1000

  return {
    today: items.filter((conversation) => now - conversation.updatedAt < oneDay),
    yesterday: items.filter((conversation) => {
      const diff = now - conversation.updatedAt
      return diff >= oneDay && diff < oneDay * 2
    }),
    previous7Days: items.filter((conversation) => {
      const diff = now - conversation.updatedAt
      return diff >= oneDay * 2 && diff < oneDay * 8
    }),
    older: items.filter((conversation) => now - conversation.updatedAt >= oneDay * 8),
  }
}

function syncSelectionFromModels() {
  if (!models.value.length) {
    selectedProvider.value = null
    selectedModel.value = null
    return
  }

  const hasProvider = selectedProvider.value
    && models.value.some((model) => model.provider === selectedProvider.value)

  if (!hasProvider) {
    selectedProvider.value = models.value[0].provider
  }

  const providerModels = models.value.filter((model) => model.provider === selectedProvider.value)
  const hasModel = selectedModel.value
    && providerModels.some((model) => model.id === selectedModel.value)

  if (!hasModel) {
    selectedModel.value = providerModels[0]?.id || models.value[0].id
  }
}

function applyConversationSelection(conversation: ChatConversation | null) {
  if (!conversation) {
    return
  }

  const conversationModel = conversation.metadata?.model
  const conversationProvider = conversation.metadata?.provider
  const lastMessage = [...conversation.messages].reverse().find((message) => message.provider || message.model)
  const nextProvider = conversationProvider || lastMessage?.provider || null
  const nextModel = conversationModel || (lastMessage?.provider && lastMessage?.model
    ? `${lastMessage.provider}/${lastMessage.model}`
    : null)

  if (nextProvider && models.value.some((model) => model.provider === nextProvider)) {
    selectedProvider.value = nextProvider
  }

  if (nextModel && models.value.some((model) => model.id === nextModel)) {
    selectedModel.value = nextModel
  } else {
    syncSelectionFromModels()
  }
}

async function loadProviders() {
  isLoadingProviders.value = true

  try {
    const response = await $fetch<{
      providers: Array<{
        name: string
        label?: string
        displayName?: string
        available: boolean
        configured?: boolean
        enabled?: boolean
        healthStatus?: 'healthy' | 'unhealthy' | 'unknown'
        latency?: number
        error?: string
      }>
    }>('/api/providers')

    providers.value = (response.providers || []).map((provider) => ({
      name: provider.name,
      label: provider.label || provider.displayName || provider.name,
      available: provider.available,
      configured: provider.configured,
      enabled: provider.enabled,
      healthStatus: provider.healthStatus,
      latency: provider.latency,
      error: provider.error,
    }))
  } finally {
    isLoadingProviders.value = false
  }
}

async function loadModels() {
  isLoadingModels.value = true

  try {
    const response = await $fetch<{ models: ChatModelOption[] }>('/api/models')
    models.value = response.models || []
    syncSelectionFromModels()
  } finally {
    isLoadingModels.value = false
  }
}

async function loadConversations() {
  isLoadingConversations.value = true

  try {
    const response = await $fetch<{ conversations: ChatConversationSummary[] }>('/api/conversations')
    conversations.value = response.conversations || []
  } finally {
    isLoadingConversations.value = false
  }
}

async function createConversation(metadata?: ChatConversationMetadata) {
  const response = await $fetch<{ conversation: ChatConversation }>('/api/conversations', {
    method: 'POST',
    body: {
      metadata,
    },
  })

  currentConversation.value = response.conversation
  return response.conversation
}

async function ensureConversation() {
  if (currentConversation.value) {
    return currentConversation.value
  }

  return createConversation({
    provider: selectedProvider.value || undefined,
    model: selectedModel.value || undefined,
  })
}

async function loadConversation(id: string) {
  isLoadingConversation.value = true

  try {
    const response = await $fetch<{ conversation: ChatConversation }>(`/api/conversations/${id}`)
    currentConversation.value = response.conversation
    applyConversationSelection(response.conversation)
    return response.conversation
  } finally {
    isLoadingConversation.value = false
  }
}

async function refreshCurrentConversation() {
  if (!currentConversation.value?.id) {
    return null
  }

  return loadConversation(currentConversation.value.id)
}

async function deleteConversation(id: string) {
  await $fetch(`/api/conversations/${id}`, {
    method: 'DELETE',
  })

  conversations.value = conversations.value.filter((conversation) => conversation.id !== id)

  if (currentConversation.value?.id === id) {
    currentConversation.value = null
  }
}

function startNewConversation() {
  currentConversation.value = null
  error.value = null
  isStreaming.value = false
}

function setSelectedProvider(providerName: string | null) {
  selectedProvider.value = providerName

  const providerModels = models.value.filter((model) => model.provider === providerName)
  selectedModel.value = providerModels[0]?.id || null
}

function setSelectedModel(modelId: string | null) {
  selectedModel.value = modelId
  const model = models.value.find((item) => item.id === modelId)

  if (model) {
    selectedProvider.value = model.provider
  }
}

async function sendMessage(content: string) {
  const trimmedContent = content.trim()
  if (!trimmedContent || isSending.value || isStreaming.value) {
    return
  }

  error.value = null
  isSending.value = true

  const conversation = await ensureConversation()
  const userMessage: ChatMessage = {
    id: createLocalId('user'),
    role: 'user',
    content: trimmedContent,
    timestamp: Date.now(),
    provider: selectedProvider.value || undefined,
    model: selectedModel.value || undefined,
  }

  currentConversation.value = {
    ...conversation,
    messages: [...conversation.messages, userMessage],
    metadata: {
      ...conversation.metadata,
      provider: selectedProvider.value || conversation.metadata?.provider,
      model: selectedModel.value || conversation.metadata?.model,
    },
  }

  const assistantMessage: ChatMessage = {
    id: createLocalId('assistant'),
    role: 'assistant',
    content: '',
    timestamp: Date.now(),
    provider: selectedProvider.value || undefined,
    model: selectedModel.value || undefined,
  }

  currentConversation.value.messages.push(assistantMessage)
  isStreaming.value = true

  try {
    const response = await fetch('/api/chat/send', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        conversationId: conversation.id,
        content: trimmedContent,
        provider: selectedProvider.value || undefined,
        model: selectedModel.value || undefined,
        stream: true,
      }),
    })

    if (!response.ok) {
      const fallbackText = await response.text()
      throw new Error(fallbackText || `Request failed with status ${response.status}`)
    }

    if (!response.body) {
      throw new Error('Streaming response was empty.')
    }

    const reader = response.body.getReader()
    const decoder = new TextDecoder()
    let buffer = ''

    while (true) {
      const { done, value } = await reader.read()
      if (done) {
        break
      }

      buffer += decoder.decode(value, { stream: true })
      const events = buffer.split('\n\n')
      buffer = events.pop() || ''

      for (const rawEvent of events) {
        const payload = rawEvent
          .split('\n')
          .filter((line) => line.startsWith('data: '))
          .map((line) => line.slice(6))
          .join('\n')

        if (!payload) {
          continue
        }

        const event = JSON.parse(payload) as ChatStreamEvent

        if (event.messageId) {
          assistantMessage.id = event.messageId
        }

        assistantMessage.content = event.content
        assistantMessage.provider = event.provider || assistantMessage.provider
        assistantMessage.model = event.model
          ? `${event.provider ? `${event.provider}/` : ''}${event.model}`
          : assistantMessage.model
        assistantMessage.tokens = event.tokens
        assistantMessage.error = event.error

        if (event.error) {
          throw new Error(event.error)
        }
      }
    }

    await refreshCurrentConversation()
    await loadConversations()
  } catch (err) {
    const message = parseErrorMessage(err)
    error.value = message
    assistantMessage.error = message

    if (!assistantMessage.content) {
      assistantMessage.content = 'The assistant could not complete the request.'
    }

    try {
      await refreshCurrentConversation()
      await loadConversations()
    } catch {
      // Keep optimistic state if refresh fails.
    }

    throw err
  } finally {
    isSending.value = false
    isStreaming.value = false
  }
}

async function initialize() {
  if (isInitializing.value) {
    return
  }

  isInitializing.value = true
  error.value = null

  try {
    await Promise.all([
      loadProviders(),
      loadModels(),
      loadConversations(),
    ])

    if (currentConversation.value?.id) {
      await refreshCurrentConversation()
    } else {
      syncSelectionFromModels()
    }
  } catch (err) {
    error.value = parseErrorMessage(err)
    throw err
  } finally {
    isInitializing.value = false
  }
}

export function useChat() {
  const selectedProviderOption = computed(() =>
    providers.value.find((provider) => provider.name === selectedProvider.value) || null,
  )

  const selectedModelOption = computed(() =>
    models.value.find((model) => model.id === selectedModel.value) || null,
  )

  const availableModels = computed(() =>
    selectedProvider.value
      ? models.value.filter((model) => model.provider === selectedProvider.value)
      : models.value,
  )

  const groupedConversations = computed(() => groupConversationSummaries(conversations.value))
  const messages = computed(() => currentConversation.value?.messages || [])
  const hasMessages = computed(() => messages.value.length > 0)

  return {
    providers,
    models,
    conversations,
    groupedConversations,
    currentConversation,
    messages,
    hasMessages,
    selectedProvider,
    selectedModel,
    selectedProviderOption,
    selectedModelOption,
    availableModels,
    isInitializing,
    isLoadingProviders,
    isLoadingModels,
    isLoadingConversations,
    isLoadingConversation,
    isSending,
    isStreaming,
    error,
    initialize,
    loadProviders,
    loadModels,
    loadConversations,
    createConversation,
    loadConversation,
    refreshCurrentConversation,
    deleteConversation,
    startNewConversation,
    setSelectedProvider,
    setSelectedModel,
    sendMessage,
  }
}
