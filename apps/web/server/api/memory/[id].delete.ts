/**
 * Memory API - Delete a memory with embedding cleanup
 * DELETE /api/memory/:id
 */

import {
  createMemoryService
} from '../../utils/memory/index';

export interface DeleteMemoryResponse {
  success: boolean;
  id: string;
}

export default defineEventHandler(async (event): Promise<DeleteMemoryResponse> => {
  const id = getRouterParam(event, 'id');

  if (!id) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Memory ID is required'
    });
  }

  const query = getQuery(event);
  const projectPath = query.project ? String(query.project) : process.cwd();

  const memoryService = await createMemoryService(projectPath, process.env);

  try {
    await memoryService.delete(id);

    return {
      success: true,
      id
    };
  } finally {
    await memoryService.close();
  }
});
