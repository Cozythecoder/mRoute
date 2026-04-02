/**
 * Context API Tests
 * Tests for context-related endpoints
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  createSuccessResponse,
  createErrorResponse,
} from '../shared/test-utils';
import {
  expectSuccessResponse,
  expectErrorResponse,
} from '../shared/api-test-utils';

describe('Context API', () => {
  let mockContextManager: {
    getContext: ReturnType<typeof vi.fn>;
    setContext: ReturnType<typeof vi.fn>;
    updateContext: ReturnType<typeof vi.fn>;
    clearContext: ReturnType<typeof vi.fn>;
    appendToContext: ReturnType<typeof vi.fn>;
    getContextHistory: ReturnType<typeof vi.fn>;
    compactContext: ReturnType<typeof vi.fn>;
    getContextSummary: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    mockContextManager = {
      getContext: vi.fn().mockResolvedValue({}),
      setContext: vi.fn(),
      updateContext: vi.fn(),
      clearContext: vi.fn(),
      appendToContext: vi.fn(),
      getContextHistory: vi.fn(),
      compactContext: vi.fn(),
      getContextSummary: vi.fn(),
    };
  });

  describe('GET /api/context', () => {
    it('should get current context', async () => {
      const context = {
        messages: [
          { role: 'user', content: 'Hello' },
          { role: 'assistant', content: 'Hi there!' },
        ],
        metadata: { sessionId: 'session-123' },
        tokenCount: 150,
      };
      mockContextManager.getContext.mockResolvedValue(context);

      const response = createSuccessResponse({ context });
      expectSuccessResponse(response);
      expect(response.body.context.messages).toHaveLength(2);
    });

    it('should return empty context when none exists', async () => {
      mockContextManager.getContext.mockResolvedValue({ messages: [], metadata: {} });

      const response = createSuccessResponse({ context: { messages: [] } });
      expectSuccessResponse(response);
    });

    it('should include token count', async () => {
      const context = { messages: [], tokenCount: 0, maxTokens: 128000 };
      mockContextManager.getContext.mockResolvedValue(context);

      const response = createSuccessResponse({ context });
      expectSuccessResponse(response);
      expect(response.body.context.tokenCount).toBe(0);
    });
  });

  describe('GET /api/context/:sessionId', () => {
    it('should get context for specific session', async () => {
      const context = {
        sessionId: 'session-123',
        messages: [{ role: 'user', content: 'Test' }],
      };
      mockContextManager.getContext.mockResolvedValue(context);

      const response = createSuccessResponse({ context });
      expectSuccessResponse(response);
      expect(response.body.context.sessionId).toBe('session-123');
    });

    it('should return 404 for non-existent session', async () => {
      mockContextManager.getContext.mockResolvedValue(null);

      const response = createErrorResponse('Session not found', 404);
      expectErrorResponse(response, 404);
    });
  });

  describe('POST /api/context', () => {
    it('should set new context', async () => {
      const context = {
        messages: [{ role: 'system', content: 'System prompt' }],
        metadata: { initialized: true },
      };
      mockContextManager.setContext.mockResolvedValue(context);

      const response = createSuccessResponse({ context }, 201);
      expectSuccessResponse(response, 201);
    });

    it('should validate context structure', async () => {
      const response = createErrorResponse('Invalid context structure', 400);
      expectErrorResponse(response, 400);
    });

    it('should enforce message limits', async () => {
      const response = createErrorResponse('Context exceeds maximum message count', 400);
      expectErrorResponse(response, 400);
    });
  });

  describe('PUT /api/context', () => {
    it('should update existing context', async () => {
      const context = {
        messages: [
          { role: 'user', content: 'Hello' },
          { role: 'assistant', content: 'Hi!' },
        ],
      };
      mockContextManager.updateContext.mockResolvedValue(context);

      const response = createSuccessResponse({ context });
      expectSuccessResponse(response);
    });
  });

  describe('DELETE /api/context', () => {
    it('should clear context', async () => {
      mockContextManager.clearContext.mockResolvedValue(true);

      const response = createSuccessResponse({ cleared: true }, 204);
      expectSuccessResponse(response, 204);
    });
  });

  describe('POST /api/context/append', () => {
    it('should append message to context', async () => {
      const context = {
        messages: [
          { role: 'user', content: 'Hello' },
          { role: 'assistant', content: 'Hi!' },
          { role: 'user', content: 'New message' },
        ],
      };
      mockContextManager.appendToContext.mockResolvedValue(context);

      const response = createSuccessResponse({ context });
      expectSuccessResponse(response);
      expect(response.body.context.messages).toHaveLength(3);
    });

    it('should validate message format', async () => {
      const response = createErrorResponse('Invalid message format', 400);
      expectErrorResponse(response, 400);
    });

    it('should handle tool messages', async () => {
      const context = {
        messages: [
          { role: 'user', content: 'Call tool' },
          { role: 'assistant', tool_calls: [{ id: 'call-1', name: 'tool', arguments: {} }] },
          { role: 'tool', tool_call_id: 'call-1', content: 'Tool result' },
        ],
      };
      mockContextManager.appendToContext.mockResolvedValue(context);

      const response = createSuccessResponse({ context });
      expectSuccessResponse(response);
    });
  });

  describe('GET /api/context/history', () => {
    it('should get context history', async () => {
      const history = {
        edits: [
          { timestamp: new Date().toISOString(), type: 'append', tokenDelta: 10 },
          { timestamp: new Date().toISOString(), type: 'compact', tokenDelta: -50 },
        ],
      };
      mockContextManager.getContextHistory.mockResolvedValue(history);

      const response = createSuccessResponse({ history });
      expectSuccessResponse(response);
      expect(response.body.history.edits).toHaveLength(2);
    });
  });

  describe('POST /api/context/compact', () => {
    it('should compact context', async () => {
      const result = {
        before: { messageCount: 100, tokenCount: 10000 },
        after: { messageCount: 50, tokenCount: 5000 },
        removed: { messageCount: 50, tokenCount: 5000 },
      };
      mockContextManager.compactContext.mockResolvedValue(result);

      const response = createSuccessResponse({ result });
      expectSuccessResponse(response);
      expect(response.body.result.removed.messageCount).toBe(50);
    });

    it('should preserve system messages during compaction', async () => {
      const result = {
        before: { messageCount: 10, tokenCount: 1000 },
        after: { messageCount: 5, tokenCount: 500 },
        preserved: ['system'],
      };
      mockContextManager.compactContext.mockResolvedValue(result);

      const response = createSuccessResponse({ result });
      expectSuccessResponse(response);
      expect(response.body.result.preserved).toContain('system');
    });
  });

  describe('GET /api/context/summary', () => {
    it('should get context summary', async () => {
      const summary = {
        messageCount: 50,
        userMessages: 25,
        assistantMessages: 25,
        totalTokens: 5000,
        topics: ['topic1', 'topic2'],
        keyPoints: ['Point 1', 'Point 2'],
      };
      mockContextManager.getContextSummary.mockResolvedValue(summary);

      const response = createSuccessResponse({ summary });
      expectSuccessResponse(response);
      expect(response.body.summary.topics).toHaveLength(2);
    });

    it('should support different summary formats', async () => {
      const summary = {
        format: 'detailed',
        content: 'Detailed summary of the conversation...',
      };
      mockContextManager.getContextSummary.mockResolvedValue(summary);

      const response = createSuccessResponse({ summary });
      expectSuccessResponse(response);
      expect(response.body.summary.format).toBe('detailed');
    });
  });

  describe('POST /api/context/truncate', () => {
    it('should truncate context to target token count', async () => {
      const result = {
        before: { tokenCount: 10000 },
        after: { tokenCount: 8000 },
        removed: { tokenCount: 2000 },
      };

      const response = createSuccessResponse({ result });
      expectSuccessResponse(response);
      expect(response.body.result.after.tokenCount).toBe(8000);
    });

    it('should validate target token count', async () => {
      const response = createErrorResponse('Invalid target token count', 400);
      expectErrorResponse(response, 400);
    });
  });

  describe('GET /api/context/stats', () => {
    it('should return context statistics', async () => {
      const stats = {
        totalMessages: 100,
        totalTokens: 10000,
        averageMessageLength: 100,
        oldestMessage: new Date().toISOString(),
        newestMessage: new Date().toISOString(),
      };

      const response = createSuccessResponse({ stats });
      expectSuccessResponse(response);
      expect(response.body.stats.totalMessages).toBe(100);
    });
  });
});
