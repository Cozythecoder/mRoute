/**
 * GET /api/storage/migrations - List all migrations and their status
 */

import { getMigrationManager } from '../../utils/migrations';

export default defineEventHandler(async (event) => {
  const method = getMethod(event);

  if (method !== 'GET') {
    throw createError({ statusCode: 405, statusMessage: 'Method not allowed' });
  }

  try {
    const migrationManager = getMigrationManager();
    const status = migrationManager.getStatus();
    const history = migrationManager.getHistory();

    return {
      success: true,
      status: {
        currentVersion: status.currentVersion,
        targetVersion: status.targetVersion,
        isLatest: status.isLatest,
        pendingCount: status.pending.length,
        appliedCount: status.applied.length,
      },
      pending: status.pending,
      applied: history.map((h) => ({
        version: h.version,
        name: h.name,
        appliedAt: new Date(h.applied_at).toISOString(),
      })),
    };
  } catch (error) {
    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'Failed to get migrations',
    });
  }
});
