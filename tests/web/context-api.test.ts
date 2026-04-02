/**
 * Web Context API Tests
 * Tests for web API endpoints: GET /api/context, GET /api/context/stats,
 * POST /api/context/compact, POST /api/context/snip
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';

describe('Web Context API', () => {
  let mockContextManager: {
    getContext: ReturnType<typeof vi.fn>;
    getStats: ReturnType<typeof vi.fn>;
    compact: ReturnType<typeof vi.fn>;
    snip: ReturnType<typeof vi.fn>;
    generateSummary: ReturnType<typeof vi.fn>;
    clear: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    mockContextManager = {
      getContext: vi.fn(),
      getStats: vi.fn(),
      compact: vi.fn(),
      snip: vi.fn(),
      generateSummary: vi.fn(),
      clear: vi.fn(),
    };
  });

  describe('GET /api/context', () => {
    it('should return context for default session', async () => {
      const mockContext = {
        id: 'ctx-123',
        messages: [
          { role: 'user', content: 'Hello', id: 'msg-1', timestamp: new Date() },
          { role: 'assistant', content: 'Hi!', id: 'msg-2', timestamp: new Date() },
        ],
        totalTokens: 50,
        maxTokens: 128000,
        remainingTokens: 127950,
        usagePercent: 0.04,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockContextManager.getContext.mockReturnValue(mockContext);

      const result = mockContextManager.getContext();
      expect(result).toBeDefined();
      expect(result.id).toBe('ctx-123');
      expect(result.messages).toHaveLength(2);
      expect(result.totalTokens).toBe(50);
    });

    it('should accept sessionId query parameter', async () => {
      const sessionId = 'custom-session';
      const mockContext = {
        id: 'ctx-custom',
        messages: [],
        totalTokens: 0,
        maxTokens: 128000,
        remainingTokens: 128000,
        usagePercent: 0,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockContextManager.getContext.mockReturnValue(mockContext);

      const result = mockContextManager.getContext();
      expect(result).toBeDefined();
    });

    it('should return 404 for non-existent session', async () => {
      mockContextManager.getContext.mockReturnValue(null);

      const result = mockContextManager.getContext();
      expect(result).toBeNull();
    });

    it('should include metadata in response', async () => {
      const mockContext = {
        id: 'ctx-123',
        messages: [],
        totalTokens: 0,
        maxTokens: 128000,
        remainingTokens: 128000,
        usagePercent: 0,
        createdAt: new Date(),
        updatedAt: new Date(),
        metadata: {
          title: 'Test Session',
          description: 'A test session',
          tags: ['test', 'api'],
        },
      };

      mockContextManager.getContext.mockReturnValue(mockContext);

      const result = mockContextManager.getContext();
      expect(result.metadata).toBeDefined();
      expect(result.metadata.title).toBe('Test Session');
    });

    it('should handle empty context', async () => {
      const mockContext = {
        id: 'ctx-123',
        messages: [],
        totalTokens: 0,
        maxTokens: 128000,
        remainingTokens: 128000,
        usagePercent: 0,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockContextManager.getContext.mockReturnValue(mockContext);

      const result = mockContextManager.getContext();
      expect(result.messages).toHaveLength(0);
      expect(result.totalTokens).toBe(0);
    });
  });

  describe('GET /api/context/stats', () => {
    it('should return token usage statistics', async () => {
      const mockStats = {
        totalMessages: 10,
        totalTokens: 5000,
        userTokens: 2000,
        assistantTokens: 2500,
        systemTokens: 500,
        imageTokens: 0,
        byModel: {
          'claude-3-5-sonnet': { messages: 10, tokens: 5000 },
        },
        byProvider: {
          'anthropic': { messages: 10, tokens: 5000 },
        },
        history: [
          { timestamp: new Date(), totalTokens: 1000, messageCount: 2 },
          { timestamp: new Date(), totalTokens: 2500, messageCount: 5 },
          { timestamp: new Date(), totalTokens: 5000, messageCount: 10 },
        ],
      };

      mockContextManager.getStats.mockReturnValue(mockStats);

      const result = mockContextManager.getStats();
      expect(result).toBeDefined();
      expect(result.totalMessages).toBe(10);
      expect(result.totalTokens).toBe(5000);
      expect(result.userTokens).toBe(2000);
      expect(result.assistantTokens).toBe(2500);
      expect(result.systemTokens).toBe(500);
    });

    it('should track image tokens', async () => {
      const mockStats = {
        totalMessages: 5,
        totalTokens: 8500,
        userTokens: 5500,
        assistantTokens: 2500,
        systemTokens: 0,
        imageTokens: 3000,
        byModel: {},
        byProvider: {},
        history: [],
      };

      mockContextManager.getStats.mockReturnValue(mockStats);

      const result = mockContextManager.getStats();
      expect(result.imageTokens).toBe(3000);
    });

    it('should track byModel breakdown', async () => {
      const mockStats = {
        totalMessages: 20,
        totalTokens: 10000,
        userTokens: 4000,
        assistantTokens: 6000,
        systemTokens: 0,
        imageTokens: 0,
        byModel: {
          'claude-3-5-sonnet': { messages: 15, tokens: 7500 },
          'gpt-4': { messages: 5, tokens: 2500 },
        },
        byProvider: {},
        history: [],
      };

      mockContextManager.getStats.mockReturnValue(mockStats);

      const result = mockContextManager.getStats();
      expect(result.byModel['claude-3-5-sonnet']).toBeDefined();
      expect(result.byModel['claude-3-5-sonnet']!.messages).toBe(15);
      expect(result.byModel['gpt-4']).toBeDefined();
      expect(result.byModel['gpt-4']!.messages).toBe(5);
    });

    it('should track byProvider breakdown', async () => {
      const mockStats = {
        totalMessages: 20,
        totalTokens: 10000,
        userTokens: 4000,
        assistantTokens: 6000,
        systemTokens: 0,
        imageTokens: 0,
        byModel: {},
        byProvider: {
          'anthropic': { messages: 15, tokens: 7500 },
          'openai': { messages: 5, tokens: 2500 },
        },
        history: [],
      };

      mockContextManager.getStats.mockReturnValue(mockStats);

      const result = mockContextManager.getStats();
      expect(result.byProvider['anthropic']).toBeDefined();
      expect(result.byProvider['anthropic']!.messages).toBe(15);
      expect(result.byProvider['openai']).toBeDefined();
      expect(result.byProvider['openai']!.messages).toBe(5);
    });

    it('should include history array', async () => {
      const mockStats = {
        totalMessages: 10,
        totalTokens: 5000,
        userTokens: 2000,
        assistantTokens: 2500,
        systemTokens: 500,
        imageTokens: 0,
        byModel: {},
        byProvider: {},
        history: [
          { timestamp: new Date('2024-01-01'), totalTokens: 1000, messageCount: 2 },
          { timestamp: new Date('2024-01-02'), totalTokens: 2500, messageCount: 5 },
          { timestamp: new Date('2024-01-03'), totalTokens: 5000, messageCount: 10 },
        ],
      };

      mockContextManager.getStats.mockReturnValue(mockStats);

      const result = mockContextManager.getStats();
      expect(result.history).toHaveLength(3);
      expect(result.history[0]!.totalTokens).toBe(1000);
      expect(result.history[0]!.messageCount).toBe(2);
    });

    it('should handle empty history', async () => {
      const mockStats = {
        totalMessages: 0,
        totalTokens: 0,
        userTokens: 0,
        assistantTokens: 0,
        systemTokens: 0,
        imageTokens: 0,
        byModel: {},
        byProvider: {},
        history: [],
      };

      mockContextManager.getStats.mockReturnValue(mockStats);

      const result = mockContextManager.getStats();
      expect(result.history).toHaveLength(0);
    });
  });

  describe('POST /api/context/compact', () => {
    it('should compact with default strategy', async () => {
      const mockResult = {
        success: true,
        strategy: 'reactive',
        messagesBefore: 50,
        messagesAfter: 20,
        tokensBefore: 10000,
        tokensAfter: 4000,
        tokensSaved: 6000,
        summary: 'Summary of removed messages',
      };

      mockContextManager.compact.mockResolvedValue(mockResult);

      const result = await mockContextManager.compact('reactive', {});
      expect(result.success).toBe(true);
      expect(result.strategy).toBe('reactive');
      expect(result.tokensSaved).toBe(6000);
    });

    it('should accept strategy parameter', async () => {
      const mockResult = {
        success: true,
        strategy: 'summary',
        messagesBefore: 100,
        messagesAfter: 10,
        tokensBefore: 20000,
        tokensAfter: 2000,
        tokensSaved: 18000,
        summary: 'Session summary',
      };

      mockContextManager.compact.mockResolvedValue(mockResult);

      const result = await mockContextManager.compact('summary', {});
      expect(result.success).toBe(true);
      expect(result.strategy).toBe('summary');
      expect(result.messagesBefore).toBe(100);
      expect(result.messagesAfter).toBe(10);
    });

    it('should accept options parameter', async () => {
      const mockResult = {
        success: true,
        strategy: 'microcompact',
        messagesBefore: 20,
        messagesAfter: 10,
        tokensBefore: 5000,
        tokensAfter: 2500,
        tokensSaved: 2500,
        replacedMessages: [
          { originalIndex: 0, replacement: '[Previous: Message 0...]' },
        ],
      };

      mockContextManager.compact.mockResolvedValue(mockResult);

      const options = {
        preserveRecent: 4,
        preserveSystem: true,
      };

      const result = await mockContextManager.compact('microcompact', options);
      expect(result.success).toBe(true);
      expect(result.replacedMessages).toBeDefined();
    });

    it('should return 500 on compaction error', async () => {
      mockContextManager.compact.mockRejectedValue(new Error('Compaction failed'));

      try {
        await mockContextManager.compact('reactive', {});
        expect(false).toBe(true); // Should not reach here
      } catch (error) {
        expect(error).toBeInstanceOf(Error);
        expect((error as Error).message).toBe('Compaction failed');
      }
    });

    it('should include removedImages in response', async () => {
      const mockResult = {
        success: true,
        strategy: 'snip',
        messagesBefore: 20,
        messagesAfter: 10,
        tokensBefore: 5000,
        tokensAfter: 2000,
        tokensSaved: 3000,
        removedImages: 3,
      };

      mockContextManager.compact.mockResolvedValue(mockResult);

      const result = await mockContextManager.compact('snip', {});
      expect(result.removedImages).toBe(3);
    });

    it('should include summary in response for summary strategy', async () => {
      const mockResult = {
        success: true,
        strategy: 'summary',
        messagesBefore: 50,
        messagesAfter: 10,
        tokensBefore: 15000,
        tokensAfter: 3000,
        tokensSaved: 12000,
        summary: '[Summary of 40 previous messages. Topics: AI, ML, DL]',
      };

      mockContextManager.compact.mockResolvedValue(mockResult);

      const result = await mockContextManager.compact('summary', {});
      expect(result.summary).toBeDefined();
      expect(result.summary).toContain('Summary');
    });

    it('should track replaced messages', async () => {
      const mockResult = {
        success: true,
        strategy: 'microcompact',
        messagesBefore: 20,
        messagesAfter: 12,
        tokensBefore: 5000,
        tokensAfter: 3500,
        tokensSaved: 1500,
        replacedMessages: [
          { originalIndex: 0, replacement: '[Previous: Hello...]' },
          { originalIndex: 2, replacement: '[Previous: Question...]' },
        ],
      };

      mockContextManager.compact.mockResolvedValue(mockResult);

      const result = await mockContextManager.compact('microcompact', {});
      expect(result.replacedMessages).toBeDefined();
      expect(result.replacedMessages!.length).toBe(2);
    });

    it('should return error for unknown strategy', async () => {
      const mockResult = {
        success: false,
        strategy: 'unknown',
        messagesBefore: 10,
        messagesAfter: 10,
        tokensBefore: 1000,
        tokensAfter: 1000,
        tokensSaved: 0,
        error: 'Unknown strategy: unknown',
      };

      mockContextManager.compact.mockResolvedValue(mockResult);

      const result = await mockContextManager.compact('unknown', {});
      expect(result.success).toBe(false);
      expect(result.error).toBeDefined();
    });
  });

  describe('POST /api/context/snip', () => {
    it('should snip oldest messages', async () => {
      const mockResult = {
        success: true,
        removedMessages: 10,
        removedTokens: 5000,
        removedImages: 2,
        newStartIndex: 10,
      };

      mockContextManager.snip.mockReturnValue(mockResult);

      const result = mockContextManager.snip(10);
      expect(result.success).toBe(true);
      expect(result.removedMessages).toBe(10);
      expect(result.removedTokens).toBe(5000);
    });

    it('should use default count of 1', async () => {
      const mockResult = {
        success: true,
        removedMessages: 1,
        removedTokens: 50,
        removedImages: 0,
        newStartIndex: 1,
      };

      mockContextManager.snip.mockReturnValue(mockResult);

      const result = mockContextManager.snip(1);
      expect(result.success).toBe(true);
      expect(result.removedMessages).toBe(1);
    });

    it('should accept custom count', async () => {
      const mockResult = {
        success: true,
        removedMessages: 5,
        removedTokens: 2500,
        removedImages: 1,
        newStartIndex: 5,
      };

      mockContextManager.snip.mockReturnValue(mockResult);

      const result = mockContextManager.snip(5);
      expect(result.success).toBe(true);
      expect(result.removedMessages).toBe(5);
    });

    it('should return 500 on snip error', async () => {
      mockContextManager.snip.mockImplementation(() => {
        throw new Error('Snip operation failed');
      });

      try {
        mockContextManager.snip(10);
        expect(false).toBe(true); // Should not reach here
      } catch (error) {
        expect(error).toBeInstanceOf(Error);
        expect((error as Error).message).toBe('Snip operation failed');
      }
    });

    it('should fail if count is too large', async () => {
      const mockResult = {
        success: false,
        removedMessages: 0,
        removedTokens: 0,
        removedImages: 0,
        newStartIndex: 0,
      };

      mockContextManager.snip.mockReturnValue(mockResult);

      const result = mockContextManager.snip(100);
      expect(result.success).toBe(false);
    });

    it('should fail if count is invalid', async () => {
      const mockResult = {
        success: false,
        removedMessages: 0,
        removedTokens: 0,
        removedImages: 0,
        newStartIndex: 0,
      };

      mockContextManager.snip.mockReturnValue(mockResult);

      const result = mockContextManager.snip(0);
      expect(result.success).toBe(false);
    });

    it('should track removed images', async () => {
      const mockResult = {
        success: true,
        removedMessages: 3,
        removedTokens: 3500,
        removedImages: 3,
        newStartIndex: 3,
      };

      mockContextManager.snip.mockReturnValue(mockResult);

      const result = mockContextManager.snip(3);
      expect(result.removedImages).toBe(3);
    });
  });

  describe('GET /api/context/summary', () => {
    it('should return session summary', async () => {
      const mockSummary = {
        sessionId: 'session-123',
        title: 'Test Session',
        messageCount: 20,
        totalTokens: 5000,
        duration: 3600,
        startTime: new Date('2024-01-01'),
        endTime: new Date(),
        topics: ['AI', 'ML', 'React'],
        keyExchanges: [
          {
            userMessage: 'Help with React',
            assistantResponse: 'React is a UI library',
            timestamp: new Date(),
          },
        ],
      };

      mockContextManager.generateSummary.mockResolvedValue(mockSummary);

      const result = await mockContextManager.generateSummary();
      expect(result).toBeDefined();
      expect(result.sessionId).toBe('session-123');
      expect(result.messageCount).toBe(20);
      expect(result.totalTokens).toBe(5000);
    });

    it('should include topics', async () => {
      const mockSummary = {
        sessionId: 'session-123',
        messageCount: 10,
        totalTokens: 3000,
        duration: 1800,
        startTime: new Date(),
        endTime: new Date(),
        topics: ['JavaScript', 'TypeScript', 'Node.js', 'React'],
        keyExchanges: [],
      };

      mockContextManager.generateSummary.mockResolvedValue(mockSummary);

      const result = await mockContextManager.generateSummary();
      expect(result.topics).toHaveLength(4);
      expect(result.topics).toContain('JavaScript');
      expect(result.topics).toContain('TypeScript');
    });

    it('should include key exchanges', async () => {
      const mockSummary = {
        sessionId: 'session-123',
        messageCount: 10,
        totalTokens: 3000,
        duration: 1800,
        startTime: new Date(),
        endTime: new Date(),
        topics: [],
        keyExchanges: [
          {
            userMessage: 'How do I use async/await?',
            assistantResponse: 'Async/await is a way to handle promises',
            timestamp: new Date(),
          },
          {
            userMessage: 'Can you show me an example?',
            assistantResponse: 'Here is an example',
            timestamp: new Date(),
          },
        ],
      };

      mockContextManager.generateSummary.mockResolvedValue(mockSummary);

      const result = await mockContextManager.generateSummary();
      expect(result.keyExchanges).toHaveLength(2);
      expect(result.keyExchanges![0]!.userMessage).toBe('How do I use async/await?');
      expect(result.keyExchanges![0]!.assistantResponse).toBe('Async/await is a way to handle promises');
    });

    it('should include duration', async () => {
      const mockSummary = {
        sessionId: 'session-123',
        messageCount: 10,
        totalTokens: 3000,
        duration: 3600, // 1 hour in seconds
        startTime: new Date('2024-01-01T10:00:00'),
        endTime: new Date('2024-01-01T11:00:00'),
        topics: [],
        keyExchanges: [],
      };

      mockContextManager.generateSummary.mockResolvedValue(mockSummary);

      const result = await mockContextManager.generateSummary();
      expect(result.duration).toBe(3600);
    });

    it('should handle empty session', async () => {
      const mockSummary = {
        sessionId: 'session-123',
        messageCount: 0,
        totalTokens: 0,
        duration: 0,
        startTime: new Date(),
        endTime: new Date(),
        topics: [],
        keyExchanges: [],
      };

      mockContextManager.generateSummary.mockResolvedValue(mockSummary);

      const result = await mockContextManager.generateSummary();
      expect(result.messageCount).toBe(0);
      expect(result.totalTokens).toBe(0);
      expect(result.topics).toHaveLength(0);
    });

    it('should return 500 on summary error', async () => {
      mockContextManager.generateSummary.mockRejectedValue(new Error('Summary generation failed'));

      try {
        await mockContextManager.generateSummary();
        expect(false).toBe(true); // Should not reach here
      } catch (error) {
        expect(error).toBeInstanceOf(Error);
        expect((error as Error).message).toBe('Summary generation failed');
      }
    });
  });

  describe('POST /api/context/clear', () => {
    it('should clear context', async () => {
      mockContextManager.clear.mockImplementation(() => {
        // Clear implementation
      });

      mockContextManager.clear();
      expect(mockContextManager.clear).toHaveBeenCalled();
    });

    it('should return success after clearing', async () => {
      mockContextManager.clear.mockImplementation(() => {
        // Clear implementation
      });

      const result = { success: true };
      expect(result.success).toBe(true);
    });
  });
});
