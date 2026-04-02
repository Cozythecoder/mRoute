/**
 * POST /api/agents/swarm/spawn - Spawn a new swarm with multiple agents
 *
 * Body: {
 *   name: string - Swarm name
 *   task: string - The task to distribute among swarm members
 *   minWorkers?: number - Minimum workers (default: 2)
 *   maxWorkers?: number - Maximum workers (default: 10)
 *   workerType?: 'local' | 'docker' - Type of worker agents
 * }
 *
 * Response: {
 *   success: boolean,
 *   swarmId: string,
 *   coordinator: { id, name, type, status },
 *   workers: Array<{ id, name, type, status }>,
 *   createdAt: string
 * }
 */

import { RealAgentManager } from '../../utils/agents/manager';
import type { AgentType } from '../../utils/agents/manager';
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

  try {
    const body = await readBody<{
      name?: string;
      task?: string;
      minWorkers?: number;
      maxWorkers?: number;
      workerType?: AgentType;
    }>(event);

    if (!body?.name) {
      throw createError({ statusCode: 400, statusMessage: 'Swarm name is required' });
    }

    if (!body?.task) {
      throw createError({ statusCode: 400, statusMessage: 'Task description is required' });
    }

    const manager = getAgentManager();

    const result = await manager.spawnSwarm(body.name, body.task, {
      minWorkers: body.minWorkers,
      maxWorkers: body.maxWorkers,
      workerType: body.workerType,
    });
    const taskAssigned = await manager.assignTask(result.coordinatorId, {
      type: 'swarm-task',
      description: body.task,
      input: { swarmId: result.swarmId, swarmName: body.name },
    });

    activityStore.add('agent_spawn', 'success', `Swarm ${body.name} spawned`, {
      agentId: result.coordinatorId,
      agentName: body.name,
      agentType: 'swarm',
      prompt: body.task,
      result: taskAssigned.taskId,
    }, {
      projectRoot: process.cwd(),
    });

    return {
      success: true,
      swarmId: result.swarmId,
      coordinator: {
        id: result.coordinatorId,
      },
      workers: result.workerIds.map(id => ({ id })),
      createdAt: new Date().toISOString(),
      taskAssigned,
    };
  } catch (error) {
    if (error && typeof error === 'object' && 'statusCode' in error) {
      throw error;
    }

    console.error('[Swarm Spawn Error]', error);
    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'Failed to spawn swarm',
    });
  }
});
