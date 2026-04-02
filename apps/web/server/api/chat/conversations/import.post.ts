/**
 * Import Conversation API
 * POST /api/chat/conversations/import
 * Imports a conversation from JSON
 */

import { getConversationStorage } from '../../utils/chat/storage';

export default defineEventHandler(async (event) => {
  const storage = getConversationStorage();
  const body = await readBody(event);

  if (!body || typeof body !== 'object') {
    throw createError({
      statusCode: 400,
      statusMessage: 'Request body is required',
    });
  }

  const { data } = body;

  if (!data || typeof data !== 'string') {
    throw createError({
      statusCode: 400,
      statusMessage: 'Conversation data (JSON string) is required',
    });
  }

  const conversation = storage.importFromJson(data);

  if (!conversation) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Invalid conversation format',
    });
  }

  return {
    success: true,
    data: conversation,
  };
});
