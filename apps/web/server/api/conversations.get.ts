import { getConversationStorage } from '../utils/chat/storage'

export default defineEventHandler((event) => {
  const storage = getConversationStorage()
  const query = getQuery(event)

  const search = typeof query.search === 'string' ? query.search.trim() : ''
  const summaries = search ? storage.search(search).map((conversation) => ({
    id: conversation.id,
    title: conversation.title,
    createdAt: conversation.createdAt,
    updatedAt: conversation.updatedAt,
    messageCount: conversation.messages.length,
    lastMessage: conversation.messages[conversation.messages.length - 1]?.content,
    provider: conversation.metadata?.provider,
    model: conversation.metadata?.model,
  })) : storage.listSummaries()

  return {
    conversations: summaries,
    count: summaries.length,
  }
})
