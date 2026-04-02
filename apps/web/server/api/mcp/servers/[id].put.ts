/**
 * MCP Server API - PUT /api/mcp/servers/:id
 * Update an existing MCP server configuration
 */

import { upsertMCPServer, getMCPServer, disconnectMCPServer, connectMCPServer } from '~/server/utils/mcp';
import type { MCPServerConfig } from '@mroute/core';

export default defineEventHandler(async (event) => {
  try {
    const storage = useStorage();
    const serverId = getRouterParam(event, 'id');

    if (!serverId) {
      throw createError({
        statusCode: 400,
        statusMessage: 'Server ID is required',
      });
    }

    const body = await readBody(event);

    // Get existing configuration
    const existing = await getMCPServer(storage, serverId);
    if (!existing) {
      throw createError({
        statusCode: 404,
        statusMessage: `Server not found: ${serverId}`,
      });
    }

    // Build updated configuration (merge with existing)
    const config: MCPServerConfig = {
      ...existing,
      name: body.name ?? existing.name,
      description: body.description ?? existing.description,
      transport: {
        ...existing.transport,
        ...body.transport,
      },
      enabled: body.enabled ?? existing.enabled,
      autoConnect: body.autoConnect ?? existing.autoConnect,
    };

    // Check if connection-related settings changed
    const connectionChanged =
      body.enabled !== undefined && body.enabled !== existing.enabled ||
      JSON.stringify(body.transport) !== JSON.stringify(existing.transport);

    // Disconnect if being disabled or transport changed
    if (connectionChanged && !config.enabled) {
      try {
        await disconnectMCPServer(serverId);
      } catch {
        // Ignore disconnect errors
      }
    }

    // Save configuration
    await upsertMCPServer(storage, config);

    // Reconnect if enabled and transport changed
    let status = null;
    if (config.enabled && connectionChanged) {
      try {
        // Disconnect first if connected
        try {
          await disconnectMCPServer(serverId);
        } catch {
          // Ignore
        }
        // Reconnect with new settings
        status = await connectMCPServer(storage, serverId);
      } catch (connectError) {
        console.warn(`[MCP] Reconnect failed for ${config.id}:`, connectError);
      }
    }

    return {
      success: true,
      server: {
        ...config,
        status: status || {
          id: config.id,
          connected: false,
          healthy: false,
        },
      },
    };
  } catch (error) {
    if (error instanceof Error && 'statusCode' in error) {
      throw error;
    }
    throw createError({
      statusCode: 500,
      statusMessage: `Failed to update MCP server: ${error instanceof Error ? error.message : String(error)}`,
    });
  }
});
