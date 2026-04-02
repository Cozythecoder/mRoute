/**
 * POST /api/files/diff - Get diff preview
 */

import { generateDiff, FileOperationError } from '../../utils/file-service';

export default defineEventHandler(async (event) => {
  const body = await readBody(event);

  // Validate required parameters
  if (!body.path) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Missing required parameter: path',
    });
  }

  if (body.newString === undefined) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Missing required parameter: newString',
    });
  }

  try {
    const diff = await generateDiff({
      path: body.path,
      oldString: body.oldString || '',
      newString: body.newString,
      replaceAll: body.replaceAll || false,
    });

    return {
      success: true,
      path: diff.path,
      diff: diff.diff,
      isNewFile: diff.isNewFile,
      changes: {
        additions: diff.additions,
        deletions: diff.deletions,
        total: diff.changes,
      },
      originalSize: diff.originalContent.length,
      newSize: diff.newContent.length,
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
      statusMessage: error instanceof Error ? error.message : 'Failed to generate diff',
    });
  }
});
