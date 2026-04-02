/**
 * POST /api/migrations/rollback
 * Rollback a specific migration
 */

import { MigrationManager, allMigrations } from '@mroute/core';

const manager = new MigrationManager();

for (const migration of allMigrations) {
  manager.register(migration);
}

export default defineEventHandler(async (event) => {
  try {
    await manager.initialize();

    const body = await readBody(event);
    const migrationId = body?.id;

    if (!migrationId) {
      throw createError({
        statusCode: 400,
        statusMessage: 'Migration ID is required',
      });
    }

    const result = await manager.rollback(migrationId);

    return {
      id: migrationId,
      success: result.success,
      message: result.message,
    };
  } catch (error) {
    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'Failed to rollback migration',
    });
  }
});
