/**
 * Fuzzy search implementation with nucleo-style scoring
 * Optimized for file/code searching with intelligent ranking
 */

export interface FuzzyMatch {
  index: number;
  score: number;
  matches: number[]; // Indices of matched characters
  isPrefix: boolean;
  isWordBoundary: boolean;
}

export interface FuzzySearchResult {
  item: string;
  score: number;
  matches: number[];
  rank: number;
}

export interface FuzzySearchOptions {
  limit?: number;
  threshold?: number;
  caseSensitive?: boolean;
  boostPrefix?: boolean;
  boostWordBoundary?: boolean;
}

// Default scoring constants
const SCORE_PREFIX = 15;
const SCORE_WORD_BOUNDARY = 10;
const SCORE_CONSECUTIVE = 5;
const SCORE_FIRST_CHAR = 3;
const SCORE_LENGTH_PENALTY = 0.1;
const SCORE_TEST_FILE_PENALTY = 5;
const SCORE_MIN_THRESHOLD = 0;

/**
 * Calculate fuzzy match score using nucleo-style algorithm
 */
export function fuzzyScore(query: string, target: string, matches: number[]): number {
  if (query.length === 0) return 0;
  if (matches.length === 0) return -Infinity;

  let score = 0;
  let consecutiveCount = 0;
  let isFirstChar = true;

  for (let i = 0; i < matches.length; i++) {
    const matchIndex = matches[i]!;
    const prevMatchIndex = i > 0 ? matches[i - 1]! : -1;
    const char = target[matchIndex];
    const prevChar = matchIndex > 0 ? target[matchIndex - 1] : '';

    // First character match bonus
    if (isFirstChar) {
      score += SCORE_FIRST_CHAR;
      isFirstChar = false;
    }

    // Prefix match (starts with query)
    if (i === 0 && matchIndex === 0) {
      score += SCORE_PREFIX;
    }

    // Word boundary match (after /, -, _, ., space)
    if (matchIndex === 0 || /[\/_\-.\s]/.test(prevChar!)) {
      score += SCORE_WORD_BOUNDARY;
    }

    // Consecutive character bonus
    if (prevMatchIndex !== -1 && matchIndex === prevMatchIndex + 1) {
      consecutiveCount++;
      score += SCORE_CONSECUTIVE * consecutiveCount;
    } else {
      consecutiveCount = 0;
    }

    // Gap penalty for skipped characters
    if (prevMatchIndex !== -1 && matchIndex > prevMatchIndex + 1) {
      score -= (matchIndex - prevMatchIndex - 1) * 0.5;
    }
  }

  // Length penalty (shorter is better)
  score -= target.length * SCORE_LENGTH_PENALTY;

  // Test file penalty
  if (target.includes('.test.') || target.includes('.spec.') || target.includes('__tests__')) {
    score -= SCORE_TEST_FILE_PENALTY;
  }

  return score;
}

/**
 * Find all character match positions using dynamic programming
 */
export function findMatches(query: string, target: string, caseSensitive = false): number[] {
  if (query.length === 0) return [];
  if (query.length > target.length) return [];

  const q = caseSensitive ? query : query.toLowerCase();
  const t = caseSensitive ? target : target.toLowerCase();

  const matches: number[] = [];
  let queryIndex = 0;

  for (let i = 0; i < t.length && queryIndex < q.length; i++) {
    if (t[i] === q[queryIndex]) {
      matches.push(i);
      queryIndex++;
    }
  }

  return queryIndex === q.length ? matches : [];
}

/**
 * Perform fuzzy search on a list of items
 */
export function fuzzySearch(
  query: string,
  items: string[],
  options: FuzzySearchOptions = {}
): FuzzySearchResult[] {
  const {
    limit = 20,
    threshold = SCORE_MIN_THRESHOLD,
    caseSensitive = false,
  } = options;

  if (!query.trim()) {
    return items.slice(0, limit).map((item, index) => ({
      item,
      score: 0,
      matches: [],
      rank: index,
    }));
  }

  const results: FuzzySearchResult[] = [];

  for (const item of items) {
    const matches = findMatches(query, item, caseSensitive);

    if (matches.length === query.length) {
      const score = fuzzyScore(query, item, matches);

      if (score >= threshold) {
        results.push({ item, score, matches, rank: 0 });
      }
    }
  }

  // Sort by score descending
  results.sort((a, b) => b.score - a.score);

  // Assign ranks
  results.forEach((r, i) => {
    r.rank = i + 1;
  });

  return results.slice(0, limit);
}

/**
 * Highlight matched characters in a string
 */
export function highlightMatches(text: string, matches: number[]): string {
  if (matches.length === 0) return text;

  let result = '';
  let lastIndex = 0;

  for (const matchIndex of matches) {
    // Add text before match
    if (matchIndex > lastIndex) {
      result += text.slice(lastIndex, matchIndex);
    }
    // Add highlighted match
    result += `\x1b[1m\x1b[33m${text[matchIndex]}\x1b[0m`;
    lastIndex = matchIndex + 1;
  }

  // Add remaining text
  if (lastIndex < text.length) {
    result += text.slice(lastIndex);
  }

  return result;
}

/**
 * Create HTML-highlighted version of matches
 */
export function highlightMatchesHtml(text: string, matches: number[]): string {
  if (matches.length === 0) return escapeHtml(text);

  let result = '';
  let lastIndex = 0;

  for (const matchIndex of matches) {
    if (matchIndex > lastIndex) {
      result += escapeHtml(text.slice(lastIndex, matchIndex));
    }
    result += `<mark class="search-highlight">${escapeHtml(text[matchIndex]!) }</mark>`;
    lastIndex = matchIndex + 1;
  }

  if (lastIndex < text.length) {
    result += escapeHtml(text.slice(lastIndex));
  }

  return result;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Rank results by relevance combining multiple factors
 */
export function rankResults(
  results: FuzzySearchResult[],
  boosters: { recent?: Set<string>; opened?: Set<string>; exact?: boolean } = {}
): FuzzySearchResult[] {
  const { recent = new Set(), opened = new Set(), exact = false } = boosters;

  for (const result of results) {
    // Boost recently accessed files
    if (recent.has(result.item)) {
      result.score += 20;
    }

    // Boost opened files
    if (opened.has(result.item)) {
      result.score += 10;
    }

    // Boost exact matches
    if (exact && result.matches.length === result.item.length) {
      result.score += 25;
    }
  }

  // Re-sort with new scores
  results.sort((a, b) => b.score - a.score);
  results.forEach((r, i) => {
    r.rank = i + 1;
  });

  return results;
}
