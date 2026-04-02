/**
 * POST /api/agents/:id/task - Assign a task to an agent
 *
 * Body: {
 *   type: string - Task type
 *   description: string - Task description/prompt
 *   input?: Record<string, unknown> - Task input data
 *   expectedOutputs?: string[] - Expected output keys
 *   timeoutMs?: number - Task-specific timeout
 *   deadline?: string - ISO timestamp deadline
 *   dependencies?: string[] - Task IDs that must complete first
 * }
 *
 * Response: {
 *   success: boolean,
 *   taskId: string,
 *   agentId: string,
 *   status: 'assigned' | 'queued',
 *   assignedAt: string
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

  if (method !== 'POST') {
    throw createError({ statusCode: 405, statusMessage: 'Method not allowed' });
  }

  const agentId = getRouterParam(event, 'id');

  if (!agentId) {
    throw createError({ statusCode: 400, statusMessage: 'Agent ID is required' });
  }

  try {
    const body = await readBody<{
      type?: string;
      description?: string;
      input?: Record<string, unknown>;
      expectedOutputs?: string[];
      timeoutMs?: number;
      deadline?: string;
      dependencies?: string[];
    }>(event);

    if (!body?.type) {
      throw createError({ statusCode: 400, statusMessage: 'Task type is required' });
    }

    if (!body?.description) {
      throw createError({ statusCode: 400, statusMessage: 'Task description is required' });
    }

    const manager = getAgentManager();

    // Check agent exists
    const agent = manager.getAgent(agentId);
    if (!agent) {
      throw createError({ statusCode: 404, statusMessage: 'Agent not found' });
    }

    // Check agent is in a state that can accept tasks
    if (!['ready', 'completed', 'spawning'].includes(agent.status)) {
      throw createError({
        statusCode: 409,
        statusMessage: `Agent is not ready to accept tasks (status: ${agent.status})`,
      });
    }

    const success = await manager.assignTask(agentId, {
      type: body.type,
      description: body.description,
      input: body.input,
      expectedOutputs: body.expectedOutputs,
      timeoutMs: body.timeoutMs,
      deadline: body.deadline ? new Date(body.deadline) : undefined,
      dependencies: body.dependencies,
    });

    if (!success) {
      throw createError({ statusCode: 500, statusMessage: 'Failed to assign task' });
    }

    const status = agent.status === 'ready' ? 'assigned' : 'queued';

    return {
      success: true,
      taskId: agent.currentTask?.id || 'queued',
      agentId,
      status,
      assignedAt: new Date().toISOString(),
    };
  } catch (error) {
    if (error && typeof error === 'object' && 'statusCode' in error) {
      throw error;
    }

    console.error('[Agent Task Error]', error);
    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'Failed to assign task',
    });
  }
});
