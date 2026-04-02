/**
 * GET /api/cli/versions - Get CLI version information
 *
 * Query params:
 *   cli?: string - Get versions for specific CLI
 *
 * Returns:
 *   - Without cli param: BinaryStatus[] for all CLIs
 *   - With cli param: { installed: BinaryStatus, available: BinaryRelease[] }
 *
 * Error codes:
 *   - 500: Failed to retrieve versions
 */

import {
  getCLIBinaryManager,
  CLI_BINARY_REGISTRY,
  type BinaryStatus,
  type BinaryRelease,
} from '../../utils/cli-manager';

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
      // Get specific CLI info
      const info = CLI_BINARY_REGISTRY[cliName];
      if (!info) {
        throw createError({ statusCode: 400, statusMessage: `Unknown CLI: ${cliName}` });
      }

      // Get installed status
      const installed = await manager.getStatus(cliName, true);

      // Get available releases from GitHub
      const releases = await manager.fetchReleases(info.githubRepo, 10);

      return {
        cli: cliName,
        installed,
        available: releases.map(r => ({
          version: r.version,
          tagName: r.tagName,
          publishedAt: r.publishedAt,
          prerelease: r.prerelease,
          changelog: r.changelog,
        })),
        timestamp: new Date().toISOString(),
      };
    } else {
      // Get all CLI statuses
      const statuses = await manager.getAllStatuses(true);
      return statuses;
    }
  } catch (error) {
    if (error && typeof error === 'object' && 'statusCode' in error) {
      throw error;
    }

    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'Failed to retrieve CLI versions',
    });
  }
});
