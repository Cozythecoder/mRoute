/**
 * Memory API - Export memories to JSON
 * GET /api/memory/export
 */

import {
  createMemoryService
} from '../../utils/memory/index';

export default defineEventHandler(async (event) => {
  const query = getQuery(event);
  const projectPath = query.project ? String(query.project) : process.cwd();

  const memoryService = await createMemoryService(projectPath, process.env);

  try {
    const memories = await memoryService.export({
      types: query.types ? String(query.types).split(',') as any : undefined,
      sources: query.sources ? String(query.sources).split(',') as any : undefined,
      status: query.status ? String(query.status).split(',') as any : undefined,
      since: query.since ? new Date(String(query.since)) : undefined
    });

    setResponseHeader(event, 'Content-Type', 'application/json');
    setResponseHeader(event, 'Content-Disposition', `attachment; filename="memories-${new Date().toISOString().slice(0, 10)}.json"`);

    return {
      exportDate: new Date().toISOString(),
      projectPath,
      count: memories.length,
      memories
    };
  } finally {
    await memoryService.close();
  }
});
