/**
 * Memory API - Import memories from JSON
 * POST /api/memory/import
 */

import type { Memory } from '@mroute/core';
import {
  createMemoryService
} from '../../utils/memory/index';

export interface ImportRequest {
  memories: Memory[];
  projectPath?: string;
  skipExisting?: boolean;
}

export interface ImportResponse {
  imported: number;
  failed: number;
  total: number;
  errors?: string[];
}

export default defineEventHandler(async (event): Promise<ImportResponse> => {
  const body = await readBody<ImportRequest>(event);
  const projectPath = body.projectPath || process.cwd();

  if (!body.memories || !Array.isArray(body.memories)) {
    throw createError({
      statusCode: 400,
      statusMessage: 'memories array is required'
    });
  }

  const memoryService = await createMemoryService(projectPath, process.env);

  try {
    let imported = 0;
    let failed = 0;
    const errors: string[] = [];

    for (const memory of body.memories) {
      try {
        await memoryService.save({
          ...memory,
          projectPath,
          createdAt: new Date(memory.createdAt),
          updatedAt: new Date()
        });
        imported++;
      } catch (error) {
        failed++;
        errors.push(`Failed to import ${memory.id}: ${error}`);
      }
    }

    return {
      imported,
      failed,
      total: body.memories.length,
      errors: errors.slice(0, 10) // Only return first 10 errors
    };
  } finally {
    await memoryService.close();
  }
});
