/**
 * GET /api/migrations/status
 * Get migration status summary
 */

import { MigrationManager, allMigrations } from '@mroute/core';

const manager = new MigrationManager();

for (const migration of allMigrations) {
  manager.register(migration);
}

export default defineEventHandler(async () => {
  try {
    await manager.initialize();
    const status = await manager.getStatus();

    const pending = status.filter(m => m.status === 'pending');
    const completed = status.filter(m => m.status === 'completed');
    const failed = status.filter(m => m.status === 'failed');
    const running = status.filter(m => m.status === 'running');

    return {
      summary: {
        total: status.length,
        pending: pending.length,
        completed: completed.length,
        failed: failed.length,
        running: running.length,
      },
      needsMigration: pending.length > 0,
      allCompleted: completed.length === status.length && status.length > 0,
      hasFailed: failed.length > 0,
      nextPending: pending.length > 0 ? pending[0] : null,
      recentFailed: failed.slice(0, 5),
    };
  } catch (error) {
    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'Failed to fetch migration status',
    });
  }
});
