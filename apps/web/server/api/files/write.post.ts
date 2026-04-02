/**
 * POST /api/files/write - Write file with approval workflow
 */

import {
  writeFile,
  requestApproval,
  stageFile,
  isGitTracked,
  getGitRoot,
  FileOperationError,
  generateDiff,
} from '../../utils/file-service';

export default defineEventHandler(async (event) => {
  const body = await readBody(event);

  // Validate required parameters
  if (!body.path) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Missing required parameter: path',
    });
  }

  if (body.content === undefined) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Missing required parameter: content',
    });
  }

  try {
    // Generate diff for existing file (for approval)
    const diff = await generateDiff({
      path: body.path,
      oldString: '', // Will read existing content
      newString: body.content,
    });

    // If approval is explicitly skipped
    if (body.skipApproval === true) {
      await writeFile({
        path: body.path,
        content: body.content,
        encoding: body.encoding || 'utf-8',
        requireApproval: false,
        backup: body.backup !== false,
      });

      // Auto-stage if git tracked
      const wasTracked = isGitTracked(body.path);
      if (body.autoStage !== false && getGitRoot()) {
        stageFile(body.path);
      }

      return {
        success: true,
        path: body.path,
        written: true,
        staged: body.autoStage !== false && getGitRoot(),
        wasTracked,
        size: Buffer.byteLength(body.content, body.encoding || 'utf-8'),
      };
    }

    // Request approval
    const approval = await requestApproval(diff);

    return {
      success: true,
      path: body.path,
      written: false,
      approvalRequired: true,
      approvalId: approval.id,
      diff: diff.diff,
      preview: body.content.slice(0, 1000),
      isNewFile: diff.isNewFile,
      instructions: 'Use POST /api/files/approve with approvalId to approve or reject this change',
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
      statusMessage: error instanceof Error ? error.message : 'Failed to write file',
    });
  }
});
