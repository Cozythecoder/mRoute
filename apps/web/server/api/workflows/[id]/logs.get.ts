/**
 * GET /api/workflows/:id/logs
 * Get workflow execution logs
 */

import { getWorkflowEngine } from '../../utils/workflow-engine';

export default defineEventHandler(async (event) => {
  const workflowId = getRouterParam(event, 'id');

  if (!workflowId) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Workflow ID is required',
    });
  }

  const query = getQuery(event);
  const executionId = query.executionId as string | undefined;
  const since = query.since ? parseInt(query.since as string, 10) : undefined;
  const stream = query.stream === 'true';

  if (!executionId) {
    throw createError({
      statusCode: 400,
      statusMessage: 'executionId query parameter is required',
    });
  }

  try {
    const engine = await getWorkflowEngine();

    const execution = await engine.getExecution(executionId);
    if (!execution) {
      throw createError({
        statusCode: 404,
        statusMessage: `Execution not found: ${executionId}`,
      });
    }

    if (execution.workflowId !== workflowId) {
      throw createError({
        statusCode: 404,
        statusMessage: `Execution ${executionId} does not belong to workflow ${workflowId}`,
      });
    }

    if (stream) {
      setResponseHeaders(event, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
      });

      const stream = new ReadableStream({
        start(controller) {
          const logs = execution.logs.slice(since ?? 0);
          for (const log of logs) {
            const data = JSON.stringify({
              type: 'log',
              data: formatLog(log),
            });
            controller.enqueue(new TextEncoder().encode(`data: ${data}\n\n`));
          }

          const onLog = (execId: string, stepId: string, log: { timestamp: Date; level: string; message: string }) => {
            if (execId === executionId) {
              const data = JSON.stringify({
                type: 'log',
                data: {
                  ...formatLog(log),
                  stepId,
                },
              });
              controller.enqueue(new TextEncoder().encode(`data: ${data}\n\n`));
            }
          };

          engine.on('step:log', onLog);

          event.node.req.on('close', () => {
            engine.off('step:log', onLog);
            controller.close();
          });

          const checkCompletion = setInterval(async () => {
            const currentExecution = await engine.getExecution(executionId);
            if (currentExecution && ['completed', 'failed', 'stopped'].includes(currentExecution.status)) {
              const data = JSON.stringify({
                type: 'status',
                data: {
                  status: currentExecution.status,
                  completedAt: currentExecution.completedAt?.toISOString(),
                },
              });
              controller.enqueue(new TextEncoder().encode(`data: ${data}\n\n`));

              clearInterval(checkCompletion);
              engine.off('step:log', onLog);

              setTimeout(() => {
                controller.close();
              }, 1000);
            }
          }, 1000);
        },
      });

      return stream;
    }

    const logs = await engine.getLogs(executionId, since);

    return {
      success: true,
      executionId,
      workflowId,
      total: execution.logs.length,
      since: since ?? 0,
      logs: logs.map(formatLog),
      execution: {
        status: execution.status,
        progress: execution.progress,
        currentStepIndex: execution.currentStepIndex,
      },
    };
  } catch (error) {
    if (error && typeof error === 'object' && 'statusCode' in error) {
      throw error;
    }

    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'Failed to get workflow logs',
    });
  }
});

function formatLog(log: { timestamp: Date; level: string; message: string; source?: string; stepId?: string }) {
  return {
    timestamp: log.timestamp.toISOString(),
    level: log.level,
    message: log.message,
    source: log.source,
    stepId: log.stepId,
  };
}
