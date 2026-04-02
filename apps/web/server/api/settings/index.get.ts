/**
 * Settings API - GET /api/settings
 * Get all settings (decrypted)
 */

import { defineEventHandler } from 'h3';
import { loadSettingsFromFile } from '../../utils/config';

export default defineEventHandler(async () => {
  try {
    const settings = await loadSettingsFromFile();

    return {
      success: true,
      data: settings,
    };
  } catch (error) {
    return {
      success: false,
      error: (error as Error).message,
    };
  }
});
