/**
 * POST /api/cli/check-updates - Check for available CLI updates
 *
 * Body: { clis?: string[] } - optional array of CLI names to check
 *       If not provided, checks all installed CLIs
 *
 * Returns: {
 *   results: UpdateInfo[],
 *   available: number,
 *   durationMs: number
 * }
 */

import {
  CLILifecycleManager,
  createCLIStateStore,
  type UpdateInfo,
} from '@mroute/core';

export default defineEventHandler(async (event) => {
  const method = getMethod(event);

  if (method !== 'POST') {
    throw createError({ statusCode: 405, statusMessage: 'Method not allowed' });
  }

  const startTime = Date.now();

  try {
    // 1. Read body: { clis?: string[] } (optional, defaults to all installed)
    const body = await readBody<{ clis?: string[] }>(event);
    const clisToCheck = body?.clis;

    // 2. Create CLILifecycleManager
    const store = await createCLIStateStore();
    const manager = new CLILifecycleManager({ store });
    await manager.initialize();

    try {
      // 3. Call manager.checkUpdates(clis)
      const results = await manager.checkUpdates(clisToCheck);

      // Calculate how many updates are available
      const available = results.filter((r) => r.updateAvailable).length;
      const durationMs = Date.now() - startTime;

      // 4. Persist results to CLIStateStore
      await store.updateCheckResults(results);

      // 5. Return response
      return {
        results,
        available,
        durationMs,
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
      statusMessage: error instanceof Error ? error.message : 'Failed to check for CLI updates',
    });
  }
});
