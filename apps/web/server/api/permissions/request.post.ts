/**
 * POST /api/permissions/request
 * Create a new permission request
 */

import { PermissionManager, FilePermissionStorage } from '@mroute/core';

const storage = new FilePermissionStorage();
const manager = new PermissionManager(storage);

export default defineEventHandler(async (event) => {
  try {
    await manager.initialize();

    const body = await readBody(event);
    const {
      tool,
      arguments: args,
      description,
      context,
      autoExpireMinutes,
    } = body;

    if (!tool || typeof tool !== 'string') {
      throw createError({
        statusCode: 400,
        statusMessage: 'Tool name is required',
      });
    }

    if (!description || typeof description !== 'string') {
      throw createError({
        statusCode: 400,
        statusMessage: 'Description is required',
      });
    }

    // First check if we already have a decision
    const checkResult = await manager.checkPermission(tool, args || {}, context);

    if (checkResult.decision !== 'ask') {
      return {
        decision: checkResult.decision,
        reason: checkResult.reason,
        rule: checkResult.rule,
        autoResolved: true,
      };
    }

    // Create a pending approval request
    const approval = await manager.createApprovalRequest(
      tool,
      args || {},
      description,
      context,
      { autoExpireMinutes }
    );

    return {
      decision: 'ask',
      approvalId: approval.id,
      request: approval.request,
      status: 'pending',
    };
  } catch (error) {
    if (error && typeof error === 'object' && 'statusCode' in error) {
      throw error;
    }
    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'Failed to create permission request',
    });
  }
});
