/**
 * POST /api/providers - Create or configure a new provider
 * Real implementation with connection testing
 */

import {
  createProviderConfig,
  setProviderConfig,
  testProviderConnection,
  installProviderCLI,
  saveHybridConfig,
  type ConnectionMode,
} from '../../utils/provider-manager';

interface CreateProviderRequest {
  name: string;
  displayName?: string;
  mode: ConnectionMode;
  enabled?: boolean;
  apiKey?: string;
  baseUrl?: string;
  model?: string;
  cliCommand?: string;
  customApiProvider?: string;
  customApiKey?: string;
  customBaseUrl?: string;
  customModel?: string;
  installCLI?: boolean;
}

/**
 * POST /api/providers - Create/configure a provider
 */
export default defineEventHandler(async (event) => {
  const method = getMethod(event);

  if (method !== 'POST') {
    throw createError({ statusCode: 405, statusMessage: 'Method not allowed' });
  }

  try {
    const body = await readBody<CreateProviderRequest>(event);

    if (!body?.name) {
      throw createError({
        statusCode: 400,
        statusMessage: 'Provider name is required',
      });
    }

    if (!body.mode) {
      throw createError({
        statusCode: 400,
        statusMessage: 'Connection mode is required (api, cli, or hybrid)',
      });
    }

    const providerName = body.name.toLowerCase();

    // Install CLI if requested (for cli/hybrid modes)
    let cliInstallResult:
      | { success: boolean; version?: string; error?: string }
      | undefined;

    if (body.installCLI && (body.mode === 'cli' || body.mode === 'hybrid')) {
      cliInstallResult = await installProviderCLI(providerName);

      if (!cliInstallResult.success) {
        // Don't fail entirely, just warn
        console.warn(`CLI install warning for ${providerName}:`, cliInstallResult.error);
      }
    }

    // Create and store configuration
    const config = createProviderConfig(providerName, {
      mode: body.mode,
      enabled: body.enabled !== false,
      apiKey: body.apiKey,
      baseUrl: body.baseUrl,
      model: body.model,
      cliCommand: body.cliCommand,
      customApiProvider: body.customApiProvider,
      customApiKey: body.customApiKey,
      customBaseUrl: body.customBaseUrl,
      customModel: body.customModel,
    });

    if (body.displayName) {
      config.displayName = body.displayName;
    }

    setProviderConfig(providerName, config);

    // Save hybrid config if in hybrid mode
    let hybridConfigResult: { success: boolean; path?: string; error?: string } | undefined;
    if (body.mode === 'hybrid' && body.customApiProvider) {
      hybridConfigResult = await saveHybridConfig(providerName, {
        apiProvider: body.customApiProvider,
        apiKey: body.customApiKey || '',
        baseUrl: body.customBaseUrl || '',
        model: body.customModel || '',
      });
    }

    // Test the connection
    const testResult = await testProviderConnection(providerName);

    return {
      success: true,
      provider: providerName,
      mode: body.mode,
      configured: true,
      available: testResult.success,
      test: {
        success: testResult.success,
        latency: testResult.latency,
        models: testResult.models?.length,
        version: testResult.version,
        error: testResult.error,
      },
      cliInstall: cliInstallResult
        ? {
            success: cliInstallResult.success,
            version: cliInstallResult.version,
            error: cliInstallResult.error,
          }
        : undefined,
      hybridConfig: hybridConfigResult
        ? {
            success: hybridConfigResult.success,
            path: hybridConfigResult.path,
            error: hybridConfigResult.error,
          }
        : undefined,
      message: testResult.success
        ? `Provider ${providerName} configured and tested successfully`
        : `Provider ${providerName} configured but test failed: ${testResult.error}`,
    };
  } catch (error) {
    if (error && typeof error === 'object' && 'statusCode' in error) {
      throw error;
    }

    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'Failed to create provider',
    });
  }
});
