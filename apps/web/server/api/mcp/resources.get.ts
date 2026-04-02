/**
 * MCP Resources API - GET /api/mcp/resources
 * List all available resources from all connected MCP servers
 */

import { listAllMCPResources, getMCPClient } from '~/server/utils/mcp';

export default defineEventHandler(async () => {
  try {
    const client = getMCPClient();

    // Get all connected server statuses
    const serverStatuses = client.getAllServerStatuses();
    const connectedServers = serverStatuses.filter(s => s.connected);

    if (connectedServers.length === 0) {
      return {
        success: true,
        resources: [],
        servers: [],
        message: 'No MCP servers connected. Connect to a server to see available resources.',
      };
    }

    // Fetch resources from all connected servers
    const resources = await listAllMCPResources();

    return {
      success: true,
      resources,
      servers: connectedServers.map(s => ({
        id: s.id,
        connected: s.connected,
        healthy: s.healthy,
        capabilities: s.capabilities,
      })),
      total: resources.length,
    };
  } catch (error) {
    throw createError({
      statusCode: 500,
      statusMessage: `Failed to list MCP resources: ${error instanceof Error ? error.message : String(error)}`,
    });
  }
});
