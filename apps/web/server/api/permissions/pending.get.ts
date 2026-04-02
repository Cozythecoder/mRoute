/**
 * GET /api/permissions/pending
 * List pending permission requests awaiting approval
 */

import { PermissionManager, FilePermissionStorage } from '@mroute/core';

const storage = new FilePermissionStorage();
const manager = new PermissionManager(storage);

export default defineEventHandler(async () => {
  try {
    await manager.initialize();

    const pending = await manager.getPendingApprovals();

    return {
      count: pending.length,
      pending,
    };
  } catch (error) {
    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'Failed to fetch pending approvals',
    });
  }
});
