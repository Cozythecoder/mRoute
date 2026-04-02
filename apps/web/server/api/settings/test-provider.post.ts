/**
 * Settings API - POST /api/settings/test-provider
 * Test provider connection with given credentials
 */

import { defineEventHandler, readBody } from 'h3';
import { testProviderConnection } from '../../utils/config';

export default defineEventHandler(async (event) => {
  try {
    const { provider, apiKey, baseUrl } = await readBody(event);

    if (!provider) {
      return {
        success: false,
        error: 'Provider name is required',
      };
    }

    if (!apiKey && provider !== 'ollama') {
      return {
        success: false,
        error: 'API key is required for this provider',
      };
    }

    const result = await testProviderConnection(provider, apiKey || '', baseUrl);

    return {
      success: result.success,
      data: {
        connected: result.success,
        message: result.message,
      },
    };
  } catch (error) {
    return {
      success: false,
      error: (error as Error).message,
    };
  }
});
