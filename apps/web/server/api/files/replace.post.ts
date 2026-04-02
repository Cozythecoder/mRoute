/**
 * POST /api/files/replace - Replace text in files
 */

import { replaceInFiles, FileSystemError } from '../../utils/files';

export default defineEventHandler(async (event) => {
  const body = await readBody(event);

  if (!body.searchPattern || typeof body.searchPattern !== 'string') {
    throw createError({
      statusCode: 400,
      statusMessage: 'Missing required parameter: searchPattern',
    });
  }

  if (typeof body.replacePattern !== 'string') {
    throw createError({
      statusCode: 400,
      statusMessage: 'Missing required parameter: replacePattern',
    });
  }

  try {
    const result = await replaceInFiles(body.searchPattern, body.replacePattern, {
      path: body.path,
      glob: body.glob,
      caseSensitive: body.caseSensitive,
    });

    return {
      success: true,
      data: {
        replaced: result.replaced,
        files: result.files,
      },
    };
  } catch (error) {
    if (error instanceof FileSystemError) {
      throw createError({
        statusCode: 400,
        statusMessage: error.message,
      });
    }

    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'Replace failed',
    });
  }
});
