/**
 * DELETE /api/permissions/rules/:id
 * Remove a permission rule
 */

import { PermissionManager, FilePermissionStorage } from '@mroute/core';

const storage = new FilePermissionStorage();
const manager = new PermissionManager(storage);

export default defineEventHandler(async (event) => {
  try {
    await manager.initialize();

    const id = getRouterParam(event, 'id');
    if (!id) {
      throw createError({
        statusCode: 400,
        statusMessage: 'Rule ID is required',
      });
    }

    const success = await manager.removeRule(id);

    if (!success) {
      throw createError({
        statusCode: 404,
        statusMessage: `Rule with ID "${id}" not found`,
      });
    }

    return {
      success: true,
      message: `Rule "${id}" removed successfully`,
    };
  } catch (error) {
    if (error && typeof error === 'object' && 'statusCode' in error) {
      throw error;
    }
    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'Failed to remove permission rule',
    });
  }
});
