/**
 * POST /api/providers/:name/config - Configure provider with real validation
 * PATCH /api/providers/:name/config - Update provider config
 */

import {
  getProviderConfig,
  setProviderConfig,
  createProviderConfig,
  testProviderConnection,
  installProviderCLI,
  updateProviderCLI,
  checkProviderCLIUpdate,
  saveHybridConfig,
  type ConnectionMode,
} from '../../../utils/provider-manager';

interface ConfigRequest {
  apiKey?: string;
  apiUrl?: string;
  baseUrl?: string;
  model?: string;
  enabled?: boolean;
  options?: Record<string, unknown>;
  mode?: ConnectionMode;
  cliCommand?: string;
  customApiProvider?: string;
  customApiKey?: string;
  customBaseUrl?: string;
  customModel?: string;
  installCLI?: boolean;
  updateCLI?: boolean;
}

/**
 * POST /api/providers/:name/config - Configure provider
 */
export default defineEventHandler(async (event) => {
  const method = getMethod(event);
  const providerName = getRouterParam(event, 'name');

  if (method !== 'POST' && method !== 'PATCH') {
    throw createError({ statusCode: 405, statusMessage: 'Method not allowed' });
  }

  if (!providerName) {
    throw createError({ statusCode: 400, statusMessage: 'Provider name required' });
  }

  try {
    const body = await readBody<ConfigRequest>(event);

    if (!body) {
      throw createError({ statusCode: 400, statusMessage: 'Request body required' });
    }

    // Handle CLI install/update requests
    let cliResult: { success: boolean; version?: string; error?: string } | undefined;
    if (body.installCLI) {
      cliResult = await installProviderCLI(providerName);
    } else if (body.updateCLI) {
      cliResult = await updateProviderCLI(providerName);
    }

    // Check for CLI updates
    const updateInfo = await checkProviderCLIUpdate(providerName);

    // Create configuration
    const config = createProviderConfig(providerName, {
      mode: body.mode || getProviderConfig(providerName)?.mode || 'api',
      enabled: body.enabled ?? true,
      apiKey: body.apiKey,
      baseUrl: body.baseUrl || body.apiUrl,
      model: body.model,
      cliCommand: body.cliCommand,
      customApiProvider: body.customApiProvider,
      customApiKey: body.customApiKey,
      customBaseUrl: body.customBaseUrl,
      customModel: body.customModel,
    });

    // Merge with existing options
    if (body.options) {
      config.apiKey = body.apiKey ?? (getProviderConfig(providerName)?.apiKey);
    }

    setProviderConfig(providerName, config);

    // Save hybrid config if in hybrid mode
    let hybridResult: { success: boolean; path?: string; error?: string } | undefined;
    if (config.mode === 'hybrid' && body.customApiProvider) {
      hybridResult = await saveHybridConfig(providerName, {
        apiProvider: body.customApiProvider,
        apiKey: body.customApiKey || '',
        baseUrl: body.customBaseUrl || '',
        model: body.customModel || '',
      });
    }

    // Test the configuration if enabled
    let testResult = null;
    if (body.enabled !== false) {
      testResult = await testProviderConnection(providerName);
    }

    return {
      success: true,
      provider: providerName,
      mode: config.mode,
      config: {
        provider: config.name,
        apiUrl: config.baseUrl,
        model: config.model,
        enabled: body.enabled ?? true,
      },
      test: testResult
        ? {
            success: testResult.success,
            latency: testResult.latency,
            models: testResult.models,
            version: testResult.version,
            error: testResult.error,
          }
        : null,
      cli: cliResult
        ? {
            success: cliResult.success,
            version: cliResult.version,
            error: cliResult.error,
          }
        : undefined,
      updateAvailable: updateInfo.updateAvailable
        ? {
            currentVersion: updateInfo.currentVersion,
            latestVersion: updateInfo.latestVersion,
          }
        : undefined,
      hybridConfig: hybridResult
        ? {
            success: hybridResult.success,
            path: hybridResult.path,
          }
        : undefined,
      message: testResult?.success
        ? `Provider ${providerName} configured and tested successfully`
        : `Provider ${providerName} configured${testResult?.error ? ` (test failed: ${testResult.error})` : ''}`,
    };
  } catch (error) {
    if (error && typeof error === 'object' && 'statusCode' in error) {
      throw error;
    }
    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'Failed to configure provider',
    });
  }
});
