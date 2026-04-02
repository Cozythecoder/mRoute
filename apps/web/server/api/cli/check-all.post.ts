/**
 * POST /api/cli/check-all - Check all registered CLIs in parallel
 *
 * Returns: {
 *   clis: CLIStatus[],
 *   installed: number,
 *   available: number,
 *   updatesAvailable: number,
 *   durationMs: number
 * }
 */

import {
  CLILifecycleManager,
  createCLIStateStore,
  type CLIStatus,
} from '@mroute/core';

export default defineEventHandler(async (event) => {
  const method = getMethod(event);

  if (method !== 'POST') {
    throw createError({ statusCode: 405, statusMessage: 'Method not allowed' });
  }

  const startTime = Date.now();

  try {
    // 1. Create CLILifecycleManager
    const store = await createCLIStateStore();
    const manager = new CLILifecycleManager({ store });
    await manager.initialize();

    try {
      // 2. Call manager.checkAll()
      const results = await manager.checkAll();

      // 3. Calculate summary statistics
      const installed = results.filter((r) => r.installed).length;
      const available = results.length;
      const updatesAvailable = results.filter((r) => r.updateAvailable).length;
      const durationMs = Date.now() - startTime;

      // 4. Return response
      return {
        clis: results,
        installed,
        available,
        updatesAvailable,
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
      statusMessage: error instanceof Error ? error.message : 'Failed to check all CLIs',
    });
  }
});
