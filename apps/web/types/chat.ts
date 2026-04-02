export type ChatRole = 'user' | 'assistant' | 'system' | 'tool'

export interface ChatTokenUsage {
  prompt: number
  completion: number
  total: number
}

export interface ChatToolCall {
  id: string
  name: string
  arguments: Record<string, unknown>
  result?: unknown
}

export interface ChatMessage {
  id: string
  role: ChatRole
  content: string
  timestamp: number
  provider?: string
  model?: string
  tokens?: ChatTokenUsage
  toolCalls?: ChatToolCall[]
  error?: string
}

export interface ChatConversationMetadata {
  provider?: string
  model?: string
  temperature?: number
  maxTokens?: number
}

export interface ChatConversation {
  id: string
  title: string
  messages: ChatMessage[]
  createdAt: number
  updatedAt: number
  metadata?: ChatConversationMetadata
}

export interface ChatConversationSummary {
  id: string
  title: string
  createdAt: number
  updatedAt: number
  messageCount: number
  lastMessage?: string
  provider?: string
  model?: string
}

export interface ChatProviderOption {
  name: string
  label: string
  available: boolean
  configured?: boolean
  enabled?: boolean
  healthStatus?: 'healthy' | 'unhealthy' | 'unknown'
  latency?: number
  error?: string
}

export interface ChatModelOption {
  id: string
  modelId: string
  provider: string
  name: string
  description?: string
  contextLength?: number
  maxOutputTokens?: number
  supportedFeatures?: string[]
}

export interface ChatStreamEvent {
  messageId: string
  conversationId: string
  content: string
  delta?: string
  done: boolean
  provider?: string
  model?: string
  tokens?: ChatTokenUsage
  error?: string
}
