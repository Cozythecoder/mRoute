/**
 * POST /api/cli/install-binary - Install CLI binary from GitHub releases
 *
 * Body: {
 *   cli: string,           // CLI name (claude, codex, ollama)
 *   version?: string,      // Specific version (default: latest)
 *   force?: boolean,       // Force reinstall
 *   skipVerify?: boolean,  // Skip checksum verification
 * }
 *
 * Supports Server-Sent Events (SSE) for real-time progress updates.
 *
 * SSE Events:
 *   event: progress
 *   data: { phase, progress, message, bytesDownloaded?, totalBytes? }
 *
 *   event: complete
 *   data: { cli, version, path, isUpdate, previousVersion? }
 *
 *   event: error
 *   data: { error, logs }
 */

import {
  getCLIBinaryManager,
  CLI_BINARY_REGISTRY,
  type BinaryProgress,
  type BinaryInstallResult,
} from '../../utils/cli-manager';

interface InstallBody {
  cli: string;
  version?: string;
  force?: boolean;
  skipVerify?: boolean;
}

// Track active installations
const activeInstallations = new Map<
  string,
  {
    manager: ReturnType<typeof getCLIBinaryManager>;
    cli: string;
    abortController: AbortController;
  }
>();

export default defineEventHandler(async (event) => {
  const method = getMethod(event);

  if (method !== 'POST') {
    throw createError({ statusCode: 405, statusMessage: 'Method not allowed' });
  }

  try {
    const body = await readBody<InstallBody>(event);
    const { cli, version, force, skipVerify } = body;

    if (!cli) {
      throw createError({ statusCode: 400, statusMessage: 'CLI name is required' });
    }

    // Validate CLI is supported
    if (!CLI_BINARY_REGISTRY[cli]) {
      throw createError({
        statusCode: 400,
        statusMessage: `Unknown CLI: ${cli}. Supported: ${Object.keys(CLI_BINARY_REGISTRY).join(', ')}`,
      });
    }

    const manager = getCLIBinaryManager();

    // Check if already installed
    if (!force && manager.isInstalled(cli)) {
      const status = await manager.getStatus(cli, false);
      throw createError({
        statusCode: 409,
        statusMessage: `${cli} is already installed (version: ${status.version}). Use force: true to reinstall.`,
      });
    }

    // Check Accept header for SSE
    const accept = event.node.req.headers.accept ?? '';
    const isSSE = accept.includes('text/event-stream');

    if (isSSE) {
      // SSE Mode for real-time progress
      setResponseHeaders(event, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
      });

      const abortController = new AbortController();
      const installId = `${cli}-${Date.now()}`;

      activeInstallations.set(installId, { manager, cli, abortController });

      // Set up progress handler
      const onProgress = (progress: BinaryProgress) => {
        if (abortController.signal.aborted) return;

        event.node.res.write(`event: progress\n`);
        event.node.res.write(`data: ${JSON.stringify(progress)}\n\n`);

        if (progress.phase === 'error') {
          event.node.res.write(`event: error\n`);
          event.node.res.write(`data: ${JSON.stringify({ error: progress.message })}\n\n`);
          event.node.res.end();
          activeInstallations.delete(installId);
        }
      };

      // Clean up on client disconnect
      event.node.req.on('close', () => {
        abortController.abort();
        activeInstallations.delete(installId);
      });

      // Start installation
      manager.install(cli, { version, skipVerify, onProgress }).then((result: BinaryInstallResult) => {
        if (abortController.signal.aborted) return;

        if (result.success) {
          event.node.res.write(`event: complete\n`);
          event.node.res.write(`data: ${JSON.stringify({
            cli: result.cli,
            version: result.version,
            path: result.path,
            isUpdate: result.isUpdate,
            previousVersion: result.previousVersion,
            logs: result.logs,
          })}\n\n`);
        } else {
          event.node.res.write(`event: error\n`);
          event.node.res.write(`data: ${JSON.stringify({
            error: result.error || 'Installation failed',
            logs: result.logs,
          })}\n\n`);
        }

        event.node.res.end();
        activeInstallations.delete(installId);
      }).catch((error: Error) => {
        if (abortController.signal.aborted) return;

        event.node.res.write(`event: error\n`);
        event.node.res.write(`data: ${JSON.stringify({
          error: error.message,
        })}\n\n`);
        event.node.res.end();
        activeInstallations.delete(installId);
      });

      return;
    } else {
      // Regular JSON response mode
      const result = await manager.install(cli, { version, skipVerify });

      if (result.success) {
        return {
          success: true,
          cli: result.cli,
          version: result.version,
          path: result.path,
          isUpdate: result.isUpdate,
          previousVersion: result.previousVersion,
          logs: result.logs,
          timestamp: new Date().toISOString(),
        };
      } else {
        throw createError({
          statusCode: 500,
          statusMessage: result.error || 'Installation failed',
        });
      }
    }
  } catch (error) {
    if (error && typeof error === 'object' && 'statusCode' in error) {
      throw error;
    }

    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'Installation failed',
    });
  }
});

export { activeInstallations };
