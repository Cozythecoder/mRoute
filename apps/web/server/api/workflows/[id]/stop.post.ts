/**
 * POST /api/workflows/:id/stop
 * Stop a running workflow execution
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

  const body = await readBody(event).catch(() => ({}));
  const executionId = body.executionId;

  if (!executionId) {
    throw createError({
      statusCode: 400,
      statusMessage: 'executionId is required in request body',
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

    if (execution.status !== 'running') {
      return {
        success: false,
        message: `Execution is not running (current status: ${execution.status})`,
        executionId,
        status: execution.status,
      };
    }

    const stopped = await engine.stopExecution(executionId);

    if (!stopped) {
      throw createError({
        statusCode: 500,
        statusMessage: 'Failed to stop execution',
      });
    }

    return {
      success: true,
      message: 'Workflow execution stopped',
      executionId,
      stoppedAt: new Date().toISOString(),
    };
  } catch (error) {
    if (error && typeof error === 'object' && 'statusCode' in error) {
      throw error;
    }

    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'Failed to stop workflow execution',
    });
  }
});
