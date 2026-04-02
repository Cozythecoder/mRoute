/**
 * Context Stats API - Get token usage statistics
 * GET /api/context/stats - Get detailed token usage stats
 */

import { ContextManager } from '@mroute/core';

const contexts = new Map<string, ContextManager>();

function getOrCreateContext(sessionId: string): ContextManager {
  if (!contexts.has(sessionId)) {
    contexts.set(sessionId, new ContextManager());
  }
  return contexts.get(sessionId)!;
}

export default defineEventHandler(async (event) => {
  const query = getQuery(event);
  const sessionId = (query.sessionId as string) || 'default';

  const manager = getOrCreateContext(sessionId);
  const stats = manager.getStats();

  return {
    totalMessages: stats.totalMessages,
    totalTokens: stats.totalTokens,
    userTokens: stats.userTokens,
    assistantTokens: stats.assistantTokens,
    systemTokens: stats.systemTokens,
    imageTokens: stats.imageTokens,
    byModel: stats.byModel,
    byProvider: stats.byProvider,
    history: stats.history,
  };
});
