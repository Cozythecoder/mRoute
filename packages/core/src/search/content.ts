/**
 * Content search module - Grep-style text searching with context
 */

export interface ContentMatch {
  file: string;
  line: number;
  column: number;
  text: string;
  context: {
    before: string[];
    after: string[];
  };
  matchIndex: number;
  matchLength: number;
}

export interface ContentSearchOptions {
  pattern: string | RegExp;
  path?: string;
  glob?: string;
  caseSensitive?: boolean;
  wholeWord?: boolean;
  contextLines?: number;
  maxResults?: number;
  includeBinary?: boolean;
}

export interface ContentSearchResult {
  file: string;
  matches: ContentMatch[];
  totalMatches: number;
}

/**
 * Create a RegExp from search options
 */
export function createSearchPattern(
  query: string,
  options: Pick<ContentSearchOptions, 'caseSensitive' | 'wholeWord'>
): RegExp {
  const { caseSensitive = false, wholeWord = false } = options;

  let pattern = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  if (wholeWord) {
    pattern = `\\b${pattern}\\b`;
  }

  return new RegExp(pattern, caseSensitive ? 'g' : 'gi');
}

/**
 * Search content within a single file
 */
export function searchInFile(
  content: string,
  filePath: string,
  pattern: RegExp,
  contextLines = 2,
  maxResults = 100
): ContentMatch[] {
  if (!content || !filePath) return [];
  const matches: ContentMatch[] = [];
  const lines = content.split('\n');

  for (let lineIndex = 0; lineIndex < lines.length; lineIndex++) {
    const line = lines[lineIndex];
    if (line === undefined) continue;
    pattern.lastIndex = 0;

    let match: RegExpExecArray | null;
    while ((match = pattern.exec(line)) !== null && matches.length < maxResults) {
      const start = Math.max(0, lineIndex - contextLines);
      const end = Math.min(lines.length, lineIndex + contextLines + 1);

      matches.push({
        file: filePath,
        line: lineIndex + 1,
        column: match.index + 1,
        text: line,
        context: {
          before: lines.slice(start, lineIndex),
          after: lines.slice(lineIndex + 1, end),
        },
        matchIndex: match.index,
        matchLength: match[0].length,
      });

      // Prevent infinite loop on zero-length matches
      if (match.index === pattern.lastIndex) {
        pattern.lastIndex++;
      }
    }
  }

  return matches;
}

/**
 * Search content across multiple files
 */
export async function searchContent(
  files: Map<string, string>,
  options: ContentSearchOptions
): Promise<ContentSearchResult[]> {
  const {
    pattern: query,
    contextLines = 2,
    maxResults = 100,
  } = options;

  const pattern = typeof query === 'string'
    ? createSearchPattern(query, options)
    : query;

  const results: ContentSearchResult[] = [];

  for (const [filePath, content] of files) {
    if (!filePath || !content) continue;
    const matches = searchInFile(content, filePath, pattern, contextLines, maxResults);

    if (matches.length > 0) {
      results.push({
        file: filePath,
        matches,
        totalMatches: matches.length,
      });
    }
  }

  // Sort by file path for consistent results
  results.sort((a, b) => a.file.localeCompare(b.file));

  return results;
}

/**
 * Calculate relevance score for content matches
 */
export function scoreContentMatch(match: ContentMatch, query: string): number {
  let score = 0;

  // Exact match bonus
  if (match.text.trim() === query) {
    score += 50;
  }

  // Match at start of line bonus
  if (match.column === 1) {
    score += 20;
  }

  // Short line bonus (more relevant)
  score += Math.max(0, 50 - match.text.length);

  // Function/definition detection
  const trimmed = match.text.trim();
  if (/^(function|class|const|let|var|interface|type|export|import)\s/.test(trimmed)) {
    score += 30;
  }

  // Comment line penalty
  if (/^\s*(\/\/|\/\*|\*|#)/.test(trimmed)) {
    score -= 10;
  }

  return score;
}

/**
 * Group matches by file and rank them
 */
export function rankContentResults(
  results: ContentSearchResult[],
  query: string
): ContentSearchResult[] {
  for (const result of results) {
    // Score individual matches
    for (const match of result.matches) {
      match.score = scoreContentMatch(match, query);
    }

    // Sort matches within file by score
    result.matches.sort((a, b) => (b.score || 0) - (a.score || 0));

    // Calculate file score (sum of top matches)
    result.fileScore = result.matches.slice(0, 5).reduce((sum, m) => sum + (m.score || 0), 0);
  }

  // Sort files by score
  results.sort((a, b) => (b.fileScore || 0) - (a.fileScore || 0));

  return results;
}

// Extend ContentSearchResult to include score
declare module './content' {
  interface ContentSearchResult {
    fileScore?: number;
  }

  interface ContentMatch {
    score?: number;
  }
}
