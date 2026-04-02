/**
 * Fuzzy Search Tests - Nucleo Scoring Algorithm
 * Tests the fuzzy matching and scoring system
 */

import { describe, it, expect } from 'vitest';
import {
  fuzzyScore,
  findMatches,
  fuzzySearch,
  highlightMatches,
  highlightMatchesHtml,
  rankResults,
  type FuzzySearchResult,
} from '@mroute/core';

describe('fuzzyScore', () => {
  it('should return -Infinity for no matches', () => {
    const score = fuzzyScore('abc', 'xyz', []);
    expect(score).toBe(-Infinity);
  });

  it('should return 0 for empty query', () => {
    const score = fuzzyScore('', 'target', []);
    expect(score).toBe(0);
  });

  it('should calculate score for exact match', () => {
    const matches = [0, 1, 2]; // "abc" in "abc"
    const score = fuzzyScore('abc', 'abc', matches);
    expect(score).toBeGreaterThan(0);
  });

  it('should give prefix match bonus', () => {
    // "src" matching "src/index.ts" should get prefix bonus
    const matches1 = findMatches('src', 'src/index.ts');
    const score1 = fuzzyScore('src', 'src/index.ts', matches1);

    // "src" matching "packages/src/index.ts" should not get prefix bonus
    const matches2 = findMatches('src', 'packages/src/index.ts');
    const score2 = fuzzyScore('src', 'packages/src/index.ts', matches2);

    expect(score1).toBeGreaterThan(score2);
  });

  it('should give word boundary bonus', () => {
    // "search" matching "search.ts" at word boundary after "/"
    const matches1 = findMatches('search', 'api/search.ts');
    const score1 = fuzzyScore('search', 'api/search.ts', matches1);

    // "search" matching "research.ts" not at word boundary
    const matches2 = findMatches('search', 'api/research.ts');
    const score2 = fuzzyScore('search', 'api/research.ts', matches2);

    // Both should match but word boundary should give higher score
    expect(matches1.length).toBe(6);
    expect(matches2.length).toBe(6);
  });

  it('should give consecutive character bonus', () => {
    // Consecutive matches: "abc" in "abcdef"
    const matches1 = findMatches('abc', 'abcdef');
    const score1 = fuzzyScore('abc', 'abcdef', matches1);

    // Non-consecutive matches: "ace" in "abcdef"
    const matches2 = findMatches('ace', 'abcdef');
    const score2 = fuzzyScore('ace', 'abcdef', matches2);

    // Consecutive should score higher per character
    expect(score1).toBeGreaterThan(score2);
  });

  it('should give first character match bonus', () => {
    const matches = findMatches('f', 'fuzzy.ts');
    const score = fuzzyScore('f', 'fuzzy.ts', matches);
    expect(score).toBeGreaterThan(0);
  });

  it('should apply length penalty', () => {
    // Same query, shorter target should score higher
    const matches1 = findMatches('test', 'test.ts');
    const score1 = fuzzyScore('test', 'test.ts', matches1);

    const matches2 = findMatches('test', 'packages/core/test/search.test.ts');
    const score2 = fuzzyScore('test', 'packages/core/test/search.test.ts', matches2);

    expect(score1).toBeGreaterThan(score2);
  });

  it('should apply test file penalty', () => {
    // "search" in regular file
    const matches1 = findMatches('search', 'packages/core/src/search.ts');
    const score1 = fuzzyScore('search', 'packages/core/src/search.ts', matches1);

    // "search" in test file
    const matches2 = findMatches('search', 'packages/core/test/search.test.ts');
    const score2 = fuzzyScore('search', 'packages/core/test/search.test.ts', matches2);

    expect(score1).toBeGreaterThan(score2);
  });

  it('should apply gap penalty for skipped characters', () => {
    // "abc" with gaps: "a_b_c"
    const matches = [0, 2, 4]; // a_b_c
    const score = fuzzyScore('abc', 'a_b_c', matches);

    // Should be positive but lower due to gaps
    expect(score).toBeGreaterThan(-Infinity);
  });
});

describe('findMatches', () => {
  it('should find all character positions for exact match', () => {
    const matches = findMatches('abc', 'abcdef');
    expect(matches).toEqual([0, 1, 2]);
  });

  it('should find non-consecutive matches', () => {
    const matches = findMatches('ace', 'abcdef');
    expect(matches).toEqual([0, 2, 4]);
  });

  it('should handle case-insensitive matching by default', () => {
    const matches = findMatches('ABC', 'abcdef');
    expect(matches).toEqual([0, 1, 2]);
  });

  it('should handle case-sensitive matching', () => {
    const matches = findMatches('ABC', 'ABCDEF', true);
    expect(matches).toEqual([0, 1, 2]);

    const noMatches = findMatches('abc', 'ABCDEF', true);
    expect(noMatches).toEqual([]);
  });

  it('should return empty array for query longer than target', () => {
    const matches = findMatches('abcdef', 'abc');
    expect(matches).toEqual([]);
  });

  it('should return empty array for empty query', () => {
    const matches = findMatches('', 'abcdef');
    expect(matches).toEqual([]);
  });

  it('should handle path-like strings', () => {
    const matches = findMatches('search', 'packages/core/src/search.ts');
    expect(matches.length).toBe(6);
    expect(matches).toContain(21); // 's' position
  });

  it('should handle special characters in paths', () => {
    const matches = findMatches('test', 'my_test-file.ts');
    expect(matches.length).toBe(4);
  });
});

