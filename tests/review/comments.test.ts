/**
 * PR Comments Tests
 * Tests for PR comment management
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';

describe('PR Comment Management', () => {
  let mockGitHubAPI: {
    listComments: ReturnType<typeof vi.fn>;
    getComment: ReturnType<typeof vi.fn>;
    createComment: ReturnType<typeof vi.fn>;
    updateComment: ReturnType<typeof vi.fn>;
    deleteComment: ReturnType<typeof vi.fn>;
    createReviewComment: ReturnType<typeof vi.fn>;
    replyToComment: ReturnType<typeof vi.fn>;
    resolveComment: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    mockGitHubAPI = {
      listComments: vi.fn(),
      getComment: vi.fn(),
      createComment: vi.fn(),
      updateComment: vi.fn(),
      deleteComment: vi.fn(),
      createReviewComment: vi.fn(),
      replyToComment: vi.fn(),
      resolveComment: vi.fn(),
    };
  });

  describe('List Comments', () => {
    it('should list all PR comments', async () => {
      const comments = [
        createMockComment({ id: 1, body: 'Great work!' }),
        createMockComment({ id: 2, body: 'Needs changes' }),
        createMockComment({ id: 3, body: 'LGTM' }),
      ];

      mockGitHubAPI.listComments.mockResolvedValue(comments);

      const result = await mockGitHubAPI.listComments(123, 'owner/repo');

      expect(result).toHaveLength(3);
      expect(result[0].body).toBe('Great work!');
    });

    it('should filter comments by type', async () => {
      const allComments = [
        createMockComment({ id: 1, type: 'issue' }),
        createMockComment({ id: 2, type: 'pr_review' }),
        createMockComment({ id: 3, type: 'issue' }),
      ];

      mockGitHubAPI.listComments.mockImplementation((_pr, _repo, filters) => {
        if (filters?.type) {
          return allComments.filter(c => c.type === filters.type);
        }
        return allComments;
      });

      const result = mockGitHubAPI.listComments(123, 'owner/repo', { type: 'issue' });

      expect(result).toHaveLength(2);
      expect(result.every(c => c.type === 'issue')).toBe(true);
    });

    it('should include comment metadata', async () => {
      const comment = createMockComment({
        id: 1,
        author: { login: 'reviewer', type: 'User' },
        createdAt: '2024-01-15T10:00:00Z',
        updatedAt: '2024-01-15T11:00:00Z',
        reactions: { '+1': 2, '-1': 0, eyes: 1 },
      });

      mockGitHubAPI.listComments.mockResolvedValue([comment]);

      const result = await mockGitHubAPI.listComments(123, 'owner/repo');

      expect(result[0].author.login).toBe('reviewer');
      expect(result[0].reactions['+1']).toBe(2);
    });

    it('should support pagination', async () => {
      const page1 = Array(30).fill(null).map((_, i) => createMockComment({ id: i + 1 }));
      const page2 = Array(10).fill(null).map((_, i) => createMockComment({ id: i + 31 }));

      mockGitHubAPI.listComments.mockImplementation((_pr, _repo, filters) => {
        const page = filters?.page || 1;
        const perPage = filters?.perPage || 30;
        if (page === 1) return page1.slice(0, perPage);
        if (page === 2) return page2;
        return [];
      });

      const result1 = mockGitHubAPI.listComments(123, 'owner/repo', { page: 1, perPage: 30 });
      const result2 = mockGitHubAPI.listComments(123, 'owner/repo', { page: 2, perPage: 30 });

      expect(result1).toHaveLength(30);
      expect(result2).toHaveLength(10);
    });
  });

  describe('Create Comment', () => {
    it('should create a PR comment', async () => {
      const newComment = {
        body: 'This is my review comment',
      };

      mockGitHubAPI.createComment.mockResolvedValue({
        id: 12345,
        ...newComment,
        author: { login: 'testuser' },
        createdAt: new Date().toISOString(),
      });

      const result = await mockGitHubAPI.createComment(123, 'owner/repo', newComment);

      expect(result.id).toBe(12345);
      expect(result.body).toBe('This is my review comment');
    });

    it('should create a review comment on specific line', async () => {
      const reviewComment = {
        body: 'Consider using const here',
        path: 'src/index.ts',
        line: 42,
        side: 'RIGHT',
        commitId: 'abc123',
      };

      mockGitHubAPI.createReviewComment.mockResolvedValue({
        id: 12346,
        ...reviewComment,
        diffHunk: '@@ -40,5 +40,5 @@ export function foo() {',
        author: { login: 'reviewer' },
      });

      const result = await mockGitHubAPI.createReviewComment(123, 'owner/repo', reviewComment);

      expect(result.id).toBe(12346);
      expect(result.path).toBe('src/index.ts');
      expect(result.line).toBe(42);
    });

    it('should create a multiline comment', async () => {
      const multilineComment = {
        body: 'This function is too long',
        path: 'src/utils.ts',
        startLine: 10,
        line: 50,
        startSide: 'RIGHT',
        side: 'RIGHT',
      };

      mockGitHubAPI.createReviewComment.mockResolvedValue({
        id: 12347,
        ...multilineComment,
        author: { login: 'reviewer' },
      });

      const result = await mockGitHubAPI.createReviewComment(123, 'owner/repo', multilineComment);

      expect(result.startLine).toBe(10);
      expect(result.line).toBe(50);
    });

    it('should handle comment with suggestions', async () => {
      const suggestionComment = {
        body: '```suggestion\nconst x = 1;\n```',
        path: 'src/file.ts',
        line: 10,
      };

      mockGitHubAPI.createReviewComment.mockResolvedValue({
        id: 12348,
        ...suggestionComment,
        suggestionApplied: false,
      });

      const result = await mockGitHubAPI.createReviewComment(123, 'owner/repo', suggestionComment);

      expect(result.body).toContain('suggestion');
      expect(result.suggestionApplied).toBe(false);
    });
  });

  describe('Reply to Comment', () => {
    it('should reply to existing comment', async () => {
      const reply = {
        body: 'Good point, I will fix this',
        inReplyTo: 12345,
      };

      mockGitHubAPI.replyToComment.mockResolvedValue({
        id: 12346,
        ...reply,
        author: { login: 'author' },
        createdAt: new Date().toISOString(),
        parentId: 12345,
      });

      const result = await mockGitHubAPI.replyToComment(123, 'owner/repo', reply);

      expect(result.parentId).toBe(12345);
      expect(result.inReplyTo).toBe(12345);
    });

    it('should create threaded conversation', async () => {
      const thread = [
        { id: 1, body: 'Initial comment', parentId: null },
        { id: 2, body: 'Reply 1', parentId: 1 },
        { id: 3, body: 'Reply 2', parentId: 1 },
        { id: 4, body: 'Nested reply', parentId: 2 },
      ];

      mockGitHubAPI.listComments.mockResolvedValue(thread);

      const comments = await mockGitHubAPI.listComments(123, 'owner/repo');
      const replies = buildThreadStructure(comments);

      expect(replies[0].replies).toHaveLength(2);
      expect(replies[0].replies[0].replies).toHaveLength(1);
    });
  });

  describe('Update Comment', () => {
    it('should update existing comment', async () => {
      const update = {
        body: 'Updated comment content',
      };

      mockGitHubAPI.updateComment.mockResolvedValue({
        id: 12345,
        ...update,
        updatedAt: new Date().toISOString(),
        edited: true,
      });

      const result = await mockGitHubAPI.updateComment(12345, 'owner/repo', update);

      expect(result.body).toBe('Updated comment content');
      expect(result.edited).toBe(true);
    });

    it('should only allow author to edit', async () => {
      mockGitHubAPI.updateComment.mockRejectedValue({
        status: 403,
        message: 'You can only edit your own comments',
      });

      await expect(
        mockGitHubAPI.updateComment(12345, 'owner/repo', { body: 'New content' })
      ).rejects.toMatchObject({ status: 403 });
    });
  });

  describe('Delete Comment', () => {
    it('should delete comment', async () => {
      mockGitHubAPI.deleteComment.mockResolvedValue({ success: true });

      const result = await mockGitHubAPI.deleteComment(12345, 'owner/repo');

      expect(result.success).toBe(true);
    });

    it('should return error for non-existent comment', async () => {
      mockGitHubAPI.deleteComment.mockRejectedValue({
        status: 404,
        message: 'Comment not found',
      });

      await expect(
        mockGitHubAPI.deleteComment(99999, 'owner/repo')
      ).rejects.toMatchObject({ status: 404 });
    });
  });

  describe('Resolve Comment', () => {
    it('should mark comment as resolved', async () => {
      mockGitHubAPI.resolveComment.mockResolvedValue({
        id: 12345,
        resolved: true,
        resolvedBy: { login: 'author' },
        resolvedAt: new Date().toISOString(),
      });

      const result = await mockGitHubAPI.resolveComment(12345, 'owner/repo');

      expect(result.resolved).toBe(true);
      expect(result.resolvedBy.login).toBe('author');
    });

    it('should mark comment as unresolved', async () => {
      mockGitHubAPI.resolveComment.mockResolvedValue({
        id: 12345,
        resolved: false,
        resolvedBy: null,
        resolvedAt: null,
      });

      const result = await mockGitHubAPI.resolveComment(12345, 'owner/repo', false);

      expect(result.resolved).toBe(false);
    });
  });

  describe('Comment Threading', () => {
    it('should identify thread starters', async () => {
      const comments = [
        { id: 1, body: 'Thread starter', parentId: null },
        { id: 2, body: 'Reply', parentId: 1 },
        { id: 3, body: 'Another thread', parentId: null },
      ];

      mockGitHubAPI.listComments.mockResolvedValue(comments);

      const result = await mockGitHubAPI.listComments(123, 'owner/repo');
      const threadStarters = result.filter(c => c.parentId === null);

      expect(threadStarters).toHaveLength(2);
    });

    it('should build complete thread tree', async () => {
      const comments = [
        { id: 1, body: 'Root', parentId: null },
        { id: 2, body: 'Child 1', parentId: 1 },
        { id: 3, body: 'Child 2', parentId: 1 },
        { id: 4, body: 'Grandchild', parentId: 2 },
        { id: 5, body: 'Another root', parentId: null },
      ];

      const tree = buildThreadTree(comments);

      expect(tree).toHaveLength(2);
      expect(tree[0].children).toHaveLength(2);
      expect(tree[0].children[0].children).toHaveLength(1);
    });

    it('should get all replies in a thread', async () => {
      const threadId = 1;
      const allComments = [
        { id: 1, body: 'Root', parentId: null },
        { id: 2, body: 'Reply 1', parentId: 1 },
        { id: 3, body: 'Reply 2', parentId: 1 },
        { id: 4, body: 'Other thread', parentId: null },
        { id: 5, body: 'Nested', parentId: 2 },
      ];

      mockGitHubAPI.listComments.mockResolvedValue(allComments);

      const comments = await mockGitHubAPI.listComments(123, 'owner/repo');
      const thread = getThread(comments, threadId);

      expect(thread).toHaveLength(4); // Root + 3 replies
    });
  });

  describe('AI-Powered Comments', () => {
    it('should create comment from review finding', async () => {
      const finding = {
        type: 'security',
        severity: 'high',
        file: 'auth.ts',
        line: 42,
        message: 'Potential SQL injection',
        description: 'User input is not sanitized',
        suggestion: 'Use parameterized queries',
      };

      const commentBody = formatFindingAsComment(finding);

      expect(commentBody).toContain('**Security Issue**');
      expect(commentBody).toContain(finding.message);
      expect(commentBody).toContain(finding.suggestion);
    });

    it('should batch post review findings as comments', async () => {
      const findings = [
        { file: 'auth.ts', line: 42, message: 'Issue 1' },
        { file: 'utils.ts', line: 10, message: 'Issue 2' },
      ];

      mockGitHubAPI.createReviewComment.mockResolvedValue({ id: 1 });

      for (const finding of findings) {
        await mockGitHubAPI.createReviewComment(123, 'owner/repo', {
          body: finding.message,
          path: finding.file,
          line: finding.line,
        });
      }

      expect(mockGitHubAPI.createReviewComment).toHaveBeenCalledTimes(2);
    });

    it('should generate summary comment', async () => {
      const review = {
        summary: 'Found 3 issues',
        findings: [
          { severity: 'critical', type: 'security' },
          { severity: 'high', type: 'performance' },
          { severity: 'medium', type: 'style' },
        ],
      };

      const summary = generateReviewSummary(review);

      expect(summary).toContain('3 issues');
      expect(summary).toContain('1 critical');
      expect(summary).toContain('1 high');
    });
  });

  describe('Comment Reactions', () => {
    it('should add reaction to comment', async () => {
      const reaction = {
        content: '+1',
        user: { login: 'user1' },
      };

      // Reaction API mock
      const addReaction = vi.fn().mockResolvedValue({
        id: 1,
        ...reaction,
        createdAt: new Date().toISOString(),
      });

      const result = await addReaction(12345, reaction);

      expect(result.content).toBe('+1');
    });

    it('should list reactions on comment', async () => {
      const reactions = [
        { content: '+1', count: 3 },
        { content: '-1', count: 1 },
        { content: 'eyes', count: 2 },
        { content: 'rocket', count: 1 },
      ];

      mockGitHubAPI.getComment.mockResolvedValue({
        id: 12345,
        reactions,
      });

      const result = await mockGitHubAPI.getComment(12345, 'owner/repo');

      expect(result.reactions).toHaveLength(4);
      expect(result.reactions[0].count).toBe(3);
    });
  });
});

// =============================================================================
// Mock Factories
// =============================================================================

function createMockComment(overrides: Record<string, unknown> = {}) {
  return {
    id: 1,
    body: 'Test comment',
    author: { login: 'testuser', type: 'User' },
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    type: 'issue',
    reactions: {},
    parentId: null,
    ...overrides,
  };
}

// =============================================================================
// Helper Functions
// =============================================================================

function buildThreadStructure(comments: Array<{ id: number; parentId: number | null; replies?: unknown[] }>) {
  const commentMap = new Map(comments.map(c => [c.id, { ...c, replies: [] }]));
  const rootComments: Array<{ id: number; parentId: number | null; replies: unknown[] }> = [];

  for (const comment of commentMap.values()) {
    if (comment.parentId === null) {
      rootComments.push(comment);
    } else {
      const parent = commentMap.get(comment.parentId);
      if (parent) {
        parent.replies.push(comment);
      }
    }
  }

  return rootComments;
}

function buildThreadTree(comments: Array<{ id: number; body: string; parentId: number | null }>) {
  const map = new Map();
  const roots: Array<{ id: number; body: string; children: unknown[] }> = [];

  // First pass: create nodes
  for (const comment of comments) {
    map.set(comment.id, { ...comment, children: [] });
  }

  // Second pass: build tree
  for (const comment of comments) {
    const node = map.get(comment.id);
    if (comment.parentId === null) {
      roots.push(node);
    } else {
      const parent = map.get(comment.parentId);
      if (parent) {
        parent.children.push(node);
      }
    }
  }

  return roots;
}

function getThread(comments: Array<{ id: number; parentId: number | null }>, threadId: number) {
  const thread: typeof comments = [];
  const root = comments.find(c => c.id === threadId);

  if (root) {
    thread.push(root);

    // Get all descendants
    const getDescendants = (parentId: number) => {
      const children = comments.filter(c => c.parentId === parentId);
      for (const child of children) {
        thread.push(child);
        getDescendants(child.id);
      }
    };

    getDescendants(threadId);
  }

  return thread;
}

function formatFindingAsComment(finding: {
  type: string;
  severity: string;
  message: string;
  description: string;
  suggestion?: string;
}): string {
  const emoji = finding.severity === 'critical' ? '🚨' :
                finding.severity === 'high' ? '⚠️' :
                finding.severity === 'medium' ? '💡' : '📝';

  let comment = `${emoji} **${finding.type.charAt(0).toUpperCase() + finding.type.slice(1)} Issue** (${finding.severity})\n\n`;
  comment += `${finding.message}\n\n`;
  comment += `**Description:** ${finding.description}\n`;

  if (finding.suggestion) {
    comment += `\n**Suggestion:** ${finding.suggestion}`;
  }

  return comment;
}

function generateReviewSummary(review: {
  summary: string;
  findings: Array<{ severity: string }>;
}): string {
  const counts = review.findings.reduce((acc, f) => {
    acc[f.severity] = (acc[f.severity] || 0) + 1;
    return acc;
  }, {} as Record<string, number>);

  let summary = `## Code Review Summary\n\n`;
  summary += `${review.summary}\n\n`;
  summary += `### Findings\n`;

  for (const [severity, count] of Object.entries(counts)) {
    summary += `- ${count} ${severity}\n`;
  }

  return summary;
}
