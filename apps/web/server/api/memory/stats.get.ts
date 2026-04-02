/**
 * Memory API - Get memory statistics
 * GET /api/memory/stats
 */

import {
  createMemoryService
} from '../../utils/memory/index';

export interface MemoryStatsResponse {
  stats: {
    totalMemories: number;
    byType: Record<string, number>;
    bySource: Record<string, number>;
    byStatus: Record<string, number>;
    avgImportance: number;
    totalEmbeddings?: number;
  };
  importance: {
    totalActive: number;
    totalArchived: number;
    avgImportance: number;
    belowThreshold: number;
    consolidatedGroups: number;
  };
}

export default defineEventHandler(async (event): Promise<MemoryStatsResponse> => {
  const query = getQuery(event);
  const projectPath = query.project ? String(query.project) : process.cwd();

  const memoryService = await createMemoryService(projectPath, process.env);

  try {
    const [stats, importance] = await Promise.all([
      memoryService.getStats(),
      memoryService.getImportanceMetrics()
    ]);

    return {
      stats: {
        totalMemories: stats.totalMemories,
        byType: stats.byType,
        bySource: stats.bySource,
        byStatus: stats.byStatus,
        avgImportance: stats.avgImportance,
        totalEmbeddings: stats.totalEmbeddings
      },
      importance
    };
  } finally {
    await memoryService.close();
  }
});