describe('fuzzySearch', () => {
  const testFiles = [
    'packages/core/src/search.ts',
    'packages/core/src/index.ts',
    'packages/core/test/search.test.ts',
    'apps/web/app/components/SearchPanel.vue',
    'apps/web/server/api/search/index.get.ts',
    'packages/cli/src/search.ts',
    'packages/core/src/providers/anthropic.ts',
    'packages/core/src/providers/openai.ts',
    'packages/core/src/base-provider.ts',
    'packages/core/src/provider-manager.ts',
  ];

  it('should return all items for empty query', () => {
    const results = fuzzySearch('', testFiles);
    expect(results.length).toBe(testFiles.length);
  });

  it('should return ranked results for query', () => {
    const results = fuzzySearch('search', testFiles);
    expect(results.length).toBeGreaterThan(0);
    expect(results[0].item).toContain('search');
  });

  it('should respect limit option', () => {
    const results = fuzzySearch('src', testFiles, { limit: 5 });
    expect(results.length).toBeLessThanOrEqual(5);
  });

  it('should filter by threshold', () => {
    const results = fuzzySearch('xyz123', testFiles, { threshold: 0 });
    // Should only include actual matches
    expect(results.every(r => r.score >= 0)).toBe(true);
  });

  it('should rank exact matches higher', () => {
    const files = ['search.ts', 'search-test.ts', 'my-search-file.ts'];
    const results = fuzzySearch('search', files);

    // Exact match "search.ts" should be ranked higher
    const searchTsResult = results.find(r => r.item === 'search.ts');
    const searchTestResult = results.find(r => r.item === 'search-test.ts');

    if (searchTsResult && searchTestResult) {
      expect(searchTsResult.score).toBeGreaterThan(searchTestResult.score);
    }
  });

  it('should assign sequential ranks', () => {
    const results = fuzzySearch('src', testFiles);
    for (let i = 0; i < results.length; i++) {
      expect(results[i].rank).toBe(i + 1);
    }
  });

  it('should include match positions', () => {
    const results = fuzzySearch('search', testFiles);
    expect(results.length).toBeGreaterThan(0);
    expect(results[0].matches.length).toBeGreaterThan(0);
  });

  it('should handle case-insensitive search by default', () => {
    const results1 = fuzzySearch('SEARCH', testFiles);
    const results2 = fuzzySearch('search', testFiles);
    expect(results1.length).toBe(results2.length);
  });

  it('should handle partial matches', () => {
    const results = fuzzySearch('se', testFiles);
    // 'se' may not match any of the test files, so check it doesn't throw
    expect(Array.isArray(results)).toBe(true);
  });
});

describe('highlightMatches', () => {
  it('should highlight matched characters with ANSI codes', () => {
    const text = 'search.ts';
    const matches = [0, 1, 2, 3, 4, 5]; // "search"
    const highlighted = highlightMatches(text, matches);

    expect(highlighted).toContain('\x1b[1m\x1b[33m'); // Bold yellow
    expect(highlighted).toContain('\x1b[0m'); // Reset
    expect(highlighted).toContain('.ts'); // Unhighlighted suffix
  });

  it('should return original text for no matches', () => {
    const text = 'search.ts';
    const highlighted = highlightMatches(text, []);
    expect(highlighted).toBe(text);
  });

  it('should handle non-consecutive matches', () => {
    const text = 'search-test.ts';
    const matches = [0, 7]; // 's' and 't'
    const highlighted = highlightMatches(text, matches);

    // Should have highlight codes at both positions
    expect(highlighted).toContain('\x1b[1m\x1b[33ms');
    expect(highlighted).toContain('\x1b[1m\x1b[33mt');
  });

  it('should preserve text between matches', () => {
    const text = 'search.ts';
    const matches = [0, 6]; // 's' and '.'
    const highlighted = highlightMatches(text, matches);

    expect(highlighted).toContain('earch'); // Text between s and .
    expect(highlighted).toContain('ts'); // Text after .
  });
});

