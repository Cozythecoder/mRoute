import { defineEventHandler, getQuery, readBody, createError } from 'h3';
import { randomUUID } from 'crypto';
import { existsSync, mkdirSync } from 'fs';
import { resolve } from 'path';

// In-memory project store (replace with database in production)
const projects = new Map<string, any>();

export default defineEventHandler(async (event) => {
  const method = event.node.req.method;

  switch (method) {
    case 'GET':
      return listProjects(event);
    case 'POST':
      return createProject(event);
    case 'DELETE':
      return deleteProject(event);
    default:
      throw createError({ statusCode: 405, statusMessage: 'Method Not Allowed' });
  }
});

async function listProjects(event: any) {
  const query = getQuery(event);
  const projectArray = Array.from(projects.values());

  // Filter by search query
  if (query.search) {
    const search = (query.search as string).toLowerCase();
    return {
      success: true,
      projects: projectArray.filter(p =>
        p.name.toLowerCase().includes(search) ||
        p.path.toLowerCase().includes(search)
      )
    };
  }

  return {
    success: true,
    projects: projectArray
  };
}

async function createProject(event: any) {
  const body = await readBody(event);
  const { name, description, path, gitUrl } = body;

  if (!name || !path) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Missing required fields: name, path'
    });
  }

  // Ensure path exists or create it
  const resolvedPath = resolve(path);
  if (!existsSync(resolvedPath)) {
    try {
      mkdirSync(resolvedPath, { recursive: true });
    } catch (error) {
      throw createError({
        statusCode: 400,
        statusMessage: `Cannot create directory: ${resolvedPath}`
      });
    }
  }

  // Check for duplicate path
  const existing = Array.from(projects.values()).find(p => p.path === resolvedPath);
  if (existing) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Project already exists at this path'
    });
  }

  const project = {
    id: randomUUID(),
    name,
    description: description || '',
    path: resolvedPath,
    gitUrl: gitUrl || '',
    gitConnected: false,
    branch: null,
    agentRunning: false,
    taskCount: 0,
    agentCount: 0,
    lastActive: new Date().toISOString(),
    createdAt: new Date().toISOString(),
    settings: {
      defaultBranch: 'main',
      autoCommit: false,
      allowCrossRepo: false,
      linkedProjects: [],
      defaultModel: '',
      agentMode: 'collaborative'
    }
  };

  projects.set(project.id, project);

  return {
    success: true,
    project
  };
}

async function deleteProject(event: any) {
  const query = getQuery(event);
  const { id } = query;

  if (!id) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Missing project ID'
    });
  }

  const project = projects.get(id as string);
  if (!project) {
    throw createError({
      statusCode: 404,
      statusMessage: 'Project not found'
    });
  }

  projects.delete(id as string);

  return {
    success: true,
    message: 'Project deleted successfully'
  };
}
