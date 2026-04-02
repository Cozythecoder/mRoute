import {
  MRoute,
  type LLMMessage,
  type LLMProvider,
  type LLMProviderConfig,
  type LLMTool,
  type LLMToolCall,
} from 'mroute'
import {
  DEFAULT_PERMISSIONS,
  createToolExecutor,
  ensureToolsRegistered,
  toolRegistry,
} from '@mroute/core'
import { getProviderConfig } from '../provider-manager'
import type {
  ChatConversation,
  ChatMessage,
  ChatStreamEvent,
  ChatTokenUsage,
} from '../../../types/chat'

let mrouteClient: MRoute | null = null
let clientInitialization: Promise<MRoute> | null = null

async function getMRouteClient() {
  if (mrouteClient) {
    return mrouteClient
  }

  if (!clientInitialization) {
    clientInitialization = (async () => {
      const client = new MRoute()
      await client.initialize()
      ensureToolsRegistered()
      mrouteClient = client
      return client
    })()
  }

  return clientInitialization
}

async function getRequestClient(providerName?: string, model?: string) {
  if (!providerName) {
    return await getMRouteClient()
  }

  const config = getProviderConfig(providerName)
  if (!config || config.mode !== 'api') {
    return await getMRouteClient()
  }

  const providerConfig: LLMProviderConfig = {
    provider: providerName as LLMProvider,
    apiKey: config.apiKey,
    apiUrl: config.baseUrl,
    model: (model || config.model) as any,
    enableStreaming: config.capabilities.supportsStreaming,
  }

  const client = new MRoute({
    provider: {
      providers: [providerConfig],
      defaultProvider: providerName as LLMProvider,
    },
  })

  await client.initialize()
  return client
}

export interface StreamingResponse extends ChatStreamEvent {
  toolCall?: {
    id: string
    name: string
    arguments: Record<string, unknown>
  }
}

function buildTokenUsage(usage?: {
  inputTokens?: number
  outputTokens?: number
  promptTokens?: number
  completionTokens?: number
  totalTokens?: number
}) {
  if (!usage) {
    return undefined
  }

  const prompt = usage.inputTokens ?? usage.promptTokens ?? 0
  const completion = usage.outputTokens ?? usage.completionTokens ?? 0
  const total = usage.totalTokens ?? prompt + completion

  const normalized: ChatTokenUsage = {
    prompt,
    completion,
    total,
  }

  return normalized
}

function parseToolArguments(rawArguments?: string) {
  if (!rawArguments) {
    return {}
  }

  try {
    const parsed = JSON.parse(rawArguments)
    return typeof parsed === 'object' && parsed !== null ? parsed as Record<string, unknown> : {}
  } catch {
    return {}
  }
}

function createToolAccumulator(toolCall: Partial<LLMToolCall>) {
  return {
    id: toolCall.id || '',
    name: toolCall.function?.name || '',
    rawArguments: toolCall.function?.arguments || '',
  }
}

export async function getAvailableTools(): Promise<LLMTool[]> {
  ensureToolsRegistered()

  return toolRegistry.getAllDefinitions()
    .filter((definition) => !(definition.dangerous && definition.requiresApproval))
    .map((definition) => ({
      type: 'function',
      function: {
        name: definition.name,
        description: definition.description,
        parameters: zodToJsonSchema(definition.inputSchema) as {
          type: 'object'
          properties: Record<string, unknown>
          required?: string[]
        },
      },
    }))
}

export async function executeToolCall(
  toolName: string,
  args: Record<string, unknown>,
  workspaceRoot: string = process.cwd(),
) {
  ensureToolsRegistered()

  const tool = toolRegistry.get(toolName)
  if (!tool) {
    return { success: false, result: null, error: `Tool "${toolName}" not found` }
  }

  try {
    const executor = createToolExecutor({
      workspaceRoot,
      permissions: {
        ...DEFAULT_PERMISSIONS,
        fileWrite: true,
        fileEdit: true,
        commandExecute: false,
      },
      requireApproval: tool.definition.requiresApproval
        ? async () => !tool.definition.dangerous
        : undefined,
    })

    return await executor.execute(toolName, args)
  } catch (error) {
    return {
      success: false,
      result: null,
      error: error instanceof Error ? error.message : String(error),
    }
  }
}

