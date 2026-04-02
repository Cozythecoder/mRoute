import {
  fuzzySearch,
  type FuzzySearchResult,
} from '@mroute/core/search';

// In-memory file index (would be persistent in production)
const fileIndex: string[] = [];

/**
 * GET /api/search/files - Fuzzy file search
 */
export default defineEventHandler(async (event) => {
  const query = getQuery(event);
  const q = (query.q as string) || '';
  const limit = parseInt(query.limit as string) || 20;
  const threshold = parseFloat(query.threshold as string) || 0;

  // Get all indexed files
  const files = getIndexedFiles();

  // Perform fuzzy search
  const results = fuzzySearch(q, files, {
    limit,
    threshold,
    caseSensitive: false,
  });

  return {
    query: q,
    results: results.map((r: FuzzySearchResult) => ({
      path: r.item,
      score: r.score,
      matches: r.matches,
      rank: r.rank,
    })),
    total: results.length,
    timing: {
      duration: 0, // Would measure actual duration
      indexed: files.length,
    },
  };
});

function getIndexedFiles(): string[] {
  // In production, this would come from a proper file index
  // For now, return sample data or use the global index
  return fileIndex.length > 0
    ? fileIndex
    : [
        'packages/core/src/index',
        'packages/core/src/search/fuzzy',
        'packages/core/src/search/content',
        'apps/web/app/components/SearchPanel.vue',
        'apps/web/server/api/search/index.get',
      ];
}

export function addFilesToIndex(files: string[]): void {
  fileIndex.push(...files);
}
