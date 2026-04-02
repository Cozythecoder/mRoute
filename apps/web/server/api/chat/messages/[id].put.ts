/**
 * Update Message API
 * PUT /api/chat/messages/:id
 * Updates a message (for editing)
 */

import { getConversationStorage } from '../../utils/chat/storage';

export default defineEventHandler(async (event) => {
  const storage = getConversationStorage();
  const messageId = getRouterParam(event, 'id');

  if (!messageId) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Message ID is required',
    });
  }

  const body = await readBody(event);

  if (!body || typeof body !== 'object') {
    throw createError({
      statusCode: 400,
      statusMessage: 'Request body is required',
    });
  }

  const { conversationId, content } = body;

  if (!conversationId) {
    throw createError({
      statusCode: 400,
      statusMessage: 'conversationId is required',
    });
  }

  const updates: Partial<{ content: string }> = {};
  if (content !== undefined) updates.content = content;

  const message = storage.updateMessage(conversationId, messageId, updates);

  if (!message) {
    throw createError({
      statusCode: 404,
      statusMessage: 'Message not found',
    });
  }

  return {
    success: true,
    data: message,
  };
});
