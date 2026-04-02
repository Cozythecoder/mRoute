/**
 * Export Conversation API
 * GET /api/chat/conversations/:id/export
 * Exports a conversation as JSON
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

  const json = storage.exportToJson(id);

  if (!json) {
    throw createError({
      statusCode: 404,
      statusMessage: 'Conversation not found',
    });
  }

  // Set download headers
  setHeader(event, 'Content-Type', 'application/json');
  setHeader(event, 'Content-Disposition', `attachment; filename="conversation-${id}.tson"`);

  return json;
});
