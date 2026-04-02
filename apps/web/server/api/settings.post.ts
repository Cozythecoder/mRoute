/**
 * Settings API - POST /api/settings
 * Update settings
 */

import { defineEventHandler, readBody } from 'h3';
import { getSettingsManager } from 'mroute';

export default defineEventHandler(async (event) => {
  try {
    const updates = await readBody(event);
    const manager = getSettingsManager();
    await manager.load();

    const validation = await manager.update(updates);

    if (!validation.valid) {
      return {
        success: false,
        error: 'Validation failed',
        validation,
      };
    }

    await manager.save();

    return {
      success: true,
      data: manager.get(),
    };
  } catch (error) {
    return {
      success: false,
      error: (error as Error).message,
    };
  }
});
