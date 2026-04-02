/**
 * POST /api/files/rename - Rename a file or directory
 */

import { renameItem, FileSystemError } from '../../utils/files';

export default defineEventHandler(async (event) => {
  const body = await readBody(event);

  if (!body.oldPath) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Missing required parameter: oldPath',
    });
  }

  if (!body.newPath) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Missing required parameter: newPath',
    });
  }

  try {
    await renameItem(body.oldPath, body.newPath);

    return {
      success: true,
      message: 'Item renamed successfully',
      oldPath: body.oldPath,
      newPath: body.newPath,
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
      statusMessage: error instanceof Error ? error.message : 'Failed to rename item',
    });
  }
});
