/**
 * Memory API - Get team memories and sync status
 * GET /api/memory/team
 */

import type { Memory, TeamMemorySync } from "@mroute/core";

interface TeamMemoryResponse {
  memories: Memory[];
  syncStatus: TeamMemorySync;
  config: {
    remoteUrl?: string;
    autoSync: boolean;
  };
}

export default defineEventHandler(async (event): Promise<TeamMemoryResponse> => {
  const query = getQuery(event);
  const projectPath = query.project ? String(query.project) : process.cwd();

  const { TeamMemory } = await import("@mroute/core");

  // Get remote URL from query or env
  const remoteUrl = query.remoteUrl ? String(query.remoteUrl) : undefined;

  const teamMemory = new TeamMemory(projectPath, {
    remoteUrl,
    autoSync: false // Don't start auto-sync in API handler
  });

  await teamMemory.initialize();

  const memories = await teamMemory.getTeamMemories();
  const syncStatus = teamMemory.getSyncStatus();

  return {
    memories,
    syncStatus,
    config: {
      remoteUrl,
      autoSync: false
    }
  };
});
