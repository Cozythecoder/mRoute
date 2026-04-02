/**
 * GET /api/storage/status - Get storage system status
 */

import { getStorageManager, getSettingsStorage } from '../../utils/db';
import { getMigrationManager } from '../../utils/migrations';

export default defineEventHandler(async (event) => {
  const method = getMethod(event);

  if (method !== 'GET') {
    throw createError({ statusCode: 405, statusMessage: 'Method not allowed' });
  }

  try {
    const storage = getStorageManager();
    const migrationManager = getMigrationManager();
    const settingsStorage = getSettingsStorage();

    const mode = storage.getMode();
    const migrationStatus = migrationManager.getStatus();
    const tables = storage.getAllTables();
    const backups = storage.listBackups().slice(0, 5); // Last 5 backups

    // Get counts for each table
    const counts: Record<string, number> = {};
    for (const table of tables) {
      counts[table] = storage.count(table);
    }

    return {
      success: true,
      storage: {
        mode,
        tables,
        counts,
        isSqlite: storage.isSqlite(),
      },
      migrations: {
        currentVersion: migrationStatus.currentVersion,
        targetVersion: migrationStatus.targetVersion,
        isLatest: migrationStatus.isLatest,
        pending: migrationStatus.pending.length,
        applied: migrationStatus.applied.length,
      },
      backups: backups.map((b) => ({
        name: b.name,
        size: b.size,
        created: b.created.toISOString(),
      })),
      dataDir: process.env.HOME ? `${process.env.HOME}/.mroute` : '~/.mroute',
    };
  } catch (error) {
    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'Failed to get storage status',
    });
  }
});
