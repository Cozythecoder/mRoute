/**
 * Context Compact API - Trigger compaction
 * POST /api/context/compact - Compact context window
 */

import { ContextManager, type CompactStrategy, type CompactOptions } from '@mroute/core';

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
  const strategy = (body.strategy as CompactStrategy) || 'reactive';
  const options: CompactOptions = body.options || {};

  const manager = getOrCreateContext(sessionId);

  try {
    const result = await manager.compact(strategy, options);

    return {
      success: result.success,
      strategy: result.strategy,
      messagesBefore: result.messagesBefore,
      messagesAfter: result.messagesAfter,
      tokensBefore: result.tokensBefore,
      tokensAfter: result.tokensAfter,
      tokensSaved: result.tokensSaved,
      removedImages: result.removedImages,
      summary: result.summary,
      replacedMessages: result.replacedMessages,
      error: result.error,
    };
  } catch (error) {
    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'Compaction failed',
    });
  }
});
