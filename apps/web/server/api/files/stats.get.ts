/**
 * GET /api/files/stats - Get file statistics
 */

import { getFileStats, FileOperationError } from '../../utils/file-service';

export default defineEventHandler(async (event) => {
  const query = getQuery(event);

  const path = query.path as string;
  if (!path) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Missing required parameter: path',
    });
  }

  try {
    const stats = await getFileStats(path);

    return {
      success: true,
      ...stats,
    };
  } catch (error) {
    if (error instanceof FileOperationError) {
      throw createError({
        statusCode: error.code === 'PATH_TRAVERSAL' || error.code === 'BLOCKED_PATH' ? 403 : 400,
        statusMessage: error.message,
        data: { code: error.code, details: error.details },
      });
    }

    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'Failed to get file stats',
    });
  }
});
