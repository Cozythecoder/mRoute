/**
 * DELETE /api/storage/workflows/:id - Delete a workflow
 */

import { getWorkflowStorage } from '../../utils/db';

export default defineEventHandler(async (event) => {
  const method = getMethod(event);

  if (method !== 'DELETE') {
    throw createError({ statusCode: 405, statusMessage: 'Method not allowed' });
  }

  try {
    const id = getRouterParam(event, 'id');

    if (!id) {
      throw createError({
        statusCode: 400,
        statusMessage: 'Workflow ID is required',
      });
    }

    const workflowStorage = getWorkflowStorage();
    const deleted = workflowStorage.delete(id);

    if (!deleted) {
      throw createError({
        statusCode: 404,
        statusMessage: 'Workflow not found',
      });
    }

    return {
      success: true,
      message: `Workflow ${id} deleted`,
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
});
