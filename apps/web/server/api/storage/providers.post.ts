/**
 * POST /api/storage/providers - Create or update a provider
 */

import { getProviderStorage, type Provider } from '../../utils/db';

export default defineEventHandler(async (event) => {
  const method = getMethod(event);

  if (method !== 'POST') {
    throw createError({ statusCode: 405, statusMessage: 'Method not allowed' });
  }

  try {
    const body = await readBody(event);

    if (!body.name || !body.type) {
      throw createError({
        statusCode: 400,
        statusMessage: 'Provider name and type are required',
      });
    }

    const providerStorage = getProviderStorage();

    // Check if provider with this name already exists
    const existing = providerStorage.getByName(body.name);

    let provider: Provider;

    if (existing) {
      // Update existing
      const updated = providerStorage.update(existing.id, {
        api_key: body.api_key,
        endpoint_url: body.endpoint_url,
        config: body.config,
        status: body.status ?? existing.status,
      });

      if (!updated) {
        throw createError({
          statusCode: 500,
          statusMessage: 'Failed to update provider',
        });
      }
      provider = updated;
    } else {
      // Create new
      provider = providerStorage.create({
        name: body.name,
        type: body.type,
        api_key: body.api_key,
        endpoint_url: body.endpoint_url,
        config: body.config ?? {},
        status: body.status ?? 'active',
      });
    }

    return {
      success: true,
      provider: {
        ...provider,
        api_key: provider.api_key ? '***' : undefined,
      },
      created: !existing,
    };
  } catch (error) {
    if (error && typeof error === 'object' && 'statusCode' in error) {
      throw error;
    }
    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'Failed to save provider',
    });
  }
});
