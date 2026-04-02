/**
 * POST /api/cli/update-binary - Update a CLI binary
 *
 * Body: {
 *   cli: string,
 *   version?: string,  // Specific version, defaults to latest
 * }
 *
 * Returns: BinaryInstallResult
 */

import { getCLIBinaryManager, type BinaryInstallResult } from '../../utils/cli-manager';

interface UpdateBody {
  cli: string;
  version?: string;
}

export default defineEventHandler(async (event) => {
  const method = getMethod(event);

  if (method !== 'POST') {
    throw createError({ statusCode: 405, statusMessage: 'Method not allowed' });
  }

  try {
    const body = await readBody<UpdateBody>(event);
    const { cli, version } = body;

    if (!cli) {
      throw createError({ statusCode: 400, statusMessage: 'CLI name is required' });
    }

    const manager = getCLIBinaryManager();

    // Check if installed
    if (!manager.isInstalled(cli)) {
      throw createError({
        statusCode: 404,
        statusMessage: `${cli} is not installed. Use /api/cli/install-binary instead.`,
      });
    }

    // Check for update availability
    const status = await manager.getStatus(cli, true);
    if (!version && !status.updateAvailable) {
      return {
        success: true,
        cli,
        version: status.version || 'unknown',
        path: status.path || '',
        isUpdate: false,
        message: `${cli} is already at the latest version (${status.version})`,
        timestamp: new Date().toISOString(),
      };
    }

    // Perform update
    const result = await manager.update(cli, (progress) => {
      // Progress could be streamed via SSE in future
      console.log(`[${cli}] ${progress.phase}: ${progress.progress}% - ${progress.message}`);
    });

    if (result.success) {
      return {
        success: true,
        cli: result.cli,
        version: result.version,
        path: result.path,
        isUpdate: true,
        previousVersion: result.previousVersion,
        logs: result.logs,
        timestamp: new Date().toISOString(),
      };
    } else {
      throw createError({
        statusCode: 500,
        statusMessage: result.error || 'Update failed',
      });
    }
  } catch (error) {
    if (error && typeof error === 'object' && 'statusCode' in error) {
      throw error;
    }

    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'Update failed',
    });
  }
});
