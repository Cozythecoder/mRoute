/**
 * POST /api/cli/orchestrate - Batch CLI operations with parallel agent support
 * Supports up to 20 concurrent operations with SSE streaming
 */

import {
  CLILifecycleManager,
  getCLILifecycleManager,
  type BatchOperation,
  type OperationResult,
} from '@mroute/core';

type OperationType = 'install' | 'update' | 'check' | 'health' | 'config';

interface OrchestrateBody {
  operations: Array<{
    type: OperationType;
    cli: string;
    options?: {
      packageManager?: 'npm' | 'yarn' | 'pnpm';
      priority?: number;
      timeoutMs?: number;
      config?: {
        cli: string;
        globalConfig?: Record<string, unknown>;
        projectConfig?: Record<string, unknown>;
        localConfig?: Record<string, unknown>;
      };
      [key: string]: unknown;
    };
  }>;
  parallel?: boolean;
  maxConcurrency?: number;
  stream?: boolean; // Enable SSE streaming
}

// Global manager instance
let manager: CLILifecycleManager | null = null;

async function getManager(maxConcurrency?: number): Promise<CLILifecycleManager> {
  if (!manager) {
    manager = getCLILifecycleManager({
      maxConcurrent: Math.min(Math.max(1, maxConcurrency || 5), 20),
    });
    await manager.initialize();
  }
  return manager;
}

export default defineEventHandler(async (event) => {
  const method = getMethod(event);

  if (method !== 'POST') {
    throw createError({ statusCode: 405, statusMessage: 'Method not allowed' });
  }

  try {
    const body = await readBody<OrchestrateBody>(event);

    // Validate body
    if (!body.operations || !Array.isArray(body.operations) || body.operations.length === 0) {
      throw createError({
        statusCode: 400,
        statusMessage: 'operations array is required and must not be empty',
      });
    }

    // Validate maxConcurrency
    const maxConcurrency = body.maxConcurrency ?? 5;
    if (maxConcurrency > 20) {
      throw createError({
        statusCode: 400,
        statusMessage: 'maxConcurrency cannot exceed 20',
      });
    }

    // Validate operations limit
    if (body.operations.length > 100) {
      throw createError({
        statusCode: 400,
        statusMessage: 'Cannot orchestrate more than 100 operations at once',
      });
    }

    // Get manager with appropriate concurrency
    const cliManager = await getManager(maxConcurrency);

    // Convert to BatchOperation format
    const batchOperations: BatchOperation[] = body.operations.map((op) => ({
      type: op.type,
      cli: op.cli,
      options: op.options,
    }));

    // SSE streaming mode
    if (body.stream) {
      const encoder = new TextEncoder();
      const stream = new ReadableStream({
        start(controller) {
          const results: Record<string, OperationResult> = {};
          let completedCount = 0;
          const startTime = Date.now();

          // Set up event listeners for streaming progress
          const onCompleted = (result: OperationResult) => {
            const key = `${result.type}:${result.cli}`;
            results[key] = result;
            completedCount++;

            const progressEvent = {
              event: 'progress',
              data: {
                operationId: result.operationId,
                type: result.type,
                cli: result.cli,
                success: result.success,
                result: result.result,
                error: result.error,
                durationMs: result.durationMs,
                completed: completedCount,
                total: batchOperations.length,
              },
            };

            controller.enqueue(
              encoder.encode(`event: progress\ndata: ${JSON.stringify(progressEvent.data)}\n\n`)
            );

            // Check if all operations are complete
            if (completedCount === batchOperations.length) {
              const summary = {
                total: batchOperations.length,
                successful: Object.values(results).filter((r) => r.success).length,
                failed: Object.values(results).filter((r) => !r.success).length,
                durationMs: Date.now() - startTime,
              };

              // Format results
              const formattedResults: Record<string, unknown> = {};
              for (const [key, value] of Object.entries(results)) {
                formattedResults[key] = {
                  type: value.type,
                  cli: value.cli,
                  success: value.success,
                  result: value.result,
                  error: value.error,
                  durationMs: value.durationMs,
                };
              }

              const completeEvent = {
                event: 'complete',
                data: {
                  results: formattedResults,
                  summary,
                },
              };

              controller.enqueue(
                encoder.encode(`event: complete\ndata: ${JSON.stringify(completeEvent.data)}\n\n`)
              );
              controller.close();

              // Clean up listeners
              cliManager.off('operation:completed', onCompleted);
              cliManager.off('operation:failed', onFailed);
            }
          };

          const onFailed = (result: OperationResult) => {
            onCompleted(result); // Failed operations are still "completed"
          };

          cliManager.on('operation:completed', onCompleted);
          cliManager.on('operation:failed', onFailed);

          // Start orchestration (don't await, let events stream)
          cliManager
            .orchestrate(batchOperations, body.parallel ?? true)
            .catch((error) => {
              const errorEvent = {
                event: 'error',
                data: {
                  message: error instanceof Error ? error.message : String(error),
                },
              };
              controller.enqueue(
                encoder.encode(`event: error\ndata: ${JSON.stringify(errorEvent.data)}\n\n`)
              );
              controller.close();
            });
        },
      });

      // Set SSE headers
      event.node.res.setHeader('Content-Type', 'text/event-stream');
      event.node.res.setHeader('Cache-Control', 'no-cache');
      event.node.res.setHeader('Connection', 'keep-alive');

      return sendStream(event, stream);
    }

    // Non-streaming mode - wait for all operations
    const startTime = Date.now();
    const orchestrateResults = await cliManager.orchestrate(
      batchOperations,
      body.parallel ?? true
    );

    // Format results
    const results: Record<string, unknown> = {};
    let successful = 0;
    let failed = 0;

    for (const [key, value] of Object.entries(orchestrateResults)) {
      const operation = batchOperations.find((op) => `${op.type}:${op.cli}` === key);
      if (value && typeof value === 'object') {
        const result = value as { success?: boolean; error?: string };
        if (result.success) {
          successful++;
        } else {
          failed++;
        }

        results[key] = {
          type: operation?.type || 'unknown',
          cli: operation?.cli || 'unknown',
          success: result.success ?? false,
          result: result.success ? value : undefined,
          error: result.error,
          durationMs: 0, // TODO: track individual durations
        };
      } else {
        failed++;
        results[key] = {
          type: operation?.type || 'unknown',
          cli: operation?.cli || 'unknown',
          success: false,
          error: 'Invalid result format',
          durationMs: 0,
        };
      }
    }

    return {
      results,
      summary: {
        total: batchOperations.length,
        successful,
        failed,
        durationMs: Date.now() - startTime,
      },
    };
  } catch (error) {
    if (error && typeof error === 'object' && 'statusCode' in error) {
      throw error;
    }
    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'Orchestration failed',
    });
  }
});
