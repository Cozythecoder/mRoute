/**
 * DELETE /api/files - Delete a file or directory
 */

import { deleteItem, FileSystemError } from '../../utils/files';

export default defineEventHandler(async (event) => {
  const query = getQuery(event);
  const body = await readBody(event).catch(() => ({}));

  const path = (query.path as string) || body.path;
  if (!path) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Missing required parameter: path',
    });
  }

  const recursive = query.recursive === 'true' || body.recursive === true;

  try {
    await deleteItem(path, recursive);

    return {
      success: true,
      message: 'Item deleted successfully',
      path,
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
      statusMessage: error instanceof Error ? error.message : 'Failed to delete item',
    });
  }
});
