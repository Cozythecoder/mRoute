import { getConversationStorage } from '../../utils/chat/storage'
import {
  buildConversationContext,
  getAvailableTools,
  sendChatMessage,
  streamChatResponse,
} from '../../utils/chat/llm'

interface SendMessageRequest {
  conversationId?: string
  content: string
  model?: string
  provider?: string
  temperature?: number
  maxTokens?: number
  enableTools?: boolean
  stream?: boolean
  parentMessageId?: string
}

export default defineEventHandler(async (event) => {
  const storage = getConversationStorage()
  const body = await readBody<SendMessageRequest>(event)

  if (!body?.content?.trim()) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Message content is required',
    })
  }

  const {
    conversationId,
    content,
    model,
    provider,
    temperature = 0.7,
    maxTokens = 4000,
    enableTools = false,
    stream = true,
    parentMessageId,
  } = body

  let conversation = conversationId
    ? storage.get(conversationId)
    : null

  if (!conversation) {
    conversation = storage.create(undefined, {
      provider,
      model,
      temperature,
      maxTokens,
    })
  }

  if (parentMessageId) {
    storage.deleteMessageAndSubsequent(conversation.id, parentMessageId)
    conversation = storage.get(conversation.id)
  }

  if (!conversation) {
    throw createError({
      statusCode: 500,
      statusMessage: 'Failed to load conversation',
    })
  }

  storage.updateMetadata(conversation.id, {
    provider,
    model,
    temperature,
    maxTokens,
  })

  const userMessage = storage.addMessage(conversation.id, {
    role: 'user',
    content: content.trim(),
    provider,
    model,
  })

  if (!userMessage) {
    throw createError({
      statusCode: 500,
      statusMessage: 'Failed to store user message',
    })
  }

  conversation = storage.get(conversation.id)
  if (!conversation) {
    throw createError({
      statusCode: 500,
      statusMessage: 'Conversation was not found after saving the user message',
    })
  }

  const contextMessages = buildConversationContext(conversation.messages, {
    maxTokens,
    includeSystemPrompt: true,
  })

  const tools = enableTools
    ? (await getAvailableTools()).slice(0, 10)
    : undefined

  if (stream) {
    setHeader(event, 'Content-Type', 'text/event-stream')
    setHeader(event, 'Cache-Control', 'no-cache')
    setHeader(event, 'Connection', 'keep-alive')

    const assistantMessage = storage.addMessage(conversation.id, {
      role: 'assistant',
      content: '',
      provider,
      model,
    })

    if (!assistantMessage) {
      throw createError({
        statusCode: 500,
        statusMessage: 'Failed to create assistant message',
      })
    }

    const stream = new ReadableStream({
      async start(controller) {
        const encoder = new TextEncoder()
        const emit = (payload: Record<string, unknown>) => {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(payload)}\n\n`))
        }

        let finalContent = ''
        let finalProvider = provider
        let finalModel = model
        let finalTokens: { prompt: number; completion: number; total: number } | undefined
        let finalError: string | undefined

        try {
          for await (const chunk of streamChatResponse(contextMessages, {
            provider,
            model,
            temperature,
            maxTokens,
            tools,
          })) {
            finalContent = chunk.content
            finalProvider = chunk.provider || finalProvider
            finalModel = chunk.model || finalModel
            finalTokens = chunk.tokens || finalTokens
            finalError = chunk.error || finalError

            storage.updateMessage(conversation.id, assistantMessage.id, {
              content: chunk.content,
              provider: finalProvider,
              model: finalModel,
              tokens: finalTokens,
              error: finalError,
            })

            emit({
              ...chunk,
              conversationId: conversation.id,
              messageId: assistantMessage.id,
            })
          }
        } catch (error) {
          finalError = error instanceof Error ? error.message : String(error)

          emit({
            conversationId: conversation.id,
            messageId: assistantMessage.id,
            content: finalContent,
            done: true,
            provider: finalProvider,
            model: finalModel,
            tokens: finalTokens,
            error: finalError,
          })
        } finally {
          storage.updateMessage(conversation.id, assistantMessage.id, {
            content: finalContent,
            provider: finalProvider,
            model: finalModel,
            tokens: finalTokens,
            error: finalError,
          })

          controller.close()
        }
      },
    })

    return sendStream(event, stream)
  }

  const response = await sendChatMessage(contextMessages, {
    provider,
    model,
    temperature,
    maxTokens,
    tools,
  })

  if (response.error) {
    throw createError({
      statusCode: 502,
      statusMessage: response.error,
    })
  }

  const assistantMessage = storage.addMessage(conversation.id, {
    role: 'assistant',
    content: response.content,
    provider: response.provider || provider,
    model: response.model || model,
    tokens: response.tokens,
  })

  return {
    conversationId: conversation.id,
    message: assistantMessage,
    userMessage,
  }
})
