import { defineEventHandler, getRouterParam, createError } from 'h3';

// In-memory store for project agents
const projectAgents = new Map<string, any[]>();

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id');

  if (!id) {
    throw createError({ statusCode: 400, statusMessage: 'Missing project ID' });
  }

  const agents = projectAgents.get(id) || [];

  return {
    success: true,
    agents
  };
});

// Helper function to add agent to project (called from agent spawn)
export function addAgentToProject(projectId: string, agent: any) {
  const agents = projectAgents.get(projectId) || [];
  agents.push({
    ...agent,
    projectId,
    startedAt: new Date().toISOString()
  });
  projectAgents.set(projectId, agents);
}

// Helper to remove agent from project
export function removeAgentFromProject(projectId: string, agentId: string) {
  const agents = projectAgents.get(projectId) || [];
  const filtered = agents.filter(a => a.id !== agentId);
  projectAgents.set(projectId, filtered);
}
