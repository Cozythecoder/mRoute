/**
 * GET /api/cli/status - Get CLI binary status
 *
 * Query params:
 *   cli?: string - Get status for specific CLI
 *   checkUpdates?: boolean - Check for updates (default: true)
 *
 * Returns: BinaryStatus | BinaryStatus[]
 */

import { getCLIBinaryManager, type BinaryStatus } from '../../utils/cli-manager';

export default defineEventHandler(async (event) => {
  const method = getMethod(event);

  if (method !== 'GET') {
    throw createError({ statusCode: 405, statusMessage: 'Method not allowed' });
  }

  try {
    const query = getQuery(event);
    const cliName = query.cli as string | undefined;
    const checkUpdates = query.checkUpdates !== 'false';

    const manager = getCLIBinaryManager();

    if (cliName) {
      // Get status for specific CLI
      const status = await manager.getStatus(cliName, checkUpdates);
      return {
        status,
        timestamp: new Date().toISOString(),
      };
    } else {
      // Get status for all CLIs
      const statuses = await manager.getAllStatuses(checkUpdates);
      const installed = statuses.filter(s => s.installed).length;
      const updatesAvailable = statuses.filter(s => s.updateAvailable).length;

      return {
        clis: statuses,
        summary: {
          total: statuses.length,
          installed,
          notInstalled: statuses.length - installed,
          updatesAvailable,
          healthy: statuses.filter(s => s.healthy).length,
        },
        timestamp: new Date().toISOString(),
      };
    }
  } catch (error) {
    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'Failed to get CLI status',
    });
  }
});
