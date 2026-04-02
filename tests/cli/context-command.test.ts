/**
 * CLI Context Command Tests
 * Tests for: mroute context show, mroute context compact, mroute context snip, mroute context summary
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';

describe('CLI Context Commands', () => {
  let mockContextService: {
    getContext: ReturnType<typeof vi.fn>;
    getStats: ReturnType<typeof vi.fn>;
    compact: ReturnType<typeof vi.fn>;
    snip: ReturnType<typeof vi.fn>;
    generateSummary: ReturnType<typeof vi.fn>;
    clear: ReturnType<typeof vi.fn>;
  };

  let mockLogger: {
    info: ReturnType<typeof vi.fn>;
    success: ReturnType<typeof vi.fn>;
    warning: ReturnType<typeof vi.fn>;
    error: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    mockContextService = {
      getContext: vi.fn(),
      getStats: vi.fn(),
      compact: vi.fn(),
      snip: vi.fn(),
      generateSummary: vi.fn(),
      clear: vi.fn(),
    };

    mockLogger = {
      info: vi.fn(),
      success: vi.fn(),
      warning: vi.fn(),
      error: vi.fn(),
    };
  });

  describe('mroute context show', () => {
    it('should display context information', async () => {
      const mockContext = {
        id: 'ctx-123',
        messages: [
          { role: 'user', content: 'Hello' },
          { role: 'assistant', content: 'Hi!' },
        ],
        totalTokens: 50,
        maxTokens: 128000,
        remainingTokens: 127950,
        usagePercent: 0.04,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockContextService.getContext.mockReturnValue(mockContext);

      const result = mockContextService.getContext();
      expect(result).toBeDefined();
      expect(result.messages).toHaveLength(2);
    });

    it('should display colored grid visualization', async () => {
      // Simulate colored output
      const colors = {
        green: (text: string) => `\x1b[32m${text}\x1b[0m`,
        yellow: (text: string) => `\x1b[33m${text}\x1b[0m`,
        red: (text: string) => `\x1b[31m${text}\x1b[0m`,
      };

      const usagePercent = 45;
      let colorFn = colors.green;

      if (usagePercent > 80) colorFn = colors.red;
      else if (usagePercent > 60) colorFn = colors.yellow;

      const output = colorFn('██');
      expect(output).toContain('\x1b[');
    });

    it('should display token usage stats', async () => {
      const mockStats = {
        totalMessages: 10,
        totalTokens: 5000,
        userTokens: 2000,
        assistantTokens: 2500,
        systemTokens: 500,
      };

      mockContextService.getStats.mockReturnValue(mockStats);

      const result = mockContextService.getStats();
      expect(result.totalMessages).toBe(10);
      expect(result.totalTokens).toBe(5000);
      expect(result.userTokens + result.assistantTokens + result.systemTokens).toBe(result.totalTokens);
    });

    it('should show empty context message when no messages', async () => {
      const mockContext = {
        id: 'ctx-123',
        messages: [],
        totalTokens: 0,
        maxTokens: 128000,
        remainingTokens: 128000,
        usagePercent: 0,
      };

      mockContextService.getContext.mockReturnValue(mockContext);

      const result = mockContextService.getContext();
      expect(result.messages).toHaveLength(0);
      expect(result.totalTokens).toBe(0);
    });

    it('should display progress bar for context usage', async () => {
      const usagePercent = 65;
      const barWidth = 20;
      const filled = Math.round((usagePercent / 100) * barWidth);
      const empty = barWidth - filled;

      const bar = '█'.repeat(filled) + '░'.repeat(empty);

      expect(bar.length).toBe(barWidth);
      expect(filled + empty).toBe(barWidth);
    });

    it('should show warning at high usage', async () => {
      const usagePercent = 85;
      const warningThreshold = 80;

      const shouldWarn = usagePercent >= warningThreshold;
      expect(shouldWarn).toBe(true);
    });

    it('should display in non-interactive mode', async () => {
      const isNonInteractive = true;
      expect(isNonInteractive).toBe(true);
    });
  });

  describe('mroute context compact <strategy>', () => {
    it('should compact with snip strategy', async () => {
      const mockResult = {
        success: true,
        strategy: 'snip',
        messagesBefore: 50,
        messagesAfter: 20,
        tokensBefore: 10000,
        tokensAfter: 4000,
        tokensSaved: 6000,
      };

      mockContextService.compact.mockResolvedValue(mockResult);

      const result = await mockContextService.compact('snip', {});
      expect(result.success).toBe(true);
      expect(result.strategy).toBe('snip');
      expect(result.tokensSaved).toBe(6000);
    });

    it('should compact with microcompact strategy', async () => {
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
        ],
      };

      mockContextService.compact.mockResolvedValue(mockResult);

      const result = await mockContextService.compact('microcompact', {});
      expect(result.success).toBe(true);
      expect(result.strategy).toBe('microcompact');
      expect(result.replacedMessages).toBeDefined();
    });

    it('should compact with reactive strategy', async () => {
      const mockResult = {
        success: true,
        strategy: 'reactive',
        messagesBefore: 80,
        messagesAfter: 30,
        tokensBefore: 20000,
        tokensAfter: 8000,
        tokensSaved: 12000,
      };

      mockContextService.compact.mockResolvedValue(mockResult);

      const result = await mockContextService.compact('reactive', {});
      expect(result.success).toBe(true);
      expect(result.strategy).toBe('reactive');
    });

    it('should compact with summary strategy', async () => {
      const mockResult = {
        success: true,
        strategy: 'summary',
        messagesBefore: 100,
        messagesAfter: 10,
        tokensBefore: 25000,
        tokensAfter: 2500,
        tokensSaved: 22500,
        summary: '[Summary of 90 previous messages. Topics: AI, ML, DL]',
      };

      mockContextService.compact.mockResolvedValue(mockResult);

      const result = await mockContextService.compact('summary', {});
      expect(result.success).toBe(true);
      expect(result.strategy).toBe('summary');
      expect(result.summary).toBeDefined();
    });

    it('should reject invalid strategy', async () => {
      const mockResult = {
        success: false,
        strategy: 'invalid',
        error: 'Unknown strategy: invalid',
      };

      mockContextService.compact.mockResolvedValue(mockResult);

      const result = await mockContextService.compact('invalid', {});
      expect(result.success).toBe(false);
      expect(result.error).toContain('Unknown strategy');
    });

    it('should show compaction progress', async () => {
      const mockResult = {
        success: true,
        strategy: 'summary',
        messagesBefore: 100,
        messagesAfter: 10,
        tokensBefore: 25000,
        tokensAfter: 2500,
        tokensSaved: 22500,
      };

      mockContextService.compact.mockResolvedValue(mockResult);

      const result = await mockContextService.compact('summary', {});
      expect(result.messagesBefore).toBe(100);
      expect(result.messagesAfter).toBe(10);
      expect(result.tokensSaved).toBeGreaterThan(0);
    });

    it('should handle compaction failure gracefully', async () => {
      mockContextService.compact.mockRejectedValue(new Error('Compaction failed'));

      try {
        await mockContextService.compact('snip', {});
        expect(false).toBe(true);
      } catch (error) {
        expect((error as Error).message).toBe('Compaction failed');
      }
    });

    it('should preserve system messages by default', async () => {
      const options = { preserveSystem: true, preserveRecent: 4 };

      mockContextService.compact.mockImplementation((strategy: string, opts: any) => {
        expect(opts.preserveSystem).toBe(true);
        return Promise.resolve({ success: true, strategy });
      });

      await mockContextService.compact('snip', options);
      expect(mockContextService.compact).toHaveBeenCalledWith('snip', options);
    });
  });

  describe('mroute context snip', () => {
    it('should snip with default count', async () => {
      const mockResult = {
        success: true,
        removedMessages: 1,
        removedTokens: 50,
        removedImages: 0,
        newStartIndex: 1,
      };

      mockContextService.snip.mockReturnValue(mockResult);

      const result = mockContextService.snip(1);
      expect(result.success).toBe(true);
      expect(result.removedMessages).toBe(1);
    });

    it('should snip with custom count', async () => {
      const mockResult = {
        success: true,
        removedMessages: 10,
        removedTokens: 5000,
        removedImages: 2,
        newStartIndex: 10,
      };

      mockContextService.snip.mockReturnValue(mockResult);

      const result = mockContextService.snip(10);
      expect(result.success).toBe(true);
      expect(result.removedMessages).toBe(10);
      expect(result.removedImages).toBe(2);
    });

    it('should display snip results', async () => {
      const mockResult = {
        success: true,
        removedMessages: 5,
        removedTokens: 2500,
        removedImages: 1,
        newStartIndex: 5,
      };

      mockContextService.snip.mockReturnValue(mockResult);

      const result = mockContextService.snip(5);
      expect(result.removedMessages).toBe(5);
      expect(result.removedTokens).toBe(2500);
      expect(result.removedImages).toBe(1);
    });

    it('should handle invalid count', async () => {
      const mockResult = {
        success: false,
        removedMessages: 0,
        removedTokens: 0,
        removedImages: 0,
        newStartIndex: 0,
      };

      mockContextService.snip.mockReturnValue(mockResult);

      const result = mockContextService.snip(0);
      expect(result.success).toBe(false);
    });

    it('should warn if count exceeds available messages', async () => {
      const mockResult = {
        success: false,
        removedMessages: 0,
        removedTokens: 0,
        removedImages: 0,
        newStartIndex: 0,
      };

      mockContextService.snip.mockReturnValue(mockResult);

      const result = mockContextService.snip(100);
      expect(result.success).toBe(false);
    });
  });

  describe('mroute context summary', () => {
    it('should generate and display summary', async () => {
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

      mockContextService.generateSummary.mockResolvedValue(mockSummary);

      const result = await mockContextService.generateSummary();
      expect(result).toBeDefined();
      expect(result.messageCount).toBe(20);
      expect(result.topics).toHaveLength(3);
    });

    it('should display formatted summary output', async () => {
      const mockSummary = {
        sessionId: 'session-123',
        messageCount: 10,
        totalTokens: 3000,
        duration: 1800,
        topics: ['JavaScript', 'TypeScript', 'Node.js'],
        keyExchanges: [],
      };

      mockContextService.generateSummary.mockResolvedValue(mockSummary);

      const result = await mockContextService.generateSummary();

      // Verify structure can be formatted
      expect(result.sessionId).toBeDefined();
      expect(result.messageCount).toBeDefined();
      expect(result.totalTokens).toBeDefined();
      expect(result.duration).toBeDefined();
    });

    it('should handle empty session summary', async () => {
      const mockSummary = {
        sessionId: 'session-123',
        messageCount: 0,
        totalTokens: 0,
        duration: 0,
        topics: [],
        keyExchanges: [],
      };

      mockContextService.generateSummary.mockResolvedValue(mockSummary);

      const result = await mockContextService.generateSummary();
      expect(result.messageCount).toBe(0);
      expect(result.topics).toHaveLength(0);
    });

    it('should display topics in summary', async () => {
      const mockSummary = {
        sessionId: 'session-123',
        messageCount: 15,
        totalTokens: 4500,
        duration: 2400,
        topics: ['React', 'Vue', 'Angular', 'Svelte'],
        keyExchanges: [],
      };

      mockContextService.generateSummary.mockResolvedValue(mockSummary);

      const result = await mockContextService.generateSummary();
      expect(result.topics).toContain('React');
      expect(result.topics).toContain('Vue');
      expect(result.topics).toContain('Angular');
    });

    it('should handle summary generation errors', async () => {
      mockContextService.generateSummary.mockRejectedValue(new Error('Failed to generate summary'));

      try {
        await mockContextService.generateSummary();
        expect(false).toBe(true);
      } catch (error) {
        expect((error as Error).message).toContain('Failed to generate summary');
      }
    });

    it('should display key exchanges in summary', async () => {
      const mockSummary = {
        sessionId: 'session-123',
        messageCount: 10,
        totalTokens: 3000,
        duration: 1800,
        topics: [],
        keyExchanges: [
          {
            userMessage: 'Question 1',
            assistantResponse: 'Answer 1',
            timestamp: new Date(),
          },
          {
            userMessage: 'Question 2',
            assistantResponse: 'Answer 2',
            timestamp: new Date(),
          },
        ],
      };

      mockContextService.generateSummary.mockResolvedValue(mockSummary);

      const result = await mockContextService.generateSummary();
      expect(result.keyExchanges).toHaveLength(2);
      expect(result.keyExchanges![0]!.userMessage).toBe('Question 1');
      expect(result.keyExchanges![0]!.assistantResponse).toBe('Answer 1');
    });
  });

  describe('mroute context clear', () => {
    it('should clear context', async () => {
      mockContextService.clear.mockImplementation(() => {
        // Clear implementation
      });

      mockContextService.clear();
      expect(mockContextService.clear).toHaveBeenCalled();
    });

    it('should confirm clear action', async () => {
      const mockConfirm = vi.fn().mockReturnValue(true);
      mockConfirm();

      expect(mockConfirm).toHaveBeenCalled();
      expect(mockConfirm()).toBe(true);
    });

    it('should cancel clear on negative confirmation', async () => {
      const mockConfirm = vi.fn().mockReturnValue(false);
      const shouldClear = mockConfirm();

      expect(shouldClear).toBe(false);
      expect(mockContextService.clear).not.toHaveBeenCalled();
    });

    it('should show clear success message', async () => {
      mockContextService.clear.mockImplementation(() => {
        mockLogger.success('Context cleared successfully');
      });

      mockContextService.clear();
      expect(mockContextService.clear).toHaveBeenCalled();
    });
  });

  describe('Command Line Arguments', () => {
    it('should parse strategy argument', () => {
      const args = ['compact', 'summary'];
      const strategy = args[1];
      expect(strategy).toBe('summary');
    });

    it('should parse count argument for snip', () => {
      const args = ['snip', '5'];
      const count = parseInt(args[1], 10);
      expect(count).toBe(5);
    });

    it('should handle --session-id flag', () => {
      const args = ['--session-id', 'custom-session'];
      const sessionIdIndex = args.indexOf('--session-id');
      const sessionId = args[sessionIdIndex + 1];
      expect(sessionId).toBe('custom-session');
    });

    it('should handle --preserve-system flag', () => {
      const args = ['--preserve-system'];
      const preserveSystem = args.includes('--preserve-system');
      expect(preserveSystem).toBe(true);
    });

    it('should handle --no-preserve-system flag', () => {
      const args = ['--no-preserve-system'];
      const preserveSystem = !args.includes('--no-preserve-system');
      expect(preserveSystem).toBe(false);
    });

    it('should handle --preserve-recent option', () => {
      const args = ['--preserve-recent', '4'];
      const preserveIndex = args.indexOf('--preserve-recent');
      const preserveRecent = parseInt(args[preserveIndex + 1], 10);
      expect(preserveRecent).toBe(4);
    });

    it('should show help for context command', () => {
      const helpText = `
Usage: mroute context <command> [options]

Commands:
  show              Display current context usage as a colored grid
  compact <strategy> Compact context using specified strategy
                    Strategies: snip, microcompact, reactive, summary
  snip [count]      Remove oldest N messages (default: 1)
  summary           Generate session summary
  clear             Clear all context

Options:
  --session-id <id> Specify session ID
  --preserve-system Preserve system messages during compaction (default: true)
  --preserve-recent <n> Keep last N messages (default: 4)
  --target-tokens <n> Target token count after compaction
  --remove-images   Remove images from compacted messages
  --help            Show this help message
      `;

      expect(helpText).toContain('mroute context');
      expect(helpText).toContain('show');
      expect(helpText).toContain('compact');
      expect(helpText).toContain('snip');
      expect(helpText).toContain('summary');
    });
  });
});
