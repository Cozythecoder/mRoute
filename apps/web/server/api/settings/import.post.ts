/**
 * Settings API - POST /api/settings/import
 * Import settings from JSON
 */

import { defineEventHandler, readBody } from 'h3';
import { getSettingsManager } from 'mroute';

export default defineEventHandler(async (event) => {
  try {
    const { settings, overwrite = false } = await readBody(event);

    if (!settings || typeof settings !== 'object') {
      return {
        success: false,
        error: 'Settings object is required',
      };
    }

    const manager = getSettingsManager();
    const current = await manager.load();

    // Merge with existing unless overwrite
    const merged = overwrite ? settings : { ...current, ...settings };

    const validation = await manager.update(merged);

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
      message: 'Settings imported successfully',
    };
  } catch (error) {
    return {
      success: false,
      error: (error as Error).message,
    };
  }
});
