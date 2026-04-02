/**
 * POST /api/migrations/run
 * Run pending migrations or specific migration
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
    const dryRun = body?.dryRun ?? false;

    let results: Array<{
      id: string;
      success: boolean;
      message?: string;
    }> = [];

    if (migrationId) {
      // Run specific migration
      if (dryRun) {
        // Just check if it can be run
        const status = await manager.getStatus();
        const migration = status.find(m => m.id === migrationId);
        results = [{
          id: migrationId,
          success: migration?.status === 'pending',
          message: migration?.status === 'pending'
            ? 'Migration can be run (dry run)'
            : `Migration is ${migration?.status}`,
        }];
      } else {
        const result = await manager.runMigration(migrationId);
        results = [{
          id: migrationId,
          success: result.success,
          message: result.message,
        }];
      }
    } else {
      // Run all pending migrations
      if (dryRun) {
        const status = await manager.getStatus();
        const pending = status.filter(m => m.status === 'pending');
        results = pending.map(m => ({
          id: m.id,
          success: true,
          message: 'Would run migration (dry run)',
        }));
      } else {
        const runResults = await manager.runPending();
        results = runResults.map((result, index) => {
          const status = allMigrations[index];
          return {
            id: status?.id || `migration-${index}`,
            success: result.success,
            message: result.message,
          };
        });
      }
    }

    const successCount = results.filter(r => r.success).length;
    const failureCount = results.length - successCount;

    return {
      results,
      summary: {
        total: results.length,
        success: successCount,
        failed: failureCount,
      },
    };
  } catch (error) {
    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'Failed to run migrations',
    });
  }
});
