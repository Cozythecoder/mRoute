/**
 * POST /api/storage/restore - Restore from a backup
 */

import { getStorageManager } from '../../utils/db';

export default defineEventHandler(async (event) => {
  const method = getMethod(event);

  if (method !== 'POST') {
    throw createError({ statusCode: 405, statusMessage: 'Method not allowed' });
  }

  try {
    const body = await readBody(event);

    if (!body?.path) {
      throw createError({
        statusCode: 400,
        statusMessage: 'Backup path is required',
      });
    }

    const storage = getStorageManager();
    storage.restore(body.path);

    return {
      success: true,
      message: `Restored from backup: ${body.path.split('/').pop()}`,
    };
  } catch (error) {
    if (error && typeof error === 'object' && 'statusCode' in error) {
      throw error;
    }
    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'Restore failed',
    });
  }
});
