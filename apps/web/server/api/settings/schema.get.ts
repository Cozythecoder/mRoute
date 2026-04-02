/**
 * Settings API - GET /api/settings/schema
 * Get settings schema
 */

import { defineEventHandler, getQuery } from 'h3';
import { SETTINGS_SCHEMA, SETTING_CATEGORIES } from 'mroute';

export default defineEventHandler(async (event) => {
  try {
    const query = getQuery(event);
    const category = query.category as string | undefined;

    const schema = category
      ? SETTINGS_SCHEMA.filter(s => s.category === category)
      : SETTINGS_SCHEMA;

    return {
      success: true,
      data: {
        categories: SETTING_CATEGORIES,
        settings: schema,
      },
    };
  } catch (error) {
    return {
      success: false,
      error: (error as Error).message,
    };
  }
});
