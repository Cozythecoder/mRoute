// Status types
export type StatusType = 'online' | 'offline' | 'idle'
export type VariantType = 'success' | 'warning' | 'error' | 'neutral' | 'primary' | 'secondary' | 'ghost'

// Provider types
export interface Provider {
  id: string
  name: string
  status: StatusType
  models: number
  latency: string
  uptime: number
}

// Model types
export interface Model {
  id: string
  name: string
  provider: string
  rating: number
  price: string
}

// Scenario types
export interface Scenario {
  id: string
  name: string
  status: 'active' | 'paused'
  runs: number
  successRate: number
  lastRun: string
}

// Chat types
export interface ChatMessage {
  id: string
  role: 'user' | 'assistant' | 'system'
  content: string
  timestamp: Date
}

export interface ChatConversation {
  id: string
  title: string
  messages: ChatMessage[]
  createdAt: Date
  updatedAt: Date
}

export type {
  SystemActivity,
  ActivityMetadata,
  ActivityQuery,
  ActivityStats,
  ActivityStatus,
  ActivityType,
} from './activity'
