/**
 * Settings API - POST /api/settings/:key
 * Update specific setting
 */

import { defineEventHandler, getRouterParam, readBody } from 'h3';
import { getSettingsManager, SETTINGS_SCHEMA } from 'mroute';

export default defineEventHandler(async (event) => {
  try {
    const key = getRouterParam(event, 'key');
    const { value } = await readBody(event);

    if (!key) {
      return {
        success: false,
        error: 'Setting key is required',
      };
    }

    const manager = getSettingsManager();
    await manager.load();

    // Validate the setting
    const schema = SETTINGS_SCHEMA.find(s => s.key === key);
    if (!schema) {
      return {
        success: false,
        error: `Unknown setting: ${key}`,
      };
    }

    const validation = await manager.set(key, value);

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
      data: {
        key,
        value,
      },
    };
  } catch (error) {
    return {
      success: false,
      error: (error as Error).message,
    };
  }
});
