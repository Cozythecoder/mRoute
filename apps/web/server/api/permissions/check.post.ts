/**
 * POST /api/permissions/check
 * Check permission for a tool/operation without creating a request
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
      context,
    } = body;

    if (!tool || typeof tool !== 'string') {
      throw createError({
        statusCode: 400,
        statusMessage: 'Tool name is required',
      });
    }

    const result = await manager.checkPermission(tool, args || {}, context);

    return {
      decision: result.decision,
      reason: result.reason,
      rule: result.rule,
      mode: manager.getCurrentMode(),
    };
  } catch (error) {
    if (error && typeof error === 'object' && 'statusCode' in error) {
      throw error;
    }
    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'Failed to check permission',
    });
  }
});
