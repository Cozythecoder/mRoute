/**
 * GET /api/storage/settings/:key - Get a specific setting
 */

import { getSettingsStorage } from '../../utils/db';

export default defineEventHandler(async (event) => {
  const method = getMethod(event);

  if (method !== 'GET') {
    throw createError({ statusCode: 405, statusMessage: 'Method not allowed' });
  }

  try {
    const key = getRouterParam(event, 'key');

    if (!key) {
      throw createError({
        statusCode: 400,
        statusMessage: 'Setting key is required',
      });
    }

    const settingsStorage = getSettingsStorage();
    const setting = settingsStorage.get(key);

    if (!setting) {
      throw createError({
        statusCode: 404,
        statusMessage: `Setting '${key}' not found`,
      });
    }

    return {
      success: true,
      key,
      value: setting.value,
      updatedAt: setting.updated_at,
    };
  } catch (error) {
    if (error && typeof error === 'object' && 'statusCode' in error) {
      throw error;
    }
    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'Failed to get setting',
    });
  }
});
