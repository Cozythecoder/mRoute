/**
 * POST /api/permissions/decision
 * Approve or deny a pending permission request
 */

import { PermissionManager, FilePermissionStorage, type PermissionDecision } from '@mroute/core';

const storage = new FilePermissionStorage();
const manager = new PermissionManager(storage);

export default defineEventHandler(async (event) => {
  try {
    await manager.initialize();

    const body = await readBody(event);
    const { approvalId, decision, applyToSession = false } = body;

    if (!approvalId || typeof approvalId !== 'string') {
      throw createError({
        statusCode: 400,
        statusMessage: 'Approval ID is required',
      });
    }

    if (!decision || !['approve', 'deny', 'cancel'].includes(decision)) {
      throw createError({
        statusCode: 400,
        statusMessage: 'Valid decision is required (approve, deny, cancel)',
      });
    }

    let result: { id: string; status: string; request: { tool: string } } | null = null;

    if (decision === 'approve') {
      result = await manager.approveRequest(approvalId);
    } else if (decision === 'deny') {
      result = await manager.denyRequest(approvalId);
    } else if (decision === 'cancel') {
      await manager.cancelRequest(approvalId);
      return {
        success: true,
        approvalId,
        decision: 'cancelled',
      };
    }

    if (!result) {
      throw createError({
        statusCode: 404,
        statusMessage: `Approval request "${approvalId}" not found or already decided`,
      });
    }

    return {
      success: true,
      approvalId,
      decision: result.status,
      tool: result.request.tool,
      applyToSession,
    };
  } catch (error) {
    if (error && typeof error === 'object' && 'statusCode' in error) {
      throw error;
    }
    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'Failed to process permission decision',
    });
  }
});
