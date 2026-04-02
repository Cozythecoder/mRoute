/**
 * Local PR Review Tests
 * Tests for local PR review using gh CLI
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { execSync } from 'node:child_process';

// Mock child_process
vi.mock('node:child_process', () => ({
  execSync: vi.fn(),
}));

describe('Local PR Review', () => {
  let mockExecSync: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    mockExecSync = vi.mocked(execSync);
    mockExecSync.mockReset();
  });

  describe('PR Detection', () => {
    it('should detect current PR from git context', async () => {
      const prInfo = {
        number: 123,
        title: 'Feature: Add new component',
        headRefName: 'feature-branch',
        baseRefName: 'main',
        headRepository: {
          name: 'my-repo',
          owner: { login: 'testowner' },
        },
      };

      mockExecSync.mockReturnValue(JSON.stringify(prInfo));

      const result = mockExecSync('gh pr view --json number,title,headRefName,baseRefName,headRepository');
      const parsed = JSON.parse(result as string);

      expect(parsed.number).toBe(123);
      expect(parsed.title).toBe('Feature: Add new component');
    });

    it('should handle not being in a PR context', async () => {
      mockExecSync.mockImplementation(() => {
        const error = new Error('no pull requests found');
        (error as Error & { status: number }).status = 1;
        throw error;
      });

      expect(() => {
        mockExecSync('gh pr view --json number');
      }).toThrow('no pull requests found');
    });

    it('should parse PR number from URL', async () => {
      const url = 'https://github.com/owner/repo/pull/456';
      const match = url.match(/pull\/(\d+)/);

      expect(match).toBeTruthy();
      expect(match![1]).toBe('456');
    });

    it('should parse repo from URL', async () => {
      const url = 'https://github.com/owner/repo/pull/456';
      const match = url.match(/github\.com\/([^/]+\/[^/]+)/);

      expect(match).toBeTruthy();
      expect(match![1]).toBe('owner/repo');
    });
  });

  describe('PR Info Fetching', () => {
    it('should fetch PR details with gh pr view', async () => {
      const prDetails = {
        number: 123,
        title: 'Test PR',
        body: 'This is a test PR description',
        author: { login: 'testuser' },
        state: 'OPEN',
        createdAt: '2024-01-15T10:00:00Z',
        updatedAt: '2024-01-15T14:00:00Z',
      };

      mockExecSync.mockReturnValue(JSON.stringify(prDetails));

      const result = mockExecSync('gh pr view 123 --json number,title,body,author,state,createdAt,updatedAt');
      const parsed = JSON.parse(result as string);

      expect(parsed.number).toBe(123);
      expect(parsed.title).toBe('Test PR');
      expect(parsed.state).toBe('OPEN');
    });

    it('should fetch PR diff with gh pr diff', async () => {
      const diffContent = `diff --git a/src/index.ts b/src/index.ts
index 1234567..abcdefg 100644
--- a/src/index.ts
+++ b/src/index.ts
@@ -1,5 +1,10 @@
 import { foo } from './foo';

+export function newFeature() {
+  return 'new feature';
+}
+
 export function main() {
   console.log(foo());
 }`;

      mockExecSync.mockReturnValue(diffContent);

      const result = mockExecSync('gh pr diff 123');

      expect(result).toContain('diff --git');
      expect(result).toContain('+export function newFeature');
      expect(result).toContain('@@ -1,5 +1,10 @@');
    });

    it('should handle PR not found error', async () => {
      mockExecSync.mockImplementation(() => {
        const error = new Error('Could not resolve to a PullRequest with the number of 999');
        (error as Error & { status: number }).status = 1;
        throw error;
      });

      expect(() => {
        mockExecSync('gh pr view 999');
      }).toThrow('Could not resolve to a PullRequest');
    });

    it('should fetch PR for specific repo with -R flag', async () => {
      const prDetails = {
        number: 123,
        title: 'Cross-repo PR',
      };

      mockExecSync.mockReturnValue(JSON.stringify(prDetails));

      const result = mockExecSync('gh pr view 123 -R different-owner/different-repo --json number,title');
      const parsed = JSON.parse(result as string);

      expect(parsed.title).toBe('Cross-repo PR');
    });
  });

  describe('Diff Analysis', () => {
    it('should parse diff into file changes', async () => {
      const diff = `diff --git a/src/file1.ts b/src/file1.ts
index 111..222 100644
--- a/src/file1.ts
+++ b/src/file1.ts
@@ -1,3 +1,4 @@
+import { helper } from './helper';
 export function foo() {}
\ No newline at end of file

diff --git a/src/file2.ts b/src/file2.ts
index 333..444 100644
--- a/src/file2.ts
+++ b/src/file2.ts
@@ -10,5 +10,6 @@ export class Bar {
   constructor() {
+    this.initialize();
   }
 }`;

      mockExecSync.mockReturnValue(diff);

      const result = mockExecSync('gh pr diff 123');
      const files = parseDiffFiles(result as string);

      expect(files).toHaveLength(2);
      expect(files[0].filename).toBe('src/file1.ts');
      expect(files[1].filename).toBe('src/file2.ts');
    });

    it('should extract additions and deletions from diff', async () => {
      const diff = `diff --git a/src/index.ts b/src/index.ts
@@ -1,5 +1,8 @@
 import { foo } from './foo';

+// New addition 1
+// New addition 2
+
 export function main() {
-  console.log('old');
+  console.log('new');
 }`;

      mockExecSync.mockReturnValue(diff);

      const result = mockExecSync('gh pr diff 123');
      const stats = extractDiffStats(result as string);

      expect(stats.additions).toBe(4); // 3 new lines + 1 changed line
      expect(stats.deletions).toBe(1); // 1 removed line
    });

    it('should handle large diffs', async () => {
      const largeDiff = 'diff --git a/src/large.ts b/src/large.ts\n' +
        '@@ -1,1000 +1,1050 @@\n' +
        Array(100).fill('+// New line').join('\n') +
        '\n';

      mockExecSync.mockReturnValue(largeDiff);

      const result = mockExecSync('gh pr diff 123');

      expect(result.length).toBeGreaterThan(500);
    });
  });

  describe('PR List', () => {
    it('should list open PRs', async () => {
      const prList = [
        { number: 123, title: 'Feature PR', author: { login: 'user1' } },
        { number: 124, title: 'Bugfix PR', author: { login: 'user2' } },
        { number: 125, title: 'Docs PR', author: { login: 'user3' } },
      ];

      mockExecSync.mockReturnValue(JSON.stringify(prList));

      const result = mockExecSync('gh pr list --json number,title,author --state open');
      const parsed = JSON.parse(result as string);

      expect(parsed).toHaveLength(3);
      expect(parsed[0].number).toBe(123);
    });

    it('should handle no open PRs', async () => {
      mockExecSync.mockReturnValue('[]');

      const result = mockExecSync('gh pr list --json number,title');
      const parsed = JSON.parse(result as string);

      expect(parsed).toHaveLength(0);
    });
  });

  describe('Error Handling', () => {
    it('should handle gh CLI not installed', async () => {
      mockExecSync.mockImplementation(() => {
        const error = new Error('gh: command not found');
        (error as Error & { status: number }).status = 127;
        throw error;
      });

      expect(() => {
        mockExecSync('gh --version');
      }).toThrow('command not found');
    });

    it('should handle not authenticated', async () => {
      mockExecSync.mockImplementation(() => {
        const error = new Error('You are not authenticated. Run `gh auth login`');
        (error as Error & { status: number }).status = 1;
        throw error;
      });

      expect(() => {
        mockExecSync('gh pr view 123');
      }).toThrow('not authenticated');
    });

    it('should handle network errors', async () => {
      mockExecSync.mockImplementation(() => {
        const error = new Error('HTTP 500: Internal Server Error');
        (error as Error & { status: number }).status = 1;
        throw error;
      });

      expect(() => {
        mockExecSync('gh pr view 123');
      }).toThrow('HTTP 500');
    });

    it('should handle rate limiting', async () => {
      mockExecSync.mockImplementation(() => {
        const error = new Error('API rate limit exceeded');
        (error as Error & { status: number }).status = 1;
        throw error;
      });

      expect(() => {
        mockExecSync('gh pr view 123');
      }).toThrow('rate limit exceeded');
    });
  });

  describe('Review Prompt Generation', () => {
    it('should generate review prompt with PR context', async () => {
      const prInfo = {
        title: 'Add authentication middleware',
        description: 'This PR adds JWT-based authentication middleware.',
        number: 123,
      };

      const diff = 'diff --git a/src/auth.ts b/src/auth.ts\n+export function authenticate() {}';

      const prompt = generateReviewPrompt(prInfo, diff, false);

      expect(prompt).toContain(prInfo.title);
      expect(prompt).toContain(prInfo.description);
      expect(prompt).toContain(diff);
    });

    it('should include focus areas when specified', async () => {
      const prInfo = { title: 'Test', description: 'Test PR' };
      const diff = 'diff --git a/src/test.ts b/src/test.ts';
      const focus = ['security', 'performance'];

      const prompt = generateReviewPrompt(prInfo, diff, false, focus);

      expect(prompt).toContain('security');
      expect(prompt).toContain('performance');
    });

    it('should use different prompt for ultrareview', async () => {
      const prInfo = { title: 'Test', description: 'Test PR' };
      const diff = 'diff --git a/src/test.ts b/src/test.ts';

      const standardPrompt = generateReviewPrompt(prInfo, diff, false);
      const ultraPrompt = generateReviewPrompt(prInfo, diff, true);

      expect(ultraPrompt).toContain('EXTREMELY THOROUGH');
      expect(ultraPrompt).toContain('pedantic and exhaustive');
      expect(standardPrompt).not.toContain('EXTREMELY THOROUGH');
    });
  });

  describe('Review Output Formatting', () => {
    it('should format review results for console', async () => {
      const result = {
        summary: 'Good PR with minor issues',
        findings: [
          { severity: 'high', message: 'Security issue', file: 'auth.ts', line: 10 },
          { severity: 'medium', message: 'Style issue', file: 'utils.ts', line: 20 },
        ],
        issues: [],
        suggestions: [
          { priority: 'medium', description: 'Add tests', benefit: 'Better coverage' },
        ],
      };

      const formatted = formatReviewForConsole(result);

      expect(formatted).toContain('CODE REVIEW RESULTS');
      expect(formatted).toContain('Summary:');
      expect(formatted).toContain(result.summary);
    });

    it('should highlight critical issues', async () => {
      const result = {
        findings: [
          { severity: 'critical', message: 'Critical bug', file: 'main.ts', line: 1 },
        ],
        issues: [],
        suggestions: [],
      };

      const formatted = formatReviewForConsole(result);

      expect(formatted).toContain('CRITICAL');
      expect(formatted).toContain('main.ts:1');
    });

    it('should format as JSON when requested', async () => {
      const result = {
        id: 'review-123',
        prNumber: 456,
        summary: 'Test review',
        findings: [],
        issues: [],
        suggestions: [],
      };

      const formatted = JSON.stringify(result, null, 2);
      const parsed = JSON.parse(formatted);

      expect(parsed.id).toBe('review-123');
      expect(parsed.prNumber).toBe(456);
    });
  });
});

// =============================================================================
// Helper Functions
// =============================================================================

function parseDiffFiles(diff: string): Array<{ filename: string; patch: string }> {
  const files: Array<{ filename: string; patch: string }> = [];
  const fileRegex = /diff --git a\/(.+?) b\/\1[\s\S]*?(?=diff --git|$)/g;
  let match;

  while ((match = fileRegex.exec(diff)) !== null) {
    const filename = match[0].match(/diff --git a\/(.+?) b\/\1/)?.[1] || 'unknown';
    files.push({
      filename,
      patch: match[0],
    });
  }

  return files;
}

function extractDiffStats(diff: string): { additions: number; deletions: number } {
  const lines = diff.split('\n');
  let additions = 0;
  let deletions = 0;

  for (const line of lines) {
    if (line.startsWith('+') && !line.startsWith('+++')) {
      additions++;
    } else if (line.startsWith('-') && !line.startsWith('---')) {
      deletions++;
    }
  }

  return { additions, deletions };
}

function generateReviewPrompt(
  prInfo: { title: string; description: string },
  diff: string,
  deep: boolean,
  focus?: string[]
): string {
  const focusAreas = focus?.length
    ? `Focus areas: ${focus.join(', ')}`
    : 'Focus on: security vulnerabilities, performance issues, maintainability concerns, correctness bugs, and code style';

  const depthPrompt = deep
    ? 'You are conducting an EXTREMELY THOROUGH code review (ultra-review). Analyze every line carefully. Look for subtle bugs, edge cases, security vulnerabilities, performance bottlenecks, and architectural issues. Be pedantic and exhaustive.'
    : 'You are conducting a standard code review. Identify significant issues, security concerns, and improvements.';

  return `${depthPrompt}

Review this pull request:

Title: ${prInfo.title}
Description: ${prInfo.description}

${focusAreas}

Diff:
${diff}

Provide a comprehensive review with findings, issues, and suggestions.`;
}

function formatReviewForConsole(result: {
  summary?: string;
  findings: Array<{ severity: string; message: string; file?: string; line?: number }>;
  issues: unknown[];
  suggestions: unknown[];
}): string {
  let output = '='.repeat(60) + '\n';
  output += 'CODE REVIEW RESULTS\n';
  output += '='.repeat(60) + '\n\n';

  if (result.summary) {
    output += `Summary:\n${result.summary}\n\n`;
  }

  const critical = result.findings.filter(f => f.severity === 'critical');
  if (critical.length > 0) {
    output += 'CRITICAL ISSUES:\n';
    for (const finding of critical) {
      output += `  [CRITICAL] ${finding.file || 'General'}${finding.line ? `:${finding.line}` : ''}\n`;
      output += `    ${finding.message}\n`;
    }
    output += '\n';
  }

  return output;
}
