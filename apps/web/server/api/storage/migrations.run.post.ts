/**
 * POST /api/storage/migrations/run - Run pending migrations
 */

import { getMigrationManager } from '../../utils/migrations';

export default defineEventHandler(async (event) => {
  const method = getMethod(event);

  if (method !== 'POST') {
    throw createError({ statusCode: 405, statusMessage: 'Method not allowed' });
  }

  try {
    const migrationManager = getMigrationManager();
    const result = await migrationManager.migrate();

    if (!result.success) {
      throw createError({
        statusCode: 500,
        statusMessage: result.error || 'Migration failed',
      });
    }

    return {
      success: true,
      migrated: result.migrated,
      message:
        result.migrated.length > 0
          ? `Applied ${result.migrated.length} migration(s)`
          : 'No pending migrations',
    };
  } catch (error) {
    if (error && typeof error === 'object' && 'statusCode' in error) {
      throw error;
    }
    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'Migration failed',
    });
  }
});
