/**
 * Context Snip API - Snip conversation
 * POST /api/context/snip - Remove oldest N messages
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
  const body = await readBody(event);
  const sessionId = body.sessionId || 'default';
  const count = body.count || 1;

  const manager = getOrCreateContext(sessionId);

  try {
    const result = manager.snip(count);

    return {
      success: result.success,
      removedMessages: result.removedMessages,
      removedTokens: result.removedTokens,
      removedImages: result.removedImages,
      newStartIndex: result.newStartIndex,
    };
  } catch (error) {
    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'Snip operation failed',
    });
  }
});
