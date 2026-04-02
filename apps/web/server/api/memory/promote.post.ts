/**
 * Memory API - Promote memory to durable with enhanced importance
 * POST /api/memory/promote
 */

import {
  createMemoryService,
  type EnhancedMemory
} from '../../utils/memory/index';

export interface PromoteRequest {
  memoryId?: string;
  content?: string;
  type?: 'user' | 'feedback' | 'project' | 'reference';
  tags?: string[];
  projectPath?: string;
  updateMagicDoc?: boolean;
}

export interface PromoteResponse {
  memory: EnhancedMemory;
  promoted: boolean;
  newImportance: number;
}

export default defineEventHandler(async (event): Promise<PromoteResponse> => {
  const body = await readBody<PromoteRequest>(event);
  const projectPath = body.projectPath || process.cwd();

  const memoryService = await createMemoryService(projectPath, process.env);

  try {
    let memory: EnhancedMemory;

    if (body.memoryId) {
      // Promote existing memory
      const promoted = await memoryService.promoteToDurable(body.memoryId);
      if (!promoted) {
        throw createError({
          statusCode: 404,
          statusMessage: `Memory ${body.memoryId} not found`
        });
      }
      memory = promoted;
    } else if (body.content && body.type) {
      // Create new durable memory
      const { randomUUID } = await import('node:crypto');

      const newMemory: EnhancedMemory = {
        id: randomUUID(),
        content: body.content,
        type: body.type,
        source: 'durable',
        status: 'promoted',
        projectPath,
        tags: body.tags || [body.type, 'manual'],
        createdAt: new Date(),
        updatedAt: new Date(),
        importance: 0.8,
        originalImportance: 0.8,
        recallCount: 0,
        lastAccessedAt: new Date(),
        isConsolidated: false,
        metadata: {
          manuallyCreated: true,
          promoted: true
        }
      };

      await memoryService.save(newMemory);

      const saved = await memoryService.get(newMemory.id);
      if (!saved) {
        throw createError({
          statusCode: 500,
          statusMessage: 'Failed to save promoted memory'
        });
      }
      memory = saved;
    } else {
      throw createError({
        statusCode: 400,
        statusMessage: 'Either memoryId or content+type must be provided'
      });
    }

    return {
      memory,
      promoted: true,
      newImportance: memory.importance
    };
  } finally {
    await memoryService.close();
  }
});
