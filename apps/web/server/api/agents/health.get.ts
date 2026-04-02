/**
 * GET /api/agents/health - Get health status of all agents
 *
 * Response: {
 *   agents: Array<{
 *     id: string;
 *     healthy: boolean;
 *     lastCheck: string;
 *     consecutiveFailures: number;
 *     message?: string;
 *   }>;
 *   summary: {
 *     total: number;
 *     healthy: number;
 *     unhealthy: number;
 *   }
 * }
 */

import { RealAgentManager } from '../../utils/agents/manager';

declare global {
  var __mrouteRealAgentManager: RealAgentManager | undefined;
}

function getAgentManager(): RealAgentManager {
  if (!globalThis.__mrouteRealAgentManager) {
    globalThis.__mrouteRealAgentManager = new RealAgentManager();
  }

  return globalThis.__mrouteRealAgentManager;
}

export default defineEventHandler(async (event) => {
  const method = getMethod(event);

  if (method !== 'GET') {
    throw createError({ statusCode: 405, statusMessage: 'Method not allowed' });
  }

  try {
    const manager = getAgentManager();
    const healthStatus = await manager.checkHealth();

    const agents = Object.entries(healthStatus).map(([id, health]) => ({
      id,
      healthy: health.healthy,
      lastCheck: health.lastCheck.toISOString(),
      consecutiveFailures: health.consecutiveFailures,
      message: health.message,
    }));

    const healthy = agents.filter(a => a.healthy).length;

    return {
      success: true,
      agents,
      summary: {
        total: agents.length,
        healthy,
        unhealthy: agents.length - healthy,
      },
    };
  } catch (error) {
    console.error('[Agent Health Error]', error);
    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'Failed to check agent health',
    });
  }
});
