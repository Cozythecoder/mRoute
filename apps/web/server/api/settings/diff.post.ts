/**
 * Settings API - POST /api/settings/diff
 * Compare current settings with proposed
 */

import { defineEventHandler, readBody } from 'h3';
import { getSettingsManager } from 'mroute';

export default defineEventHandler(async (event) => {
  try {
    const proposed = await readBody(event);

    const manager = getSettingsManager();
    await manager.load();

    const diff = manager.diff(proposed);

    return {
      success: true,
      data: diff,
    };
  } catch (error) {
    return {
      success: false,
      error: (error as Error).message,
    };
  }
});
