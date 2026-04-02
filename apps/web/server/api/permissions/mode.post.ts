/**
 * POST /api/permissions/mode
 * Set the current permission mode
 */

import { PermissionManager, FilePermissionStorage, type PermissionMode } from '@mroute/core';

const storage = new FilePermissionStorage();
const manager = new PermissionManager(storage);

export default defineEventHandler(async (event) => {
  try {
    await manager.initialize();

    const body = await readBody(event);
    const { mode } = body;

    if (!mode || typeof mode !== 'string') {
      throw createError({
        statusCode: 400,
        statusMessage: 'Mode is required',
      });
    }

    await manager.setMode(mode as PermissionMode);

    return {
      success: true,
      mode,
      message: `Permission mode set to "${mode}"`,
    };
  } catch (error) {
    if (error && typeof error === 'object' && 'statusCode' in error) {
      throw error;
    }
    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'Failed to set permission mode',
    });
  }
});
