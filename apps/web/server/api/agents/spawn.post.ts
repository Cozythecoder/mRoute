/**
 * POST /api/agents/spawn - Spawn a new real agent (local, docker, or swarm)
 *
 * Body: {
 *   name?: string - Agent name
 *   type: 'local' | 'docker' | 'swarm' - Agent type
 *   role: string - Agent role (coder, reviewer, architect, etc.)
 *   prompt: string - Initial task/prompt
 *   priority?: 'low' | 'normal' | 'high' | 'critical'
 *   cwd?: string - Working directory
 *   env?: Record<string, string> - Environment variables
 *   timeoutMs?: number - Timeout in milliseconds
 *   autoRestart?: boolean - Auto-restart on failure
 *   maxRestarts?: number - Max restart attempts
 *   resources?: { cpu?: number, memoryMB?: number, diskMB?: number }
 *   docker?: { image: string, ports?: {}, volumes?: [], network?: string }
 *   parentId?: string - Parent agent ID for spawning child agents
 * }
 *
 * Response: {
 *   agentId: string,
 *   name: string,
 *   type: AgentType,
 *   role: string,
 *   status: AgentStatus,
 *   pid?: number,
 *   containerId?: string,
 *   createdAt: string
 * }
 */

import { RealAgentManager, type SpawnRequest, type AgentType } from '../../utils/agents/manager';
import { getActivityStore } from '../../utils/activity';

declare global {
  var __mrouteRealAgentManager: RealAgentManager | undefined;
  var __mrouteRealAgentManagerListenersAttached: boolean | undefined;
}

const activityStore = getActivityStore();

function getAgentManager(): RealAgentManager {
  if (!globalThis.__mrouteRealAgentManager) {
    globalThis.__mrouteRealAgentManager = new RealAgentManager();
  }

  const manager = globalThis.__mrouteRealAgentManager;
  if (!globalThis.__mrouteRealAgentManagerListenersAttached) {
    manager.on('agent:spawned', ({ agentId, type, config }) => {
      console.log(`[RealAgent] Spawned: ${config.name} (${agentId}) [${type}]`);
    });

    manager.on('agent:ready', ({ agentId }) => {
      const agent = manager.getAgent(agentId);
      console.log(`[RealAgent] Ready: ${agentId}${agent?.process.pid ? ` (PID: ${agent.process.pid})` : ''}`);
    });

    manager.on('agent:executing', ({ agentId, taskId }) => {
      console.log(`[RealAgent] Executing: ${agentId} task ${taskId}`);
    });

    manager.on('agent:completed', ({ agentId }) => {
      console.log(`[RealAgent] Completed: ${agentId}`);
    });

    manager.on('agent:failed', ({ agentId, error }) => {
      console.error(`[RealAgent] Failed: ${agentId} - ${error.message}`);
    });

    manager.on('agent:killed', ({ agentId, reason }) => {
      console.log(`[RealAgent] Killed: ${agentId}${reason ? ` - ${reason}` : ''}`);
    });

    manager.on('agent:crashed', ({ agentId, exitCode }) => {
      console.error(`[RealAgent] Crashed: ${agentId} (exit code: ${exitCode ?? 'unknown'})`);
    });

    manager.on('agent:restarting', ({ agentId, attempt, maxAttempts }) => {
      console.log(`[RealAgent] Restarting: ${agentId} (attempt ${attempt}/${maxAttempts})`);
    });

    manager.on('task:completed', ({ agentId, result }) => {
      console.log(`[RealAgent] Task completed: ${result.taskId} by ${agentId} in ${result.executionTimeMs}ms`);
    });

    manager.on('swarm:member_joined', ({ swarmId, agentId, role }) => {
      console.log(`[RealAgent Swarm] ${swarmId}: Member ${agentId} joined as ${role}`);
    });

    globalThis.__mrouteRealAgentManagerListenersAttached = true;
  }

  return manager;
}

export default defineEventHandler(async (event) => {
  const method = getMethod(event);

  if (method !== 'POST') {
    throw createError({ statusCode: 405, statusMessage: 'Method not allowed' });
  }

  try {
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

    // Validate required fields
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

    const manager = getAgentManager();

    // For Docker agents, validate Docker is available
    if (body.type === 'docker') {
      const { DockerAgentRunner } = await import('../../utils/agents/docker');
      const dockerRunner = new DockerAgentRunner();
      const dockerAvailable = await dockerRunner.isDockerAvailable();

      if (!dockerAvailable) {
        throw createError({
          statusCode: 503,
          statusMessage: 'Docker is not available. Please install Docker and ensure it\'s running.',
        });
      }

      if (!body.docker?.image) {
        throw createError({
          statusCode: 400,
          statusMessage: 'Docker image is required for docker agent type',
        });
      }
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

    activityStore.add('agent_spawn', 'success', `Agent ${agent.name} spawned`, {
      agentId: agent.agentId,
      agentName: agent.name,
      agentType: agent.type,
      prompt: body.prompt,
      result: taskAssigned.taskId,
    }, {
      projectRoot: body.cwd || process.cwd(),
    });

    return {
      success: true,
      agent: {
        id: agent.agentId,
        name: agent.name,
        type: agent.type,
        role: agent.role,
        status: agent.status,
        pid: agent.pid,
        containerId: agent.containerId,
        createdAt: agent.createdAt,
        taskAssigned,
      },
    };
  } catch (error) {
    if (error && typeof error === 'object' && 'statusCode' in error) {
      throw error;
    }

    console.error('[Real Agent Spawn Error]', error);
    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'Failed to spawn agent',
    });
  }
});
