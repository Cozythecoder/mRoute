/**
 * POST /api/workflows/validate
 * Validate a workflow definition without saving
 */

import { validateWorkflow, sanitizeWorkflow } from '../../utils/workflow-validation';

export default defineEventHandler(async (event) => {
  if (event.node.req.method !== 'POST') {
    throw createError({
      statusCode: 405,
      statusMessage: 'Method not allowed',
    });
  }

  const body = await readBody(event);

  if (!body || !body.workflow) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Request body must include a workflow object',
    });
  }

  const result = validateWorkflow(body.workflow);

  if (body.sanitize) {
    const sanitized = sanitizeWorkflow(body.workflow);
    return {
      valid: result.valid,
      errors: result.errors,
      sanitized: result.valid ? sanitized : undefined,
    };
  }

  return {
    valid: result.valid,
    errors: result.errors,
  };
});
