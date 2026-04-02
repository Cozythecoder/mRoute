import { defineEventHandler, getRouterParam, createError } from 'h3';

// In-memory store (shared with parent handler)
const projects = new Map<string, any>();

export default defineEventHandler(async (event) => {
  const method = event.node.req.method;
  const id = getRouterParam(event, 'id');

  if (!id) {
    throw createError({ statusCode: 400, statusMessage: 'Missing project ID' });
  }

  const project = projects.get(id);
  if (!project) {
    throw createError({ statusCode: 404, statusMessage: 'Project not found' });
  }

  switch (method) {
    case 'GET':
      return {
        success: true,
        project
      };
    case 'PUT':
      return updateProject(event, project);
    default:
      throw createError({ statusCode: 405, statusMessage: 'Method Not Allowed' });
  }
});

async function updateProject(event: any, project: any) {
  const body = await readBody(event);

  // Update project fields
  if (body.name) project.name = body.name;
  if (body.description !== undefined) project.description = body.description;
  if (body.gitUrl !== undefined) project.gitUrl = body.gitUrl;
  if (body.settings) {
    project.settings = { ...project.settings, ...body.settings };
  }

  project.lastActive = new Date().toISOString();

  return {
    success: true,
    project
  };
}
