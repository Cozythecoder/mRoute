import { getConversationStorage } from '../../utils/chat/storage'

export default defineEventHandler((event) => {
  const storage = getConversationStorage()
  const id = getRouterParam(event, 'id')

  if (!id) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Conversation ID is required',
    })
  }

  if (!storage.delete(id)) {
    throw createError({
      statusCode: 404,
      statusMessage: 'Conversation not found',
    })
  }

  return {
    success: true,
  }
})
