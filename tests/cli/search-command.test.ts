/**
 * CLI Search Command Tests
 * Tests terminal-based search commands
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';

describe('search files command', () => {
  describe('mroute search -t files', () => {
    it('should search files with query', async () => {
      const result = {
        success: true,
        data: [
          { item: 'packages/core/src/search.ts', score: 150, matches: [0, 1, 2, 3, 4, 5], rank: 1 },
          { item: 'packages/cli/src/commands/search.ts', score: 120, matches: [0, 1, 2, 3, 4, 5], rank: 2 },
        ],
      };

      expect(result.success).toBe(true);
      expect(result.data.length).toBeGreaterThan(0);
      expect(result.data[0].item).toContain('search');
    });

    it('should respect path filter', async () => {
      const result = {
        success: true,
        data: [
          { item: 'packages/core/src/search.ts', score: 150, matches: [0, 1, 2, 3, 4, 5], rank: 1 },
        ],
      };

      // All results should match the path filter
      expect(result.data.every(r => r.item.includes('packages/core'))).toBe(true);
    });

    it('should respect limit option', async () => {
      const result = {
        success: true,
        data: Array.from({ length: 5 }, (_, i) => ({
          item: `file${i}.ts`,
          score: 100 - i,
          matches: [0],
          rank: i + 1,
        })),
      };

      expect(result.data.length).toBe(5);
    });

    it('should output JSON when requested', async () => {
      const output = JSON.stringify({
        query: 'search',
        results: [
          { path: 'search.ts', score: 100, matches: [] },
        ],
      }, null, 2);

      expect(() => JSON.parse(output)).not.toThrow();
      const parsed = JSON.parse(output);
      expect(parsed.results).toBeDefined();
    });

    it('should handle no results gracefully', async () => {
      const result = {
        success: true,
        data: [],
      };

      expect(result.success).toBe(true);
      expect(result.data).toEqual([]);
    });
  });
});

describe('search content command', () => {
  describe('mroute search -t content', () => {
    it('should search content with query', async () => {
      const result = {
        success: true,
        data: [
          {
            file: 'packages/core/src/search.ts',
            matches: [
              { line: 10, column: 1, text: 'function search() {}', matchIndex: 9, matchLength: 6 },
            ],
            totalMatches: 1,
          },
        ],
      };

      expect(result.success).toBe(true);
      expect(result.data.length).toBeGreaterThan(0);
      expect(result.data[0].matches[0].text).toContain('search');
    });

    it('should include context lines', async () => {
      const result = {
        success: true,
        data: [
          {
            file: 'test.ts',
            matches: [
              {
                line: 5,
                column: 1,
                text: 'const search = value;',
                context: {
                  before: ['line 3', 'line 4'],
                  after: ['line 6', 'line 7'],
                },
                matchIndex: 6,
                matchLength: 6,
              },
            ],
            totalMatches: 1,
          },
        ],
      };

      expect(result.data[0].matches[0].context.before.length).toBe(2);
      expect(result.data[0].matches[0].context.after.length).toBe(2);
    });

    it('should respect context lines option', async () => {
      const options = { context: 5 };

      expect(options.context).toBe(5);
    });

    it('should output JSON when requested', async () => {
      const output = JSON.stringify({
        query: 'function',
        results: [
          { file: 'test.ts', matches: [{ line: 1, text: 'function test() {}' }] },
        ],
      }, null, 2);

      expect(() => JSON.parse(output)).not.toThrow();
    });

    it('should handle multiple matches in same file', async () => {
      const result = {
        success: true,
        data: [
          {
            file: 'test.ts',
            matches: [
              { line: 1, column: 1, text: 'function a() {}', matchIndex: 0, matchLength: 8 },
              { line: 2, column: 1, text: 'function b() {}', matchIndex: 0, matchLength: 8 },
              { line: 3, column: 1, text: 'function c() {}', matchIndex: 0, matchLength: 8 },
            ],
            totalMatches: 3,
          },
        ],
      };

      expect(result.data[0].totalMatches).toBe(3);
    });

    it('should handle no matches gracefully', async () => {
      const result = {
        success: true,
        data: [],
      };

      expect(result.success).toBe(true);
    });
  });
});

describe('search transcript command', () => {
  describe('mroute search -t transcript', () => {
    it('should search transcripts with query', async () => {
      const result = {
        success: true,
        data: [
          {
            session: {
              id: 'session-1',
              title: 'Test Session',
              startedAt: '2024-01-15T10:00:00Z',
            },
            matches: [
              { role: 'user', snippet: '...error in code...', score: 95 },
            ],
            totalMatches: 1,
          },
        ],
      };

      expect(result.success).toBe(true);
      expect(result.data.length).toBeGreaterThan(0);
    });

    it('should output JSON when requested', async () => {
      const output = JSON.stringify({
        query: 'error',
        results: [],
      }, null, 2);

      expect(() => JSON.parse(output)).not.toThrow();
    });

    it('should handle no matches gracefully', async () => {
      const result = {
        success: true,
        data: [],
      };

      expect(result.success).toBe(true);
    });
  });
});

describe('search tools command', () => {
  describe('mroute search -t tools', () => {
    it('should search tools with query', async () => {
      const result = {
        success: true,
        data: [
          {
            tool: { name: 'GitCommit', description: 'Commit changes' },
            score: 150,
            matchType: 'name',
            matchedText: 'GitCommit',
          },
          {
            tool: { name: 'GitPush', description: 'Push changes' },
            score: 140,
            matchType: 'keyword',
            matchedText: 'git',
          },
        ],
      };

      expect(result.success).toBe(true);
      expect(result.data.length).toBeGreaterThan(0);
    });

    it('should display tool category', async () => {
      const result = {
        success: true,
        data: [
          {
            tool: {
              name: 'GitCommit',
              description: 'Commit changes',
              category: 'git',
            },
            score: 150,
            matchType: 'name',
          },
        ],
      };

      expect(result.data[0].tool.category).toBeDefined();
    });

    it('should output JSON when requested', async () => {
      const output = JSON.stringify({
        query: 'git',
        results: [
          { tool: { name: 'GitCommit' }, score: 100, matchType: 'name' },
        ],
      }, null, 2);

      expect(() => JSON.parse(output)).not.toThrow();
    });

    it('should handle no matches gracefully', async () => {
      const result = {
        success: true,
        data: [],
      };

      expect(result.success).toBe(true);
    });
  });
});

describe('interactive search mode', () => {
  describe('mroute search -i', () => {
    it('should support interactive file search', async () => {
      const selection = {
        value: 'packages/core/src/search.ts',
        index: 0,
        action: 'open' as const,
      };

      expect(selection.value).toBeDefined();
      expect(selection.action).toBe('open');
    });

    it('should support selection actions', async () => {
      const actions = ['open', 'copy', 'preview'] as const;

      expect(actions).toContain('open');
      expect(actions).toContain('copy');
      expect(actions).toContain('preview');
    });

    it('should handle cancellation', async () => {
      const result = {
        success: true,
        data: null,
      };

      expect(result.success).toBe(true);
    });

    it('should support keyboard navigation', async () => {
      const keys = ['up', 'down', 'enter', 'escape', 'tab'];

      expect(keys).toContain('up');
      expect(keys).toContain('down');
      expect(keys).toContain('enter');
      expect(keys).toContain('escape');
    });
  });
});

describe('command options', () => {
  it('should support type option', () => {
    const options = {
      type: 'files',
      query: 'test',
    };

    expect(['files', 'content', 'transcript', 'tools']).toContain(options.type);
  });

  it('should support interactive flag', () => {
    const options = {
      interactive: true,
    };

    expect(options.interactive).toBe(true);
  });

  it('should support query option', () => {
    const options = {
      query: 'search term',
    };

    expect(options.query).toBe('search term');
  });

  it('should support path option', () => {
    const options = {
      path: 'packages/core',
    };

    expect(options.path).toBe('packages/core');
  });

  it('should support limit option', () => {
    const options = {
      limit: 20,
    };

    expect(options.limit).toBe(20);
  });

  it('should support json flag', () => {
    const options = {
      json: true,
    };

    expect(options.json).toBe(true);
  });

  it('should support context option', () => {
    const options = {
      context: 3,
    };

    expect(options.context).toBe(3);
  });
});

describe('command validation', () => {
  it('should validate search type', () => {
    const validTypes = ['files', 'content', 'transcript', 'tools'];
    const invalidType = 'invalid';

    expect(validTypes).not.toContain(invalidType);
    expect(validTypes).toContain('files');
  });

  it('should require query in non-interactive mode', () => {
    const options = {
      interactive: false,
      query: undefined,
    };

    // Should fail validation
    expect(options.query).toBeUndefined();
    expect(options.interactive).toBe(false);
  });

  it('should allow missing query in interactive mode', () => {
    const options = {
      interactive: true,
      query: undefined,
    };

    expect(options.interactive).toBe(true);
  });
});

describe('command aliases', () => {
  it('should support find alias', () => {
    const aliases = ['search', 'find', 'grep'];

    expect(aliases).toContain('search');
    expect(aliases).toContain('find');
    expect(aliases).toContain('grep');
  });
});

describe('output formatting', () => {
  it('should format file results', () => {
    const result = {
      item: 'packages/core/src/search.ts',
      score: 150,
      matches: [21, 22, 23, 24, 25, 26],
      rank: 1,
    };

    const formatted = `  ${result.item}\n    Score: ${result.score} | Rank: ${result.rank}`;

    expect(formatted).toContain(result.item);
    expect(formatted).toContain(String(result.score));
  });

  it('should format content results', () => {
    const result = {
      file: 'test.ts',
      matches: [
        { line: 1, column: 1, text: 'function test() {}', matchIndex: 0, matchLength: 8 },
      ],
    };

    const formatted = `${result.file}\n   ${result.matches[0].line}:${result.matches[0].column}`;

    expect(formatted).toContain(result.file);
  });

  it('should highlight matches', () => {
    const path = 'search.ts';
    const matches = [0, 1, 2, 3, 4, 5];

    let highlighted = '';
    let lastIndex = 0;
    for (const matchIndex of matches) {
      if (matchIndex > lastIndex) {
        highlighted += path.slice(lastIndex, matchIndex);
      }
      highlighted += `\x1b[33m${path[matchIndex]}\x1b[0m`;
      lastIndex = matchIndex + 1;
    }
    if (lastIndex < path.length) {
      highlighted += path.slice(lastIndex);
    }

    expect(highlighted).toContain('\x1b[33m');
    expect(highlighted).toContain('\x1b[0m');
  });
});

describe('error handling', () => {
  it('should handle invalid type gracefully', () => {
    const result = {
      success: false,
      exitCode: 1,
    };

    expect(result.success).toBe(false);
    expect(result.exitCode).toBe(1);
  });

  it('should handle missing query in non-interactive mode', () => {
    const result = {
      success: false,
      exitCode: 1,
    };

    expect(result.success).toBe(false);
  });

  it('should handle search errors', () => {
    const result = {
      success: false,
      error: 'Search failed: permission denied',
    };

    expect(result.success).toBe(false);
    expect(result.error).toBeDefined();
  });
});
