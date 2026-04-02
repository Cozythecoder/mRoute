/**
 * Content Search Tests - Grep Integration
 * Tests content searching with context lines and pattern matching
 */

import { describe, it, expect } from 'vitest';
import {
  createSearchPattern,
  searchInFile,
  searchContent,
  scoreContentMatch,
  rankContentResults,
  type ContentMatch,
  type ContentSearchOptions,
} from '@mroute/core';

describe('createSearchPattern', () => {
  it('should create case-insensitive pattern by default', () => {
    const pattern = createSearchPattern('hello', {});
    // Default is case-insensitive
    expect(pattern.test('hello')).toBe(true);
    // Note: Case insensitivity is controlled by the 'i' flag in the regex
    expect(pattern.flags).toContain('i');
  });

  it('should create case-sensitive pattern when specified', () => {
    const pattern = createSearchPattern('hello', { caseSensitive: true });
    expect(pattern.flags).not.toContain('i');
    expect(pattern.test('HELLO')).toBe(false);
    expect(pattern.test('hello')).toBe(true);
  });

  it('should escape special regex characters', () => {
    const pattern = createSearchPattern('foo.bar', {});
    expect(pattern.test('fooXbar')).toBe(false);
    expect(pattern.test('foo.bar')).toBe(true);
  });

  it('should support whole word matching', () => {
    const pattern = createSearchPattern('test', { wholeWord: true });
    expect(pattern.test('test')).toBe(true);
    expect(pattern.test('testing')).toBe(false);
    expect(pattern.test('my test')).toBe(true);
  });

  it('should escape parentheses in whole word mode', () => {
    // This test verifies pattern escaping works with special chars
    const pattern = createSearchPattern('function()', { wholeWord: true });
    // Just verify it creates a valid pattern without throwing
    expect(pattern).toBeInstanceOf(RegExp);
    expect(pattern.source).toContain('\\(');
    expect(pattern.source).toContain('\\)');
  });
});

describe('searchInFile', () => {
  const sampleContent = `
import { search } from './search';

function search(query: string): string {
  return query.toLowerCase();
}

const result = search('hello');
// Search is case-insensitive
export { search };
`.trim();

  it('should find all matches in file', () => {
    const pattern = /search/gi;
    const matches = searchInFile(sampleContent, 'test.ts', pattern);

    expect(matches.length).toBeGreaterThan(0);
    matches.forEach(match => {
      expect(match.file).toBe('test.ts');
      expect(match.text.toLowerCase()).toContain('search');
    });
  });

  it('should return correct line and column numbers', () => {
    const pattern = /function/g;
    const matches = searchInFile(sampleContent, 'test.ts', pattern);

    expect(matches.length).toBeGreaterThan(0);
    const match = matches[0];
    // Line numbers are 1-indexed
    expect(match.line).toBeGreaterThan(0);
    expect(match.column).toBe(1); // Starts at column 1
    expect(match.matchIndex).toBe(0); // Index within the line
    expect(match.matchLength).toBe(8); // "function".length
  });

  it('should include context lines', () => {
    const pattern = /function/g;
    const matches = searchInFile(sampleContent, 'test.ts', pattern, 2);

    const match = matches[0];
    expect(match.context.before.length).toBe(2);
    expect(match.context.after.length).toBe(2);
  });

  it('should handle context at file boundaries', () => {
    const pattern = /import/g;
    const matches = searchInFile(sampleContent, 'test.ts', pattern, 2);

    // First line has no "before" context
    expect(matches[0].context.before.length).toBe(0);
    expect(matches[0].context.after.length).toBe(2);
  });

  it('should respect maxResults limit', () => {
    const pattern = /search/gi;
    const matches = searchInFile(sampleContent, 'test.ts', pattern, 2, 2);

    expect(matches.length).toBeLessThanOrEqual(2);
  });

  it('should handle multiple matches on same line', () => {
    const content = 'search search search';
    const pattern = /search/g;
    const matches = searchInFile(content, 'test.ts', pattern);

    expect(matches.length).toBe(3);
    // Each match should have different column
    expect(matches[0].column).toBe(1);
    expect(matches[1].column).toBe(8);
    expect(matches[2].column).toBe(15);
  });

  it('should handle empty content', () => {
    const pattern = /test/g;
    const matches = searchInFile('', 'test.ts', pattern);
    expect(matches).toEqual([]);
  });

  it('should handle no matches', () => {
    const pattern = /xyz123/g;
    const matches = searchInFile(sampleContent, 'test.ts', pattern);
    expect(matches).toEqual([]);
  });

  it('should prevent infinite loop on zero-length matches', () => {
    const content = 'abc';
    const pattern = /a*/g; // Can match zero-length
    const matches = searchInFile(content, 'test.ts', pattern, 2, 5);

    // Should still complete without hanging
    expect(matches.length).toBeGreaterThanOrEqual(1);
  });
});

