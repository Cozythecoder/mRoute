/**
 * GET /api/files - List directory contents
 */

import { listDirectory, FileSystemError } from '../../utils/files';

export default defineEventHandler(async (event) => {
  const query = getQuery(event);
  const path = (query.path as string) || '';

  try {
    const tree = await listDirectory(path);

    return {
      success: true,
      data: tree,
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
      statusMessage: error instanceof Error ? error.message : 'Failed to list directory',
    });
  }
});
