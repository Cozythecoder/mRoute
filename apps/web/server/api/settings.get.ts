/**
 * Settings API - GET /api/settings
 * Get all settings
 */

import { defineEventHandler } from 'h3';
import { loadSettings } from 'mroute';

export default defineEventHandler(async () => {
  try {
    const settings = await loadSettings();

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
