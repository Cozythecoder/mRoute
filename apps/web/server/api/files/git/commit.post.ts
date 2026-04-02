/**
 * POST /api/files/git/commit - Commit staged changes
 */

import { commit, FileSystemError } from '../../../utils/files';

export default defineEventHandler(async (event) => {
  const body = await readBody(event);

  if (!body.message || typeof body.message !== 'string') {
    throw createError({
      statusCode: 400,
      statusMessage: 'Missing required parameter: message',
    });
  }

  try {
    const result = commit(body.message);

    return {
      success: true,
      message: 'Changes committed successfully',
      data: {
        hash: result.hash,
        message: result.message,
      },
    };
  } catch (error) {
    if (error instanceof FileSystemError) {
      throw createError({
        statusCode: 400,
        statusMessage: error.message,
        data: { code: error.code },
      });
    }

    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'Failed to commit',
    });
  }
});
