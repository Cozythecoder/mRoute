import {
  createSearchPattern,
  searchInFile,
  type ContentMatch,
} from '@mroute/core/search';

// In-memory content cache
const contentCache = new Map<string, string>();

interface ContentSearchResult {
  file: string;
  matches: ContentMatch[];
  totalMatches: number;
}

/**
 * GET /api/search/content - Content search (Grep style)
 */
export default defineEventHandler(async (event) => {
  const query = getQuery(event);
  const q = (query.q as string) || '';
  const path = query.path as string | undefined;
  const contextLines = parseInt(query.context as string) || 2;
  const maxResults = parseInt(query.limit as string) || 50;
  const caseSensitive = query.case === 'true';
  const wholeWord = query.word === 'true';

  if (!q) {
    return {
      query: '',
      results: [],
      total: 0,
    };
  }

  // Create search pattern
  const pattern = createSearchPattern(q, { caseSensitive, wholeWord });

  // Get files to search
  const filesToSearch = getFilesToSearch(path);

  // Search each file
  const results: ContentSearchResult[] = [];
  let totalMatches = 0;

  for (const [filePath, content] of filesToSearch) {
    const matches = searchInFile(content, filePath, pattern, contextLines, maxResults - totalMatches);

    if (matches.length > 0) {
      results.push({
        file: filePath,
        matches,
        totalMatches: matches.length,
      });
      totalMatches += matches.length;

      if (totalMatches >= maxResults) break;
    }
  }

  // Sort results by file path
  results.sort((a, b) => a.file.localeCompare(b.file));

  return {
    query: q,
    results: results.map(r => ({
      file: r.file,
      matches: r.matches.map(m => ({
        line: m.line,
        column: m.column,
        text: m.text,
        context: m.context,
        matchIndex: m.matchIndex,
        matchLength: m.matchLength,
      })),
      totalMatches: r.totalMatches,
    })),
    total: totalMatches,
    options: {
      caseSensitive,
      wholeWord,
      contextLines,
    },
  };
});

function getFilesToSearch(pathFilter?: string): Map<string, string> {
  const result = new Map<string, string>();

  for (const [filePath, content] of contentCache) {
    if (!pathFilter || filePath.includes(pathFilter)) {
      result.set(filePath, content);
    }
  }

  return result;
}

export function addContentToCache(filePath: string, content: string): void {
  contentCache.set(filePath, content);
}

export function clearContentCache(): void {
  contentCache.clear();
}
