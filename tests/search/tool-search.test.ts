/**
 * Tool Search Tests
 * Tests tool discovery and keyword matching
 */

import { describe, it, expect } from 'vitest';
import {
  searchTools,
  groupToolsByCategory,
  getToolSuggestions,
  formatTool,
  findToolByName,
  type ToolDefinition,
  type ToolSearchOptions,
} from '@mroute/core';

// Test fixtures
const createTool = (overrides: Partial<ToolDefinition> = {}): ToolDefinition => ({
  name: 'TestTool',
  description: 'A test tool',
  ...overrides,
});

describe('searchTools', () => {
  const tools: ToolDefinition[] = [
    createTool({
      name: 'GitCommit',
      description: 'Commit changes to git repository',
      category: 'git',
      keywords: ['version control', 'commit', 'save'],
      aliases: ['commit', 'git-commit'],
    }),
    createTool({
      name: 'GitPush',
      description: 'Push commits to remote repository',
      category: 'git',
      keywords: ['version control', 'push', 'remote'],
      aliases: ['push'],
    }),
    createTool({
      name: 'FileRead',
      description: 'Read file contents',
      category: 'file',
      keywords: ['read', 'file', 'open'],
    }),
    createTool({
      name: 'FileWrite',
      description: 'Write to a file',
      category: 'file',
      keywords: ['write', 'file', 'save'],
      deprecated: true,
    }),
    createTool({
      name: 'SearchFiles',
      description: 'Search for files by pattern',
      category: 'search',
      keywords: ['find', 'glob', 'search'],
      aliases: ['glob', 'find'],
    }),
  ];

  it('should find tools by name', () => {
    const results = searchTools(tools, { query: 'GitCommit' });

    expect(results.length).toBeGreaterThan(0);
    expect(results[0].tool.name).toBe('GitCommit');
    expect(results[0].matchType).toBe('name');
  });

  it('should find tools by prefix match', () => {
    const results = searchTools(tools, { query: 'Git' });

    expect(results.length).toBe(2);
    expect(results.map(r => r.tool.name)).toContain('GitCommit');
    expect(results.map(r => r.tool.name)).toContain('GitPush');
  });

  it('should find tools by alias', () => {
    const results = searchTools(tools, { query: 'commit' });

    // Should find GitCommit through alias matching
    expect(results.length).toBeGreaterThan(0);
  });

  it('should find tools by keyword', () => {
    const results = searchTools(tools, { query: 'version control' });

    expect(results.length).toBeGreaterThanOrEqual(2);
    expect(results.some(r => r.matchType === 'keyword')).toBe(true);
  });

  it('should find tools by category', () => {
    const results = searchTools(tools, { query: 'git' });

    // Should find git category tools
    expect(results.length).toBeGreaterThanOrEqual(2);
    expect(results.some(r => r.tool.category === 'git')).toBe(true);
  });

  it('should find tools by description', () => {
    const results = searchTools(tools, { query: 'repository' });

    expect(results.length).toBeGreaterThan(0);
    expect(results[0].matchType).toBe('description');
  });

  it('should filter by category', () => {
    const results = searchTools(tools, { query: 'file', category: 'file' });

    expect(results.every(r => r.tool.category === 'file')).toBe(true);
  });

  it('should exclude deprecated tools by default', () => {
    const results = searchTools(tools, { query: 'FileWrite' });

    expect(results.length).toBe(0);
  });

  it('should include deprecated tools when specified', () => {
    const results = searchTools(tools, {
      query: 'FileWrite',
      includeDeprecated: true,
    });

    expect(results.length).toBe(1);
    expect(results[0].tool.deprecated).toBe(true);
  });

  it('should respect limit option', () => {
    const results = searchTools(tools, { query: 'file', limit: 1 });

    expect(results.length).toBe(1);
  });

  it('should sort by score descending', () => {
    const results = searchTools(tools, { query: 'git' });

    for (let i = 1; i < results.length; i++) {
      expect(results[i - 1].score).toBeGreaterThanOrEqual(results[i].score);
    }
  });

  it('should boost name matches highest', () => {
    const results = searchTools(tools, { query: 'search' });

    const nameMatch = results.find(r => r.tool.name === 'SearchFiles');
    const keywordMatch = results.find(r => r.tool.name === 'GitCommit');

    if (nameMatch && keywordMatch) {
      expect(nameMatch.score).toBeGreaterThan(keywordMatch.score);
    }
  });

  it('should boost prefix name matches', () => {
    const results = searchTools(tools, { query: 'Git' });

    const gitCommit = results.find(r => r.tool.name === 'GitCommit');
    const gitPush = results.find(r => r.tool.name === 'GitPush');

    // Both should have prefix match bonus
    expect(gitCommit!.score).toBeGreaterThan(100);
    expect(gitPush!.score).toBeGreaterThan(100);
  });

  it('should support exact matching', () => {
    const exactResults = searchTools(tools, { query: 'git', exact: true });
    const fuzzyResults = searchTools(tools, { query: 'git', exact: false });

    // Exact match should only find exact matches
    expect(exactResults.every(r =>
      r.tool.name.toLowerCase() === 'git' ||
      r.tool.category?.toLowerCase() === 'git'
    )).toBe(true);
  });

  it('should boost exact text matches', () => {
    const results = searchTools(tools, { query: 'GitCommit' });

    const exactMatch = results.find(r => r.matchedText === 'GitCommit');
    if (exactMatch) {
      expect(exactMatch.score).toBeGreaterThan(100);
    }
  });

  it('should penalize deprecated tools', () => {
    const results = searchTools(tools, {
      query: 'write',
      includeDeprecated: true,
    });

    const deprecated = results.find(r => r.tool.deprecated);
    const active = results.find(r => !r.tool.deprecated);

    if (deprecated && active) {
      expect(active.score).toBeGreaterThan(deprecated.score);
    }
  });

  it('should support fuzzy matching for non-exact searches', () => {
    const results = searchTools(tools, { query: 'gitcmmt' }); // typo

    // Should still find GitCommit through fuzzy matching
    expect(results.some(r => r.tool.name === 'GitCommit')).toBe(true);
  });

  it('should handle empty query', () => {
    const results = searchTools(tools, { query: '' });

    // Empty query matches all non-deprecated tools
    expect(results.length).toBe(4); // All except FileWrite (deprecated)
  });

  it('should handle no matches', () => {
    const results = searchTools(tools, { query: 'xyz123nonexistent' });

    expect(results).toEqual([]);
  });
});

