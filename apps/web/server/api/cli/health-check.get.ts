/**
 * GET /api/cli/health-check - Health check for installed CLI binaries
 *
 * Query params:
 *   cli?: string - Check specific CLI (default: all)
 *
 * Returns: HealthCheckResult | HealthCheckResult[]
 */

import { getCLIBinaryManager, type HealthCheckResult } from '../../utils/cli-manager';

export default defineEventHandler(async (event) => {
  const method = getMethod(event);

  if (method !== 'GET') {
    throw createError({ statusCode: 405, statusMessage: 'Method not allowed' });
  }

  try {
    const query = getQuery(event);
    const cliName = query.cli as string | undefined;

    const manager = getCLIBinaryManager();

    if (cliName) {
      // Health check for specific CLI
      const result = await manager.healthCheck(cliName);
      return {
        result,
        timestamp: new Date().toISOString(),
      };
    } else {
      // Health check for all CLIs
      const results = await manager.healthCheckAll();
      const healthy = results.filter(r => r.healthy).length;
      const issues = results.filter(r => !r.healthy && r.binaryWorks).length;
      const notInstalled = results.filter(r => !r.binaryWorks).length;

      return {
        results,
        summary: {
          total: results.length,
          healthy,
          hasIssues: issues,
          notInstalled,
        },
        timestamp: new Date().toISOString(),
      };
    }
  } catch (error) {
    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'Health check failed',
    });
  }
});
