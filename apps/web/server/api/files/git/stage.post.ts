/**
 * POST /api/files/git/stage - Stage files for commit
 */

import { stageFile, unstageFile, FileSystemError } from '../../../utils/files';

export default defineEventHandler(async (event) => {
  const body = await readBody(event);

  if (!body.paths || !Array.isArray(body.paths) || body.paths.length === 0) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Missing required parameter: paths (array)',
    });
  }

  const unstage = body.unstage === true;

  try {
    const results: { path: string; success: boolean; error?: string }[] = [];

    for (const path of body.paths) {
      try {
        if (unstage) {
          unstageFile(path);
        } else {
          stageFile(path);
        }
        results.push({ path, success: true });
      } catch (error) {
        results.push({
          path,
          success: false,
          error: error instanceof Error ? error.message : 'Unknown error',
        });
      }
    }

    const allSuccess = results.every(r => r.success);

    return {
      success: allSuccess,
      message: unstage ? 'Files unstaged' : 'Files staged',
      results,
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
      statusMessage: error instanceof Error ? error.message : 'Failed to stage files',
    });
  }
});
