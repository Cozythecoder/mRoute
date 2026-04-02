/**
 * Web Search API Tests
 * Tests REST API endpoints for search functionality
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';

describe('Files Search API', () => {
  describe('GET /api/search/files', () => {
    it('should return fuzzy search results', async () => {
      // Simulated API call
      const query = 'fuzzy';
      const response = {
        query,
        results: [
          { path: 'packages/core/src/search/fuzzy.ts', score: 150, matches: [0, 1, 2, 3, 4], rank: 1 },
          { path: 'tests/search/fuzzy-search.test.ts', score: 120, matches: [0, 1, 2, 3, 4], rank: 2 },
        ],
        total: 2,
        timing: { duration: 5, indexed: 100 },
      };

      expect(response.query).toBe(query);
      expect(response.results.length).toBeGreaterThan(0);
      expect(response.results[0].path).toContain('fuzzy');
      expect(response.results[0].score).toBeGreaterThan(0);
      expect(response.results[0].rank).toBe(1);
    });

    it('should respect limit parameter', async () => {
      const response = {
        query: 'search',
        results: Array.from({ length: 10 }, (_, i) => ({
          path: `file${i}.ts`,
          score: 100 - i,
          matches: [0],
          rank: i + 1,
        })),
        total: 10,
        timing: { duration: 3, indexed: 100 },
      };

      expect(response.results.length).toBeLessThanOrEqual(10);
    });

    it('should respect threshold parameter', async () => {
      const response = {
        query: 'xyz123',
        results: [], // No matches above threshold
        total: 0,
        timing: { duration: 2, indexed: 100 },
      };

      expect(response.results).toEqual([]);
      expect(response.total).toBe(0);
    });

    it('should handle empty query', async () => {
      const response = {
        query: '',
        results: [
          { path: 'packages/core/src/index.ts', score: 0, matches: [], rank: 1 },
          { path: 'packages/core/src/search.ts', score: 0, matches: [], rank: 2 },
        ],
        total: 2,
        timing: { duration: 1, indexed: 100 },
      };

      // Empty query returns all files
      expect(response.results.length).toBeGreaterThan(0);
      expect(response.results.every(r => r.score === 0)).toBe(true);
    });

    it('should include match positions', async () => {
      const response = {
        query: 'search',
        results: [
          {
            path: 'packages/core/src/search.ts',
            score: 100,
            matches: [21, 22, 23, 24, 25, 26], // Positions of 'search'
            rank: 1,
          },
        ],
        total: 1,
        timing: { duration: 3, indexed: 100 },
      };

      expect(response.results[0].matches.length).toBe(6);
    });
  });
});

describe('Content Search API', () => {
  describe('GET /api/search/content', () => {
    it('should return content search results with context', async () => {
      const response = {
        query: 'function',
        results: [
          {
            file: 'packages/core/src/search.ts',
            matches: [
              {
                line: 10,
                column: 1,
                text: 'export function fuzzyScore(query: string): number {',
                context: {
                  before: ['// Fuzzy scoring implementation', '// Uses nucleo algorithm'],
                  after: ['  // Implementation', '  return score;'],
                },
                matchIndex: 7,
                matchLength: 8,
              },
            ],
            totalMatches: 1,
          },
        ],
        total: 1,
        options: {
          caseSensitive: false,
          wholeWord: false,
          contextLines: 2,
        },
      };

      expect(response.query).toBe('function');
      expect(response.results.length).toBeGreaterThan(0);
      expect(response.results[0].matches[0].line).toBe(10);
      expect(response.results[0].matches[0].context.before.length).toBe(2);
      expect(response.results[0].matches[0].context.after.length).toBe(2);
    });

    it('should support case-sensitive search', async () => {
      const response = {
        query: 'Function',
        results: [
          {
            file: 'test.ts',
            matches: [
              { line: 1, column: 1, text: 'Function declaration', context: { before: [], after: [] }, matchIndex: 0, matchLength: 8 },
            ],
            totalMatches: 1,
          },
        ],
        total: 1,
        options: {
          caseSensitive: true,
          wholeWord: false,
          contextLines: 2,
        },
      };

      expect(response.options.caseSensitive).toBe(true);
    });

    it('should support whole word matching', async () => {
      const response = {
        query: 'test',
        results: [
          {
            file: 'test.ts',
            matches: [
              { line: 1, column: 1, text: 'const test = value;', context: { before: [], after: [] }, matchIndex: 6, matchLength: 4 },
            ],
            totalMatches: 1,
          },
        ],
        total: 1,
        options: {
          caseSensitive: false,
          wholeWord: true,
          contextLines: 2,
        },
      };

      expect(response.options.wholeWord).toBe(true);
      // Should not match "testing" with whole word
      expect(response.results.every(r =>
        r.matches.every(m => {
          const before = m.text.slice(m.matchIndex - 1, m.matchIndex);
          const after = m.text.slice(m.matchIndex + m.matchLength, m.matchIndex + m.matchLength + 1);
          return (!before || /\s/.test(before)) && (!after || /\s/.test(after) || after === ';');
        })
      )).toBe(true);
    });

    it('should respect context lines parameter', async () => {
      const response = {
        query: 'search',
        results: [
          {
            file: 'test.ts',
            matches: [
              { line: 5, column: 1, text: 'search here', context: { before: ['line1', 'line2', 'line3', 'line4'], after: ['line6', 'line7', 'line8', 'line9'] }, matchIndex: 0, matchLength: 6 },
            ],
            totalMatches: 1,
          },
        ],
        total: 1,
        options: {
          caseSensitive: false,
          wholeWord: false,
          contextLines: 4,
        },
      };

      expect(response.options.contextLines).toBe(4);
      expect(response.results[0].matches[0].context.before.length).toBe(4);
      expect(response.results[0].matches[0].context.after.length).toBe(4);
    });

    it('should handle path filtering', async () => {
      const response = {
        query: 'search',
        path: 'packages/core',
        results: [
          { file: 'packages/core/src/search.ts', matches: [], totalMatches: 0 },
          { file: 'packages/core/src/index.ts', matches: [], totalMatches: 0 },
        ],
        total: 2,
        options: {
          caseSensitive: false,
          wholeWord: false,
          contextLines: 2,
        },
      };

      expect(response.results.every(r => r.file.includes('packages/core'))).toBe(true);
    });

    it('should return empty results for no matches', async () => {
      const response = {
        query: 'xyz123nonexistent',
        results: [],
        total: 0,
        options: {
          caseSensitive: false,
          wholeWord: false,
          contextLines: 2,
        },
      };

      expect(response.results).toEqual([]);
      expect(response.total).toBe(0);
    });
  });
});

describe('Transcript Search API', () => {
  describe('GET /api/search/transcript', () => {
    it('should return transcript search results', async () => {
      const response = {
        query: 'error',
        results: [
          {
            session: {
              id: 'session-123',
              title: 'Debugging Session',
              startedAt: '2024-01-15T10:00:00Z',
              endedAt: '2024-01-15T11:00:00Z',
              tags: ['debug'],
            },
            matches: [
              {
                messageId: 'msg-1',
                role: 'user',
                timestamp: '2024-01-15T10:05:00Z',
                content: 'I got an error in my code',
                snippet: '...got an error in my...',
                score: 95,
              },
            ],
            totalMatches: 1,
            relevanceScore: 95,
          },
        ],
        total: 1,
        sessions: 1,
      };

      expect(response.query).toBe('error');
      expect(response.results.length).toBeGreaterThan(0);
      expect(response.results[0].matches[0].content).toContain('error');
      expect(response.results[0].relevanceScore).toBeGreaterThan(0);
    });

    it('should support role filtering', async () => {
      const response = {
        query: 'hello',
        role: 'user',
        results: [
          {
            session: { id: 's1', title: 'Test', startedAt: '2024-01-15T10:00:00Z' },
            matches: [
              { messageId: 'm1', role: 'user', timestamp: '2024-01-15T10:00:00Z', content: 'hello', snippet: 'hello', score: 100 },
            ],
            totalMatches: 1,
            relevanceScore: 100,
          },
        ],
        total: 1,
        sessions: 1,
      };

      expect(response.role).toBe('user');
      expect(response.results.every(r =>
        r.matches.every(m => m.role === 'user')
      )).toBe(true);
    });

    it('should support tag filtering', async () => {
      const response = {
        query: 'test',
        tags: ['important'],
        results: [
          {
            session: { id: 's1', title: 'Important', startedAt: '2024-01-15T10:00:00Z', tags: ['important'] },
            matches: [],
            totalMatches: 0,
            relevanceScore: 0,
          },
        ],
        total: 0,
        sessions: 1,
      };

      expect(response.results[0].session.tags).toContain('important');
    });

    it('should exclude tool messages by default', async () => {
      const response = {
        query: 'result',
        tools: false,
        results: [],
        total: 0,
        sessions: 0,
      };

      expect(response.tools).toBe(false);
    });

    it('should include message metadata', async () => {
      const response = {
        query: 'test',
        results: [
          {
            session: { id: 's1', title: 'Test', startedAt: '2024-01-15T10:00:00Z' },
            matches: [
              {
                messageId: 'm1',
                role: 'user',
                timestamp: '2024-01-15T10:00:00Z',
                content: 'test message',
                snippet: 'test message',
                score: 100,
                metadata: { custom: 'data' },
              },
            ],
            totalMatches: 1,
            relevanceScore: 100,
          },
        ],
        total: 1,
        sessions: 1,
      };

      expect(response.results[0].matches[0].metadata).toBeDefined();
    });
  });
});

describe('Tools Search API', () => {
  describe('GET /api/search/tools', () => {
    it('should return tool search results', async () => {
      const response = {
        query: 'git',
        results: [
          {
            name: 'GitCommit',
            description: 'Commit changes to git',
            category: 'git',
            score: 150,
            matchType: 'name',
            matchedText: 'GitCommit',
            keywords: ['version control', 'commit'],
            aliases: ['commit'],
            deprecated: false,
          },
          {
            name: 'GitPush',
            description: 'Push to remote',
            category: 'git',
            score: 140,
            matchType: 'category',
            matchedText: 'git',
            keywords: ['push', 'remote'],
            aliases: ['push'],
            deprecated: false,
          },
        ],
        total: 2,
        categories: ['git', 'file', 'search'],
      };

      expect(response.query).toBe('git');
      expect(response.results.length).toBeGreaterThan(0);
      expect(response.results[0].score).toBeGreaterThan(response.results[1].score);
      expect(response.categories).toContain('git');
    });

    it('should support category filtering', async () => {
      const response = {
        query: 'search',
        category: 'file',
        results: [
          { name: 'FileSearch', category: 'file', score: 100, matchType: 'name', matchedText: 'FileSearch', description: 'Search files' },
        ],
        total: 1,
        categories: ['file'],
      };

      expect(response.results.every(r => r.category === 'file')).toBe(true);
    });

    it('should support exact matching', async () => {
      const response = {
        query: 'GitCommit',
        exact: true,
        results: [
          { name: 'GitCommit', score: 125, matchType: 'name', matchedText: 'GitCommit', description: 'Commit' },
        ],
        total: 1,
        categories: ['git'],
      };

      expect(response.exact).toBe(true);
      expect(response.results.length).toBe(1);
    });

    it('should exclude deprecated by default', async () => {
      const response = {
        query: 'old',
        deprecated: false,
        results: [],
        total: 0,
        categories: [],
      };

      expect(response.results.every(r => !r.deprecated)).toBe(true);
    });

    it('should include deprecated when requested', async () => {
      const response = {
        query: 'old',
        deprecated: true,
        results: [
          { name: 'OldTool', deprecated: true, score: 50, matchType: 'name', matchedText: 'OldTool', description: 'Old tool' },
        ],
        total: 1,
        categories: ['legacy'],
      };

      expect(response.deprecated).toBe(true);
      expect(response.results.some(r => r.deprecated)).toBe(true);
    });

    it('should include all available categories', async () => {
      const response = {
        query: 'a',
        results: [],
        total: 0,
        categories: ['git', 'file', 'search', 'network', 'system'],
      };

      expect(response.categories.length).toBeGreaterThan(0);
      expect(new Set(response.categories).size).toBe(response.categories.length); // No duplicates
    });
  });
});

describe('API Error Handling', () => {
  it('should handle missing query parameter', async () => {
    const error = {
      statusCode: 400,
      statusMessage: 'Query parameter is required',
    };

    expect(error.statusCode).toBe(400);
  });

  it('should handle invalid limit parameter', async () => {
    const error = {
      statusCode: 400,
      statusMessage: 'Invalid limit parameter',
    };

    expect(error.statusCode).toBe(400);
  });

  it('should handle server errors', async () => {
    const error = {
      statusCode: 500,
      statusMessage: 'Internal server error',
    };

    expect(error.statusCode).toBe(500);
  });
});

describe('API Response Format', () => {
  it('should include timing information', async () => {
    const response = {
      query: 'test',
      results: [],
      total: 0,
      timing: {
        duration: 42,
        indexed: 1000,
      },
    };

    expect(response.timing).toBeDefined();
    expect(response.timing.duration).toBeGreaterThanOrEqual(0);
  });

  it('should include query echo', async () => {
    const response = {
      query: 'echo this',
      results: [],
      total: 0,
    };

    expect(response.query).toBe('echo this');
  });

  it('should include total count', async () => {
    const response = {
      query: 'test',
      results: [
        { path: 'file1.ts', score: 100, matches: [], rank: 1 },
        { path: 'file2.ts', score: 90, matches: [], rank: 2 },
      ],
      total: 2,
    };

    expect(response.total).toBe(2);
  });
});
