import { defineEventHandler, readBody, createError } from 'h3';
import { RealAgentManager, type AgentType, type SpawnRequest } from '../../utils/agents/manager';

declare global {
  var __mrouteRealAgentManager: RealAgentManager | undefined;
}

type CrossRepoMode = 'autonomous' | 'collaborative' | 'review';

interface CrossRepoAgentResponse {
  id: string;
  name: string;
  type: string;
  executionType: AgentType;
  primaryProjectId: string;
  accessibleProjects: string[];
  mode: CrossRepoMode;
  status: string;
  createdAt: string;
  instructions?: string;
}

function getAgentManager(): RealAgentManager {
  if (!globalThis.__mrouteRealAgentManager) {
    globalThis.__mrouteRealAgentManager = new RealAgentManager();
  }

  return globalThis.__mrouteRealAgentManager;
}

function parseProjects(value: string | undefined, fallback: string[]): string[] {
  if (!value) {
    return fallback;
  }

  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.filter((entry): entry is string => typeof entry === 'string') : fallback;
  } catch {
    return fallback;
  }
}

function buildCrossRepoPrompt(input: {
  name: string;
  type: string;
  primaryProjectId: string;
  accessibleProjects: string[];
  mode: CrossRepoMode;
  instructions: string;
}): string {
  return [
    `You are the cross-repo agent "${input.name}" with role "${input.type}".`,
    `Primary project: ${input.primaryProjectId}`,
    `Accessible projects: ${input.accessibleProjects.join(', ')}`,
    `Collaboration mode: ${input.mode}`,
    input.instructions ? `Additional instructions: ${input.instructions}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

function toCrossRepoAgent(agentId: string, manager: RealAgentManager): CrossRepoAgentResponse | null {
  const agent = manager.getAgentDetail(agentId);
  if (!agent || agent.config.env.MROUTE_CROSS_REPO !== 'true') {
    return null;
  }

  const primaryProjectId = agent.config.env.MROUTE_PRIMARY_PROJECT_ID || '';
  const accessibleProjects = parseProjects(
    agent.config.env.MROUTE_ACCESSIBLE_PROJECTS,
    primaryProjectId ? [primaryProjectId] : [],
  );

  return {
    id: agent.id,
    name: agent.name,
    type: agent.role,
    executionType: agent.type,
    primaryProjectId,
    accessibleProjects,
    mode: (agent.config.env.MROUTE_CROSS_REPO_MODE as CrossRepoMode) || 'collaborative',
    status: agent.status,
    createdAt: agent.config.createdAt.toISOString(),
    instructions: agent.config.env.MROUTE_CROSS_REPO_INSTRUCTIONS || undefined,
  };
}

export default defineEventHandler(async (event) => {
  const method = event.node.req.method;

  switch (method) {
    case 'GET':
      return listCrossRepoAgents();
    case 'POST':
      return spawnCrossRepoAgent(event);
    default:
      throw createError({ statusCode: 405, statusMessage: 'Method Not Allowed' });
  }
});

function listCrossRepoAgents() {
  const manager = getAgentManager();
  const agents = manager
    .listAgents()
    .map((agent) => toCrossRepoAgent(agent.id, manager))
    .filter((agent): agent is CrossRepoAgentResponse => agent !== null);

  return {
    success: true,
    agents,
  };
}

async function spawnCrossRepoAgent(event: any) {
  const body = await readBody<{
    name?: string;
    type?: string;
    executionType?: AgentType;
    primaryProjectId?: string;
    accessibleProjects?: string[];
    mode?: CrossRepoMode;
    instructions?: string;
    cwd?: string;
    timeoutMs?: number;
  }>(event);

  const name = body.name?.trim();
  const type = body.type?.trim() || 'general';
  const executionType = body.executionType || 'local';
  const primaryProjectId = body.primaryProjectId?.trim();
  const accessibleProjects = Array.from(new Set([
    ...(primaryProjectId ? [primaryProjectId] : []),
    ...((body.accessibleProjects || []).filter((project): project is string => typeof project === 'string' && project.length > 0)),
  ]));
  const mode = body.mode || 'collaborative';
  const instructions = body.instructions?.trim() || '';

  if (!name || !primaryProjectId) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Missing required fields: name, primaryProjectId',
    });
  }

  const manager = getAgentManager();
  const prompt = buildCrossRepoPrompt({
    name,
    type,
    primaryProjectId,
    accessibleProjects,
    mode,
    instructions,
  });

  try {
    const spawnRequest: SpawnRequest = {
      name,
      type: executionType,
      role: type,
      prompt,
      cwd: body.cwd || process.cwd(),
      timeoutMs: body.timeoutMs,
      env: {
        MROUTE_CROSS_REPO: 'true',
        MROUTE_PRIMARY_PROJECT_ID: primaryProjectId,
        MROUTE_ACCESSIBLE_PROJECTS: JSON.stringify(accessibleProjects),
        MROUTE_CROSS_REPO_MODE: mode,
        ...(instructions ? { MROUTE_CROSS_REPO_INSTRUCTIONS: instructions } : {}),
      },
    };

    const spawned = await manager.spawn(spawnRequest);
    const taskAssigned = await manager.assignTask(spawned.agentId, {
      type: 'cross-repo',
      description: prompt,
      input: {
        primaryProjectId,
        accessibleProjects,
        mode,
        instructions,
      },
      timeoutMs: body.timeoutMs,
    });
    const agent = toCrossRepoAgent(spawned.agentId, manager);

    return {
      success: true,
      agent,
      taskAssigned,
    };
  } catch (error) {
    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'Failed to spawn cross-repo agent',
    });
  }
}
