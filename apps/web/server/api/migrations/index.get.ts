/**
 * GET /api/migrations
 * List all migrations with their status
 */

import { MigrationManager, allMigrations } from '@mroute/core';

const manager = new MigrationManager();

// Register all migrations
for (const migration of allMigrations) {
  manager.register(migration);
}

export default defineEventHandler(async () => {
  try {
    await manager.initialize();
    const status = await manager.getStatus();

    return {
      migrations: status,
      total: status.length,
      pending: status.filter(m => m.status === 'pending').length,
      completed: status.filter(m => m.status === 'completed').length,
      failed: status.filter(m => m.status === 'failed').length,
    };
  } catch (error) {
    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'Failed to fetch migrations',
    });
  }
});
