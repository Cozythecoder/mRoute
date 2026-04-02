/**
 * POST /api/cli/hybrid-config - Generate hybrid configuration for a CLI
 *
 * Body: {
 *   cli: string,
 *   apiProvider: string,
 *   apiKey?: string,
 *   baseUrl?: string,
 *   model?: string,
 *   customHeaders?: Record<string, string>,
 *   backupExisting?: boolean
 * }
 *
 * Response: {
 *   success: boolean,
 *   cli: string,
 *   configPath: string,
 *   backupPath?: string
 * }
 */

import {
  CLILifecycleManager,
  supportsHybrid,
  type HybridConfig,
} from '@mroute/core';

export default defineEventHandler(async (event) => {
  const method = getMethod(event);

  if (method !== 'POST') {
    throw createError({ statusCode: 405, statusMessage: 'Method not allowed' });
  }

  try {
    const body = await readBody<{
      cli: string;
      apiProvider: string;
      apiKey?: string;
      baseUrl?: string;
      model?: string;
      customHeaders?: Record<string, string>;
      backupExisting?: boolean;
    }>(event);

    // Validate required fields
    if (!body?.cli) {
      throw createError({
        statusCode: 400,
        statusMessage: 'CLI name is required',
      });
    }

    if (!body?.apiProvider) {
      throw createError({
        statusCode: 400,
        statusMessage: 'apiProvider is required',
      });
    }

    const cli = body.cli.toLowerCase();

    // Validate CLI supports hybrid mode
    if (!supportsHybrid(cli)) {
      throw createError({
        statusCode: 400,
        statusMessage: `CLI '${cli}' does not support hybrid mode`,
      });
    }

    // Create lifecycle manager
    const manager = new CLILifecycleManager();
    await manager.initialize();

    // Build hybrid config
    const config: HybridConfig = {
      cli,
      apiProvider: body.apiProvider,
      ...(body.apiKey && { apiKey: body.apiKey }),
      ...(body.baseUrl && { baseUrl: body.baseUrl }),
      ...(body.model && { model: body.model }),
      ...(body.customHeaders && { customHeaders: body.customHeaders }),
    };

    // Generate the hybrid configuration
    const result = await manager.generateHybridConfig(config);

    if (!result.success) {
      throw createError({
        statusCode: 500,
        statusMessage: result.error || 'Failed to generate hybrid configuration',
      });
    }

    return {
      success: true,
      cli: result.cli,
      configPath: result.path || '',
    };
  } catch (error) {
    if (error && typeof error === 'object' && 'statusCode' in error) {
      throw error;
    }
    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'Hybrid config generation failed',
    });
  }
});
