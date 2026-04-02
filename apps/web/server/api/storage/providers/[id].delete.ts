/**
 * DELETE /api/storage/providers/:id - Delete a provider
 */

import { getProviderStorage } from '../../utils/db';

export default defineEventHandler(async (event) => {
  const method = getMethod(event);

  if (method !== 'DELETE') {
    throw createError({ statusCode: 405, statusMessage: 'Method not allowed' });
  }

  try {
    const id = getRouterParam(event, 'id');

    if (!id) {
      throw createError({
        statusCode: 400,
        statusMessage: 'Provider ID is required',
      });
    }

    const providerStorage = getProviderStorage();
    const deleted = providerStorage.delete(id);

    if (!deleted) {
      throw createError({
        statusCode: 404,
        statusMessage: 'Provider not found',
      });
    }

    return {
      success: true,
      message: `Provider ${id} deleted`,
    };
  } catch (error) {
    if (error && typeof error === 'object' && 'statusCode' in error) {
      throw error;
    }
    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'Failed to delete provider',
    });
  }
});
