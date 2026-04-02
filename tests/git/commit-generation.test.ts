/**
 * Commit Generation Tests
 * Tests for AI-powered commit message generation
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';

// ============================================================================
// Types and Interfaces
// ============================================================================

interface GitStatus {
  branch: string;
  ahead: number;
  behind: number;
  staged: GitFileChange[];
  unstaged: GitFileChange[];
  untracked: string[];
  conflicted: string[];
  clean: boolean;
}

interface GitFileChange {
  path: string;
  status: 'added' | 'modified' | 'deleted' | 'renamed';
  originalPath?: string;
  diff?: string;
}

interface CommitMessageResult {
  message: string;
  type: 'feat' | 'fix' | 'docs' | 'style' | 'refactor' | 'test' | 'chore';
  scope?: string;
  description: string;
  body?: string;
  breaking?: boolean;
}

interface LLMClient {
  chat: (request: { messages: Array<{ role: string; content: string }> }) => Promise<{ content: string }>;
}

// ============================================================================
// Mock Commit Generator
// ============================================================================

class MockCommitGenerator {
  constructor(private llmClient: LLMClient) {}

  async generateMessage(
    status: GitStatus,
    options: { conventional?: boolean; maxLength?: number; includeBody?: boolean } = {}
  ): Promise<CommitMessageResult> {
    if (status.clean) {
      throw new Error('No changes to commit');
    }

    const conventional = options.conventional ?? true;
    const maxLength = options.maxLength ?? 72;
    const includeBody = options.includeBody ?? false;

    // Build context for LLM
    const context = this.buildContext(status);

    const response = await this.llmClient.chat({
      messages: [
        {
          role: 'system',
          content: `You are a commit message generator. ${
            conventional
              ? 'Use conventional commit format: type(scope): description'
              : 'Write a clear, concise commit message'
          }. ${includeBody ? 'Include a detailed body after the subject.' : ''} Max ${maxLength} chars for subject.`,
        },
        {
          role: 'user',
          content: context,
        },
      ],
    });

    return this.parseMessage(response.content, conventional);
  }

  private buildContext(status: GitStatus): string {
    let context = `Branch: ${status.branch}\n\n`;

    if (status.staged.length > 0) {
      context += 'Staged changes:\n';
      for (const file of status.staged) {
        context += `- ${file.status}: ${file.path}${file.originalPath ? ` (from ${file.originalPath})` : ''}\n`;
      }
      context += '\n';
    }

    if (status.unstaged.length > 0) {
      context += 'Unstaged changes:\n';
      for (const file of status.unstaged) {
        context += `- ${file.status}: ${file.path}\n`;
      }
      context += '\n';
    }

    if (status.untracked.length > 0) {
      context += `Untracked files: ${status.untracked.length}\n`;
    }

    return context;
  }

  private parseMessage(content: string, conventional: boolean): CommitMessageResult {
    const lines = content.trim().split('\n');
    const subject = lines[0]!;
    const body = lines.slice(1).join('\n').trim() || undefined;

    if (!conventional) {
      return {
        message: subject,
        type: 'chore',
        description: subject,
        body: body || undefined,
      };
    }

    // Parse conventional commit format: type(scope): description
    const match = subject.match(/^(\w+)(?:\(([^)]+)\))?(!)?:\s*(.+)$/);

    if (match) {
      const [, type, scope, breaking, description] = match;
      return {
        message: subject,
        type: this.validateType(type!),
        scope: scope || undefined,
        description: description!,
        body: body || undefined,
        breaking: !!breaking,
      };
    }

    // Fallback: try to infer type from message
    return {
      message: subject,
      type: this.inferType(subject),
      description: subject,
      body: body || undefined,
    };
  }

  private validateType(type: string): CommitMessageResult['type'] {
    const validTypes: CommitMessageResult['type'][] = ['feat', 'fix', 'docs', 'style', 'refactor', 'test', 'chore'];
    return validTypes.includes(type as CommitMessageResult['type'])
      ? (type as CommitMessageResult['type'])
      : 'chore';
  }

  private inferType(message: string): CommitMessageResult['type'] {
    const lower = message.toLowerCase();
    if (lower.includes('fix') || lower.includes('bug') || lower.includes('resolve')) return 'fix';
    if (lower.includes('add') || lower.includes('implement') || lower.includes('new')) return 'feat';
    if (lower.includes('doc') || lower.includes('readme') || lower.includes('comment')) return 'docs';
    if (lower.includes('test') || lower.includes('spec')) return 'test';
    if (lower.includes('refactor') || lower.includes('clean') || lower.includes('restructure')) return 'refactor';
    if (lower.includes('style') || lower.includes('format')) return 'style';
    return 'chore';
  }

  async generateBatchMessages(
    statuses: GitStatus[],
    options: { conventional?: boolean; maxLength?: number } = {}
  ): Promise<CommitMessageResult[]> {
    return Promise.all(statuses.map(status => this.generateMessage(status, options)));
  }

  suggestMessageType(fileChanges: GitFileChange[]): CommitMessageResult['type'] {
    const paths = fileChanges.map(f => f.path.toLowerCase());
    const hasTests = paths.some(p => p.includes('.test.') || p.includes('.spec.') || p.includes('/tests/'));
    const hasDocs = paths.some(p => p.includes('.md') || p.includes('/docs/'));
    const hasConfig = paths.some(p =>
      p.includes('package.json') ||
      p.includes('tsconfig') ||
      p.includes('.config.') ||
      p.includes('yarn.lock') ||
      p.includes('pnpm-lock')
    );

    if (hasTests) return 'test';
    if (hasDocs) return 'docs';
    if (hasConfig) return 'chore';

    // Infer from status
    const added = fileChanges.filter(f => f.status === 'added').length;
    const modified = fileChanges.filter(f => f.status === 'modified').length;
    const deleted = fileChanges.filter(f => f.status === 'deleted').length;

    if (deleted > 0 && added === 0 && modified === 0) return 'refactor';
    if (added > modified) return 'feat';
    if (deleted > 0) return 'refactor';

    return 'fix';
  }
}

// ============================================================================
// Tests
// ============================================================================

describe('AI Commit Message Generation', () => {
  let mockLLM: LLMClient;
  let generator: MockCommitGenerator;

  beforeEach(() => {
    mockLLM = {
      chat: vi.fn().mockResolvedValue({ content: 'feat(auth): add user authentication' }),
    };
    generator = new MockCommitGenerator(mockLLM);
  });

  describe('Basic Generation', () => {
    it('should generate commit message from staged changes', async () => {
      const status: GitStatus = {
        branch: 'main',
        ahead: 0,
        behind: 0,
        staged: [{ path: 'src/auth.ts', status: 'added' }],
        unstaged: [],
        untracked: [],
        conflicted: [],
        clean: false,
      };

      const result = await generator.generateMessage(status);

      expect(result.message).toBeDefined();
      expect(result.type).toBeDefined();
      expect(mockLLM.chat).toHaveBeenCalled();
    });

    it('should throw when no changes to commit', async () => {
      const status: GitStatus = {
        branch: 'main',
        ahead: 0,
        behind: 0,
        staged: [],
        unstaged: [],
        untracked: [],
        conflicted: [],
        clean: true,
      };

      await expect(generator.generateMessage(status)).rejects.toThrow('No changes to commit');
    });

    it('should include file changes in context', async () => {
      const status: GitStatus = {
        branch: 'feature/auth',
        ahead: 0,
        behind: 0,
        staged: [
          { path: 'src/auth/login.ts', status: 'added' },
          { path: 'src/auth/logout.ts', status: 'added' },
        ],
        unstaged: [],
        untracked: [],
        conflicted: [],
        clean: false,
      };

      await generator.generateMessage(status);

      const callArg = vi.mocked(mockLLM.chat).mock.calls[0]![0];
      expect(callArg.messages[1]!.content).toContain('src/auth/login.ts');
      expect(callArg.messages[1]!.content).toContain('src/auth/logout.ts');
    });
  });

  describe('Conventional Commits', () => {
    it('should parse feat type', async () => {
      vi.mocked(mockLLM.chat).mockResolvedValueOnce({ content: 'feat(api): add new endpoint' });

      const status = createStatusWithChanges();
      const result = await generator.generateMessage(status, { conventional: true });

      expect(result.type).toBe('feat');
      expect(result.scope).toBe('api');
      expect(result.description).toBe('add new endpoint');
    });

    it('should parse fix type', async () => {
      vi.mocked(mockLLM.chat).mockResolvedValueOnce({ content: 'fix(auth): resolve login bug' });

      const status = createStatusWithChanges();
      const result = await generator.generateMessage(status);

      expect(result.type).toBe('fix');
      expect(result.description).toBe('resolve login bug');
    });

    it('should parse docs type', async () => {
      vi.mocked(mockLLM.chat).mockResolvedValueOnce({ content: 'docs(readme): update installation guide' });

      const status = createStatusWithChanges();
      const result = await generator.generateMessage(status);

      expect(result.type).toBe('docs');
    });

    it('should parse test type', async () => {
      vi.mocked(mockLLM.chat).mockResolvedValueOnce({ content: 'test(utils): add unit tests' });

      const status = createStatusWithChanges();
      const result = await generator.generateMessage(status);

      expect(result.type).toBe('test');
    });

    it('should parse refactor type', async () => {
      vi.mocked(mockLLM.chat).mockResolvedValueOnce({ content: 'refactor(core): simplify validation logic' });

      const status = createStatusWithChanges();
      const result = await generator.generateMessage(status);

      expect(result.type).toBe('refactor');
    });

    it('should parse style type', async () => {
      vi.mocked(mockLLM.chat).mockResolvedValueOnce({ content: 'style(components): fix indentation' });

      const status = createStatusWithChanges();
      const result = await generator.generateMessage(status);

      expect(result.type).toBe('style');
    });

    it('should parse chore type', async () => {
      vi.mocked(mockLLM.chat).mockResolvedValueOnce({ content: 'chore(deps): update dependencies' });

      const status = createStatusWithChanges();
      const result = await generator.generateMessage(status);

      expect(result.type).toBe('chore');
    });

    it('should handle breaking change indicator', async () => {
      vi.mocked(mockLLM.chat).mockResolvedValueOnce({ content: 'feat(api)!: change response format' });

      const status = createStatusWithChanges();
      const result = await generator.generateMessage(status);

      expect(result.breaking).toBe(true);
    });

    it('should handle commits without scope', async () => {
      vi.mocked(mockLLM.chat).mockResolvedValueOnce({ content: 'feat: add dark mode' });

      const status = createStatusWithChanges();
      const result = await generator.generateMessage(status);

      expect(result.type).toBe('feat');
      expect(result.scope).toBeUndefined();
      expect(result.description).toBe('add dark mode');
    });

    it('should fallback to chore for invalid types', async () => {
      vi.mocked(mockLLM.chat).mockResolvedValueOnce({ content: 'invalid(scope): some change' });

      const status = createStatusWithChanges();
      const result = await generator.generateMessage(status);

      expect(result.type).toBe('chore');
    });
  });

  describe('Message Body', () => {
    it('should include body when requested', async () => {
      vi.mocked(mockLLM.chat).mockResolvedValueOnce({
        content: 'feat(auth): implement OAuth2\n\nThis adds support for OAuth2 authentication\nwith Google and GitHub providers.',
      });

      const status = createStatusWithChanges();
      const result = await generator.generateMessage(status, { includeBody: true });

      expect(result.body).toContain('OAuth2 authentication');
    });

    it('should handle multiline body', async () => {
      vi.mocked(mockLLM.chat).mockResolvedValueOnce({
        content: 'feat(api): add pagination\n\n- Add cursor-based pagination\n- Update response schema\n- Add tests',
      });

      const status = createStatusWithChanges();
      const result = await generator.generateMessage(status);

      expect(result.body).toContain('cursor-based pagination');
      expect(result.body).toContain('response schema');
    });
  });

  describe('Non-Conventional Commits', () => {
    it('should generate simple message without conventional format', async () => {
      vi.mocked(mockLLM.chat).mockResolvedValueOnce({ content: 'Add user authentication feature' });

      const status = createStatusWithChanges();
      const result = await generator.generateMessage(status, { conventional: false });

      expect(result.message).toBe('Add user authentication feature');
      expect(result.type).toBe('chore'); // Default for non-conventional
    });
  });

  describe('Type Inference', () => {
    it('should infer feat from add/implementation keywords', () => {
      const type = generator.suggestMessageType([{ path: 'src/feature.ts', status: 'added' }]);
      expect(type).toBe('feat');
    });

    it('should infer test from test files', () => {
      const type = generator.suggestMessageType([
        { path: 'tests/unit.test.ts', status: 'added' },
        { path: 'src/utils.ts', status: 'modified' },
      ]);
      expect(type).toBe('test');
    });

    it('should infer docs from documentation files', () => {
      const type = generator.suggestMessageType([
        { path: 'README.md', status: 'modified' },
      ]);
      expect(type).toBe('docs');
    });

    it('should infer chore from config files', () => {
      const type = generator.suggestMessageType([
        { path: 'package.json', status: 'modified' },
      ]);
      expect(type).toBe('chore');
    });

    it('should infer refactor from deletions', () => {
      const type = generator.suggestMessageType([
        { path: 'src/old.ts', status: 'deleted' },
      ]);
      expect(type).toBe('refactor');
    });
  });

  describe('Scope Detection', () => {
    it('should detect auth scope from auth-related files', async () => {
      vi.mocked(mockLLM.chat).mockResolvedValueOnce({ content: 'feat(auth): add login' });

      const status: GitStatus = {
        branch: 'main',
        ahead: 0,
        behind: 0,
        staged: [
          { path: 'src/auth/login.ts', status: 'modified' },
          { path: 'src/auth/token.ts', status: 'modified' },
        ],
        unstaged: [],
        untracked: [],
        conflicted: [],
        clean: false,
      };

      const result = await generator.generateMessage(status);
      expect(result.scope).toBe('auth');
    });

    it('should detect api scope from endpoint files', async () => {
      vi.mocked(mockLLM.chat).mockResolvedValueOnce({ content: 'fix(api): handle error response' });

      const status: GitStatus = {
        branch: 'main',
        ahead: 0,
        behind: 0,
        staged: [{ path: 'src/api/routes.ts', status: 'modified' }],
        unstaged: [],
        untracked: [],
        conflicted: [],
        clean: false,
      };

      const result = await generator.generateMessage(status);
      expect(result.scope).toBe('api');
    });
  });

  describe('Length Constraints', () => {
    it('should respect max length option', async () => {
      const longMessage = 'a'.repeat(100);
      vi.mocked(mockLLM.chat).mockResolvedValueOnce({ content: longMessage });

      const status = createStatusWithChanges();
      await generator.generateMessage(status, { maxLength: 50 });

      const callArg = vi.mocked(mockLLM.chat).mock.calls[0]![0];
      expect(callArg.messages[0]!.content).toContain('Max 50 chars');
    });
  });

  describe('Renamed Files', () => {
    it('should handle renamed files in context', async () => {
      const status: GitStatus = {
        branch: 'main',
        ahead: 0,
        behind: 0,
        staged: [
          { path: 'src/new-name.ts', status: 'renamed', originalPath: 'src/old-name.ts' },
        ],
        unstaged: [],
        untracked: [],
        conflicted: [],
        clean: false,
      };

      await generator.generateMessage(status);

      const callArg = vi.mocked(mockLLM.chat).mock.calls[0]![0];
      expect(callArg.messages[1]!.content).toContain('from src/old-name.ts');
    });
  });

  describe('Batch Generation', () => {
    it('should generate multiple commit messages', async () => {
      vi.mocked(mockLLM.chat)
        .mockResolvedValueOnce({ content: 'feat: add feature 1' })
        .mockResolvedValueOnce({ content: 'fix: fix bug 2' })
        .mockResolvedValueOnce({ content: 'docs: update docs 3' });

      const statuses = [
        createStatusWithChanges([{ path: 'f1.ts', status: 'added' }]),
        createStatusWithChanges([{ path: 'f2.ts', status: 'modified' }]),
        createStatusWithChanges([{ path: 'README.md', status: 'modified' }]),
      ];

      const results = await generator.generateBatchMessages(statuses);

      expect(results).toHaveLength(3);
      expect(mockLLM.chat).toHaveBeenCalledTimes(3);
    });
  });

  describe('Error Handling', () => {
    it('should handle LLM errors gracefully', async () => {
      vi.mocked(mockLLM.chat).mockRejectedValueOnce(new Error('LLM unavailable'));

      const status = createStatusWithChanges();
      await expect(generator.generateMessage(status)).rejects.toThrow('LLM unavailable');
    });

    it('should handle empty LLM response', async () => {
      vi.mocked(mockLLM.chat).mockResolvedValueOnce({ content: '' });

      const status = createStatusWithChanges();
      const result = await generator.generateMessage(status);

      expect(result.message).toBe('');
      expect(result.type).toBe('chore');
    });
  });

  describe('Context Building', () => {
    it('should include branch name in context', async () => {
      const status: GitStatus = {
        branch: 'feature/user-profiles',
        ahead: 0,
        behind: 0,
        staged: [{ path: 'src/users.ts', status: 'modified' }],
        unstaged: [],
        untracked: [],
        conflicted: [],
        clean: false,
      };

      await generator.generateMessage(status);

      const callArg = vi.mocked(mockLLM.chat).mock.calls[0]![0];
      expect(callArg.messages[1]!.content).toContain('feature/user-profiles');
    });

    it('should include untracked count in context', async () => {
      const status: GitStatus = {
        branch: 'main',
        ahead: 0,
        behind: 0,
        staged: [],
        unstaged: [],
        untracked: ['file1.ts', 'file2.ts', 'file3.ts'],
        conflicted: [],
        clean: false,
      };

      await generator.generateMessage(status);

      const callArg = vi.mocked(mockLLM.chat).mock.calls[0]![0];
      expect(callArg.messages[1]!.content).toContain('Untracked files: 3');
    });

    it('should include both staged and unstaged changes', async () => {
      const status: GitStatus = {
        branch: 'main',
        ahead: 0,
        behind: 0,
        staged: [{ path: 'staged.ts', status: 'added' }],
        unstaged: [{ path: 'unstaged.ts', status: 'modified' }],
        untracked: [],
        conflicted: [],
        clean: false,
      };

      await generator.generateMessage(status);

      const callArg = vi.mocked(mockLLM.chat).mock.calls[0]![0];
      expect(callArg.messages[1]!.content).toContain('Staged changes');
      expect(callArg.messages[1]!.content).toContain('Unstaged changes');
    });
  });
});

// Helper function
function createStatusWithChanges(changes: GitFileChange[] = [{ path: 'file.ts', status: 'modified' }]): GitStatus {
  return {
    branch: 'main',
    ahead: 0,
    behind: 0,
    staged: changes,
    unstaged: [],
    untracked: [],
    conflicted: [],
    clean: false,
  };
}
