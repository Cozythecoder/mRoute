/**
 * POST /api/agents/:id/kill - Kill an agent
 *
 * Body: {
 *   force?: boolean - Force kill (SIGKILL vs SIGTERM)
 *   reason?: string - Reason for killing
 * }
 *
 * Response: {
 *   success: boolean,
 *   agentId: string,
 *   status: 'killed',
 *   killedAt: string
 * }
 */

import { RealAgentManager } from '../../utils/agents/manager';
import { getActivityStore } from '../../utils/activity';

declare global {
  var __mrouteRealAgentManager: RealAgentManager | undefined;
}

const activityStore = getActivityStore();

function getAgentManager(): RealAgentManager {
  if (!globalThis.__mrouteRealAgentManager) {
    globalThis.__mrouteRealAgentManager = new RealAgentManager();
  }

  return globalThis.__mrouteRealAgentManager;
}

export default defineEventHandler(async (event) => {
  const method = getMethod(event);

  if (method !== 'POST') {
    throw createError({ statusCode: 405, statusMessage: 'Method not allowed' });
  }

  const agentId = getRouterParam(event, 'id');

  if (!agentId) {
    throw createError({ statusCode: 400, statusMessage: 'Agent ID is required' });
  }

  try {
    const body = await readBody<{
      force?: boolean;
      reason?: string;
    }>(event).catch(() => ({}));

    const manager = getAgentManager();
    const success = await manager.kill(agentId, body.force, body.reason);

    if (!success) {
      throw createError({ statusCode: 404, statusMessage: 'Agent not found' });
    }

    activityStore.add('agent_kill', body.force ? 'error' : 'cancelled', `Agent ${agentId} killed`, {
      agentId,
      result: body.reason,
    }, {
      projectRoot: process.cwd(),
    });

    return {
      success: true,
      agentId,
      status: 'killed',
      killedAt: new Date().toISOString(),
    };
  } catch (error) {
    if (error && typeof error === 'object' && 'statusCode' in error) {
      throw error;
    }

    console.error('[Agent Kill Error]', error);
    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'Failed to kill agent',
    });
  }
});
