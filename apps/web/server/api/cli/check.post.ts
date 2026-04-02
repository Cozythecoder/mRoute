/**
 * POST /api/cli/check - Check if CLI tool is installed and available
 *
 * Body: {
 *   cli?: string,          // CLI name from registry (claude, codex, ollama)
 *   includeVersion?: boolean  // Include version info (default: true)
 * }
 */

import { getCLIBinaryManager, CLI_BINARY_REGISTRY, type BinaryStatus } from '../../utils/cli-manager';

export default defineEventHandler(async (event) => {
  const method = getMethod(event);

  if (method !== 'POST') {
    throw createError({ statusCode: 405, statusMessage: 'Method not allowed' });
  }

  try {
    const body = await readBody<{
      cli?: string;
      includeVersion?: boolean;
    }>(event);

    const { cli, includeVersion = true } = body || {};

    if (!cli) {
      throw createError({
        statusCode: 400,
        statusMessage: 'CLI name is required',
      });
    }

    // Check if CLI is in our registry
    if (!CLI_BINARY_REGISTRY[cli]) {
      throw createError({
        statusCode: 400,
        statusMessage: `Unknown CLI: ${cli}. Available: ${Object.keys(CLI_BINARY_REGISTRY).join(', ')}`,
      });
    }

    const startTime = Date.now();
    const binaryManager = getCLIBinaryManager();

    // Check CLI status
    const status = await binaryManager.getStatus(cli, includeVersion);
    const health = await binaryManager.healthCheck(cli);

    const response = {
      ...status,
      healthy: health.healthy,
      issues: health.issues,
      recommendations: health.recommendations,
      durationMs: Date.now() - startTime,
    };

    return response;
  } catch (error) {
    if (error && typeof error === 'object' && 'statusCode' in error) {
      throw error;
    }

    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'CLI check failed',
    });
  }
});
