import { RealAgentManager, type AgentType, type SpawnRequest } from '../../utils/agents/manager';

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
  const manager = getAgentManager();

  if (method === 'GET') {
    const agents = manager.listAgents();

    return {
      success: true,
      agents,
      total: agents.length,
    };
  }

  if (method === 'POST') {
    const body = await readBody<{
      name?: string;
      type?: AgentType;
      role?: string;
      prompt?: string;
      priority?: 'low' | 'normal' | 'high' | 'critical';
      cwd?: string;
      env?: Record<string, string>;
      timeoutMs?: number;
      autoRestart?: boolean;
      maxRestarts?: number;
      resources?: { cpu?: number; memoryMB?: number; diskMB?: number };
      docker?: {
        image: string;
        containerName?: string;
        ports?: Record<string, string>;
        volumes?: Array<{ host: string; container: string; mode?: 'ro' | 'rw' }>;
        network?: string;
        runArgs?: string[];
      };
      parentId?: string;
    }>(event);

    if (!body?.prompt) {
      throw createError({
        statusCode: 400,
        statusMessage: 'Prompt is required',
      });
    }

    if (!body?.type || !['local', 'docker', 'swarm', 'remote'].includes(body.type)) {
      throw createError({
        statusCode: 400,
        statusMessage: 'Valid agent type is required (local, docker, swarm, remote)',
      });
    }

    if (!body?.role) {
      throw createError({
        statusCode: 400,
        statusMessage: 'Agent role is required',
      });
    }

    const spawnRequest: SpawnRequest = {
      name: body.name,
      type: body.type,
      role: body.role,
      prompt: body.prompt,
      priority: body.priority,
      cwd: body.cwd,
      env: body.env,
      timeoutMs: body.timeoutMs,
      autoRestart: body.autoRestart,
      maxRestarts: body.maxRestarts,
      resources: body.resources,
      docker: body.docker,
      parentId: body.parentId,
    };

    const agent = await manager.spawn(spawnRequest);
    const taskAssigned = await manager.assignTask(agent.agentId, {
      type: 'prompt',
      description: body.prompt,
      input: { prompt: body.prompt },
      timeoutMs: body.timeoutMs,
    });

    return {
      success: true,
      agent,
      taskAssigned,
    };
  }

  throw createError({
    statusCode: 405,
    statusMessage: 'Method not allowed',
  });
});
