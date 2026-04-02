/**
 * POST /api/cli/uninstall - Uninstall a CLI binary
 *
 * Body: { cli: string }
 *
 * Returns: { success: boolean, cli: string }
 */

import { getCLIBinaryManager } from '../../utils/cli-manager';

interface UninstallBody {
  cli: string;
}

export default defineEventHandler(async (event) => {
  const method = getMethod(event);

  if (method !== 'POST') {
    throw createError({ statusCode: 405, statusMessage: 'Method not allowed' });
  }

  try {
    const body = await readBody<UninstallBody>(event);
    const { cli } = body;

    if (!cli) {
      throw createError({ statusCode: 400, statusMessage: 'CLI name is required' });
    }

    const manager = getCLIBinaryManager();

    // Check if installed
    if (!manager.isInstalled(cli)) {
      throw createError({
        statusCode: 404,
        statusMessage: `${cli} is not installed`,
      });
    }

    // Uninstall
    const result = await manager.uninstall(cli);

    if (result.success) {
      return {
        success: true,
        cli,
        timestamp: new Date().toISOString(),
      };
    } else {
      throw createError({
        statusCode: 500,
        statusMessage: result.error || 'Uninstall failed',
      });
    }
  } catch (error) {
    if (error && typeof error === 'object' && 'statusCode' in error) {
      throw error;
    }

    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'Uninstall failed',
    });
  }
});
