/**
 * DELETE /api/cli/hybrid-config - Remove hybrid configuration for a CLI
 *
 * Query: cli=name
 *
 * Response: {
 *   success: boolean,
 *   cli: string,
 *   message: string
 * }
 */

import { promises as fs } from 'fs';
import {
  createCLIStateStore,
  getConfigPath,
  supportsHybrid,
} from '@mroute/core';

export default defineEventHandler(async (event) => {
  const method = getMethod(event);

  if (method !== 'DELETE') {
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

    const configPath = getConfigPath(cli);
    const store = await createCLIStateStore();

    // Check if config exists in store
    const existingConfig = store.getHybridConfig(cli);
    if (!existingConfig) {
      throw createError({
        statusCode: 404,
        statusMessage: `No hybrid configuration found for CLI '${cli}'`,
      });
    }

    // Clear from store
    await store.clearHybridConfig(cli);

    // Try to remove the config file if it exists
    let fileRemoved = false;
    if (configPath) {
      try {
        await fs.access(configPath);
        await fs.unlink(configPath);
        fileRemoved = true;
      } catch {
        // File doesn't exist or can't be removed - that's okay
      }
    }

    return {
      success: true,
      cli,
      message: fileRemoved
        ? `Hybrid configuration removed and config file deleted at ${configPath}`
        : `Hybrid configuration removed from store (config file at ${configPath} not found or already removed)`,
    };
  } catch (error) {
    if (error && typeof error === 'object' && 'statusCode' in error) {
      throw error;
    }
    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'Failed to remove hybrid config',
    });
  }
});