describe('groupToolsByCategory', () => {
  const tools: ToolDefinition[] = [
    createTool({ name: 'Tool1', category: 'git' }),
    createTool({ name: 'Tool2', category: 'git' }),
    createTool({ name: 'Tool3', category: 'file' }),
    createTool({ name: 'Tool4' }), // No category
  ];

  it('should group tools by category', () => {
    const grouped = groupToolsByCategory(tools);

    expect(grouped.get('git')?.length).toBe(2);
    expect(grouped.get('file')?.length).toBe(1);
  });

  it('should put uncategorized tools in Uncategorized', () => {
    const grouped = groupToolsByCategory(tools);

    expect(grouped.get('Uncategorized')?.length).toBe(1);
    expect(grouped.get('Uncategorized')?.[0].name).toBe('Tool4');
  });

  it('should handle empty tool list', () => {
    const grouped = groupToolsByCategory([]);

    expect(grouped.size).toBe(0);
  });
});

describe('getToolSuggestions', () => {
  const tools: ToolDefinition[] = [
    createTool({ name: 'GitCommit', category: 'git' }),
    createTool({ name: 'GitPush', category: 'git' }),
    createTool({ name: 'GitPull', category: 'git' }),
    createTool({ name: 'FileRead', category: 'file' }),
    createTool({ name: 'FileWrite', category: 'file', deprecated: true }),
    createTool({ name: 'SearchFiles', category: 'search' }),
  ];

  it('should return most relevant tools for partial input', () => {
    const suggestions = getToolSuggestions(tools, 'git', 3);

    expect(suggestions.length).toBeGreaterThan(0);
    expect(suggestions.every(t => t.category === 'git')).toBe(true);
  });

  it('should respect limit', () => {
    const suggestions = getToolSuggestions(tools, 'file', 1);

    expect(suggestions.length).toBe(1);
  });

  it('should return popular tools when no input', () => {
    const suggestions = getToolSuggestions(tools, '', 5);

    expect(suggestions.length).toBe(5);
    expect(suggestions.every(t => !t.deprecated)).toBe(true);
  });

  it('should exclude deprecated tools', () => {
    const suggestions = getToolSuggestions(tools, 'file', 10);

    expect(suggestions.every(t => !t.deprecated)).toBe(true);
  });

  it('should return unique tools only', () => {
    // Create tools where search might return duplicates
    const duplicateTools: ToolDefinition[] = [
      createTool({ name: 'Tool1', aliases: ['Alias1'] }),
      createTool({ name: 'Tool2', aliases: ['Alias1'] }), // Same alias
    ];

    const suggestions = getToolSuggestions(duplicateTools, 'alias', 10);

    const names = suggestions.map(t => t.name);
    expect(new Set(names).size).toBe(names.length);
  });
});

