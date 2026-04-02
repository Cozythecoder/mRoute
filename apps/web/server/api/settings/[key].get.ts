/**
 * Settings API - GET /api/settings/:key
 * Get specific setting
 */

import { defineEventHandler, getRouterParam } from 'h3';
import { getSettingsManager, getNestedValue, SETTINGS_SCHEMA } from 'mroute';

export default defineEventHandler(async (event) => {
  try {
    const key = getRouterParam(event, 'key');

    if (!key) {
      return {
        success: false,
        error: 'Setting key is required',
      };
    }

    const manager = getSettingsManager();
    const settings = await manager.load();
    const value = getNestedValue(settings, key);
    const schema = SETTINGS_SCHEMA.find(s => s.key === key);

    if (value === undefined) {
      return {
        success: false,
        error: `Setting not found: ${key}`,
      };
    }

    return {
      success: true,
      data: {
        key,
        value,
        schema: schema || null,
      },
    };
  } catch (error) {
    return {
      success: false,
      error: (error as Error).message,
    };
  }
});