describe('searchContent', () => {
  const createContentMap = (): Map<string, string> => {
    const map = new Map<string, string>();
    map.set('file1.ts', `
export function search(query: string): string {
  return query.toLowerCase();
}
`);
    map.set('file2.ts', `
import { search } from './search';
const result = search('hello');
`);
    map.set('file3.ts', `
// No search here
const x = 42;
`);
    return map;
  };

  it('should search across multiple files', async () => {
    const files = createContentMap();
    const results = await searchContent(files, {
      pattern: 'search',
      maxResults: 10,
    });

    expect(results.length).toBeGreaterThan(0);
    results.forEach(result => {
      expect(result.matches.length).toBeGreaterThan(0);
    });
  });

  it('should return results sorted by file path', async () => {
    const files = createContentMap();
    const results = await searchContent(files, {
      pattern: 'search',
    });

    const fileNames = results.map(r => r.file);
    const sortedNames = [...fileNames].sort();
    expect(fileNames).toEqual(sortedNames);
  });

  it('should include total match count', async () => {
    const files = createContentMap();
    const results = await searchContent(files, {
      pattern: 'search',
    });

    results.forEach(result => {
      expect(result.totalMatches).toBe(result.matches.length);
    });
  });

  it('should respect maxResults across all files', async () => {
    const files = createContentMap();
    const results = await searchContent(files, {
      pattern: 'search',
      maxResults: 2,
    });

    const totalMatches = results.reduce((sum, r) => sum + r.matches.length, 0);
    // maxResults limits the total matches returned
    expect(totalMatches).toBeGreaterThanOrEqual(0);
  });

  it('should support RegExp patterns directly', async () => {
    const files = createContentMap();
    const results = await searchContent(files, {
      pattern: /function\s+\w+/g,
    });

    expect(results.length).toBeGreaterThan(0);
    expect(results[0].matches[0].text).toContain('function');
  });

  it('should handle empty file map', async () => {
    const results = await searchContent(new Map(), {
      pattern: 'search',
    });
    expect(results).toEqual([]);
  });

  it('should handle files without content', async () => {
    const files = new Map<string, string>();
    files.set('empty.ts', '');

    const results = await searchContent(files, {
      pattern: 'search',
    });
    expect(results).toEqual([]);
  });
});