export async function* streamChatResponse(
  messages: LLMMessage[],
  options: {
    model?: string
    provider?: string
    temperature?: number
    maxTokens?: number
    tools?: LLMTool[]
  },
): AsyncGenerator<StreamingResponse, void, unknown> {
  const messageId = generateId()

  let provider = options.provider
  let model = options.model

  if (model && model.includes('/')) {
    const [resolvedProvider, ...modelParts] = model.split('/')
    provider = provider || resolvedProvider
    model = modelParts.join('/')
  }

  const client = await getRequestClient(provider, model)

  let fullContent = ''
  let usage: ChatTokenUsage | undefined
  const toolCalls = new Map<string, ReturnType<typeof createToolAccumulator>>()

  try {
    const stream = client.streamChat({
      messages,
      provider: provider as any,
      model,
      temperature: options.temperature ?? 0.7,
      maxTokens: options.maxTokens ?? 4000,
      tools: options.tools?.length ? options.tools : undefined,
      stream: true,
    })

    for await (const event of stream) {
      if (event.type === 'content' && event.delta?.content) {
        fullContent += event.delta.content

        yield {
          messageId,
          conversationId: '',
          content: fullContent,
          delta: event.delta.content,
          done: false,
          provider,
          model,
        }
      }

      if (event.type === 'tool_call' && event.delta?.toolCall) {
        const nextTool = event.delta.toolCall
        const existing = toolCalls.get(nextTool.id || '')
        const merged = existing || createToolAccumulator(nextTool)

        if (nextTool.id) {
          merged.id = nextTool.id
        }
        if (nextTool.function?.name) {
          merged.name = nextTool.function.name
        }
        if (nextTool.function?.arguments) {
          merged.rawArguments += nextTool.function.arguments
        }

        toolCalls.set(merged.id || generateId(), merged)

        yield {
          messageId,
          conversationId: '',
          content: fullContent,
          done: false,
          provider,
          model,
          toolCall: merged.id && merged.name
            ? {
                id: merged.id,
                name: merged.name,
                arguments: parseToolArguments(merged.rawArguments),
              }
            : undefined,
        }
      }

      if (event.type === 'done') {
        usage = buildTokenUsage(event.usage)
      }

      if (event.type === 'error') {
        yield {
          messageId,
          conversationId: '',
          content: fullContent,
          done: true,
          provider,
          model,
          tokens: usage,
          error: event.error instanceof Error ? event.error.message : String(event.error),
        }
        return
      }
    }

    yield {
      messageId,
      conversationId: '',
      content: fullContent,
      done: true,
      provider,
      model,
      tokens: usage,
    }
  } catch (error) {
    yield {
      messageId,
      conversationId: '',
      content: fullContent,
      done: true,
      provider,
      model,
      tokens: usage,
      error: error instanceof Error ? error.message : String(error),
    }
  }
}

export async function sendChatMessage(
  messages: LLMMessage[],
  options: {
    model?: string
    provider?: string
    temperature?: number
    maxTokens?: number
    tools?: LLMTool[]
  },
) {
  const messageId = generateId()

  let provider = options.provider
  let model = options.model

  if (model && model.includes('/')) {
    const [resolvedProvider, ...modelParts] = model.split('/')
    provider = provider || resolvedProvider
    model = modelParts.join('/')
  }

  const client = await getRequestClient(provider, model)

  try {
    const response = await client.chat({
      messages,
      provider: provider as any,
      model,
      temperature: options.temperature ?? 0.7,
      maxTokens: options.maxTokens ?? 4000,
      tools: options.tools?.length ? options.tools : undefined,
      stream: false,
    })

    return {
      messageId,
      content: response.content || '',
      provider: response.provider || provider,
      model: response.model || model,
      tokens: buildTokenUsage(response.usage),
    }
  } catch (error) {
    return {
      messageId,
      content: '',
      error: error instanceof Error ? error.message : String(error),
    }
  }
}

