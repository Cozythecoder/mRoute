/**
 * MCP Server-side Client for Nitro
 * Real MCP protocol implementation with connection management
 */

import { MCPClient } from '@mroute/core';
import type {
  MCPServerConfig,
  MCPServerStatus,
  MCPTool,
  MCPToolResult,
  MCPResource,
  MCPResourceContent,
} from '@mroute/core';

// In-memory store for active connections (per-request in Nitro)
let mcpClient: MCPClient | null = null;

/**
 * Get or create the MCP client singleton
 */
export function getMCPClient(): MCPClient {
  if (!mcpClient) {
    mcpClient = new MCPClient({
      requestTimeout: 30000,
    });

    // Set up event handlers
    mcpClient.on('server:connected', ({ serverId }) => {
      console.log(`[MCP] Server connected: ${serverId}`);
    });

    mcpClient.on('server:disconnected', ({ serverId }) => {
      console.log(`[MCP] Server disconnected: ${serverId}`);
    });

    mcpClient.on('server:error', ({ serverId, error }) => {
      console.error(`[MCP] Server error (${serverId}):`, error.message);
    });
  }

  return mcpClient;
}

/**
 * Storage key for MCP server configurations
 */
const MCP_SERVERS_KEY = 'mcp:servers';

/**
 * Load all MCP server configurations from storage
 */
export async function loadMCPServers(storage: any): Promise<MCPServerConfig[]> {
  try {
    const servers = await storage.getItem(MCP_SERVERS_KEY);
    return servers || [];
  } catch (error) {
    console.error('[MCP] Failed to load server configs:', error);
    return [];
  }
}

/**
 * Save MCP server configurations to storage
 */
export async function saveMCPServers(storage: any, servers: MCPServerConfig[]): Promise<void> {
  try {
    await storage.setItem(MCP_SERVERS_KEY, servers);
  } catch (error) {
    console.error('[MCP] Failed to save server configs:', error);
    throw new Error('Failed to save MCP server configurations');
  }
}

/**
 * Get a single server configuration by ID
 */
export async function getMCPServer(storage: any, serverId: string): Promise<MCPServerConfig | null> {
  const servers = await loadMCPServers(storage);
  return servers.find(s => s.id === serverId) || null;
}

/**
 * Add or update a server configuration
 */
export async function upsertMCPServer(storage: any, config: MCPServerConfig): Promise<void> {
  const servers = await loadMCPServers(storage);
  const existingIndex = servers.findIndex(s => s.id === config.id);

  if (existingIndex >= 0) {
    servers[existingIndex] = config;
  } else {
    servers.push(config);
  }

  await saveMCPServers(storage, servers);
}

/**
 * Remove a server configuration
 */
export async function removeMCPServer(storage: any, serverId: string): Promise<boolean> {
  const servers = await loadMCPServers(storage);
  const filtered = servers.filter(s => s.id !== serverId);

  if (filtered.length === servers.length) {
    return false; // Not found
  }

  await saveMCPServers(storage, filtered);
  return true;
}

/**
 * Connect to an MCP server using stored configuration
 */
export async function connectMCPServer(storage: any, serverId: string): Promise<MCPServerStatus> {
  const client = getMCPClient();
  const config = await getMCPServer(storage, serverId);

  if (!config) {
    throw new Error(`Server configuration not found: ${serverId}`);
  }

  if (!config.enabled) {
    throw new Error(`Server is disabled: ${serverId}`);
  }

  // Disconnect first if already connected
  if (client.isServerConnected(serverId)) {
    await client.disconnectServer(serverId);
  }

  // Connect with the stored configuration
  const status = await client.connectServer(config);
  return status;
}

/**
 * Disconnect from an MCP server
 */
export async function disconnectMCPServer(serverId: string): Promise<void> {
  const client = getMCPClient();
  await client.disconnectServer(serverId);
}

/**
 * Get status of all configured servers (including disconnected ones)
 */
export async function getAllServerStatuses(storage: any): Promise<MCPServerStatus[]> {
  const client = getMCPClient();
  const configs = await loadMCPServers(storage);
  const connectedStatuses = client.getAllServerStatuses();

  // Merge connected status with all configured servers
  return configs.map(config => {
    const connectedStatus = connectedStatuses.find(s => s.id === config.id);
    return connectedStatus || {
      id: config.id,
      connected: false,
      healthy: false,
      version: undefined,
      capabilities: {
        tools: false,
        resources: false,
        prompts: false,
      },
    };
  });
}

/**
 * List all tools from all connected servers
 */
export async function listAllMCPTools(): Promise<Array<{ serverId: string; tool: MCPTool }>> {
  const client = getMCPClient();
  return client.listAllTools();
}

/**
 * Execute a tool on a specific server
 */
export async function executeMCPTool(
  serverId: string,
  toolName: string,
  args: Record<string, unknown>
): Promise<MCPToolResult> {
  const client = getMCPClient();
  return client.callTool(serverId, toolName, args);
}

/**
 * List all resources from all connected servers
 */
export async function listAllMCPResources(): Promise<Array<{ serverId: string; resource: MCPResource }>> {
  const client = getMCPClient();
  return client.listAllResources();
}

/**
 * Read a resource from a specific server
 */
export async function readMCPResource(serverId: string, uri: string): Promise<MCPResourceContent[]> {
  const client = getMCPClient();
  return client.readResource(serverId, uri);
}

/**
 * Health check a specific server
 */
export async function healthCheckMCPServer(serverId: string): Promise<boolean> {
  const client = getMCPClient();
  return client.healthCheck(serverId);
}

/**
 * Initialize MCP client with auto-connect for enabled servers
 */
export async function initializeMCPClient(storage: any): Promise<void> {
  const servers = await loadMCPServers(storage);
  const client = getMCPClient();

  // Auto-connect to servers marked for auto-connect
  for (const server of servers) {
    if (server.enabled && server.autoConnect) {
      try {
        await client.connectServer(server);
        console.log(`[MCP] Auto-connected to server: ${server.id}`);
      } catch (error) {
        console.error(`[MCP] Failed to auto-connect to ${server.id}:`, error);
      }
    }
  }
}

/**
 * Shutdown all MCP connections gracefully
 */
export async function shutdownMCPClient(): Promise<void> {
  if (mcpClient) {
    await mcpClient.disconnectAll();
    mcpClient = null;
  }
}
