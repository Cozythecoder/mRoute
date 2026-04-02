/**
 * GET /api/swarm/list - List all active swarms
 *
 * Response: {
 *   swarms: Array<{
 *     swarmId: string,
 *     status: SwarmStatus,
 *     task: string,
 *     type: TaskType,
 *     agentCount: number,
 *     createdAt: string,
 *     topology: TopologyType,
 *     consensus: ConsensusAlgorithm
 *   }>,
 *   total: number,
 *   summary: {
 *     running: number,
 *     paused: number,
 *     completed: number,
 *     failed: number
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
    // 1. Get all active swarms
    const swarms = Array.from(activeSwarms.entries()).map(([swarmId, swarm]) => {
      const allAgents = swarm.swarmManager.getAllAgents();
      const queen = swarm.swarmManager.getQueenCoordinator();
      const stats = queen.getPerformanceStats();
      const lastHealth = queen.getLastHealthReport();

      return {
        swarmId,
        status: swarm.status,
        task: swarm.task.slice(0, 100) + (swarm.task.length > 100 ? '...' : ''), // Truncate long tasks
        type: swarm.type,
        agentCount: allAgents.length,
        activeAgents: allAgents.filter((a) => a.status === 'idle' || a.status === 'busy').length,
        createdAt: swarm.createdAt.toISOString(),
        topology: swarm.topology,
        consensus: swarm.consensus,
        overallHealth: lastHealth?.overallHealth ?? 1.0,
        totalDecisions: stats.totalDecisions,
        totalAnalyses: stats.totalAnalyses,
      };
    });

    // 2. Calculate summary statistics
    const summary = {
      running: swarms.filter((s) => s.status === 'running').length,
      paused: swarms.filter((s) => s.status === 'paused').length,
      completed: swarms.filter((s) => s.status === 'completed').length,
      failed: swarms.filter((s) => s.status === 'failed').length,
      killed: swarms.filter((s) => s.status === 'killed').length,
      initializing: swarms.filter((s) => s.status === 'initializing').length,
    };

    // 3. Return list with metadata
    return {
      swarms,
      total: swarms.length,
      summary,
      generatedAt: new Date().toISOString(),
    };
  } catch (error) {
    console.error('[Swarm List Error]', error);
    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'Failed to list swarms',
    });
  }
});
