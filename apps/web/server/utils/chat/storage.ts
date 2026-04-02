import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { join } from 'node:path'
import type {
  ChatConversation,
  ChatConversationMetadata,
  ChatConversationSummary,
  ChatMessage,
} from '../../../types/chat'

const DEFAULT_CHAT_DIR = process.env.MROUTE_CHAT_STORAGE_DIR || join(process.cwd(), '.data', 'chat')

export class ConversationStorage {
  constructor(private readonly chatDir: string = DEFAULT_CHAT_DIR) {
    this.ensureDir()
  }

  private ensureDir() {
    if (!existsSync(this.chatDir)) {
      mkdirSync(this.chatDir, { recursive: true })
    }
  }

  private getConversationPath(id: string) {
    return join(this.chatDir, `${id}.json`)
  }

  private generateId() {
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
  }

  private generateTitle(content: string) {
    const normalized = content.replace(/\s+/g, ' ').trim()
    if (!normalized) {
      return 'New Chat'
    }

    return normalized.length > 64 ? `${normalized.slice(0, 61)}...` : normalized
  }

  private summarizeMessage(content: string | undefined) {
    if (!content) {
      return undefined
    }

    const normalized = content.replace(/\s+/g, ' ').trim()
    if (!normalized) {
      return undefined
    }

    return normalized.length > 120 ? `${normalized.slice(0, 117)}...` : normalized
  }

  create(title?: string, metadata?: ChatConversationMetadata): ChatConversation {
    const now = Date.now()
    const conversation: ChatConversation = {
      id: this.generateId(),
      title: title || 'New Chat',
      messages: [],
      createdAt: now,
      updatedAt: now,
      metadata,
    }

    this.save(conversation)
    return conversation
  }

  get(id: string): ChatConversation | null {
    const path = this.getConversationPath(id)

    if (!existsSync(path)) {
      return null
    }

    try {
      return JSON.parse(readFileSync(path, 'utf-8')) as ChatConversation
    } catch {
      return null
    }
  }

  save(conversation: ChatConversation) {
    this.ensureDir()
    conversation.updatedAt = Date.now()
    writeFileSync(this.getConversationPath(conversation.id), JSON.stringify(conversation, null, 2), 'utf-8')
  }

  delete(id: string) {
    const path = this.getConversationPath(id)

    if (!existsSync(path)) {
      return false
    }

    rmSync(path)
    return true
  }

  addMessage(conversationId: string, message: Omit<ChatMessage, 'id' | 'timestamp'>) {
    const conversation = this.get(conversationId)

    if (!conversation) {
      return null
    }

    const nextMessage: ChatMessage = {
      ...message,
      id: this.generateId(),
      timestamp: Date.now(),
    }

    conversation.messages.push(nextMessage)

    if (conversation.title === 'New Chat' && message.role === 'user') {
      conversation.title = this.generateTitle(message.content)
    }

    if (message.provider || message.model) {
      conversation.metadata = {
        ...conversation.metadata,
        provider: message.provider || conversation.metadata?.provider,
        model: message.model || conversation.metadata?.model,
      }
    }

    this.save(conversation)
    return nextMessage
  }

  updateMessage(
    conversationId: string,
    messageId: string,
    updates: Partial<Omit<ChatMessage, 'id' | 'timestamp'>>,
  ) {
    const conversation = this.get(conversationId)

    if (!conversation) {
      return null
    }

    const messageIndex = conversation.messages.findIndex((message) => message.id === messageId)

    if (messageIndex === -1) {
      return null
    }

    conversation.messages[messageIndex] = {
      ...conversation.messages[messageIndex],
      ...updates,
    }

    this.save(conversation)
    return conversation.messages[messageIndex]
  }

  updateMetadata(conversationId: string, updates: ChatConversationMetadata) {
    const conversation = this.get(conversationId)

    if (!conversation) {
      return null
    }

    conversation.metadata = {
      ...conversation.metadata,
      ...updates,
    }

    this.save(conversation)
    return conversation
  }

  deleteMessageAndSubsequent(conversationId: string, messageId: string) {
    const conversation = this.get(conversationId)

    if (!conversation) {
      return false
    }

    const messageIndex = conversation.messages.findIndex((message) => message.id === messageId)

    if (messageIndex === -1) {
      return false
    }

    conversation.messages = conversation.messages.slice(0, messageIndex)
    this.save(conversation)
    return true
  }

