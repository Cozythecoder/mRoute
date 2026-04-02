/**
 * Unified Search API
 * GET /api/search?q=query&type=file,workflow&status=error&facets=true
 * Supports advanced query syntax: type:file status:success ext:ts provider:anthropic
 */

import { getSearchIndexManager, type SearchQuery, type SearchableType } from '../../utils/search/index';

export default defineEventHandler(async (event) => {
  const query = getQuery(event);

  // Validate query
  const searchQuery = query.q ? String(query.q) : '';
  if (!searchQuery.trim()) {
    return {
      documents: [],
      total: 0,
      query: '',
      timing: { indexSize: 0, searchTime: 0 },
    };
  }

  // Parse type filter
  let types: SearchableType[] | undefined;
  if (query.type) {
    types = String(query.type).split(',') as SearchableType[];
  }

  // Parse status filter
  const status = query.status ? String(query.status) : undefined;

  // Parse provider filter
  const provider = query.provider ? String(query.provider) : undefined;

  // Parse date range
  let dateFrom: number | undefined;
  let dateTo: number | undefined;
  if (query.dateFrom) {
    dateFrom = new Date(String(query.dateFrom)).getTime();
  }
  if (query.dateTo) {
    dateTo = new Date(String(query.dateTo)).getTime();
  }

  // Parse pagination
  const limit = query.limit ? parseInt(String(query.limit), 10) : 20;
  const offset = query.offset ? parseInt(String(query.offset), 10) : 0;

  // Parse sorting
  const sortBy = (query.sortBy as 'relevance' | 'date' | 'title') || 'relevance';

  // Parse facets flag
  const facets = query.facets === 'true' || query.facets === '1';

  try {
    const searchManager = await getSearchIndexManager(process.cwd());

    const searchOptions: SearchQuery = {
      q: searchQuery,
      types,
      status,
      provider,
      dateFrom,
      dateTo,
      limit,
      offset,
      sortBy,
      facets,
    };

    const results = searchManager.search(searchOptions);

    return {
      success: true,
      query: searchQuery,
      documents: results.documents.map(doc => ({
        id: doc.id,
        type: doc.type,
        title: doc.title,
        path: doc.path,
        timestamp: doc.timestamp,
        metadata: doc.metadata,
        score: doc.score,
        highlights: doc.highlights,
      })),
      total: results.total,
      facets: results.facets,
      timing: results.timing,
      pagination: {
        limit,
        offset,
        hasMore: results.total > offset + results.documents.length,
      },
    };
  } catch (error) {
    console.error('[Search API] Error:', error);
    throw createError({
      statusCode: 500,
      statusMessage: `Search failed: ${error instanceof Error ? error.message : 'Unknown error'}`,
    });
  }
});
