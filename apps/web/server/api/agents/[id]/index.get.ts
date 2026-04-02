/**
 * GET /api/agents/:id - Get detailed agent information
 *
 * Response: {
 *   id: string;
 *   name: string;
 *   type: AgentType;
 *   role: string;
 *   status: AgentStatus;
 *   config: AgentConfig;
 *   process: { pid?, containerId?, command? };
 *   currentTask?: AgentTask;
 *   pendingTasks: number;
 *   completedTasks: number;
 *   resourceUsage: ResourceUsage;
 *   health: HealthStatus;
 *   logs: AgentLogEntry[];
 *   children: string[];
 *   spawnedAt: string;
 *   startedAt?: string;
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

  const agentId = getRouterParam(event, 'id');

  if (!agentId) {
    throw createError({ statusCode: 400, statusMessage: 'Agent ID is required' });
  }

  try {
    const manager = getAgentManager();
    const agent = manager.getAgentDetail(agentId);

    if (!agent) {
      throw createError({ statusCode: 404, statusMessage: 'Agent not found' });
    }

    return {
      success: true,
      agent: {
        id: agent.id,
        name: agent.name,
        type: agent.type,
        role: agent.role,
        status: agent.status,
        config: {
          ...agent.config,
          createdAt: agent.config.createdAt.toISOString(),
          // Don't expose sensitive env vars
          env: Object.keys(agent.config.env),
        },
        process: {
          pid: agent.process.pid,
          containerId: agent.process.containerId,
          command: agent.process.command,
        },
        currentTask: agent.currentTask,
        pendingTasks: agent.pendingTaskList.length,
        completedTasks: agent.completedTaskResults.length,
        resourceUsage: {
          cpuPercent: Math.round(agent.resourceUsage.cpuPercent * 100) / 100,
          memoryMB: Math.round(agent.resourceUsage.memoryMB * 100) / 100,
          peakMemoryMB: Math.round(agent.resourceUsage.peakMemoryMB * 100) / 100,
          diskMB: Math.round(agent.resourceUsage.diskMB * 100) / 100,
          networkIO: agent.resourceUsage.networkIO,
          lastUpdate: agent.resourceUsage.lastUpdate.toISOString(),
        },
        health: {
          healthy: agent.health.healthy,
          lastCheck: agent.health.lastCheck.toISOString(),
          consecutiveFailures: agent.health.consecutiveFailures,
          message: agent.health.message,
        },
        logs: agent.logs.slice(-100).map(log => ({
          ...log,
          timestamp: log.timestamp.toISOString(),
        })),
        children: agent.children,
        restartCount: agent.restartCount,
        spawnedAt: agent.spawnedAt,
        startedAt: agent.startedAt,
        lastActivityAt: agent.lastActivityAt,
      },
    };
  } catch (error) {
    if (error && typeof error === 'object' && 'statusCode' in error) {
      throw error;
    }

    console.error('[Agent Detail Error]', error);
    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'Failed to get agent details',
    });
  }
});
