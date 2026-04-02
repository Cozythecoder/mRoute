/**
 * GET /api/workflows
 * List all workflows
 * POST /api/workflows
 * Create a new workflow
 */

import { getWorkflowEngine } from '../../utils/workflow-engine';
import { validateWorkflow, sanitizeWorkflow } from '../../utils/workflow-validation';

export default defineEventHandler(async (event) => {
  const method = event.node.req.method;

  if (method === 'GET') {
    return listWorkflows(event);
  }

  if (method === 'POST') {
    return createWorkflow(event);
  }

  throw createError({
    statusCode: 405,
    statusMessage: 'Method not allowed',
  });
});

async function listWorkflows(event: any) {
  try {
    const engine = await getWorkflowEngine();
    const workflows = await engine.listWorkflows();

    const query = getQuery(event);
    const detailed = query.detailed === 'true';

    return {
      success: true,
      workflows: workflows.map(w => ({
        id: w.id,
        name: w.name,
        description: w.description,
        version: w.version,
        stepCount: w.steps.length,
        variables: w.variables?.length ?? 0,
        ...(detailed ? {
          steps: w.steps.map(s => ({
            id: s.id,
            name: s.name,
            type: s.type,
          })),
          variables: w.variables,
        } : {}),
      })),
      total: workflows.length,
    };
  } catch (error) {
    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'Failed to list workflows',
    });
  }
}

async function createWorkflow(event: any) {
  const body = await readBody(event);

  if (!body.name) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Workflow name is required',
    });
  }

  const validation = validateWorkflow({
    name: body.name,
    description: body.description,
    version: body.version,
    variables: body.variables,
    steps: body.steps,
    triggers: body.triggers,
  });

  if (!validation.valid && body.skipValidation !== true) {
    throw createError({
      statusCode: 400,
      statusMessage: `Workflow validation failed: ${validation.errors.map(e => e.message).join(', ')}`,
      data: { errors: validation.errors },
    });
  }

  try {
    const engine = await getWorkflowEngine();

    const sanitized = sanitizeWorkflow({
      id: body.id,
      name: body.name,
      description: body.description,
      version: body.version ?? '1.0.0',
      variables: body.variables ?? [],
      steps: body.steps ?? [{
        id: 'step-1',
        name: 'Initialize',
        type: 'wait',
        wait: { durationMs: 1000 },
      }],
      triggers: body.triggers,
    });

    const workflow = await engine.createWorkflow(sanitized);

    return {
      success: true,
      workflow: {
        id: workflow.id,
        name: workflow.name,
        description: workflow.description,
        version: workflow.version,
      },
      validation: validation.valid ? undefined : { warnings: validation.errors },
      message: 'Workflow created successfully',
    };
  } catch (error) {
    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'Failed to create workflow',
    });
  }
}
