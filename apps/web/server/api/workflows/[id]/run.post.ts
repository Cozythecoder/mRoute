/**
 * POST /api/workflows/:id/run
 * Start workflow execution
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
  const variables = body.variables ?? {};
  const metadata = body.metadata ?? {};

  try {
    const engine = await getWorkflowEngine();

    const workflow = await engine.getWorkflow(workflowId);
    if (!workflow) {
      throw createError({
        statusCode: 404,
        statusMessage: `Workflow not found: ${workflowId}`,
      });
    }

    const execution = await engine.startExecution(workflowId, variables, {
      ...metadata,
      triggeredBy: metadata.triggeredBy ?? 'api',
    });

    return {
      success: true,
      executionId: execution.executionId,
      workflowId: execution.workflowId,
      workflowName: execution.workflowName,
      status: execution.status,
      createdAt: execution.createdAt.toISOString(),
      message: 'Workflow execution started',
    };
  } catch (error) {
    if (error && typeof error === 'object' && 'statusCode' in error) {
      throw error;
    }

    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'Failed to start workflow execution',
    });
  }
});
