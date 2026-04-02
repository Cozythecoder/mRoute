/**
 * GET /api/storage/backups - List all backups
 */

import { getStorageManager } from '../../utils/db';

export default defineEventHandler(async (event) => {
  const method = getMethod(event);

  if (method !== 'GET') {
    throw createError({ statusCode: 405, statusMessage: 'Method not allowed' });
  }

  try {
    const storage = getStorageManager();
    const backups = storage.listBackups();

    return {
      success: true,
      backups: backups.map((b) => ({
        name: b.name,
        path: b.path,
        size: b.size,
        sizeFormatted: formatBytes(b.size),
        created: b.created.toISOString(),
      })),
      count: backups.length,
    };
  } catch (error) {
    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'Failed to list backups',
    });
  }
});

function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(2))} ${sizes[i]}`;
}