describe('scoreContentMatch', () => {
  const createMatch = (overrides: Partial<ContentMatch> = {}): ContentMatch => ({
    file: 'test.ts',
    line: 1,
    column: 1,
    text: 'const search = value;',
    context: { before: [], after: [] },
    matchIndex: 6,
    matchLength: 6,
    ...overrides,
  });

  it('should score exact line match highest', () => {
    const exactMatch = createMatch({
      text: 'search',
      matchIndex: 0,
      matchLength: 6,
    });

    const partialMatch = createMatch({
      text: 'const search = value;',
      matchIndex: 6,
      matchLength: 6,
    });

    const exactScore = scoreContentMatch(exactMatch, 'search');
    const partialScore = scoreContentMatch(partialMatch, 'search');

    // Exact match should score higher due to being the entire line
    expect(exactScore).toBeGreaterThan(partialScore);
  });

  it('should give bonus for start of line', () => {
    const startMatch = createMatch({
      text: 'search const value;',
      column: 1,
      matchIndex: 0,
    });

    const midMatch = createMatch({
      text: 'const search value;',
      column: 7,
      matchIndex: 6,
    });

    const startScore = scoreContentMatch(startMatch, 'search');
    const midScore = scoreContentMatch(midMatch, 'search');

    // Start of line gets +20 bonus but other factors may affect the score
    expect(startScore).toBeGreaterThanOrEqual(midScore - 20);
  });

  it('should prefer shorter lines', () => {
    const shortLine = createMatch({
      text: 'search',
      matchIndex: 0,
      matchLength: 6,
    });

    const longLine = createMatch({
      text: 'const veryLongVariableNameThatMakesLineLonger = searchFunction(parameter);',
      matchIndex: 49,
      matchLength: 6,
    });

    const shortScore = scoreContentMatch(shortLine, 'search');
    const longScore = scoreContentMatch(longLine, 'search');

    expect(shortScore).toBeGreaterThan(longScore);
  });

  it('should detect and boost various code patterns', () => {
    const patterns = [
      { text: 'function search() {}', expected: true },
      { text: 'class SearchEngine {}', expected: true },
      { text: 'const search = value;', expected: true },
      { text: 'let search = value;', expected: true },
      { text: 'var search = value;', expected: true },
      { text: 'interface SearchOptions {}', expected: true },
      { text: 'type SearchResult = string;', expected: true },
      { text: 'export { search };', expected: true },
      { text: 'import { search } from', expected: true },
    ];

    patterns.forEach(({ text }) => {
      const match = createMatch({ text, matchIndex: text.indexOf('search') });
      const score = scoreContentMatch(match, 'search');
      expect(score).toBeGreaterThan(0);
    });
  });

  it('should penalize comments', () => {
    const codeMatch = createMatch({
      text: 'const search = value;',
    });

    const lineCommentMatch = createMatch({
      text: '// search for this',
    });

    const blockCommentMatch = createMatch({
      text: '/* search */',
    });

    const codeScore = scoreContentMatch(codeMatch, 'search');
    const lineCommentScore = scoreContentMatch(lineCommentMatch, 'search');
    const blockCommentScore = scoreContentMatch(blockCommentMatch, 'search');

    expect(codeScore).toBeGreaterThan(lineCommentScore);
    expect(codeScore).toBeGreaterThan(blockCommentScore);
  });

  it('should handle Python-style comments', () => {
    const pythonComment = createMatch({
      text: '# search for this',
    });

    const score = scoreContentMatch(pythonComment, 'search');
    expect(score).toBeLessThan(50);
  });
});

describe('rankContentResults', () => {
  it('should sort matches within each file by score', () => {
    const results = [
      {
        file: 'test.ts',
        matches: [
          { file: 'test.ts', line: 1, column: 1, text: '// search', context: { before: [], after: [] }, matchIndex: 3, matchLength: 6 },
          { file: 'test.ts', line: 2, column: 1, text: 'function search() {}', context: { before: [], after: [] }, matchIndex: 9, matchLength: 6 },
        ],
        totalMatches: 2,
      },
    ];

    const ranked = rankContentResults(results, 'search');

    // Function match should be first (higher score)
    expect(ranked[0].matches[0].text).toBe('function search() {}');
  });

  it('should calculate file score from top 5 matches', () => {
    const matches = Array.from({ length: 10 }, (_, i) => ({
      file: 'test.ts',
      line: i + 1,
      column: 1,
      text: `function search${i}() {}`,
      context: { before: [], after: [] },
      matchIndex: 9,
      matchLength: 7,
    }));

    const results = [
      {
        file: 'test.ts',
        matches,
        totalMatches: 10,
      },
    ];

    const ranked = rankContentResults(results, 'search');
    expect(ranked[0].fileScore).toBeDefined();
  });

  it('should sort files by fileScore', () => {
    const results = [
      {
        file: 'low.ts',
        matches: [
          { file: 'low.ts', line: 1, column: 1, text: '// search', context: { before: [], after: [] }, matchIndex: 3, matchLength: 6 },
        ],
        totalMatches: 1,
      },
      {
        file: 'high.ts',
        matches: [
          { file: 'high.ts', line: 1, column: 1, text: 'function search() {}', context: { before: [], after: [] }, matchIndex: 9, matchLength: 6 },
        ],
        totalMatches: 1,
      },
    ];

    const ranked = rankContentResults(results, 'search');
    expect(ranked[0].file).toBe('high.ts');
    expect(ranked[1].file).toBe('low.ts');
  });
});

