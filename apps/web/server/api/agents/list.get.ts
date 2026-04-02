/**
 * GET /api/agents/list - List all active agents with real status
 *
 * Response: {
 *   agents: AgentListItem[],
 *   total: number,
 *   running: number,
 *   byType: { local: number, docker: number, swarm: number, remote: number }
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
    const agents = manager.listAgents();

    const running = agents.filter(a =>
      a.status === 'running' ||
      a.status === 'executing' ||
      a.status === 'ready'
    ).length;

    const byType = {
      local: agents.filter(a => a.type === 'local').length,
      docker: agents.filter(a => a.type === 'docker').length,
      swarm: agents.filter(a => a.type === 'swarm').length,
      remote: agents.filter(a => a.type === 'remote').length,
    };

    return {
      success: true,
      agents: agents.map(agent => ({
        id: agent.id,
        name: agent.name,
        type: agent.type,
        role: agent.role,
        status: agent.status,
        pid: agent.pid,
        containerId: agent.containerId,
        currentTaskId: agent.currentTaskId,
        pendingTasks: agent.pendingTasks,
        completedTasks: agent.completedTasks,
        resourceUsage: {
          cpuPercent: Math.round(agent.resourceUsage.cpuPercent * 100) / 100,
          memoryMB: Math.round(agent.resourceUsage.memoryMB * 100) / 100,
          peakMemoryMB: Math.round(agent.resourceUsage.peakMemoryMB * 100) / 100,
        },
        health: {
          healthy: agent.health.healthy,
          message: agent.health.message,
        },
        spawnedAt: agent.spawnedAt,
        startedAt: agent.startedAt,
        lastActivityAt: agent.lastActivityAt,
        parentId: agent.parentId,
        children: agent.children,
        restartCount: agent.restartCount,
      })),
      total: agents.length,
      running,
      byType,
    };
  } catch (error) {
    console.error('[Agent List Error]', error);
    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'Failed to list agents',
    });
  }
});
