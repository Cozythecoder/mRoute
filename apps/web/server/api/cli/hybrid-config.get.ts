/**
 * GET /api/cli/hybrid-config - Get current hybrid configuration for a CLI
 *
 * Query: cli=name
 *
 * Response: {
 *   success: boolean,
 *   cli: string,
 *   config?: HybridConfig,
 *   configPath?: string
 * }
 */

import {
  createCLIStateStore,
  getConfigPath,
  supportsHybrid,
} from '@mroute/core';

export default defineEventHandler(async (event) => {
  const method = getMethod(event);

  if (method !== 'GET') {
    throw createError({ statusCode: 405, statusMessage: 'Method not allowed' });
  }

  try {
    const query = getQuery(event);
    const cli = (query.cli as string)?.toLowerCase();

    if (!cli) {
      throw createError({
        statusCode: 400,
        statusMessage: 'CLI name is required (query: cli=name)',
      });
    }

    // Check if CLI supports hybrid mode
    if (!supportsHybrid(cli)) {
      throw createError({
        statusCode: 400,
        statusMessage: `CLI '${cli}' does not support hybrid mode`,
      });
    }

    // Get the store and retrieve config
    const store = await createCLIStateStore();
    const config = store.getHybridConfig(cli);
    const configPath = getConfigPath(cli);

    if (!config) {
      throw createError({
        statusCode: 404,
        statusMessage: `No hybrid configuration found for CLI '${cli}'`,
      });
    }

    return {
      success: true,
      cli,
      config,
      configPath,
    };
  } catch (error) {
    if (error && typeof error === 'object' && 'statusCode' in error) {
      throw error;
    }
    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'Failed to retrieve hybrid config',
    });
  }
});
