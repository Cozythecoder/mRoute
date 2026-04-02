/**
 * MCP Servers API - GET /api/mcp/servers
 * List all configured MCP servers with their connection status
 */

import { getAllServerStatuses, loadMCPServers } from '~/server/utils/mcp';

export default defineEventHandler(async (event) => {
  try {
    const storage = useStorage();

    // Get stored configurations merged with live connection status
    const servers = await getAllServerStatuses(storage);

    // Get configurations for additional details
    const configs = await loadMCPServers(storage);

    // Merge config details with status
    const enrichedServers = servers.map(status => {
      const config = configs.find(c => c.id === status.id);
      return {
        ...status,
        name: config?.name || status.id,
        description: config?.description,
        transport: config?.transport || { type: 'stdio' },
        enabled: config?.enabled ?? true,
        autoConnect: config?.autoConnect ?? false,
      };
    });

    return {
      success: true,
      servers: enrichedServers,
    };
  } catch (error) {
    throw createError({
      statusCode: 500,
      statusMessage: `Failed to list MCP servers: ${error instanceof Error ? error.message : String(error)}`,
    });
  }
});
