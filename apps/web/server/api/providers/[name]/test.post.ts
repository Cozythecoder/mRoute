/**
 * POST /api/providers/:name/test - Test provider connection with real CLI/API calls
 */

import {
  testProviderConnection,
  getProviderConfig,
  createProviderConfig,
  setProviderConfig,
  type ConnectionMode,
} from '../../../utils/provider-manager';
import { getDashboardStorage } from '~/server/utils/storage';
import { getRouterParam, readBody } from 'h3';

interface TestRequest {
  apiUrl?: string;
  apiKey?: string;
  mode?: ConnectionMode;
  baseUrl?: string;
}

/**
 * POST /api/providers/:name/test - Test provider connection
 */
export default defineEventHandler(async (event) => {
  const method = getMethod(event);
  const providerName = getRouterParam(event, 'name');

  if (method !== 'POST') {
    throw createError({ statusCode: 405, statusMessage: 'Method not allowed' });
  }

  if (!providerName) {
    throw createError({ statusCode: 400, statusMessage: 'Provider name required' });
  }

  // Read optional body for testing with custom settings
  let body: TestRequest = {};
  try {
    body = await readBody<TestRequest>(event);
  } catch {
    // Body may be empty
  }

  try {
    // If testing with custom settings, create temporary config
    let tempConfig = false;
    if (body.mode && (body.apiKey || body.apiUrl || body.baseUrl)) {
      const config = createProviderConfig(providerName, {
        mode: body.mode,
        apiKey: body.apiKey,
        baseUrl: body.apiUrl || body.baseUrl,
        enabled: true,
      });
      setProviderConfig(providerName, config);
      tempConfig = true;
    }

    const startTime = Date.now();

    // Run the real test
    const result = await testProviderConnection(providerName);

    const response = {
      success: result.success,
      provider: providerName,
      latency: result.latency,
      timestamp: new Date().toISOString(),
      models: result.models,
      version: result.version,
      error: result.error,
      configType: tempConfig ? 'temporary' : 'saved',
    };

    // Log the test activity
    try {
      const storage = await getDashboardStorage();
      await storage.logActivity({
        type: 'provider',
        title: `Provider Test ${result.success ? 'Passed' : 'Failed'}`,
        description: `Connection test for ${providerName}${result.error ? `: ${result.error}` : ''}`,
        provider: providerName,
        status: result.success ? 'success' : 'error',
        duration: result.latency,
        metadata: {
          configType: tempConfig ? 'temporary' : 'saved',
          mode: body.mode,
          modelCount: result.models?.length || 0,
          error: result.error,
        },
      });
    } catch {
      // Ignore logging errors
    }

    return response;
  } catch (error) {
    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'Provider test failed',
    });
  }
});
