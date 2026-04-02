/**
 * GET /api/swarm/status - Get swarm status
 *
 * Query: { swarmId: string }
 *
 * Response: {
 *   swarmId: string,
 *   status: SwarmStatus,
 *   agents: AgentState[],
 *   taskProgress: {
 *     completed: number,
 *     total: number,
 *     percentage: number
 *   },
 *   healthMetrics: {
 *     activeAgents: number,
 *     failedAgents: number,
 *     consensusSuccessRate: number,
 *     avgResponseTime: number
 *   }
 * }
 */

import { activeSwarms } from './spawn.post';

export default defineEventHandler(async (event) => {
  const method = getMethod(event);

  if (method !== 'GET') {
    throw createError({ statusCode: 405, statusMessage: 'Method not allowed' });
  }

  try {
    // 1. Get query parameters
    const query = getQuery<{ swarmId?: string }>(event);

    if (!query?.swarmId) {
      throw createError({
        statusCode: 400,
        statusMessage: 'swarmId query parameter is required',
      });
    }

    const { swarmId } = query;

    // 2. Find swarm
    const swarm = activeSwarms.get(swarmId);
    if (!swarm) {
      throw createError({
        statusCode: 404,
        statusMessage: `Swarm not found: ${swarmId}`,
      });
    }

    // 3. Get agent states from SwarmAgentManager
    const allAgents = swarm.swarmManager.getAllAgents();
    const activeTasks = swarm.swarmManager.getActiveTasks();

    // 4. Get QueenCoordinator stats
    const queen = swarm.swarmManager.getQueenCoordinator();
    const stats = queen.getPerformanceStats();
    const lastHealthReport = queen.getLastHealthReport();

    // 5. Calculate health metrics
    const failedAgents = allAgents.filter(
      (a) => a.status === 'error' || a.status === 'offline'
    ).length;

    const healthMetrics = {
      activeAgents: allAgents.filter((a) => a.status === 'idle' || a.status === 'busy').length,
      failedAgents,
      totalAgents: allAgents.length,
      consensusSuccessRate: lastHealthReport?.metrics.consensusSuccessRate ?? 1.0,
      overallHealth: lastHealthReport?.overallHealth ?? 1.0,
      bottleneckCount: lastHealthReport?.bottlenecks.length ?? 0,
      alertCount: lastHealthReport?.alerts.length ?? 0,
    };

    // 6. Map agent states
    const agentStates = allAgents.map((agent) => ({
      id: agent.id.id,
      name: agent.name,
      type: agent.type,
      status: agent.status,
      domain: agent.id.swarmId,
      health: agent.health,
      workload: agent.workload,
      capabilities: {
        codeGeneration: agent.capabilities.codeGeneration,
        codeReview: agent.capabilities.codeReview,
        testing: agent.capabilities.testing,
        coordination: agent.capabilities.coordination,
      },
      metrics: {
        tasksCompleted: agent.metrics.tasksCompleted,
        tasksFailed: agent.metrics.tasksFailed,
        successRate: agent.metrics.successRate,
      },
      lastHeartbeat: agent.lastHeartbeat.toISOString(),
      currentTask: agent.currentTask?.id,
    }));

    // 7. Calculate task progress
    const totalTasks = swarm.taskAnalysis?.subtasks.length ?? 0;
    const completedTasks = activeTasks.filter((t) => t.status === 'completed').length;

    // 8. Return comprehensive status
    return {
      swarmId,
      status: swarm.status,
      task: swarm.task,
      type: swarm.type,
      topology: swarm.topology,
      consensus: swarm.consensus,
      createdAt: swarm.createdAt.toISOString(),
      agents: agentStates,
      agentCount: {
        total: allAgents.length,
        active: healthMetrics.activeAgents,
        idle: allAgents.filter((a) => a.status === 'idle').length,
        busy: allAgents.filter((a) => a.status === 'busy').length,
        offline: failedAgents,
      },
      taskProgress: {
        completed: completedTasks,
        total: totalTasks,
        percentage: totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0,
        activeTasks: activeTasks.length,
      },
      healthMetrics,
      performance: stats,
      taskAnalysis: swarm.taskAnalysis
        ? {
            complexity: swarm.taskAnalysis.complexity,
            estimatedDurationMs: swarm.taskAnalysis.estimatedDurationMs,
            recommendedDomain: swarm.taskAnalysis.recommendedDomain,
            subtasks: swarm.taskAnalysis.subtasks.length,
            confidence: swarm.taskAnalysis.confidence,
          }
        : undefined,
      delegationPlan: swarm.delegationPlan
        ? {
            planId: swarm.delegationPlan.planId,
            strategy: swarm.delegationPlan.strategy,
            primaryAgent: swarm.delegationPlan.primaryAgent.agentId,
            backupAgents: swarm.delegationPlan.backupAgents.map((b) => b.agentId),
            estimatedCompletionMs: swarm.delegationPlan.estimatedCompletionMs,
          }
        : undefined,
    };
  } catch (error) {
    // Pass through known errors
    if (error && typeof error === 'object' && 'statusCode' in error) {
      throw error;
    }

    console.error('[Swarm Status Error]', error);
    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'Failed to get swarm status',
    });
  }
});