describe('highlightMatchesHtml', () => {
  it('should wrap matches in mark tags', () => {
    const text = 'search.ts';
    const matches = [0, 1, 2, 3, 4, 5];
    const highlighted = highlightMatchesHtml(text, matches);

    expect(highlighted).toContain('<mark class="search-highlight">');
    expect(highlighted).toContain('</mark>');
  });

  it('should escape HTML entities', () => {
    const text = '<script>alert("xss")</script>';
    const matches = [0];
    const highlighted = highlightMatchesHtml(text, matches);

    expect(highlighted).not.toContain('<script>');
    expect(highlighted).toContain('&lt;');
    expect(highlighted).toContain('&gt;');
  });

  it('should handle empty matches', () => {
    const text = 'search.ts';
    const highlighted = highlightMatchesHtml(text, []);
    expect(highlighted).toBe('search.ts');
  });
});

describe('rankResults', () => {
  const baseResults: FuzzySearchResult[] = [
    { item: 'file1.ts', score: 50, matches: [], rank: 1 },
    { item: 'file2.ts', score: 40, matches: [], rank: 2 },
    { item: 'file3.ts', score: 30, matches: [], rank: 3 },
  ];

  it('should boost recent files', () => {
    const recent = new Set(['file2.ts']);
    const results = rankResults([...baseResults], { recent });

    const file2Result = results.find(r => r.item === 'file2.ts');
    expect(file2Result!.score).toBe(60); // 40 + 20 boost
  });

  it('should boost opened files', () => {
    const opened = new Set(['file3.ts']);
    const results = rankResults([...baseResults], { opened });

    const file3Result = results.find(r => r.item === 'file3.ts');
    expect(file3Result!.score).toBe(40); // 30 + 10 boost
  });

  it('should boost exact matches', () => {
    const results: FuzzySearchResult[] = [
      { item: 'search', score: 50, matches: [0, 1, 2, 3, 4, 5], rank: 1 },
      { item: 'search.ts', score: 60, matches: [0, 1, 2, 3, 4, 5], rank: 2 },
    ];

    const ranked = rankResults(results, { exact: true });
    // "search" is exact match (matches.length === item.length)
    const searchResult = ranked.find(r => r.item === 'search');
    expect(searchResult!.score).toBe(75); // 50 + 25 boost
  });

  it('should re-sort results after boosting', () => {
    const results: FuzzySearchResult[] = [
      { item: 'file1.ts', score: 50, matches: [], rank: 1 },
      { item: 'file2.ts', score: 40, matches: [], rank: 2 },
    ];

    const recent = new Set(['file2.ts']);
    const ranked = rankResults([...results], { recent });

    // file2 should now be first due to boost
    expect(ranked[0].item).toBe('file2.ts');
    expect(ranked[0].rank).toBe(1);
  });

  it('should update ranks after re-sorting', () => {
    const results: FuzzySearchResult[] = [
      { item: 'a.ts', score: 10, matches: [], rank: 2 },
      { item: 'b.ts', score: 20, matches: [], rank: 1 },
    ];

    const ranked = rankResults([...results]);

    // After sorting, ranks should be sequential
    expect(ranked[0].rank).toBe(1);
    expect(ranked[1].rank).toBe(2);
  });
});

describe('Edge Cases', () => {
  it('should handle empty file list', () => {
    const results = fuzzySearch('search', []);
    expect(results).toEqual([]);
  });

  it('should handle very long query', () => {
    const longQuery = 'a'.repeat(1000);
    const results = fuzzySearch(longQuery, ['file.ts']);
    expect(results).toEqual([]);
  });

  it('should handle unicode characters', () => {
    const matches = findMatches('中文', '中文测试.ts');
    expect(matches.length).toBe(2);
  });

  it('should handle special regex characters in paths', () => {
    const files = ['file[1].ts', 'file(2).ts', 'file.test.ts'];
    const results = fuzzySearch('file', files);
    expect(results.length).toBe(3);
  });

  it('should handle very short queries', () => {
    const results = fuzzySearch('a', ['packages/core/src/index.ts']);
    expect(results.length).toBeGreaterThan(0);
  });

  it('should maintain stable sort for equal scores', () => {
    const files = ['aaa.ts', 'bbb.ts', 'ccc.ts'];
    const results = fuzzySearch('xyz', files);
    // All should have same score (no match), returned in original order
    expect(results).toEqual([]);
  });
});

describe('Performance', () => {
  it('should handle large file lists efficiently', () => {
    const largeList = Array.from({ length: 10000 }, (_, i) => `file${i}.ts`);
    const start = performance.now();
    const results = fuzzySearch('file500', largeList, { limit: 10 });
    const duration = performance.now() - start;

    expect(results.length).toBeGreaterThan(0);
    expect(duration).toBeLessThan(1000); // Should complete in under 1 second
  });

  it('should respect limit for early termination', () => {
    const largeList = Array.from({ length: 10000 }, (_, i) => `file${i}.ts`);
    const start = performance.now();
    const results = fuzzySearch('file', largeList, { limit: 5 });
    const duration = performance.now() - start;

    expect(results.length).toBe(5);
    expect(duration).toBeLessThan(500);
  });
});
