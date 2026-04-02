/**
 * GET /api/files/git/status - Get git status
 */

import { getGitStatus, FileSystemError } from '../../../utils/files';

export default defineEventHandler(async (event) => {
  try {
    const status = getGitStatus();

    return {
      success: true,
      data: {
        branch: status.branch,
        ahead: status.ahead,
        behind: status.behind,
        staged: status.staged,
        unstaged: status.unstaged,
        untracked: status.untracked,
        files: Array.from(status.files.entries()).map(([path, status_]) => ({
          path,
          status: status_,
        })),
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
      statusMessage: error instanceof Error ? error.message : 'Failed to get git status',
    });
  }
});
