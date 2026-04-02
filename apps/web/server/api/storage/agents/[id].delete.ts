/**
 * DELETE /api/storage/agents/:id - Delete an agent
 */

import { getAgentStorage } from '../../utils/db';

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
        statusMessage: 'Agent ID is required',
      });
    }

    const agentStorage = getAgentStorage();
    const deleted = agentStorage.delete(id);

    if (!deleted) {
      throw createError({
        statusCode: 404,
        statusMessage: 'Agent not found',
      });
    }

    return {
      success: true,
      message: `Agent ${id} deleted`,
    };
  } catch (error) {
    if (error && typeof error === 'object' && 'statusCode' in error) {
      throw error;
    }
    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'Failed to delete agent',
    });
  }
});
