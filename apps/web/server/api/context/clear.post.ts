/**
 * Context Clear API - Clear all context
 * POST /api/context/clear - Clear all messages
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
  const body = await readBody(event).catch(() => ({}));
  const sessionId = body.sessionId || 'default';

  const manager = getOrCreateContext(sessionId);

  try {
    manager.clear();

    return {
      success: true,
      message: 'Context cleared successfully',
      sessionId,
    };
  } catch (error) {
    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'Clear operation failed',
    });
  }
});
