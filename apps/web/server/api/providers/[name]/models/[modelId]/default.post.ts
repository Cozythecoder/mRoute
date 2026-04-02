/**
 * POST /api/providers/:name/models/:modelId/default - Set as default model
 */

import { getDashboardStorage } from '~/server/utils/storage';

export default defineEventHandler(async (event) => {
  const method = getMethod(event);
  const providerName = getRouterParam(event, 'name');
  const modelId = getRouterParam(event, 'modelId');

  if (method !== 'POST') {
    throw createError({ statusCode: 405, statusMessage: 'Method not allowed' });
  }

  if (!providerName || !modelId) {
    throw createError({ statusCode: 400, statusMessage: 'Provider name and model ID required' });
  }

  const storage = await getDashboardStorage();

  try {
    await storage.setDefaultModel(providerName, modelId);

    return {
      success: true,
      provider: providerName,
      modelId,
      isDefault: true,
    };
  } catch (error) {
    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'Failed to set default model',
    });
  }
});
