/**
 * Context Summary API - Get session summary
 * GET /api/context/summary - Get generated summary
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

  try {
    const summary = await manager.generateSummary();

    return {
      sessionId: summary.sessionId,
      title: summary.title,
      messageCount: summary.messageCount,
      totalTokens: summary.totalTokens,
      duration: summary.duration,
      startTime: summary.startTime,
      endTime: summary.endTime,
      topics: summary.topics,
      keyExchanges: summary.keyExchanges,
      cost: summary.cost,
    };
  } catch (error) {
    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'Summary generation failed',
    });
  }
});
