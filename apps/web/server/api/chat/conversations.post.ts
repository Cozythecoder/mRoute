/**
 * Create Conversation API
 * POST /api/chat/conversations
 * Creates a new conversation
 */

import { getConversationStorage } from '../../utils/chat/storage';

export default defineEventHandler(async (event) => {
  const storage = getConversationStorage();
  const body = await readBody(event);

  const title = body?.title;
  const metadata = body?.metadata;

  const conversation = storage.create(title, metadata);

  return {
    success: true,
    data: conversation,
  };
});
