/**
 * GET /api/cli/install-status - Get status of a running CLI installation
 *
 * Query: { agentId: string }
 *
 * Returns current status of running installation:
 * {
 *   agentId: string,
 *   cli: string,
 *   status: 'pending' | 'installing' | 'completed' | 'failed',
 *   progress: number,
 *   message: string,
 *   result?: { version?: string, path?: string },
 *   error?: string,
 *   startTime: string,
 *   durationMs?: number
 * }
 *
 * Error Codes:
 *   400: Missing agentId parameter
 *   404: Agent not found
 *   405: Method not allowed
 */

import { activeInstallations } from './install.post';

export default defineEventHandler(async (event) => {
  const method = getMethod(event);

  if (method !== 'GET') {
    throw createError({ statusCode: 405, statusMessage: 'Method not allowed' });
  }

  try {
    // 1. Get query parameter: agentId
    const query = getQuery(event);
    const agentId = query.agentId;

    if (!agentId || typeof agentId !== 'string') {
      throw createError({
        statusCode: 400,
        statusMessage: 'agentId query parameter is required',
      });
    }

    // 2. Look up installation
    const install = activeInstallations.get(agentId);

    if (!install) {
      throw createError({
        statusCode: 404,
        statusMessage: `Installation agent not found: ${agentId}`,
      });
    }

    // 3. Build response
    const response: {
      agentId: string;
      cli: string;
      status: 'pending' | 'installing' | 'completed' | 'failed';
      progress: number;
      message: string;
      result?: { version?: string; path?: string };
      error?: string;
      startTime: string;
      durationMs?: number;
    } = {
      agentId,
      cli: install.cli,
      status: install.status,
      progress: install.progress,
      message: install.message,
      startTime: new Date(install.startTime).toISOString(),
    };

    // Add result if completed
    if (install.status === 'completed' && install.result) {
      response.result = {
        version: install.result.version,
        path: install.result.path,
      };
      response.durationMs = Date.now() - install.startTime;
    }

    // Add error if failed
    if (install.status === 'failed') {
      response.error = install.error || 'Installation failed';
      response.durationMs = Date.now() - install.startTime;
    }

    // If still running, include current duration
    if (install.status === 'pending' || install.status === 'installing') {
      response.durationMs = Date.now() - install.startTime;
    }

    return response;
  } catch (error) {
    // Pass through known errors
    if (error && typeof error === 'object' && 'statusCode' in error) {
      throw error;
    }

    // Generic 500 error
    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'Failed to get installation status',
    });
  }
});
