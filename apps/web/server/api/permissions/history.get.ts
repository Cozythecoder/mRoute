/**
 * GET /api/permissions/history
 * Get permission decision history
 */

import { PermissionManager, FilePermissionStorage } from '@mroute/core';

const storage = new FilePermissionStorage();
const manager = new PermissionManager(storage);

export default defineEventHandler(async (event) => {
  try {
    await manager.initialize();

    const query = getQuery(event);
    const limit = query.limit ? parseInt(query.limit as string, 10) : undefined;
    const tool = query.tool as string | undefined;

    let history = await manager.getDecisionHistory(limit);

    if (tool) {
      history = history.filter(h => h.tool === tool);
    }

    return {
      count: history.length,
      history,
    };
  } catch (error) {
    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'Failed to fetch permission history',
    });
  }
});
