/**
 * MCP Resource Read API - POST /api/mcp/resources/read
 * Read a specific resource from an MCP server
 */

import { readMCPResource, getMCPClient } from '~/server/utils/mcp';

export default defineEventHandler(async (event) => {
  try {
    const body = await readBody(event);

    // Validate required fields
    if (!body.serverId || typeof body.serverId !== 'string') {
      throw createError({
        statusCode: 400,
        statusMessage: 'Server ID is required',
      });
    }

    if (!body.uri || typeof body.uri !== 'string') {
      throw createError({
        statusCode: 400,
        statusMessage: 'Resource URI is required',
      });
    }

    const { serverId, uri } = body;
    const client = getMCPClient();

    // Verify server is connected
    if (!client.isServerConnected(serverId)) {
      throw createError({
        statusCode: 503,
        statusMessage: `Server ${serverId} is not connected`,
      });
    }

    // Read the resource
    const contents = await readMCPResource(serverId, uri);

    return {
      success: true,
      contents,
      serverId,
      uri,
      readAt: new Date().toISOString(),
    };
  } catch (error) {
    throw createError({
      statusCode: error instanceof Error && 'statusCode' in error
        ? (error as { statusCode: number }).statusCode
        : 500,
      statusMessage: `Failed to read resource: ${error instanceof Error ? error.message : String(error)}`,
    });
  }
});
