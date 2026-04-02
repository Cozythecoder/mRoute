/**
 * Memory API - List memories with real storage and semantic search
 * GET /api/memory
 */

import {
  createMemoryService,
  type EnhancedMemory,
} from '../../utils/memory/index';

export interface MemoryListResponse {
  memories: EnhancedMemory[];
  total: number;
  stats: {
    byType: Record<string, number>;
    bySource: Record<string, number>;
    avgImportance: number;
  };
}

export default defineEventHandler(async (event): Promise<MemoryListResponse> => {
  const query = getQuery(event);

  // Get project path
  const projectPath = query.project ? String(query.project) : process.cwd();

  // Create memory service
  const memoryService = await createMemoryService(projectPath, process.env);

  try {
    // Get filter params
    const filter = {
      types: query.types ? String(query.types).split(',') as any : undefined,
      sources: query.sources ? String(query.sources).split(',') as any : undefined,
      status: query.status ? String(query.status).split(',') as any : undefined,
      tags: query.tags ? String(query.tags).split(',') : undefined,
      sessionId: query.sessionId ? String(query.sessionId) : undefined,
      limit: query.limit ? parseInt(String(query.limit), 10) : 50,
      offset: query.offset ? parseInt(String(query.offset), 10) : 0
    };

    // Check for semantic search query
    const searchQuery = query.q ? String(query.q) : undefined;

    let memories: EnhancedMemory[] = [];
    let total = 0;

    if (searchQuery) {
      // Perform semantic search
      const results = await memoryService.search(searchQuery, filter);
      memories = results.map((result) => result.memory as EnhancedMemory);
      total = results.length;
    } else {
      // Regular list with filters
      memories = await memoryService.list(filter);

      // Get total count
      const allMemories = await memoryService.list({ sources: filter.sources });
      total = allMemories.length;
    }

    // Get stats
    const stats = await memoryService.getStats();

    return {
      memories,
      total,
      stats: {
        byType: stats.byType,
        bySource: stats.bySource,
        avgImportance: stats.avgImportance
      }
    };
  } finally {
    await memoryService.close();
  }
});
