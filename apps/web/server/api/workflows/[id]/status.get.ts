/**
 * GET /api/workflows/:id/status
 * Get workflow execution status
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

  try {
    const engine = await getWorkflowEngine();

    if (executionId) {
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

      return {
        success: true,
        execution: formatExecution(execution),
      };
    }

    const workflow = await engine.getWorkflow(workflowId);
    if (!workflow) {
      throw createError({
        statusCode: 404,
        statusMessage: `Workflow not found: ${workflowId}`,
      });
    }

    const executions = await engine.listExecutions(workflowId);

    return {
      success: true,
      workflow: {
        id: workflow.id,
        name: workflow.name,
        description: workflow.description,
        version: workflow.version,
        stepCount: workflow.steps.length,
      },
      executions: executions.slice(0, 10).map(formatExecution),
      totalExecutions: executions.length,
    };
  } catch (error) {
    if (error && typeof error === 'object' && 'statusCode' in error) {
      throw error;
    }

    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'Failed to get workflow status',
    });
  }
});

function formatExecution(execution: {
  executionId: string;
  workflowId: string;
  workflowName: string;
  status: string;
  createdAt: Date;
  startedAt?: Date;
  completedAt?: Date;
  currentStepIndex: number;
  progress: number;
  error?: { message: string; stepId?: string };
  steps: Array<{
    stepId: string;
    status: string;
    startedAt?: Date;
    completedAt?: Date;
    durationMs?: number;
    retryCount: number;
    agentId?: string;
  }>;
}) {
  return {
    executionId: execution.executionId,
    workflowId: execution.workflowId,
    workflowName: execution.workflowName,
    status: execution.status,
    progress: execution.progress,
    currentStepIndex: execution.currentStepIndex,
    createdAt: execution.createdAt.toISOString(),
    startedAt: execution.startedAt?.toISOString(),
    completedAt: execution.completedAt?.toISOString(),
    durationMs: execution.startedAt && execution.completedAt
      ? execution.completedAt.getTime() - execution.startedAt.getTime()
      : execution.startedAt
        ? Date.now() - execution.startedAt.getTime()
        : undefined,
    error: execution.error,
    steps: execution.steps.map(step => ({
      stepId: step.stepId,
      status: step.status,
      startedAt: step.startedAt?.toISOString(),
      completedAt: step.completedAt?.toISOString(),
      durationMs: step.durationMs,
      retryCount: step.retryCount,
      agentId: step.agentId,
    })),
  };
}
