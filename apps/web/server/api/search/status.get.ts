/**
 * Search Index Status API
 * GET /api/search/status
 */

import { getSearchIndexManager } from '../../utils/search/index';

export default defineEventHandler(async () => {
  try {
    const manager = await getSearchIndexManager(process.cwd());
    const stats = manager.getStats();

    return {
      success: true,
      status: stats.isIndexing ? 'indexing' : 'ready',
      stats: {
        totalDocuments: stats.totalDocuments,
        byType: stats.byType,
        indexSize: stats.indexSize,
        lastUpdated: stats.lastUpdated,
      },
    };
  } catch (error) {
    console.error('[Search Status] Error:', error);
    return {
      success: false,
      status: 'error',
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
});
