/**
 * POST /api/files/search - Search in files
 */

import { searchInFiles, FileSystemError } from '../../utils/files';

export default defineEventHandler(async (event) => {
  const body = await readBody(event);

  if (!body.pattern || typeof body.pattern !== 'string') {
    throw createError({
      statusCode: 400,
      statusMessage: 'Missing required parameter: pattern',
    });
  }

  try {
    const results = await searchInFiles(body.pattern, {
      path: body.path,
      glob: body.glob,
      caseSensitive: body.caseSensitive,
      wholeWord: body.wholeWord,
      context: body.context,
    });

    return {
      success: true,
      data: results,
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
      statusMessage: error instanceof Error ? error.message : 'Search failed',
    });
  }
});
