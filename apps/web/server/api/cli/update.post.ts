/**
 * POST /api/cli/update - Update a CLI to the latest version
 *
 * Body: { cli: string } - the CLI name to update
 *
 * Supports Server-Sent Events (SSE) for real-time progress updates.
 * Set Accept: text/event-stream header for SSE mode.
 *
 * Returns: BinaryInstallResult
 * {
 *   success: boolean,
 *   cli: string,
 *   version: string,
 *   path: string,
 *   previousVersion?: string,
 *   error?: string
 * }
 *
 * Error codes:
 * - 400: Invalid CLI name
 * - 404: CLI not installed
 * - 500: Update failed
 */

import {
  getCLIBinaryManager,
  CLI_BINARY_REGISTRY,
  type BinaryProgress,
} from '../../utils/cli-manager';

// Track active updates
const activeUpdates = new Map<
  string,
  {
    cli: string;
    status: 'pending' | 'updating' | 'completed' | 'failed';
    progress: number;
    message: string;
    startTime: number;
  }
>();

export default defineEventHandler(async (event) => {
  const method = getMethod(event);

  if (method !== 'POST') {
    throw createError({ statusCode: 405, statusMessage: 'Method not allowed' });
  }

  try {
    // Read body: { cli: string }
    const body = await readBody<{ cli?: string }>(event);
    const cliName = body?.cli;

    if (!cliName) {
      throw createError({
        statusCode: 400,
        statusMessage: 'CLI name is required',
      });
    }

    // Validate CLI name
    if (!CLI_BINARY_REGISTRY[cliName]) {
      throw createError({
        statusCode: 400,
        statusMessage: `Unknown CLI: ${cliName}. Available: ${Object.keys(CLI_BINARY_REGISTRY).join(', ')}`,
      });
    }

    const binaryManager = getCLIBinaryManager();

    // Check if CLI is installed first
    if (!binaryManager.isInstalled(cliName)) {
      throw createError({
        statusCode: 404,
        statusMessage: `${cliName} is not installed`,
      });
    }

    // Check for updates
    const status = await binaryManager.getStatus(cliName, true);
    if (!status.updateAvailable) {
      return {
        success: true,
        cli: cliName,
        version: status.version,
        path: status.path,
        isUpdate: false,
        message: `${cliName} is already up to date (${status.version})`,
      };
    }

    // Check Accept header for SSE
    const accept = event.node.req.headers.accept ?? '';
    const isSSE = accept.includes('text/event-stream');

    if (isSSE) {
      // SSE Mode
      setResponseHeaders(event, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
      });

      const agentId = `update-${cliName}-${Date.now()}`;

      activeUpdates.set(agentId, {
        cli: cliName,
        status: 'pending',
        progress: 0,
        message: 'Starting update...',
        startTime: Date.now(),
      });

      // Set up progress tracking
      const onProgress = (progress: BinaryProgress) => {
        const update = activeUpdates.get(agentId);
        if (update) {
          update.progress = progress.progress;
          update.message = progress.message;
          update.status = progress.phase === 'error' ? 'failed' : 'updating';
        }

        event.node.res.write(`event: progress\n`);
        event.node.res.write(
          `data: ${JSON.stringify({
            cli: cliName,
            status: progress.phase,
            progress: progress.progress,
            message: progress.message,
          })}\n\n`
        );
      };

      // Start update
      binaryManager
        .update(cliName, onProgress)
        .then((result) => {
          const update = activeUpdates.get(agentId);
          if (update) {
            update.status = result.success ? 'completed' : 'failed';
          }

          if (result.success) {
            event.node.res.write(`event: complete\n`);
            event.node.res.write(
              `data: ${JSON.stringify({
                cli: cliName,
                success: true,
                version: result.version,
                path: result.path,
                previousVersion: result.previousVersion,
              })}\n\n`
            );
          } else {
            event.node.res.write(`event: error\n`);
            event.node.res.write(
              `data: ${JSON.stringify({
                cli: cliName,
                success: false,
                error: result.error || 'Update failed',
              })}\n\n`
            );
          }

          activeUpdates.delete(agentId);
          event.node.res.end();
        })
        .catch((error) => {
          const update = activeUpdates.get(agentId);
          if (update) {
            update.status = 'failed';
          }

          event.node.res.write(`event: error\n`);
          event.node.res.write(
            `data: ${JSON.stringify({
              cli: cliName,
              success: false,
              error: error instanceof Error ? error.message : String(error),
            })}\n\n`
          );

          activeUpdates.delete(agentId);
          event.node.res.end();
        });

      // Clean up on client disconnect
      event.node.req.on('close', () => {
        activeUpdates.delete(agentId);
      });

      return;
    } else {
      // Regular JSON mode
      const result = await binaryManager.update(cliName);

      if (result.success) {
        return {
          cli: cliName,
          success: true,
          version: result.version,
          path: result.path,
          previousVersion: result.previousVersion,
          isUpdate: true,
          logs: result.logs,
        };
      } else {
        throw createError({
          statusCode: 500,
          statusMessage: result.error || `Failed to update ${cliName}`,
        });
      }
    }
  } catch (error) {
    // Re-throw H3 errors (already handled)
    if (error && typeof error === 'object' && 'statusCode' in error) {
      throw error;
    }

    // Generic 500 error
    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'CLI update failed',
    });
  }
});

export { activeUpdates };
