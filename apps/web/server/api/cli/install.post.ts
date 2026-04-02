/**
 * POST /api/cli/install - Install a CLI tool with progress tracking
 *
 * Body: { cli: string }
 *
 * Supports Server-Sent Events (SSE) for real-time progress updates.
 * Set Accept: text/event-stream header for SSE mode.
 *
 * SSE Events:
 *   event: progress
 *   data: {"cli":"claude","status":"downloading","progress":25,"message":"Downloading..."}
 *
 *   event: complete
 *   data: {"cli":"claude","success":true,"version":"1.2.3","path":"/Users/.../.mroute/bin/claude"}
 *
 *   event: error
 *   data: {"cli":"claude","success":false,"error":"Installation failed"}
 *
 * Error Codes:
 *   400: Invalid CLI name
 *   405: Method not allowed
 *   409: CLI already installed
 *   500: Installation failed
 */

import {
  getCLIBinaryManager,
  CLI_BINARY_REGISTRY,
  type BinaryInstallResult,
  type BinaryProgress,
} from '../../utils/cli-manager';

// Track active installations
const activeInstallations = new Map<
  string,
  {
    cli: string;
    status: 'pending' | 'installing' | 'completed' | 'failed';
    result?: BinaryInstallResult;
    error?: string;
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
    const body = await readBody<{
      cli?: string;
      version?: string;
    }>(event);
    const cliName = body?.cli;

    if (!cliName) {
      throw createError({ statusCode: 400, statusMessage: 'CLI name is required' });
    }

    // Validate CLI name exists in registry
    if (!CLI_BINARY_REGISTRY[cliName]) {
      throw createError({
        statusCode: 400,
        statusMessage: `Unknown CLI: ${cliName}. Available: ${Object.keys(CLI_BINARY_REGISTRY).join(', ')}`,
      });
    }

    const binaryManager = getCLIBinaryManager();

    // Check if already installed
    if (binaryManager.isInstalled(cliName)) {
      const status = await binaryManager.getStatus(cliName, true);
      throw createError({
        statusCode: 409,
        statusMessage: `${cliName} is already installed (version: ${status.version})`,
      });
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

      const agentId = `install-${cliName}-${Date.now()}`;

      activeInstallations.set(agentId, {
        cli: cliName,
        status: 'pending',
        progress: 0,
        message: 'Starting installation...',
        startTime: Date.now(),
      });

      // Set up progress tracking
      const onProgress = (progress: BinaryProgress) => {
        const install = activeInstallations.get(agentId);
        if (install) {
          install.progress = progress.progress;
          install.message = progress.message;
          install.status = progress.phase === 'error' ? 'failed' : 'installing';
        }

        event.node.res.write(`event: progress\n`);
        event.node.res.write(
          `data: ${JSON.stringify({
            cli: cliName,
            status: progress.phase,
            progress: progress.progress,
            message: progress.message,
            bytesDownloaded: progress.bytesDownloaded,
            totalBytes: progress.totalBytes,
          })}\n\n`
        );
      };

      // Start installation
      binaryManager
        .install(cliName, { version: body.version, onProgress })
        .then((result) => {
          const install = activeInstallations.get(agentId);
          if (install) {
            install.status = result.success ? 'completed' : 'failed';
            install.result = result;
            if (!result.success) {
              install.error = result.error;
            }
          }

          if (result.success) {
            event.node.res.write(`event: complete\n`);
            event.node.res.write(
              `data: ${JSON.stringify({
                cli: cliName,
                success: true,
                version: result.version,
                path: result.path,
              })}\n\n`
            );
          } else {
            event.node.res.write(`event: error\n`);
            event.node.res.write(
              `data: ${JSON.stringify({
                cli: cliName,
                success: false,
                error: result.error || 'Installation failed',
              })}\n\n`
            );
          }

          activeInstallations.delete(agentId);
          event.node.res.end();
        })
        .catch((error) => {
          const install = activeInstallations.get(agentId);
          if (install) {
            install.status = 'failed';
            install.error = error instanceof Error ? error.message : String(error);
          }

          event.node.res.write(`event: error\n`);
          event.node.res.write(
            `data: ${JSON.stringify({
              cli: cliName,
              success: false,
              error: error instanceof Error ? error.message : String(error),
            })}\n\n`
          );

          activeInstallations.delete(agentId);
          event.node.res.end();
        });

      // Clean up on client disconnect
      event.node.req.on('close', () => {
        activeInstallations.delete(agentId);
      });

      return;
    } else {
      // Regular JSON mode
      const result = await binaryManager.install(cliName, { version: body.version });

      if (result.success) {
        return {
          cli: cliName,
          success: true,
          version: result.version,
          path: result.path,
          logs: result.logs,
        };
      } else {
        throw createError({
          statusCode: 500,
          statusMessage: result.error || 'Installation failed',
        });
      }
    }
  } catch (error) {
    // Pass through known errors
    if (error && typeof error === 'object' && 'statusCode' in error) {
      throw error;
    }

    // Generic 500 error
    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'Installation failed',
    });
  }
});

// Export for use by install-status endpoint
export { activeInstallations };
