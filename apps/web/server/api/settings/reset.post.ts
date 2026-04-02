/**
 * Settings API - POST /api/settings/reset
 * Reset settings to defaults
 */

import { defineEventHandler, readBody } from 'h3';
import { getSettingsManager } from 'mroute';

export default defineEventHandler(async (event) => {
  try {
    const body = await readBody(event).catch(() => ({}));
    const { confirm = false } = body;

    if (!confirm) {
      return {
        success: false,
        error: 'Confirmation required. Set confirm: true in request body.',
      };
    }

    const manager = getSettingsManager();
    await manager.load();
    await manager.reset();
    await manager.save();

    return {
      success: true,
      data: manager.get(),
      message: 'Settings reset to defaults',
    };
  } catch (error) {
    return {
      success: false,
      error: (error as Error).message,
    };
  }
});
