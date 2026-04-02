/**
 * MCP Servers API - POST /api/mcp/servers
 * Add a new MCP server configuration
 */

import { upsertMCPServer, connectMCPServer } from '~/server/utils/mcp';
import type { MCPServerConfig, MCPTransportType } from '@mroute/core';

export default defineEventHandler(async (event) => {
  try {
    const storage = useStorage();
    const body = await readBody(event);

    // Validate required fields
    if (!body.id || typeof body.id !== 'string') {
      throw createError({
        statusCode: 400,
        statusMessage: 'Server ID is required',
      });
    }

    if (!body.name || typeof body.name !== 'string') {
      throw createError({
        statusCode: 400,
        statusMessage: 'Server name is required',
      });
    }

    if (!body.transport || typeof body.transport !== 'object') {
      throw createError({
        statusCode: 400,
        statusMessage: 'Transport configuration is required',
      });
    }

    const transportType = body.transport.type as MCPTransportType;
    if (!['stdio', 'http', 'websocket', 'sse'].includes(transportType)) {
      throw createError({
        statusCode: 400,
        statusMessage: 'Invalid transport type. Must be one of: stdio, http, websocket, sse',
      });
    }

    // Validate transport-specific fields
    if (transportType === 'stdio' && !body.transport.command) {
      throw createError({
        statusCode: 400,
        statusMessage: 'Command is required for stdio transport',
      });
    }

    if ((transportType === 'http' || transportType === 'websocket' || transportType === 'sse') && !body.transport.url) {
      throw createError({
        statusCode: 400,
        statusMessage: 'URL is required for HTTP/WebSocket/SSE transport',
      });
    }

    // Build server configuration
    const config: MCPServerConfig = {
      id: body.id,
      name: body.name,
      description: body.description,
      transport: {
        type: transportType,
        command: body.transport.command,
        args: body.transport.args,
        env: body.transport.env,
        cwd: body.transport.cwd,
        url: body.transport.url,
        headers: body.transport.headers,
      },
      enabled: body.enabled ?? true,
      autoConnect: body.autoConnect ?? false,
    };

    // Save configuration
    await upsertMCPServer(storage, config);

    // Auto-connect if enabled
    let status = null;
    if (config.enabled && config.autoConnect) {
      try {
        status = await connectMCPServer(storage, config.id);
      } catch (connectError) {
        console.warn(`[MCP] Auto-connect failed for ${config.id}:`, connectError);
        // Don't fail the request if auto-connect fails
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
      statusMessage: `Failed to add MCP server: ${error instanceof Error ? error.message : String(error)}`,
    });
  }
});