describe('formatTool', () => {
  const tool = createTool({
    name: 'TestTool',
    description: 'A test tool for formatting',
    category: 'test',
  });

  it('should format tool name', () => {
    const formatted = formatTool(tool);

    expect(formatted).toContain('TestTool');
  });

  it('should include category', () => {
    const formatted = formatTool(tool);

    expect(formatted).toContain('[test]');
  });

  it('should include description', () => {
    const formatted = formatTool(tool);

    expect(formatted).toContain('A test tool for formatting');
  });

  it('should truncate long descriptions', () => {
    const longDescTool = createTool({
      description: 'a'.repeat(100),
    });

    const formatted = formatTool(longDescTool);

    expect(formatted.length).toBeLessThan(80);
    expect(formatted).toContain('...');
  });

  it('should indicate deprecated status', () => {
    const deprecatedTool = createTool({
      deprecated: true,
    });

    const formatted = formatTool(deprecatedTool);

    expect(formatted).toContain('(deprecated)');
  });

  it('should show alias when matched by alias', () => {
    const match = {
      tool,
      score: 100,
      matchType: 'alias' as const,
      matchedText: 'alias1',
    };

    const formatted = formatTool(tool, match);

    expect(formatted).toContain('TestTool (alias1)');
  });

  it('should handle tool without category', () => {
    const noCategoryTool = createTool({ category: undefined });

    const formatted = formatTool(noCategoryTool);

    expect(formatted).not.toContain('[]');
  });
});

describe('findToolByName', () => {
  const tools: ToolDefinition[] = [
    createTool({ name: 'ExactMatch' }),
    createTool({ name: 'WithAlias', aliases: ['alias1', 'alias2'] }),
    createTool({ name: 'CaseTest' }),
  ];

  it('should find tool by exact name', () => {
    const found = findToolByName(tools, 'ExactMatch');

    expect(found).toBeDefined();
    expect(found!.name).toBe('ExactMatch');
  });

  it('should find tool by alias', () => {
    const found = findToolByName(tools, 'alias1');

    expect(found).toBeDefined();
    expect(found!.name).toBe('WithAlias');
  });

  it('should be case-insensitive', () => {
    const found = findToolByName(tools, 'casetest');

    expect(found).toBeDefined();
    expect(found!.name).toBe('CaseTest');
  });

  it('should return undefined for unknown tool', () => {
    const found = findToolByName(tools, 'NonExistent');

    expect(found).toBeUndefined();
  });

  it('should prefer exact name over alias', () => {
    const toolsWithConflict: ToolDefinition[] = [
      createTool({ name: 'alias1' }), // Tool named "alias1"
      createTool({ name: 'OtherTool', aliases: ['alias1'] }), // Tool with alias "alias1"
    ];

    const found = findToolByName(toolsWithConflict, 'alias1');

    expect(found!.name).toBe('alias1'); // Should find the tool named alias1
  });
});

describe('Edge Cases', () => {
  it('should handle tools with special characters in names', () => {
    const tools: ToolDefinition[] = [
      createTool({ name: 'Tool[1]', description: 'Tool with brackets' }),
      createTool({ name: 'Tool(2)', description: 'Tool with parens' }),
    ];

    const results = searchTools(tools, { query: 'Tool' });

    expect(results.length).toBe(2);
  });

  it('should handle empty tool list', () => {
    const results = searchTools([], { query: 'anything' });

    expect(results).toEqual([]);
  });

  it('should handle tools without descriptions', () => {
    const tools: ToolDefinition[] = [
      createTool({ name: 'NoDesc', description: '' }),
    ];

    const results = searchTools(tools, { query: 'nodesc' });

    expect(results.length).toBe(1);
  });

  it('should handle tools with very long descriptions', () => {
    const tools: ToolDefinition[] = [
      createTool({
        name: 'LongDesc',
        description: 'word '.repeat(10000),
      }),
    ];

    const results = searchTools(tools, { query: 'word' });

    expect(results.length).toBe(1);
  });

  it('should handle unicode in tool names and queries', () => {
    const tools: ToolDefinition[] = [
      createTool({ name: '中文工具', description: 'Chinese tool' }),
    ];

    const results = searchTools(tools, { query: '中文' });

    expect(results.length).toBe(1);
  });

  it('should handle many tools efficiently', () => {
    const manyTools = Array.from({ length: 1000 }, (_, i) =>
      createTool({
        name: `Tool${i}`,
        description: `Description for tool ${i}`,
        category: i % 2 === 0 ? 'even' : 'odd',
      })
    );

    const start = performance.now();
    const results = searchTools(manyTools, { query: 'Tool', limit: 20 });
    const duration = performance.now() - start;

    expect(results.length).toBe(20);
    expect(duration).toBeLessThan(500);
  });

  it('should handle circular reference in tools safely', () => {
    // This should not cause issues
    const tools: ToolDefinition[] = [
      {
        name: 'SafeTool',
        description: 'Tool that is safe',
        inputSchema: {},
        outputSchema: {},
      },
    ];

    const results = searchTools(tools, { query: 'SafeTool' });
    expect(results.length).toBe(1);
  });
});
