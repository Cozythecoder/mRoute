/**
 * GET /api/permissions/modes
 * List all available permission modes with their configurations
 */

import { PermissionManager, FilePermissionStorage, PERMISSION_MODE_CONFIGS } from '@mroute/core';

const storage = new FilePermissionStorage();
const manager = new PermissionManager(storage);

export default defineEventHandler(async () => {
  try {
    await manager.initialize();

    const currentMode = manager.getCurrentMode();
    const modes = manager.getAvailableModes().map(mode => ({
      id: mode,
      ...PERMISSION_MODE_CONFIGS[mode],
      isActive: mode === currentMode,
    }));

    return {
      current: currentMode,
      modes,
    };
  } catch (error) {
    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'Failed to fetch permission modes',
    });
  }
});
