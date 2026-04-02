/**
 * POST /api/storage/backup - Create a backup
 */

import { getStorageManager } from '../../utils/db';

export default defineEventHandler(async (event) => {
  const method = getMethod(event);

  if (method !== 'POST') {
    throw createError({ statusCode: 405, statusMessage: 'Method not allowed' });
  }

  try {
    const body = await readBody(event);
    const storage = getStorageManager();

    const backupPath = storage.backup(body?.name);

    return {
      success: true,
      path: backupPath,
      message: `Backup created: ${backupPath.split('/').pop()}`,
    };
  } catch (error) {
    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'Backup failed',
    });
  }
});
