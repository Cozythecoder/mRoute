/**
 * GET /api/storage/providers - Get all stored providers
 */

import { getProviderStorage } from '../../utils/db';

export default defineEventHandler(async (event) => {
  const method = getMethod(event);

  if (method !== 'GET') {
    throw createError({ statusCode: 405, statusMessage: 'Method not allowed' });
  }

  try {
    const providerStorage = getProviderStorage();
    const providers = providerStorage.list();

    // Mask API keys for security
    const safeProviders = providers.map((p) => ({
      ...p,
      api_key: p.api_key ? '***' : undefined,
    }));

    return {
      success: true,
      providers: safeProviders,
      count: providers.length,
    };
  } catch (error) {
    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'Failed to get providers',
    });
  }
});
