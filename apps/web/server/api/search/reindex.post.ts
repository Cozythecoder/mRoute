/**
 * Search Index Management API
 * POST /api/search/reindex - Rebuild the search index
 * DELETE /api/search/clear - Clear the search index
 */

import { getSearchIndexManager, resetSearchIndexManager } from '../../utils/search/index';
import { getActivityStore } from '../../utils/activity';
import { getDashboardStorage } from '../../utils/storage';

export default defineEventHandler(async (event) => {
  const method = event.node.req.method;

  if (method === 'POST') {
    // Rebuild index
    try {
      const body = await readBody(event).catch(() => ({}));
      const fullRebuild = body?.full === true;

      if (fullRebuild) {
        // Reset and rebuild from scratch
        const activityStore = getActivityStore();
        const dashboardStorage = await getDashboardStorage();

        resetSearchIndexManager();
        const manager = await getSearchIndexManager(process.cwd());
        await manager.initialize(activityStore, dashboardStorage);
      } else {
        // Incremental update
        const manager = await getSearchIndexManager(process.cwd());
        await manager.rebuildIndex();
      }

      const stats = (await getSearchIndexManager(process.cwd())).getStats();

      return {
        success: true,
        message: fullRebuild ? 'Full index rebuild complete' : 'Incremental index update complete',
        stats: {
          totalDocuments: stats.totalDocuments,
          byType: stats.byType,
          indexSize: stats.indexSize,
          lastUpdated: stats.lastUpdated,
        },
      };
    } catch (error) {
      console.error('[Search Reindex] Error:', error);
      throw createError({
        statusCode: 500,
        statusMessage: `Reindex failed: ${error instanceof Error ? error.message : 'Unknown error'}`,
      });
    }
  }

  if (method === 'DELETE') {
    // Clear index
    try {
      resetSearchIndexManager();

      return {
        success: true,
        message: 'Search index cleared',
      };
    } catch (error) {
      console.error('[Search Clear] Error:', error);
      throw createError({
        statusCode: 500,
        statusMessage: `Clear failed: ${error instanceof Error ? error.message : 'Unknown error'}`,
      });
    }
  }

  // Method not allowed
  throw createError({
    statusCode: 405,
    statusMessage: 'Method not allowed',
  });
});