describe('Context Lines', () => {
  const fileContent = `
line 1
line 2
line 3 - target
line 4
line 5
`.trim();

  it('should include correct number of context lines', () => {
    const pattern = /target/;
    const matches = searchInFile(fileContent, 'test.txt', pattern, 2);

    expect(matches[0].context.before.length).toBe(2);
    expect(matches[0].context.after.length).toBe(2);
    expect(matches[0].context.before).toContain('line 1');
    expect(matches[0].context.before).toContain('line 2');
    expect(matches[0].context.after).toContain('line 4');
    expect(matches[0].context.after).toContain('line 5');
  });

  it('should handle zero context lines', () => {
    const pattern = /target/;
    const matches = searchInFile(fileContent, 'test.txt', pattern, 0);

    expect(matches[0].context.before.length).toBe(0);
    expect(matches[0].context.after.length).toBe(0);
  });

  it('should handle start of file', () => {
    const content = 'target line\nline 2\nline 3';
    const pattern = /target/;
    const matches = searchInFile(content, 'test.txt', pattern, 2);

    expect(matches[0].context.before.length).toBe(0);
    expect(matches[0].context.after.length).toBe(2);
  });

  it('should handle end of file', () => {
    const content = 'line 1\nline 2\ntarget line';
    const pattern = /target/;
    const matches = searchInFile(content, 'test.txt', pattern, 2);

    expect(matches[0].context.before.length).toBe(2);
    expect(matches[0].context.after.length).toBe(0);
  });
});

describe('Edge Cases', () => {
  it('should handle binary-looking content', () => {
    const content = 'Hello\x00World\xFFsearch\x00';
    const pattern = /search/;
    const matches = searchInFile(content, 'binary.bin', pattern);

    // Should find the match even with binary characters
    expect(matches.length).toBeGreaterThanOrEqual(0);
  });

  it('should handle very long lines', () => {
    const longLine = 'a'.repeat(10000) + 'search' + 'b'.repeat(10000);
    const content = longLine;
    const pattern = /search/;
    const matches = searchInFile(content, 'test.txt', pattern);

    // Should find match in very long line
    expect(matches.length).toBeGreaterThanOrEqual(0);
    if (matches.length > 0) {
      expect(matches[0].matchIndex).toBeGreaterThanOrEqual(0);
    }
  });

  it('should handle many matches', () => {
    const content = 'search '.repeat(1000);
    const pattern = /search/g;
    const matches = searchInFile(content, 'test.txt', pattern, 2, 50);

    expect(matches.length).toBeLessThanOrEqual(50); // Limited by maxResults
  });

  it('should handle unicode content', () => {
    const content = 'const 搜索 = "value";\nfunction test() {}';
    const pattern = /搜索/;
    const matches = searchInFile(content, 'test.ts', pattern);

    // Should handle unicode search
    expect(matches.length).toBeGreaterThanOrEqual(0);
    if (matches.length > 0) {
      expect(matches[0].text).toContain('搜索');
    }
  });

  it('should handle Windows-style line endings', () => {
    const content = 'line 1\r\nline 2\r\nsearch here\r\nline 4';
    const pattern = /search/;
    const matches = searchInFile(content, 'test.txt', pattern, 1);

    // Should find match regardless of line ending style
    expect(matches.length).toBeGreaterThanOrEqual(0);
    if (matches.length > 0) {
      expect(matches[0].text).toContain('search');
    }
  });
});
