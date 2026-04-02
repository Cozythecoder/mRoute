/**
 * POST /api/cli/health - Health checking for CLIs
 *
 * Body: { clis?: string[], deepCheck?: boolean }
 *
 * Returns health results for all requested CLIs
 */

import {
  CLILifecycleManager,
  createCLIStateStore,
  type CLIHealthResult,
} from '@mroute/core';

interface HealthRequestBody {
  clis?: string[];
  deepCheck?: boolean;
}

export default defineEventHandler(async (event) => {
  const method = getMethod(event);

  if (method !== 'POST') {
    throw createError({ statusCode: 405, statusMessage: 'Method not allowed' });
  }

  const startTime = Date.now();

  try {
    // 1. Read body
    const body = await readBody<HealthRequestBody>(event);
    const cliNames = body?.clis;
    const deepCheck = body?.deepCheck ?? false;

    // 2. Create CLILifecycleManager
    const store = await createCLIStateStore();
    const manager = new CLILifecycleManager({ store });
    await manager.initialize();

    try {
      // 3. Call manager.healthCheck()
      // If no clis specified, healthCheck will check all installed CLIs
      const results = await manager.healthCheck(cliNames);

      // 4. Calculate summary
      const healthy = results.filter((r: CLIHealthResult) => r.healthy).length;
      const unhealthy = results.filter((r: CLIHealthResult) => !r.healthy).length;
      const totalIssues = results.reduce(
        (sum: number, r: CLIHealthResult) => sum + (r.issues?.length || 0),
        0
      );

      // 5. Return response
      return {
        results,
        summary: {
          total: results.length,
          healthy,
          unhealthy,
          totalIssues,
          deepCheck,
          durationMs: Date.now() - startTime,
        },
      };
    } finally {
      // Clean up manager
      await manager.dispose();
    }
  } catch (error) {
    // Handle known errors
    if (error && typeof error === 'object' && 'statusCode' in error) {
      throw error;
    }

    // Handle specific error cases
    if (error instanceof Error) {
      // Unknown CLI name
      if (error.message.includes('Unknown CLI tool')) {
        throw createError({
          statusCode: 400,
          statusMessage: error.message,
        });
      }
    }

    // Generic 500 error
    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'Health check failed',
    });
  }
});
