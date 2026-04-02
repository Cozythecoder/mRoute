/**
 * GET /api/workflows/:id
 * Get workflow details
 * PUT /api/workflows/:id
 * Update workflow
 * DELETE /api/workflows/:id
 * Delete workflow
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

  const method = event.node.req.method;

  if (method === 'GET') {
    return getWorkflow(workflowId);
  }

  if (method === 'PUT') {
    return updateWorkflow(event, workflowId);
  }

  if (method === 'DELETE') {
    return deleteWorkflow(workflowId);
  }

  throw createError({
    statusCode: 405,
    statusMessage: 'Method not allowed',
  });
});

async function getWorkflow(workflowId: string) {
  try {
    const engine = await getWorkflowEngine();
    const workflow = await engine.getWorkflow(workflowId);

    if (!workflow) {
      throw createError({
        statusCode: 404,
        statusMessage: `Workflow not found: ${workflowId}`,
      });
    }

    // Get execution stats
    const executions = await engine.listExecutions(workflowId);
    const totalRuns = executions.length;
    const successfulRuns = executions.filter(r => r.status === 'completed').length;

    return {
      success: true,
      workflow: {
        id: workflow.id,
        name: workflow.name,
        description: workflow.description,
        version: workflow.version,
        variables: workflow.variables,
        steps: workflow.steps,
        triggers: workflow.triggers,
        stats: {
          totalRuns,
          successfulRuns,
          failedRuns: executions.filter(r => r.status === 'failed').length,
          successRate: totalRuns > 0 ? ((successfulRuns / totalRuns) * 100).toFixed(1) : '0',
          lastRunAt: executions[0]?.createdAt?.toISOString() || null,
        },
      },
    };
  } catch (error) {
    if (error && typeof error === 'object' && 'statusCode' in error) {
      throw error;
    }
    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'Failed to get workflow',
    });
  }
}

async function updateWorkflow(event: any, workflowId: string) {
  const body = await readBody(event);

  try {
    const engine = await getWorkflowEngine();

    const existing = await engine.getWorkflow(workflowId);
    if (!existing) {
      throw createError({
        statusCode: 404,
        statusMessage: `Workflow not found: ${workflowId}`,
      });
    }

    const updated = {
      ...existing,
      name: body.name ?? existing.name,
      description: body.description ?? existing.description,
      version: body.version ?? existing.version,
      variables: body.variables ?? existing.variables,
      steps: body.steps ?? existing.steps,
      triggers: body.triggers ?? existing.triggers,
    };

    await engine.createWorkflow(updated);

    return {
      success: true,
      workflow: {
        id: updated.id,
        name: updated.name,
        description: updated.description,
        version: updated.version,
      },
      message: 'Workflow updated successfully',
    };
  } catch (error) {
    if (error && typeof error === 'object' && 'statusCode' in error) {
      throw error;
    }
    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'Failed to update workflow',
    });
  }
}

async function deleteWorkflow(workflowId: string) {
  try {
    const engine = await getWorkflowEngine();

    const deleted = await engine.deleteWorkflow(workflowId);

    if (!deleted) {
      throw createError({
        statusCode: 404,
        statusMessage: `Workflow not found: ${workflowId}`,
      });
    }

    return {
      success: true,
      message: `Workflow ${workflowId} deleted successfully`,
    };
  } catch (error) {
    if (error && typeof error === 'object' && 'statusCode' in error) {
      throw error;
    }
    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'Failed to delete workflow',
    });
  }
}