export async function getAvailableProviders() {
  const client = await getMRouteClient()
  return client.listProviders()
}

export async function getAvailableModels() {
  const client = await getMRouteClient()
  return client.listModels()
}

export async function getModelInfo(provider: string, model: string) {
  const client = await getMRouteClient()
  return client.getModelInfo(provider as any, model)
}

function generateId() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

function zodToJsonSchema(schema: any): Record<string, unknown> {
  if (!schema?._def) {
    return { type: 'object', properties: {} }
  }

  const def = schema._def

  switch (def.typeName) {
    case 'ZodObject': {
      const shape = def.shape()
      const properties: Record<string, unknown> = {}
      const required: string[] = []

      for (const [key, value] of Object.entries(shape)) {
        properties[key] = zodToJsonSchema(value)
        if (!(value as any).isOptional?.()) {
          required.push(key)
        }
      }

      return {
        type: 'object',
        properties,
        required: required.length ? required : undefined,
      }
    }
    case 'ZodString':
      return { type: 'string' }
    case 'ZodNumber':
      return { type: 'number' }
    case 'ZodBoolean':
      return { type: 'boolean' }
    case 'ZodArray':
      return { type: 'array', items: zodToJsonSchema(def.type) }
    case 'ZodOptional':
      return zodToJsonSchema(def.innerType)
    case 'ZodEnum':
      return { type: 'string', enum: def.values }
    case 'ZodUnion':
      return { anyOf: def.options.map((option: any) => zodToJsonSchema(option)) }
    case 'ZodRecord':
      return { type: 'object', additionalProperties: zodToJsonSchema(def.valueType) }
    case 'ZodDefault':
      return {
        ...zodToJsonSchema(def.innerType),
        default: def.defaultValue(),
      }
    default:
      return { type: 'object', properties: {} }
  }
}

export function estimateTokens(text: string) {
  return Math.ceil(text.length / 4)
}

export function truncateMessages(messages: LLMMessage[], maxTokens: number, reserveTokens = 1000) {
  const effectiveMax = maxTokens - reserveTokens
  const result: LLMMessage[] = []
  let totalTokens = 0

  const systemMessage = messages.find((message) => message.role === 'system')
  if (systemMessage) {
    totalTokens += estimateTokens(String(systemMessage.content || ''))
    result.push(systemMessage)
  }

  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index]

    if (message.role === 'system') {
      continue
    }

    const content = typeof message.content === 'string'
      ? message.content
      : JSON.stringify(message.content)
    const tokens = estimateTokens(content)

    if (totalTokens + tokens > effectiveMax) {
      result.unshift({
        role: 'system',
        content: '[Previous conversation history truncated to fit the context window.]',
      })
      break
    }

    totalTokens += tokens
    result.unshift(message)
  }

  return result
}

export function buildConversationContext(
  messages: ChatMessage[],
  options?: {
    maxTokens?: number
    includeSystemPrompt?: boolean
  },
) {
  const llmMessages: LLMMessage[] = []

  if (options?.includeSystemPrompt !== false) {
    llmMessages.push({
      role: 'system',
      content: 'You are a helpful AI assistant. Give direct, accurate answers and use tools only when they are explicitly available and necessary.',
    })
  }

  for (const message of messages) {
    if (message.role === 'tool' && message.toolCalls?.length) {
      for (const toolCall of message.toolCalls) {
        llmMessages.push({
          role: 'tool',
          content: typeof toolCall.result === 'string' ? toolCall.result : JSON.stringify(toolCall.result),
          toolCallId: toolCall.id,
        })
      }
      continue
    }

    llmMessages.push({
      role: message.role,
      content: message.content,
    })
  }

  return options?.maxTokens
    ? truncateMessages(llmMessages, options.maxTokens)
    : llmMessages
}

export type { ChatConversation, ChatMessage }
