/**
 * Memory API - Sync team memories
 * POST /api/memory/team/sync
 */

interface SyncRequest {
  direction?: 'pull' | 'push' | 'sync';
  projectPath?: string;
  remoteUrl?: string;
  resolveConflicts?: 'local' | 'remote' | 'merge';
}

interface SyncResponse {
  pulled: number;
  pushed: number;
  conflicts: number;
  resolved: number;
  status: string;
}

export default defineEventHandler(async (event): Promise<SyncResponse> => {
  const body = await readBody<SyncRequest>(event);
  const projectPath = body.projectPath || process.cwd();

  const { TeamMemory } = await import("@mroute/core");

  const teamMemory = new TeamMemory(projectPath, {
    remoteUrl: body.remoteUrl,
    conflictResolution: body.resolveConflicts || 'merge'
  });

  await teamMemory.initialize();

  try {
    let result: { pulled: number; pushed: number; conflicts: number; resolved: number };

    switch (body.direction) {
      case 'pull':
        const pullResult = await teamMemory.pull();
        result = { pulled: pullResult.pulled, pushed: 0, conflicts: pullResult.conflicts, resolved: 0 };
        break;
      case 'push':
        const pushResult = await teamMemory.push();
        result = { pulled: 0, pushed: pushResult.pushed, conflicts: 0, resolved: 0 };
        break;
      case 'sync':
      default:
        result = await teamMemory.sync();
        break;
    }

    return {
      ...result,
      status: 'success'
    };
  } catch (error) {
    throw createError({
      statusCode: 500,
      statusMessage: `Sync failed: ${error instanceof Error ? error.message : 'Unknown error'}`
    });
  }
});
