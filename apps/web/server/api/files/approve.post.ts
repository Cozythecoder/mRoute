/**
 * POST /api/files/approve - Approve or reject file operation
 * Now with activity tracking
 */

import {
  approveRequest,
  rejectRequest,
  getApprovalRequest,
  applyEdit,
  writeFile,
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
  if (!body.approvalId) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Missing required parameter: approvalId',
    });
  }

  const approval = getApprovalRequest(body.approvalId);
  if (!approval) {
    throw createError({
      statusCode: 404,
      statusMessage: `Approval request not found: ${body.approvalId}`,
    });
  }

  if (approval.approved !== undefined) {
    throw createError({
      statusCode: 400,
      statusMessage: `Approval request already ${approval.approved ? 'approved' : 'rejected'}`,
    });
  }

  const action = body.action as 'approve' | 'reject';
  if (!action || !['approve', 'reject'].includes(action)) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Invalid action. Must be "approve" or "reject"',
    });
  }

  try {
    if (action === 'reject') {
      rejectRequest(body.approvalId);

      // Log rejection
      activityStore.add('file_approve', 'cancelled', `File edit rejected: ${approval.path}`, {
        filePath: approval.path,
        changeType: approval.type === 'edit' ? 'modify' : 'create',
      });

      return {
        success: true,
        approved: false,
        approvalId: body.approvalId,
        path: approval.path,
        message: 'Change rejected',
      };
    }

    // Approve the change
    approveRequest(body.approvalId);

    // Apply the operation based on type
    if (approval.type === 'edit') {
      // For edits, we need the oldString/newString from the original request
      // This would be stored with the approval request in a real implementation
      // For now, we'll require the client to resubmit with approvalId
      if (!body.oldString && !body.isNewFile) {
        throw createError({
          statusCode: 400,
          statusMessage: 'Missing oldString for edit operation. Resubmit edit with approvalId.',
        });
      }

      await applyEdit({
        path: approval.path,
        oldString: body.oldString || '',
        newString: body.newString,
        replaceAll: body.replaceAll || false,
        approvalId: body.approvalId,
      });
    } else if (approval.type === 'write') {
      if (body.content === undefined) {
        throw createError({
          statusCode: 400,
          statusMessage: 'Missing content for write operation. Resubmit write with approvalId.',
        });
      }

      await writeFile({
        path: approval.path,
        content: body.content,
        encoding: body.encoding || 'utf-8',
        approvalId: body.approvalId,
      });
    }

    // Auto-stage if requested
    let staged = false;
    if (body.autoStage !== false && getGitRoot()) {
      stageFile(approval.path);
      staged = true;
    }

    // Log approval
    activityStore.add('file_approve', 'success', `File edit approved: ${approval.path}`, {
      filePath: approval.path,
      changeType: approval.type === 'edit' ? 'modify' : 'create',
    });

    return {
      success: true,
      approved: true,
      applied: true,
      approvalId: body.approvalId,
      path: approval.path,
      type: approval.type,
      staged,
      message: 'Change approved and applied',
    };
  } catch (error) {
    // Log error
    activityStore.add('file_approve', 'error', `Failed to approve file change: ${approval.path}`, {
      filePath: approval.path,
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
      statusMessage: error instanceof Error ? error.message : 'Failed to process approval',
    });
  }
});