  list(options?: {
    limit?: number
    offset?: number
    sortBy?: 'createdAt' | 'updatedAt'
    sortOrder?: 'asc' | 'desc'
  }) {
    this.ensureDir()

    const files = readdirSync(this.chatDir)
      .filter((file) => file.endsWith('.json'))
      .map((file) => ({
        file,
        mtimeMs: statSync(join(this.chatDir, file)).mtimeMs,
      }))
      .sort((left, right) => right.mtimeMs - left.mtimeMs)

    let conversations = files
      .map(({ file }) => {
        try {
          return JSON.parse(readFileSync(join(this.chatDir, file), 'utf-8')) as ChatConversation
        } catch {
          return null
        }
      })
      .filter((conversation): conversation is ChatConversation => conversation !== null)

    const sortBy = options?.sortBy || 'updatedAt'
    const sortOrder = options?.sortOrder || 'desc'

    conversations.sort((left, right) =>
      sortOrder === 'asc'
        ? left[sortBy] - right[sortBy]
        : right[sortBy] - left[sortBy],
    )

    const offset = options?.offset || 0
    const limit = options?.limit

    if (limit !== undefined) {
      conversations = conversations.slice(offset, offset + limit)
    } else if (offset) {
      conversations = conversations.slice(offset)
    }

    return conversations
  }

  listSummaries() {
    return this.list({ sortBy: 'updatedAt', sortOrder: 'desc' }).map((conversation) => {
      const lastMessage = conversation.messages[conversation.messages.length - 1]

      const summary: ChatConversationSummary = {
        id: conversation.id,
        title: conversation.title,
        createdAt: conversation.createdAt,
        updatedAt: conversation.updatedAt,
        messageCount: conversation.messages.length,
        lastMessage: this.summarizeMessage(lastMessage?.content),
        provider: conversation.metadata?.provider || lastMessage?.provider,
        model: conversation.metadata?.model || lastMessage?.model,
      }

      return summary
    })
  }

  search(query: string) {
    const normalizedQuery = query.toLowerCase()

    return this.list().filter((conversation) => {
      if (conversation.title.toLowerCase().includes(normalizedQuery)) {
        return true
      }

      return conversation.messages.some((message) => message.content.toLowerCase().includes(normalizedQuery))
    })
  }

  getGroupedByTime() {
    const now = Date.now()
    const oneDay = 24 * 60 * 60 * 1000
    const all = this.list()

    return {
      today: all.filter((conversation) => now - conversation.updatedAt < oneDay),
      yesterday: all.filter((conversation) => {
        const diff = now - conversation.updatedAt
        return diff >= oneDay && diff < oneDay * 2
      }),
      previous7Days: all.filter((conversation) => {
        const diff = now - conversation.updatedAt
        return diff >= oneDay * 2 && diff < oneDay * 8
      }),
      older: all.filter((conversation) => now - conversation.updatedAt >= oneDay * 8),
    }
  }

  exportToJson(conversationId: string) {
    const conversation = this.get(conversationId)
    return conversation ? JSON.stringify(conversation, null, 2) : null
  }

  exportAllToJson() {
    return JSON.stringify(this.list(), null, 2)
  }

  importFromJson(json: string) {
    try {
      const parsed = JSON.parse(json) as Partial<ChatConversation>

      if (!Array.isArray(parsed.messages)) {
        throw new Error('Invalid conversation payload')
      }

      const now = Date.now()
      const conversation: ChatConversation = {
        id: this.generateId(),
        title: parsed.title || 'Imported Chat',
        createdAt: parsed.createdAt || now,
        updatedAt: now,
        metadata: parsed.metadata,
        messages: parsed.messages.map((message) => ({
          ...message,
          id: message.id || this.generateId(),
          timestamp: message.timestamp || now,
        })),
      }

      this.save(conversation)
      return conversation
    } catch {
      return null
    }
  }
}

let globalStorage: ConversationStorage | null = null

export function getConversationStorage() {
  if (!globalStorage) {
    globalStorage = new ConversationStorage()
  }

  return globalStorage
}

export function createConversationStorage(chatDir?: string) {
  return new ConversationStorage(chatDir)
}
