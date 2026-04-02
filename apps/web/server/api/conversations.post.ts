import { getConversationStorage } from '../utils/chat/storage'
import type { ChatConversationMetadata } from '../../types/chat'

interface CreateConversationBody {
  title?: string
  metadata?: ChatConversationMetadata
}

export default defineEventHandler(async (event) => {
  const storage = getConversationStorage()
  const body = await readBody<CreateConversationBody>(event)

  const conversation = storage.create(body?.title, body?.metadata)

  return {
    conversation,
  }
})
