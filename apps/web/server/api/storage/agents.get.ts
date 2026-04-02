/**
 * GET /api/storage/agents - Get all agents
 */

import { getAgentStorage } from '../../utils/db';

export default defineEventHandler(async (event) => {
  const method = getMethod(event);

  if (method !== 'GET') {
    throw createError({ statusCode: 405, statusMessage: 'Method not allowed' });
  }

  try {
    const agentStorage = getAgentStorage();

    // Support filtering by status
    const query = getQuery(event);
    const status = query.status as string | undefined;

    let agents;
    if (status) {
      agents = agentStorage.listByStatus(status as 'idle' | 'running' | 'stopped' | 'error');
    } else {
      agents = agentStorage.list();
    }

    return {
      success: true,
      agents,
      count: agents.length,
    };
  } catch (error) {
    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'Failed to get agents',
    });
  }
});
