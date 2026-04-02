/**
 * Settings API - POST /api/settings
 * Update settings (bulk update)
 */

import { defineEventHandler, readBody } from 'h3';
import { updateSettings } from '../../utils/config';
import type { Settings } from 'mroute';

interface ValidationResult {
  valid: boolean;
  errors: Array<{ key: string; message: string }>;
}

export default defineEventHandler(async (event) => {
  try {
    const updates = await readBody(event) as Partial<Settings>;

    if (!updates || typeof updates !== 'object') {
      return {
        success: false,
        error: 'Settings object is required',
      };
    }

    const { settings, validation } = await updateSettings(updates);

    if (!validation.valid) {
      return {
        success: false,
        error: 'Validation failed',
        validation,
      };
    }

    return {
      success: true,
      data: settings,
      message: 'Settings saved successfully',
    };
  } catch (error) {
    return {
      success: false,
      error: (error as Error).message,
    };
  }
});
