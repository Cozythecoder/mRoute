/**
 * GET /api/files/glob - Find files by pattern
 */

import { searchGlob, FileOperationError } from '../../utils/file-service';

export default defineEventHandler(async (event) => {
  const query = getQuery(event);

  // Validate required parameters
  const pattern = query.pattern as string;
  if (!pattern) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Missing required parameter: pattern',
    });
  }

  const options = {
    cwd: query.cwd as string | undefined,
    ignore: query.ignore ? (query.ignore as string).split(',') : undefined,
  };

  try {
    const result = await searchGlob(pattern, options);

    return {
      success: true,
      pattern: result.pattern,
      matches: result.matches,
      total: result.total,
      truncated: result.truncated,
      limit: 1000,
    };
  } catch (error) {
    if (error instanceof FileOperationError) {
      throw createError({
        statusCode: error.code === 'PATH_TRAVERSAL' ? 403 : 400,
        statusMessage: error.message,
        data: { code: error.code },
      });
    }

    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'Failed to search files',
    });
  }
});
