/**
 * POST /api/files/edit - Edit file with approval workflow
 * Now with activity tracking
 */

import {
  generateDiff,
  applyEdit,
  requestApproval,
  stageFile,
  isGitTracked,
  getGitRoot,
  FileOperationError,
} from '../../utils/file-service';
import { getActivityStore } from '../../utils/activity';

const activityStore = getActivityStore();

export default defineEventHandler(async (event) => {
  const body = await readBody(event);

  // Validate required parameters
  if (!body.path) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Missing required parameter: path',
    });
  }

  if (!body.oldString && !body.replaceAll) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Missing required parameter: oldString (or set replaceAll: true for new files)',
    });
  }

  if (body.newString === undefined) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Missing required parameter: newString',
    });
  }

  try {
    // Generate diff preview
    const diff = await generateDiff({
      path: body.path,
      oldString: body.oldString || '',
      newString: body.newString,
      replaceAll: body.replaceAll || false,
    });

    // If approval is explicitly skipped (e.g., for automated workflows)
    if (body.skipApproval === true) {
      await applyEdit({
        path: body.path,
        oldString: body.oldString || '',
        newString: body.newString,
        replaceAll: body.replaceAll || false,
        requireApproval: false,
      });

      // Auto-stage if git tracked
      if (body.autoStage !== false && getGitRoot() && isGitTracked(body.path)) {
        stageFile(body.path);
      }

      // Log activity
      activityStore.add('file_edit', 'success', `Edited file ${body.path}`, {
        filePath: body.path,
        changeType: diff.isNewFile ? 'create' : 'modify',
        linesChanged: diff.changes,
      });

      return {
        success: true,
        path: body.path,
        applied: true,
        staged: body.autoStage !== false && getGitRoot() && isGitTracked(body.path),
        changes: {
          additions: diff.additions,
          deletions: diff.deletions,
          total: diff.changes,
        },
      };
    }

    // Request approval
    const approval = await requestApproval(diff);

    // Log pending approval
    activityStore.add('file_edit', 'pending', `Pending approval for edit to ${body.path}`, {
      filePath: body.path,
      changeType: diff.isNewFile ? 'create' : 'modify',
      linesChanged: diff.changes,
    });

    return {
      success: true,
      path: body.path,
      applied: false,
      approvalRequired: true,
      approvalId: approval.id,
      diff: diff.diff,
      preview: diff.newContent.slice(0, 1000),
      changes: {
        additions: diff.additions,
        deletions: diff.deletions,
        total: diff.changes,
      },
      isNewFile: diff.isNewFile,
      instructions: 'Use POST /api/files/approve with approvalId to approve or reject this change',
    };
  } catch (error) {
    // Log error
    activityStore.add('file_edit', 'error', `Failed to edit file ${body.path}`, {
      filePath: body.path,
      error: error instanceof Error ? error.message : 'Unknown error',
    });

    if (error instanceof FileOperationError) {
      throw createError({
        statusCode: error.code === 'PATH_TRAVERSAL' || error.code === 'BLOCKED_PATH' ? 403 : 400,
        statusMessage: error.message,
        data: { code: error.code, details: error.details },
      });
    }

    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'Failed to edit file',
    });
  }
});
