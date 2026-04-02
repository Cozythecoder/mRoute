/**
 * POST /api/storage/settings/:key - Set a setting value
 */

import { getSettingsStorage } from '../../utils/db';

export default defineEventHandler(async (event) => {
  const method = getMethod(event);

  if (method !== 'POST') {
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

    const body = await readBody(event);

    if (body.value === undefined) {
      throw createError({
        statusCode: 400,
        statusMessage: 'Setting value is required',
      });
    }

    const settingsStorage = getSettingsStorage();
    const setting = settingsStorage.set(key, body.value);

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
      statusMessage: error instanceof Error ? error.message : 'Failed to set setting',
    });
  }
});
