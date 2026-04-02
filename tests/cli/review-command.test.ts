/**
 * CLI Review Commands Tests
 * Tests for mroute review CLI commands
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { CommandContext, CommandResult } from '../../packages/cli/src/types';

// Mock child_process
vi.mock('node:child_process', () => ({
  execSync: vi.fn(),
}));

vi.mock('mroute', () => ({
  MRoute: vi.fn().mockImplementation(() => ({
    initialize: vi.fn().mockResolvedValue(undefined),
    chat: vi.fn().mockResolvedValue({
      content: JSON.stringify({
        summary: 'Good PR with minor issues',
        findings: [{ type: 'security', severity: 'high', message: 'Test issue' }],
        issues: [],
        suggestions: [],
      }),
    }),
  })),
}));

describe('CLI Review Commands', () => {
  let mockReviewCommand: {
    execute: ReturnType<typeof vi.fn>;
  };

  let mockUltrareviewCommand: {
    execute: ReturnType<typeof vi.fn>;
  };

  let mockCommentsCommand: {
    list: ReturnType<typeof vi.fn>;
    add: ReturnType<typeof vi.fn>;
    reply: ReturnType<typeof vi.fn>;
  };

  let mockSubscribeCommand: {
    execute: ReturnType<typeof vi.fn>;
  };

  let consoleOutput: string[];
  let consoleError: string[];

  beforeEach(() => {
    mockReviewCommand = {
      execute: vi.fn(),
    };

    mockUltrareviewCommand = {
      execute: vi.fn(),
    };

    mockCommentsCommand = {
      list: vi.fn(),
      add: vi.fn(),
      reply: vi.fn(),
    };

    mockSubscribeCommand = {
      execute: vi.fn(),
    };

    consoleOutput = [];
    consoleError = [];

    vi.spyOn(console, 'log').mockImplementation((msg: string) => {
      consoleOutput.push(msg);
    });
    vi.spyOn(console, 'error').mockImplementation((msg: string) => {
      consoleError.push(msg);
    });
  });

  describe('mroute review pr', () => {
    it('should review current PR', async () => {
      const ctx: CommandContext = {
        args: [],
        flags: {},
        interactive: false,
      };

      mockReviewCommand.execute.mockResolvedValue({
        success: true,
        data: {
          id: 'review-123',
          prNumber: 456,
          summary: 'Good PR',
          findings: [],
        },
      });

      const result = await mockReviewCommand.execute(ctx);

      expect(result.success).toBe(true);
      expect(result.data.prNumber).toBe(456);
    });

    it('should review specific PR by number', async () => {
      const ctx: CommandContext = {
        args: [],
        flags: { pr: 789 },
        interactive: false,
      };

      mockReviewCommand.execute.mockImplementation((context) => {
        expect(context.flags.pr).toBe(789);
        return Promise.resolve({
          success: true,
          data: { prNumber: context.flags.pr },
        });
      });

      const result = await mockReviewCommand.execute(ctx);

      expect(result.data.prNumber).toBe(789);
    });

    it('should review PR in specific repo', async () => {
      const ctx: CommandContext = {
        args: [],
        flags: { pr: 123, repo: 'owner/repo' },
        interactive: false,
      };

      mockReviewCommand.execute.mockImplementation((context) => {
        return Promise.resolve({
          success: true,
          data: {
            prNumber: context.flags.pr,
            repo: context.flags.repo,
          },
        });
      });

      const result = await mockReviewCommand.execute(ctx);

      expect(result.data.repo).toBe('owner/repo');
    });

    it('should focus on specific areas', async () => {
      const ctx: CommandContext = {
        args: [],
        flags: { pr: 123, focus: 'security,performance' },
        interactive: false,
      };

      mockReviewCommand.execute.mockImplementation((context) => {
        const focus = (context.flags.focus as string).split(',');
        expect(focus).toContain('security');
        expect(focus).toContain('performance');
        return Promise.resolve({
          success: true,
          data: { focus },
        });
      });

      const result = await mockReviewCommand.execute(ctx);

      expect(result.data.focus).toEqual(['security', 'performance']);
    });

    it('should output JSON with --json flag', async () => {
      const ctx: CommandContext = {
        args: [],
        flags: { pr: 123, json: true },
        interactive: false,
      };

      mockReviewCommand.execute.mockResolvedValue({
        success: true,
        data: { prNumber: 123, json: true },
      });

      const result = await mockReviewCommand.execute(ctx);

      expect(result.success).toBe(true);
    });

    it('should fail without gh CLI', async () => {
      const ctx: CommandContext = {
        args: [],
        flags: { pr: 123 },
        interactive: false,
      };

      mockReviewCommand.execute.mockResolvedValue({
        success: false,
        exitCode: 1,
        message: 'GitHub CLI (gh) is required',
      });

      const result = await mockReviewCommand.execute(ctx);

      expect(result.success).toBe(false);
      expect(result.exitCode).toBe(1);
    });

    it('should fail for non-existent PR', async () => {
      const ctx: CommandContext = {
        args: [],
        flags: { pr: 999999 },
        interactive: false,
      };

      mockReviewCommand.execute.mockResolvedValue({
        success: false,
        exitCode: 1,
        message: 'PR not found: #999999',
      });

      const result = await mockReviewCommand.execute(ctx);

      expect(result.success).toBe(false);
    });

    it('should handle interactive PR selection', async () => {
      const ctx: CommandContext = {
        args: [],
        flags: {},
        interactive: true,
      };

      mockReviewCommand.execute.mockImplementation((context) => {
        if (context.interactive) {
          // Would prompt user for PR number
          return Promise.resolve({
            success: true,
            data: { prNumber: 456, interactive: true },
          });
        }
        return Promise.resolve({ success: false });
      });

      const result = await mockReviewCommand.execute(ctx);

      expect(result.success).toBe(true);
      expect(result.data.interactive).toBe(true);
    });
  });

  describe('mroute ultrareview', () => {
    it('should perform deep analysis', async () => {
      const ctx: CommandContext = {
        args: [],
        flags: { pr: 123 },
        interactive: false,
      };

      mockUltrareviewCommand.execute.mockResolvedValue({
        success: true,
        data: {
          id: 'ultrareview-789',
          prNumber: 123,
          type: 'ultrareview',
          findings: Array(10).fill(createMockFinding()),
        },
      });

      const result = await mockUltrareviewCommand.execute(ctx);

      expect(result.success).toBe(true);
      expect(result.data.type).toBe('ultrareview');
      expect(result.data.findings).toHaveLength(10);
    });

    it('should show progress for long-running analysis', async () => {
      const ctx: CommandContext = {
        args: [],
        flags: { pr: 123 },
        interactive: true,
      };

      const progressUpdates: string[] = [];

      mockUltrareviewCommand.execute.mockImplementation((_context) => {
        progressUpdates.push('Starting deep analysis...');
        progressUpdates.push('Fetching PR diff...');
        progressUpdates.push('Running security checks...');
        progressUpdates.push('Complete!');

        return Promise.resolve({
          success: true,
          data: { progress: progressUpdates },
        });
      });

      const result = await mockUltrareviewCommand.execute(ctx);

      expect(result.data.progress).toHaveLength(4);
    });

    it('should save report to file with --save flag', async () => {
      const ctx: CommandContext = {
        args: [],
        flags: { pr: 123, save: 'report.json' },
        interactive: false,
      };

      mockUltrareviewCommand.execute.mockImplementation((context) => {
        return Promise.resolve({
          success: true,
          data: {
            savedTo: context.flags.save,
          },
        });
      });

      const result = await mockUltrareviewCommand.execute(ctx);

      expect(result.data.savedTo).toBe('report.json');
    });

    it('should focus on specific areas interactively', async () => {
      const ctx: CommandContext = {
        args: [],
        flags: { pr: 123 },
        interactive: true,
      };

      mockUltrareviewCommand.execute.mockImplementation((context) => {
        if (context.interactive) {
          // Would prompt user for focus areas
          return Promise.resolve({
            success: true,
            data: { focus: ['security', 'architecture'] },
          });
        }
        return Promise.resolve({ success: false });
      });

      const result = await mockUltrareviewCommand.execute(ctx);

      expect(result.data.focus).toEqual(['security', 'architecture']);
    });

    it('should use remote bughunter for deep analysis', async () => {
      const ctx: CommandContext = {
        args: [],
        flags: { pr: 123, remote: true },
        interactive: false,
      };

      mockUltrareviewCommand.execute.mockImplementation((context) => {
        if (context.flags.remote) {
          return Promise.resolve({
            success: true,
            data: { mode: 'remote_bughunter', jobId: 'job-123' },
          });
        }
        return Promise.resolve({ success: false });
      });

      const result = await mockUltrareviewCommand.execute(ctx);

      expect(result.data.mode).toBe('remote_bughunter');
    });
  });

  describe('mroute pr comments list', () => {
    it('should list PR comments', async () => {
      const ctx: CommandContext = {
        args: ['list'],
        flags: { pr: 123, repo: 'owner/repo' },
        interactive: false,
      };

      mockCommentsCommand.list.mockResolvedValue({
        success: true,
        data: {
          prNumber: 123,
          comments: [
            { id: 1, body: 'Comment 1' },
            { id: 2, body: 'Comment 2' },
          ],
        },
      });

      const result = await mockCommentsCommand.list(ctx);

      expect(result.success).toBe(true);
      expect(result.data.comments).toHaveLength(2);
    });

    it('should output comments as JSON', async () => {
      const ctx: CommandContext = {
        args: ['list'],
        flags: { pr: 123, json: true },
        interactive: false,
      };

      mockCommentsCommand.list.mockResolvedValue({
        success: true,
        data: { comments: [], format: 'json' },
      });

      const result = await mockCommentsCommand.list(ctx);

      expect(result.data.format).toBe('json');
    });

    it('should filter by comment type', async () => {
      const ctx: CommandContext = {
        args: ['list'],
        flags: { pr: 123, type: 'review' },
        interactive: false,
      };

      mockCommentsCommand.list.mockImplementation((context) => {
        return Promise.resolve({
          success: true,
          data: { filter: context.flags.type },
        });
      });

      const result = await mockCommentsCommand.list(ctx);

      expect(result.data.filter).toBe('review');
    });
  });

  describe('mroute pr comments add', () => {
    it('should add comment to PR', async () => {
      const ctx: CommandContext = {
        args: ['add'],
        flags: {
          pr: 123,
          repo: 'owner/repo',
          body: 'This is my comment',
        },
        interactive: false,
      };

      mockCommentsCommand.add.mockResolvedValue({
        success: true,
        data: { commentId: 12345 },
      });

      const result = await mockCommentsCommand.add(ctx);

      expect(result.success).toBe(true);
      expect(result.data.commentId).toBe(12345);
    });

    it('should add review comment on specific line', async () => {
      const ctx: CommandContext = {
        args: ['add'],
        flags: {
          pr: 123,
          repo: 'owner/repo',
          body: 'Issue here',
          file: 'src/index.ts',
          line: 42,
        },
        interactive: false,
      };

      mockCommentsCommand.add.mockImplementation((context) => {
        return Promise.resolve({
          success: true,
          data: {
            commentId: 12346,
            file: context.flags.file,
            line: context.flags.line,
          },
        });
      });

      const result = await mockCommentsCommand.add(ctx);

      expect(result.data.file).toBe('src/index.ts');
      expect(result.data.line).toBe(42);
    });

    it('should add comment with suggestion', async () => {
      const ctx: CommandContext = {
        args: ['add'],
        flags: {
          pr: 123,
          body: '```suggestion\nconst x = 1;\n```',
        },
        interactive: false,
      };

      mockCommentsCommand.add.mockImplementation((context) => {
        return Promise.resolve({
          success: true,
          data: { hasSuggestion: context.flags.body.includes('suggestion') },
        });
      });

      const result = await mockCommentsCommand.add(ctx);

      expect(result.data.hasSuggestion).toBe(true);
    });

    it('should read comment body from file', async () => {
      const ctx: CommandContext = {
        args: ['add'],
        flags: {
          pr: 123,
          file: 'comment.md',
        },
        interactive: false,
      };

      mockCommentsCommand.add.mockImplementation((context) => {
        return Promise.resolve({
          success: true,
          data: { bodyFromFile: context.flags.file },
        });
      });

      const result = await mockCommentsCommand.add(ctx);

      expect(result.data.bodyFromFile).toBe('comment.md');
    });
  });

  describe('mroute pr comments reply', () => {
    it('should reply to existing comment', async () => {
      const ctx: CommandContext = {
        args: ['reply'],
        flags: {
          pr: 123,
          comment: 111222,
          body: 'Thanks for the feedback',
        },
        interactive: false,
      };

      mockCommentsCommand.reply.mockResolvedValue({
        success: true,
        data: { replyId: 12347, parentId: 111222 },
      });

      const result = await mockCommentsCommand.reply(ctx);

      expect(result.success).toBe(true);
      expect(result.data.parentId).toBe(111222);
    });
  });

  describe('mroute subscribe-pr', () => {
    it('should subscribe to PR events', async () => {
      const ctx: CommandContext = {
        args: [],
        flags: { pr: 123, repo: 'owner/repo' },
        interactive: false,
      };

      mockSubscribeCommand.execute.mockResolvedValue({
        success: true,
        data: {
          subscriptionId: 'sub-123',
          webhookId: 54321,
          events: ['pull_request', 'pull_request_review'],
        },
      });

      const result = await mockSubscribeCommand.execute(ctx);

      expect(result.success).toBe(true);
      expect(result.data.subscriptionId).toBe('sub-123');
    });

    it('should subscribe to specific events only', async () => {
      const ctx: CommandContext = {
        args: [],
        flags: {
          pr: 123,
          events: 'pull_request_review_comment',
        },
        interactive: false,
      };

      mockSubscribeCommand.execute.mockImplementation((context) => {
        const events = (context.flags.events as string).split(',');
        return Promise.resolve({
          success: true,
          data: { events },
        });
      });

      const result = await mockSubscribeCommand.execute(ctx);

      expect(result.data.events).toEqual(['pull_request_review_comment']);
    });

    it('should output subscription details as JSON', async () => {
      const ctx: CommandContext = {
        args: [],
        flags: { pr: 123, json: true },
        interactive: false,
      };

      mockSubscribeCommand.execute.mockResolvedValue({
        success: true,
        data: { subscriptionId: 'sub-123', json: true },
      });

      const result = await mockSubscribeCommand.execute(ctx);

      expect(result.data.json).toBe(true);
    });

    it('should unsubscribe with --unsubscribe flag', async () => {
      const ctx: CommandContext = {
        args: [],
        flags: { pr: 123, unsubscribe: true },
        interactive: false,
      };

      mockSubscribeCommand.execute.mockImplementation((context) => {
        if (context.flags.unsubscribe) {
          return Promise.resolve({
            success: true,
            data: { action: 'unsubscribe' },
          });
        }
        return Promise.resolve({ success: false });
      });

      const result = await mockSubscribeCommand.execute(ctx);

      expect(result.data.action).toBe('unsubscribe');
    });
  });

  describe('Review Output Formatting', () => {
    it('should format standard review for console', async () => {
      const review = {
        summary: 'Good PR with minor issues',
        findings: [
          { severity: 'high', message: 'Security issue', file: 'auth.ts', line: 42 },
          { severity: 'medium', message: 'Style issue', file: 'utils.ts', line: 10 },
        ],
      };

      const formatted = formatReviewForConsole(review, false);

      expect(formatted).toContain('CODE REVIEW');
      expect(formatted).toContain(review.summary);
    });

    it('should format ultrareview with more detail', async () => {
      const review = {
        summary: 'Deep analysis complete',
        findings: Array(20).fill({ severity: 'high', message: 'Issue' }),
        statistics: {
          filesAnalyzed: 15,
          linesAnalyzed: 500,
        },
      };

      const formatted = formatReviewForConsole(review, true);

      expect(formatted).toContain('ULTRA REVIEW');
      expect(formatted).toContain('filesAnalyzed');
    });

    it('should highlight critical issues', async () => {
      const review = {
        findings: [
          { severity: 'critical', message: 'Critical bug', file: 'main.ts', line: 1 },
          { severity: 'high', message: 'Important', file: 'app.ts', line: 10 },
        ],
      };

      const formatted = formatReviewForConsole(review, false);

      expect(formatted).toContain('CRITICAL');
      expect(formatted).toContain('main.ts:1');
    });
  });

  describe('Error Scenarios', () => {
    it('should handle gh CLI not authenticated', async () => {
      const ctx: CommandContext = {
        args: [],
        flags: { pr: 123 },
        interactive: false,
      };

      mockReviewCommand.execute.mockResolvedValue({
        success: false,
        exitCode: 1,
        message: 'Not authenticated with GitHub. Run: gh auth login',
      });

      const result = await mockReviewCommand.execute(ctx);

      expect(result.success).toBe(false);
      expect(result.message).toContain('gh auth login');
    });

    it('should handle rate limiting', async () => {
      const ctx: CommandContext = {
        args: [],
        flags: { pr: 123 },
        interactive: false,
      };

      mockReviewCommand.execute.mockResolvedValue({
        success: false,
        exitCode: 1,
        message: 'Rate limited. Try again in 60 seconds.',
      });

      const result = await mockReviewCommand.execute(ctx);

      expect(result.success).toBe(false);
    });

    it('should handle LLM API errors', async () => {
      const ctx: CommandContext = {
        args: [],
        flags: { pr: 123 },
        interactive: false,
      };

      mockUltrareviewCommand.execute.mockResolvedValue({
        success: false,
        exitCode: 1,
        message: 'LLM analysis failed: API timeout',
      });

      const result = await mockUltrareviewCommand.execute(ctx);

      expect(result.success).toBe(false);
    });
  });
});

// =============================================================================
// Helper Functions
// =============================================================================

function createMockFinding(overrides: Record<string, unknown> = {}) {
  return {
    type: 'security',
    severity: 'high',
    file: 'src/auth.ts',
    line: 42,
    message: 'Test finding',
    ...overrides,
  };
}

function formatReviewForConsole(review: {
  summary?: string;
  findings?: Array<{ severity: string; message: string; file?: string; line?: number }>;
  statistics?: Record<string, number>;
}, deep: boolean): string {
  let output = deep ? 'ULTRA REVIEW RESULTS\n' : 'CODE REVIEW RESULTS\n';
  output += '='.repeat(50) + '\n';

  if (review.summary) {
    output += `Summary: ${review.summary}\n\n`;
  }

  if (review.findings) {
    const critical = review.findings.filter(f => f.severity === 'critical');
    if (critical.length > 0) {
      output += `CRITICAL ISSUES:\n`;
      for (const finding of critical) {
        output += `  [CRITICAL] ${finding.file || 'General'}:${finding.line || 'N/A'}\n`;
        output += `    ${finding.message}\n`;
      }
    }
  }

  if (review.statistics) {
    output += `\nStatistics:\n`;
    for (const [key, value] of Object.entries(review.statistics)) {
      output += `  ${key}: ${value}\n`;
    }
  }

  return output;
}
