/**
 * Get Single Conversation API
 * GET /api/chat/conversations/:id
 * Returns a specific conversation with all messages
 */

import { getConversationStorage } from '../../utils/chat/storage';

export default defineEventHandler(async (event) => {
  const storage = getConversationStorage();
  const id = getRouterParam(event, 'id');

  if (!id) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Conversation ID is required',
    });
  }

  const conversation = storage.get(id);

  if (!conversation) {
    throw createError({
      statusCode: 404,
      statusMessage: 'Conversation not found',
    });
  }

  return {
    success: true,
    data: conversation,
  };
});
