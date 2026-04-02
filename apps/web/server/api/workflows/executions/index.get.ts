/**
 * GET /api/workflows/executions
 * List all workflow executions (optionally filtered by workflow)
 */

import { getWorkflowEngine } from '../../utils/workflow-engine';

export default defineEventHandler(async (event) => {
  try {
    const engine = await getWorkflowEngine();

    const query = getQuery(event);
    const workflowId = query.workflowId as string | undefined;
    const status = query.status as string | undefined;
    const limit = query.limit ? parseInt(query.limit as string, 10) : 50;
    const offset = query.offset ? parseInt(query.offset as string, 10) : 0;

    let executions = await engine.listExecutions(workflowId);

    if (status) {
      executions = executions.filter(e => e.status === status);
    }

    const total = executions.length;
    const paginated = executions.slice(offset, offset + limit);

    return {
      success: true,
      executions: paginated.map(e => ({
        executionId: e.executionId,
        workflowId: e.workflowId,
        workflowName: e.workflowName,
        status: e.status,
        progress: e.progress,
        createdAt: e.createdAt.toISOString(),
        startedAt: e.startedAt?.toISOString(),
        completedAt: e.completedAt?.toISOString(),
        durationMs: e.startedAt && e.completedAt
          ? e.completedAt.getTime() - e.startedAt.getTime()
          : e.startedAt
            ? Date.now() - e.startedAt.getTime()
            : undefined,
        error: e.error ? {
          message: e.error.message,
          stepId: e.error.stepId,
        } : undefined,
      })),
      pagination: {
        total,
        offset,
        limit,
        hasMore: total > offset + limit,
      },
    };
  } catch (error) {
    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'Failed to list executions',
    });
  }
});
