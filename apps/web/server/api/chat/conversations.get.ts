/**
 * Conversations List API
 * GET /api/chat/conversations
 * Returns all conversations grouped by time
 */

import { getConversationStorage } from '../../utils/chat/storage';

export default defineEventHandler(async (event) => {
  const storage = getConversationStorage();
  const query = getQuery(event);

  // Get pagination params
  const limit = query.limit ? parseInt(query.limit as string, 10) : undefined;
  const offset = query.offset ? parseInt(query.offset as string, 10) : 0;

  // Get grouped conversations
  const grouped = storage.getGroupedByTime();

  // Apply pagination if requested
  if (limit !== undefined) {
    const applyLimit = (conversations: any[]) => conversations.slice(offset, offset + limit);
    return {
      success: true,
      data: {
        today: applyLimit(grouped.today),
        yesterday: applyLimit(grouped.yesterday),
        previous7Days: applyLimit(grouped.previous7Days),
        older: applyLimit(grouped.older),
      },
      meta: {
        total: grouped.today.length + grouped.yesterday.length +
               grouped.previous7Days.length + grouped.older.length,
      },
    };
  }

  return {
    success: true,
    data: grouped,
  };
});
