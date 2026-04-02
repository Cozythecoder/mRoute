/**
 * GET /api/files/info - Get file information
 */

import { getFileInfo, FileSystemError } from '../../utils/files';

export default defineEventHandler(async (event) => {
  const query = getQuery(event);

  const filePath = query.path as string;
  if (!filePath) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Missing required parameter: path',
    });
  }

  try {
    const info = await getFileInfo(filePath);

    return {
      success: true,
      data: info,
    };
  } catch (error) {
    if (error instanceof FileSystemError) {
      throw createError({
        statusCode: error.code === 'PATH_TRAVERSAL' || error.code === 'BLOCKED_PATH' ? 403 : 400,
        statusMessage: error.message,
        data: { code: error.code },
      });
    }

    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'Failed to get file info',
    });
  }
});
