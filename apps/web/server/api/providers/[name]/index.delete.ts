/**
 * DELETE /api/providers/:name - Remove provider configuration
 */

import {
  getProviderConfig,
  setProviderConfig,
} from '../../../utils/provider-manager';

/**
 * DELETE /api/providers/:name - Remove provider configuration
 */
export default defineEventHandler(async (event) => {
  const method = getMethod(event);
  const providerName = getRouterParam(event, 'name');

  if (method !== 'DELETE') {
    throw createError({ statusCode: 405, statusMessage: 'Method not allowed' });
  }

  if (!providerName) {
    throw createError({ statusCode: 400, statusMessage: 'Provider name required' });
  }

  try {
    // Check if provider exists in our config
    const existing = getProviderConfig(providerName);

    if (!existing) {
      // Check if it's an environment-based provider
      const envVarMap: Record<string, string> = {
        anthropic: 'ANTHROPIC_API_KEY',
        openai: 'OPENAI_API_KEY',
        ollama: 'OLLAMA_BASE_URL',
        bedrock: 'AWS_ACCESS_KEY_ID',
        vertex: 'GOOGLE_CLOUD_PROJECT',
      };

      if (envVarMap[providerName] && process.env[envVarMap[providerName]]) {
        throw createError({
          statusCode: 400,
          statusMessage: `Cannot delete environment-configured provider ${providerName}. Unset ${envVarMap[providerName]} to disable.`,
        });
      }

      throw createError({
        statusCode: 404,
        statusMessage: `Provider ${providerName} not found`,
      });
    }

    // Remove the configuration by setting it to undefined/disabled
    setProviderConfig(providerName, {
      ...existing,
      enabled: false,
      status: 'offline',
    });

    return {
      success: true,
      provider: providerName,
      message: `Provider ${providerName} configuration removed`,
    };
  } catch (error) {
    if (error && typeof error === 'object' && 'statusCode' in error) {
      throw error;
    }
    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'Failed to remove provider',
    });
  }
});
