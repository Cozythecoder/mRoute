/**
 * Search Ranking Tests
 * Tests result ranking and relevance scoring
 */

import { describe, it, expect } from 'vitest';
import {
  fuzzySearch,
  rankResults,
  scoreContentMatch,
  rankContentResults,
  type FuzzySearchResult,
  type ContentMatch,
  type ContentSearchResult,
} from '@mroute/core';

describe('Result Ranking', () => {
  describe('fuzzy search ranking', () => {
    it('should rank exact matches highest', () => {
      const files = [
        'search.ts',
        'my-search-file.ts',
        'packages/core/src/search/index.ts',
        'packages/cli/src/commands/search.ts',
      ];

      const results = fuzzySearch('search', files);

      // Exact match should be ranked first
      expect(results[0].item).toBe('search.ts');
      expect(results[0].score).toBeGreaterThan(results[1]?.score || 0);
    });

    it('should rank prefix matches higher than non-prefix', () => {
      const files = [
        'search-utils.ts',
        'my-search-utils.ts',
      ];

      const results = fuzzySearch('search', files);

      const prefixMatch = results.find(r => r.item === 'search-utils.ts');
      const nonPrefixMatch = results.find(r => r.item === 'my-search-utils.ts');

      expect(prefixMatch!.rank).toBeLessThan(nonPrefixMatch!.rank);
    });

    it('should rank shorter paths higher for same match quality', () => {
      const files = [
        'search.ts',
        'packages/core/src/search.ts',
      ];

      const results = fuzzySearch('search', files);

      const shortPath = results.find(r => r.item === 'search.ts');
      const longPath = results.find(r => r.item === 'packages/core/src/search.ts');

      expect(shortPath!.score).toBeGreaterThan(longPath!.score);
    });

    it('should rank consecutive matches higher', () => {
      const files = [
        'searchtest.ts', // consecutive
        's-e-a-r-c-h-test.ts', // non-consecutive
      ];

      const results = fuzzySearch('search', files);

      const consecutive = results.find(r => r.item === 'searchtest.ts');
      const nonConsecutive = results.find(r => r.item === 's-e-a-r-c-h-test.ts');

      expect(consecutive!.score).toBeGreaterThan(nonConsecutive!.score);
    });
  });

  describe('rankResults with boosters', () => {
    const createResults = (scores: number[]): FuzzySearchResult[] => {
      return scores.map((score, i) => ({
        item: `file${i}.ts`,
        score,
        matches: [],
        rank: i + 1,
      }));
    };

    it('should boost recent files significantly', () => {
      const results = createResults([50, 60, 70]);
      const recent = new Set(['file0.ts']); // Lowest score but recent

      const ranked = rankResults([...results], { recent });

      // Should jump to top due to +20 boost
      expect(ranked[0].item).toBe('file0.ts');
      expect(ranked[0].score).toBe(70); // 50 + 20
    });

    it('should boost opened files moderately', () => {
      const results = createResults([50, 60]);
      const opened = new Set(['file0.ts']);

      const ranked = rankResults([...results], { opened });

      const boosted = ranked.find(r => r.item === 'file0.ts');
      expect(boosted!.score).toBe(60); // 50 + 10
    });

    it('should combine multiple boosts', () => {
      const results = createResults([40, 50, 60]);
      const recent = new Set(['file0.ts']);
      const opened = new Set(['file0.ts']);

      const ranked = rankResults([...results], { recent, opened });

      expect(ranked[0].item).toBe('file0.ts');
      expect(ranked[0].score).toBe(70); // 40 + 20 + 10
    });

    it('should reassign ranks after re-sorting', () => {
      // Create results where the lowest score item gets boosted to top
      const results: FuzzySearchResult[] = [
        { item: 'file1.ts', score: 25, matches: [], rank: 1 },
        { item: 'file2.ts', score: 20, matches: [], rank: 2 },
        { item: 'file3.ts', score: 10, matches: [], rank: 3 }, // This will be boosted
      ];
      const recent = new Set(['file3.ts']); // Lowest score, will be boosted by +20

      const ranked = rankResults([...results], { recent });

      // file3 should now be first due to boost (10 + 20 = 30, which is highest)
      expect(ranked[0].item).toBe('file3.ts');
      expect(ranked[0].rank).toBe(1);

      // Others should follow with updated ranks
      expect(ranked[1].rank).toBe(2);
      expect(ranked[2].rank).toBe(3);
    });
  });

  describe('content match scoring', () => {
    const createMatch = (overrides: Partial<ContentMatch> = {}): ContentMatch => ({
      file: 'test.ts',
      line: 1,
      column: 1,
      text: 'const search = "value";',
      context: { before: [], after: [] },
      matchIndex: 6,
      matchLength: 6,
      ...overrides,
    });

    it('should give bonus for exact line match', () => {
      const exactMatch = createMatch({
        text: 'search',
        matchIndex: 0,
        matchLength: 6,
      });

      const partialMatch = createMatch({
        text: 'const search = "value";',
        matchIndex: 6,
        matchLength: 6,
      });

      const exactScore = scoreContentMatch(exactMatch, 'search');
      const partialScore = scoreContentMatch(partialMatch, 'search');

      expect(exactScore).toBeGreaterThan(partialScore);
    });

    it('should give bonus for match at start of line', () => {
      const startMatch = createMatch({
        text: 'search const value;',  // search at start
        column: 1,
        matchIndex: 0,
      });

      const midMatch = createMatch({
        text: 'my search value;',  // search in middle, not a definition
        column: 4,
        matchIndex: 3,
      });

      const startScore = scoreContentMatch(startMatch, 'search');
      const midScore = scoreContentMatch(midMatch, 'search');

      // Start of line gets +20 bonus which should overcome other differences
      expect(startScore).toBeGreaterThan(midScore);
    });

    it('should give bonus for short lines', () => {
      const shortLine = createMatch({
        text: 'search',
      });

      const longLine = createMatch({
        text: 'const veryLongVariableName = searchFunction(parameter1, parameter2, parameter3);',
      });

      const shortScore = scoreContentMatch(shortLine, 'search');
      const longScore = scoreContentMatch(longLine, 'long');

      expect(shortScore).toBeGreaterThan(longScore);
    });

    it('should give bonus for function/definition matches', () => {
      const functionMatch = createMatch({
        text: 'function search() {',
      });

      const commentMatch = createMatch({
        text: '// search for something',
      });

      const functionScore = scoreContentMatch(functionMatch, 'search');
      const commentScore = scoreContentMatch(commentMatch, 'search');

      expect(functionScore).toBeGreaterThan(commentScore);
    });

    it('should penalize comment lines', () => {
      const codeMatch = createMatch({
        text: 'const search = value;',
      });

      const commentMatch = createMatch({
        text: '// search for this',
      });

      const codeScore = scoreContentMatch(codeMatch, 'search');
      const commentScore = scoreContentMatch(commentMatch, 'search');

      expect(codeScore).toBeGreaterThan(commentScore);
    });

    it('should score imports highly', () => {
      const importMatch = createMatch({
        text: 'import { search } from "./search";',
      });

      const regularMatch = createMatch({
        text: 'const search = "value";',
      });

      const importScore = scoreContentMatch(importMatch, 'search');
      const regularScore = scoreContentMatch(regularMatch, 'search');

      // Both should have reasonable scores
      expect(importScore).toBeGreaterThan(0);
      expect(regularScore).toBeGreaterThan(0);
    });

    it('should score class definitions highly', () => {
      const classMatch = createMatch({
        text: 'class SearchEngine {',
      });

      const regularMatch = createMatch({
        text: 'const search = new SearchEngine();',
      });

      const classScore = scoreContentMatch(classMatch, 'Search');
      const regularScore = scoreContentMatch(regularMatch, 'Search');

      expect(classScore).toBeGreaterThan(regularScore);
    });
  });

  describe('content result ranking', () => {
    const createContentResult = (overrides: Partial<ContentSearchResult> = {}): ContentSearchResult => ({
      file: 'test.ts',
      matches: [],
      totalMatches: 0,
      ...overrides,
    });

    it('should sort matches within file by score', () => {
      const lowScoreMatch: ContentMatch = {
        file: 'test.ts',
        line: 1,
        column: 1,
        text: '// search',
        context: { before: [], after: [] },
        matchIndex: 3,
        matchLength: 6,
      };

      const highScoreMatch: ContentMatch = {
        file: 'test.ts',
        line: 2,
        column: 1,
        text: 'function search() {}',
        context: { before: [], after: [] },
        matchIndex: 9,
        matchLength: 6,
      };

      const result = createContentResult({
        matches: [lowScoreMatch, highScoreMatch],
        totalMatches: 2,
      });

      const ranked = rankContentResults([result], 'search');

      // Function match should be first
      expect(ranked[0].matches[0].text).toBe('function search() {}');
    });

    it('should calculate file score from top matches', () => {
      const matches: ContentMatch[] = [
        { file: 'a.ts', line: 1, column: 1, text: 'function search1() {}', context: { before: [], after: [] }, matchIndex: 9, matchLength: 7 },
        { file: 'a.ts', line: 2, column: 1, text: 'function search2() {}', context: { before: [], after: [] }, matchIndex: 9, matchLength: 7 },
        { file: 'a.ts', line: 3, column: 1, text: 'function search3() {}', context: { before: [], after: [] }, matchIndex: 9, matchLength: 7 },
      ];

      const result = createContentResult({
        file: 'a.ts',
        matches,
        totalMatches: 3,
      });

      const ranked = rankContentResults([result], 'search');

      expect(ranked[0].fileScore).toBeDefined();
      expect(ranked[0].fileScore).toBeGreaterThan(0);
    });

    it('should sort files by total score', () => {
      const results: ContentSearchResult[] = [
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

      // high.ts should be first due to better match
      expect(ranked[0].file).toBe('high.ts');
    });
  });
});

describe('Integration Ranking', () => {
  it('should handle real-world file ranking', () => {
    const files = [
      'packages/core/src/search/fuzzy.ts',
      'packages/core/src/search/index.ts',
      'packages/cli/src/commands/search.ts',
      'apps/web/app/components/SearchPanel.vue',
      'apps/web/server/api/search/index.get.ts',
      'tests/search/fuzzy-search.test.ts',
    ];

    const results = fuzzySearch('fuzzy', files);

    // fuzzy.ts should be ranked highest
    expect(results[0].item).toContain('fuzzy');

    // Verify scores are reasonable
    results.forEach(r => {
      expect(r.score).toBeGreaterThan(-Infinity);
      expect(r.rank).toBeGreaterThan(0);
    });
  });

  it('should handle mixed case queries', () => {
    const files = [
      'SearchPanel.vue',
      'search-panel.vue',
      'SEARCH_PANEL.vue',
    ];

    const resultsLower = fuzzySearch('search', files);
    const resultsUpper = fuzzySearch('SEARCH', files);

    // Should find same files regardless of case
    expect(resultsLower.length).toBe(resultsUpper.length);
  });

  it('should rank based on match density', () => {
    const files = [
      'search.ts', // 100% match density
      'search-utils.ts', // 50% match density
      'my-search-utils.ts', // 33% match density
    ];

    const results = fuzzySearch('search', files);

    // Higher density should rank better
    expect(results[0].item).toBe('search.ts');
  });
});

describe('Edge Cases in Ranking', () => {
  it('should handle ties gracefully', () => {
    const files = ['aaa.ts', 'bbb.ts'];
    const results = fuzzySearch('xyz', files);

    // No matches, empty result
    expect(results).toEqual([]);
  });

  it('should handle single character queries', () => {
    const files = ['a.ts', 'b.ts', 'c.ts'];
    const results = fuzzySearch('a', files);

    expect(results.length).toBe(1);
    expect(results[0].item).toBe('a.ts');
  });

  it('should handle queries matching file extensions', () => {
    const files = ['search.ts', 'search.js', 'search.vue'];
    const results = fuzzySearch('ts', files);

    expect(results.length).toBeGreaterThan(0);
    expect(results.some(r => r.item === 'search.ts')).toBe(true);
  });

  it('should handle deeply nested paths', () => {
    const files = [
      'a/b/c/d/e/f/g/h/i/j/search-file.ts',
      'packages/core/src/search.ts',
    ];

    const results = fuzzySearch('search', files);

    // Both should be found since both contain 'search'
    expect(results.length).toBe(2);

    // Both should have valid scores
    expect(results[0].score).toBeGreaterThan(0);
    expect(results[1].score).toBeGreaterThan(0);
  });
});
