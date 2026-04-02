/**
 * POST /api/providers/:name/connect - Real connection test with provider
 * Tests the actual connection and logs the result
 */

import {
  testProviderConnection,
  getProviderStatus,
  type ConnectionMode,
} from '../../../utils/provider-manager';
import { getDashboardStorage } from '~/server/utils/storage';
import { MRoute, type LLMProvider } from 'mroute';
import { getRouterParam, readBody } from 'h3';

export default defineEventHandler(async (event) => {
  const method = getMethod(event);

  if (method !== 'POST') {
    throw createError({ statusCode: 405, statusMessage: 'Method not allowed' });
  }

  const providerName = getRouterParam(event, 'name') as LLMProvider;

  if (!providerName) {
    throw createError({ statusCode: 400, statusMessage: 'Provider name is required' });
  }

  try {
    const body = await readBody(event).catch(() => ({}));
    const storage = await getDashboardStorage();

    const startTime = Date.now();

    // Get current status first
    const currentStatus = await getProviderStatus(providerName);

    // If connection mode is specified in body, use it
    let mode: ConnectionMode | undefined = body.mode;

    // Perform real connection test
    const testResult = await testProviderConnection(providerName);
    const latency = Date.now() - startTime;

    // Get runtime info from MRoute
    let runtimeInfo: { available: boolean; modelCount: number } | null = null;
    try {
      const client = new MRoute();
      await client.initialize();
      const manager = client.getManager();
      const provider = manager.getProvider(providerName);

      if (provider) {
        const models = await provider.listModels().catch(() => []);
        runtimeInfo = {
          available: true,
          modelCount: models.length,
        };
      }
    } catch {
      // Ignore errors
    }

    // Log the connection attempt
    await storage.logActivity({
      type: 'provider',
      title: `Provider ${testResult.success ? 'Connected' : 'Connection Failed'}`,
      description: `Connection test for ${providerName}${testResult.error ? `: ${testResult.error}` : ''}`,
      provider: providerName,
      status: testResult.success ? 'success' : 'error',
      duration: latency,
      metadata: {
        mode: mode || currentStatus.mode,
        latency,
        modelCount: testResult.models?.length || runtimeInfo?.modelCount || 0,
        error: testResult.error,
      },
    });

    return {
      success: testResult.success,
      provider: providerName,
      latency,
      timestamp: new Date().toISOString(),
      mode: mode || currentStatus.mode,
      previouslyConfigured: currentStatus.configured,
      models: testResult.models,
      modelCount: testResult.models?.length || runtimeInfo?.modelCount || 0,
      version: testResult.version,
      status: {
        available: testResult.success,
        healthy: testResult.success,
        configured: currentStatus.configured,
        lastChecked: new Date().toISOString(),
      },
      error: testResult.error,
    };
  } catch (error) {
    // Log the error
    try {
      const storage = await getDashboardStorage();
      await storage.logActivity({
        type: 'provider',
        title: 'Provider Connection Error',
        description: error instanceof Error ? error.message : 'Unknown error',
        provider: providerName,
        status: 'error',
      });
    } catch {
      // Ignore logging errors
    }

    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'Connection test failed',
    });
  }
});
