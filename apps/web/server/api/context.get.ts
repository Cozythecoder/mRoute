/**
 * Context API - Manage conversation context
 * GET /api/context - Get current context window
 */

import { ContextManager } from '@mroute/core';

// Simple in-memory context storage (replace with persistent storage in production)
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
  const context = manager.getContext();

  return {
    id: context.id,
    messages: context.messages.map((m) => ({
      id: m.id,
      role: m.role,
      content: m.content,
      timestamp: m.timestamp,
      tokenCount: m.tokenCount,
      metadata: m.metadata,
    })),
    totalTokens: context.totalTokens,
    maxTokens: context.maxTokens,
    remainingTokens: context.remainingTokens,
    usagePercent: context.usagePercent,
    createdAt: context.createdAt,
    updatedAt: context.updatedAt,
    metadata: context.metadata,
  };
});
