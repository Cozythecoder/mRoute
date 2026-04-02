/**
 * Memory API - Semantic search with vector similarity
 * GET /api/memory/search
 */

import {
  createMemoryService,
  type EnhancedMemory,
} from '../../utils/memory/index';

export interface MemorySearchResponse {
  results: Array<{
    memory: EnhancedMemory;
    score: number;
    highlights?: string[];
  }>;
  query: string;
  total: number;
  semanticUsed: boolean;
}

export default defineEventHandler(async (event): Promise<MemorySearchResponse> => {
  const query = getQuery(event);

  const searchQuery = query.q ? String(query.q) : '';
  if (!searchQuery) {
    throw createError({
      statusCode: 400,
      statusMessage: "Query parameter 'q' is required"
    });
  }

  const projectPath = query.project ? String(query.project) : process.cwd();
  const limit = query.limit ? parseInt(String(query.limit), 10) : 20;

  // Create memory service
  const memoryService = await createMemoryService(projectPath, process.env);

  try {
    const results = await memoryService.search(searchQuery, {
      types: query.types ? String(query.types).split(',') as any : undefined,
      sources: query.sources ? String(query.sources).split(',') as any : undefined,
      status: query.archived === 'true' ? undefined : ['active'] as any,
      limit,
    });

    return {
      results,
      query: searchQuery,
      total: results.length,
      semanticUsed: true
    };
  } finally {
    await memoryService.close();
  }
});
