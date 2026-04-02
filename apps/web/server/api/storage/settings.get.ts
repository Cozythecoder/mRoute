/**
 * GET /api/storage/settings - Get all stored settings
 */

import { getSettingsStorage } from '../../utils/db';

export default defineEventHandler(async (event) => {
  const method = getMethod(event);

  if (method !== 'GET') {
    throw createError({ statusCode: 405, statusMessage: 'Method not allowed' });
  }

  try {
    const settingsStorage = getSettingsStorage();
    const settings = settingsStorage.getAll();

    return {
      success: true,
      settings,
      count: Object.keys(settings).length,
    };
  } catch (error) {
    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'Failed to get settings',
    });
  }
});
