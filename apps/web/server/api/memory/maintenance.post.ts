/**
 * Memory API - Run maintenance tasks (archive, decay, consolidate)
 * POST /api/memory/maintenance
 */

import {
  createMemoryService
} from '../../utils/memory/index';

export interface MaintenanceRequest {
  archive?: boolean;
  decay?: boolean;
  consolidate?: boolean;
}

export interface MaintenanceResponse {
  results: {
    archived: number;
    decayed: {
      totalActive: number;
      totalArchived: number;
      avgImportance: number;
      belowThreshold: number;
      consolidatedGroups: number;
    };
    consolidated: number;
    cleaned: number;
  };
}

export default defineEventHandler(async (event): Promise<MaintenanceResponse> => {
  const body = await readBody<MaintenanceRequest>(event);
  const query = getQuery(event);
  const projectPath = query.project ? String(query.project) : process.cwd();

  const memoryService = await createMemoryService(projectPath, process.env);

  try {
    const results = await memoryService.maintenance();

    return {
      results: {
        archived: results.archived,
        decayed: results.decayed,
        consolidated: results.consolidated,
        cleaned: results.cleaned
      }
    };
  } finally {
    await memoryService.close();
  }
});
