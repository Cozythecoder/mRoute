/**
 * GET /api/files/tree - Get file tree
 */

import { getFileTree, FileOperationError } from '../../utils/file-service';

export default defineEventHandler(async (event) => {
  const query = getQuery(event);

  const path = (query.path as string) || '';
  const depth = query.depth ? parseInt(query.depth as string, 10) : 3;

  try {
    const tree = await getFileTree(path, depth);

    return {
      success: true,
      tree,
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
      statusMessage: error instanceof Error ? error.message : 'Failed to get file tree',
    });
  }
});
