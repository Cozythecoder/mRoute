/**
 * Settings API - GET /api/settings/export
 * Export settings as JSON
 */

import { defineEventHandler, getQuery } from 'h3';
import { getSettingsManager } from 'mroute';

export default defineEventHandler(async (event) => {
  try {
    const query = getQuery(event);
    const includeSecrets = query.includeSecrets === 'true';

    const manager = getSettingsManager();
    const settings = await manager.load();

    // Clone to avoid modifying original
    const exportData = JSON.parse(JSON.stringify(settings));

    // Remove secrets unless explicitly requested
    if (!includeSecrets && exportData.providers) {
      for (const provider of Object.keys(exportData.providers)) {
        const p = exportData.providers[provider];
        if (p && typeof p === 'object' && 'apiKey' in p) {
          delete p.apiKey;
        }
      }
    }

    // Set download headers
    event.node.res.setHeader('Content-Type', 'application/json');
    event.node.res.setHeader('Content-Disposition', 'attachment; filename="mroute-settings.tson"');

    return {
      success: true,
      data: exportData,
    };
  } catch (error) {
    return {
      success: false,
      error: (error as Error).message,
    };
  }
});
