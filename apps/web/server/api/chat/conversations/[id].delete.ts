/**
 * Delete Conversation API
 * DELETE /api/chat/conversations/:id
 * Deletes a conversation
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

  const deleted = storage.delete(id);

  if (!deleted) {
    throw createError({
      statusCode: 404,
      statusMessage: 'Conversation not found',
    });
  }

  return {
    success: true,
    message: 'Conversation deleted',
  };
});
