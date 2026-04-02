/**
 * MCP API Routes - RESTful API for Model Context Protocol
 * Provides endpoints for server management, tools, resources, and authentication
 */

import type { Server, IncomingMessage, ServerResponse } from "node:http";
import type { MCPManager, MCPServerConfig, MCPOAuthState } from "@mroute/core";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
let MCPManagerClass: typeof MCPManager;

try {
  MCPManagerClass = require("@mroute/core").MCPManager;
} catch {
  // Fallback for when @mroute/core isn't built yet
  MCPManagerClass = class MockMCPManager {
    async loadConfig() {}
    async saveConfig() {}
    registerServer() {}
    unregisterServer() {}
    listServers() { return []; }
    getServerConfig() { return undefined; }
    async connectServer() { return { id: "", connected: false, healthy: false }; }
    async disconnectServer() {}
    async disconnectAll() {}
    getAllServerStatuses() { return []; }
    async healthCheck() { return false; }
    async healthCheckAll() { return []; }
    async listTools() { return []; }
    async listAllTools() { return []; }
    async callTool() { return { content: [] }; }
    async callToolByName() { return { serverId: "", result: { content: [] } }; }
    async listResources() { return []; }
    async listAllResources() { return []; }
    async readResource() { return []; }
    async listPrompts() { return []; }
    async listAllPrompts() { return []; }
    async getPrompt() { return { messages: [] }; }
    respondToElicitation() {}
    on() { return this; }
    off() { return this; }
    removeAllListeners() {}
    async destroy() {}
  } as unknown as typeof MCPManager;
}

// Store MCP manager instance
let mcpManager: MCPManager | null = null;
let oauthStates = new Map<string, MCPOAuthState>();

export interface MCPAPIOptions {
  configPath?: string;
  requestTimeout?: number;
}

export async function getMCPManager(options: MCPAPIOptions = {}): Promise<MCPManager> {
  if (!mcpManager) {
    mcpManager = new MCPManagerClass({
      configPath: options.configPath ?? ".mroute/mcp.json",
      requestTimeout: options.requestTimeout ?? 30000,
    });
    await mcpManager.loadConfig();
  }
  return mcpManager;
}

export async function destroyMCPManager(): Promise<void> {
  if (mcpManager) {
    await mcpManager.destroy();
    mcpManager = null;
  }
  oauthStates.clear();
}

// JSON response helper
function jsonResponse(res: ServerResponse, status: number, data: unknown): void {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(data));
}

// Parse request body
async function parseBody(req: IncomingMessage): Promise<unknown> {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk.toString();
    });
    req.on("end", () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch (error) {
        reject(error);
      }
    });
    req.on("error", reject);
  });
}

// URL pattern matcher
function matchPattern(url: string, pattern: string): { matched: boolean; params?: Record<string, string> } {
  const patternParts = pattern.split("/");
  const urlParts = url.split("/");

  if (patternParts.length !== urlParts.length) {
    return { matched: false };
  }

  const params: Record<string, string> = {};

  for (let i = 0; i < patternParts.length; i++) {
    const patternPart = patternParts[i];
    const urlPart = urlParts[i];

    if (!patternPart || !urlPart) {
      return { matched: false };
    }

    if (patternPart.startsWith(":")) {
      params[patternPart.slice(1)] = decodeURIComponent(urlPart);
    } else if (patternPart !== urlPart) {
      return { matched: false };
    }
  }

  return { matched: true, params };
}

// Main MCP route handler
export async function handleMCPRoutes(
  req: IncomingMessage,
  res: ServerResponse
): Promise<boolean> {
  const url = req.url ?? "/";
  const method = req.method ?? "GET";

  // Only handle /api/mcp/* routes
  if (!url.startsWith("/api/mcp")) {
    return false;
  }

  try {
    const manager = await getMCPManager();

    // ===== SERVER MANAGEMENT =====

    // GET /api/mcp/servers - List all servers
    if (url === "/api/mcp/servers" && method === "GET") {
      const servers = manager.listServers();
      const statuses = manager.getAllServerStatuses();
      jsonResponse(res, 200, {
        servers: servers.map(server => ({
          ...server,
          status: statuses.find(s => s.id === server.id) ?? {
            id: server.id,
            connected: false,
            healthy: false,
          },
        })),
      });
      return true;
    }

    // POST /api/mcp/servers - Add a server
    if (url === "/api/mcp/servers" && method === "POST") {
      const body = await parseBody(req) as MCPServerConfig;
      manager.registerServer(body);
      await manager.saveConfig();
      jsonResponse(res, 201, { success: true, server: body });
      return true;
    }

    // DELETE /api/mcp/servers/:id - Remove a server
    const deleteMatch = matchPattern(url, "/api/mcp/servers/:id");
    if (deleteMatch.matched && method === "DELETE") {
      const { id } = deleteMatch.params!;
      if (!id) {
        jsonResponse(res, 400, { error: "Server ID is required" });
        return true;
      }
      await manager.disconnectServer(id);
      manager.unregisterServer(id);
      await manager.saveConfig();
      jsonResponse(res, 200, { success: true, id });
      return true;
    }

    // POST /api/mcp/servers/:id/connect - Connect to a server
    const connectMatch = matchPattern(url, "/api/mcp/servers/:id/connect");
    if (connectMatch.matched && method === "POST") {
      const { id } = connectMatch.params!;
      if (!id) {
        jsonResponse(res, 400, { error: "Server ID is required" });
        return true;
      }
      const status = await manager.connectServer(id);
      jsonResponse(res, 200, { success: true, status });
      return true;
    }

    // POST /api/mcp/servers/:id/disconnect - Disconnect from a server
    const disconnectMatch = matchPattern(url, "/api/mcp/servers/:id/disconnect");
    if (disconnectMatch.matched && method === "POST") {
      const { id } = disconnectMatch.params!;
      if (!id) {
        jsonResponse(res, 400, { error: "Server ID is required" });
        return true;
      }
      await manager.disconnectServer(id);
      jsonResponse(res, 200, { success: true, id });
      return true;
    }

    // POST /api/mcp/servers/:id/test - Test connection
    const testMatch = matchPattern(url, "/api/mcp/servers/:id/test");
    if (testMatch.matched && method === "POST") {
      const { id } = testMatch.params!;
      if (!id) {
        jsonResponse(res, 400, { error: "Server ID is required" });
        return true;
      }
      try {
        const healthy = await manager.healthCheck(id);
        jsonResponse(res, 200, { success: true, healthy, id });
      } catch (error) {
        jsonResponse(res, 200, {
          success: false,
          healthy: false,
          id,
          error: error instanceof Error ? error.message : String(error),
        });
      }
      return true;
    }

    // ===== TOOL OPERATIONS =====

    // GET /api/mcp/tools - List all tools from all servers
    if (url === "/api/mcp/tools" && method === "GET") {
      const query = new URL(url, "http://localhost").searchParams;
      const serverId = query.get("serverId");

      if (serverId) {
        const tools = await manager.listTools(serverId);
        jsonResponse(res, 200, { serverId, tools });
      } else {
        const tools = await manager.listAllTools();
        jsonResponse(res, 200, { tools });
      }
      return true;
    }

    // POST /api/mcp/tools/:name/execute - Execute a tool
    const executeMatch = matchPattern(url, "/api/mcp/tools/:name/execute");
    if (executeMatch.matched && method === "POST") {
      const { name } = executeMatch.params!;
      if (!name) {
        jsonResponse(res, 400, { error: "Tool name is required" });
        return true;
      }
      const body = await parseBody(req) as {
        serverId?: string;
        arguments?: Record<string, unknown>;
      };

      let result;
      if (body.serverId) {
        result = await manager.callTool(body.serverId, name, body.arguments ?? {});
      } else {
        const execResult = await manager.callToolByName(name, body.arguments ?? {});
        result = execResult.result;
      }

      jsonResponse(res, 200, { success: true, result });
      return true;
    }

    // ===== RESOURCE OPERATIONS =====

    // GET /api/mcp/resources - List all resources
    if (url === "/api/mcp/resources" && method === "GET") {
      const query = new URL(url, "http://localhost").searchParams;
      const serverId = query.get("serverId");

      if (serverId) {
        const resources = await manager.listResources(serverId);
        jsonResponse(res, 200, { serverId, resources });
      } else {
        const resources = await manager.listAllResources();
        jsonResponse(res, 200, { resources });
      }
      return true;
    }

    // GET /api/mcp/resources/:uri - Read a resource
    const resourceMatch = matchPattern(url, "/api/mcp/resources/:uri");
    if (resourceMatch.matched && method === "GET") {
      const { uri } = resourceMatch.params!;
      if (!uri) {
        jsonResponse(res, 400, { error: "Resource URI is required" });
        return true;
      }
      const query = new URL(url, "http://localhost").searchParams;
      const serverId = query.get("serverId");

      if (!serverId) {
        jsonResponse(res, 400, { error: "serverId query parameter required" });
        return true;
      }

      const contents = await manager.readResource(serverId, decodeURIComponent(uri));
      jsonResponse(res, 200, { serverId, uri: decodeURIComponent(uri), contents });
      return true;
    }

    // ===== PROMPT OPERATIONS =====

    // GET /api/mcp/prompts - List all prompts
    if (url === "/api/mcp/prompts" && method === "GET") {
      const query = new URL(url, "http://localhost").searchParams;
      const serverId = query.get("serverId");

      if (serverId) {
        const prompts = await manager.listPrompts(serverId);
        jsonResponse(res, 200, { serverId, prompts });
      } else {
        const prompts = await manager.listAllPrompts();
        jsonResponse(res, 200, { prompts });
      }
      return true;
    }

    // POST /api/mcp/prompts/:name/get - Get a prompt
    const promptMatch = matchPattern(url, "/api/mcp/prompts/:name/get");
    if (promptMatch.matched && method === "POST") {
      const { name } = promptMatch.params!;
      if (!name) {
        jsonResponse(res, 400, { error: "Prompt name is required" });
        return true;
      }
      const body = await parseBody(req) as {
        serverId: string;
        arguments?: Record<string, string>;
      };

      if (!body.serverId) {
        jsonResponse(res, 400, { error: "serverId required" });
        return true;
      }

      const result = await manager.getPrompt(body.serverId, name, body.arguments);
      jsonResponse(res, 200, { success: true, result });
      return true;
    }

    // ===== ELICITATION =====

    // POST /api/mcp/elicit/:requestId/respond - Respond to elicitation
    const elicitMatch = matchPattern(url, "/api/mcp/elicit/:requestId/respond");
    if (elicitMatch.matched && method === "POST") {
      const { requestId } = elicitMatch.params!;
      if (!requestId) {
        jsonResponse(res, 400, { error: "Request ID is required" });
        return true;
      }
      const body = await parseBody(req) as { value: unknown };
      manager.respondToElicitation(requestId, body.value);
      jsonResponse(res, 200, { success: true });
      return true;
    }

    // ===== AUTHENTICATION =====

    // GET /api/mcp/auth/:serverId/initiate - Initiate OAuth flow
    const authInitMatch = matchPattern(url, "/api/mcp/auth/:serverId/initiate");
    if (authInitMatch.matched && method === "GET") {
      const { serverId } = authInitMatch.params!;
      if (!serverId) {
        jsonResponse(res, 400, { error: "Server ID is required" });
        return true;
      }
      const serverConfig = manager.getServerConfig(serverId);

      if (!serverConfig?.auth) {
        jsonResponse(res, 400, { error: "Server has no auth configuration" });
        return true;
      }

      const { authorizationUrl, clientId, redirectUri, scope } = serverConfig.auth;

      if (!authorizationUrl || !clientId) {
        jsonResponse(res, 400, { error: "Invalid OAuth configuration" });
        return true;
      }

      // Generate state
      const state = crypto.randomUUID();
      oauthStates.set(state, {
        serverId,
        state,
        redirectUri: redirectUri ?? "",
        createdAt: new Date(),
      });

      // Build authorization URL
      const authUrl = new URL(authorizationUrl);
      authUrl.searchParams.set("client_id", clientId);
      authUrl.searchParams.set("response_type", "code");
      authUrl.searchParams.set("state", state);
      if (redirectUri) authUrl.searchParams.set("redirect_uri", redirectUri);
      if (scope) authUrl.searchParams.set("scope", scope);

      jsonResponse(res, 200, {
        success: true,
        authUrl: authUrl.toString(),
        state,
      });
      return true;
    }

    // POST /api/mcp/auth/callback - OAuth callback
    if (url === "/api/mcp/auth/callback" && method === "POST") {
      const body = await parseBody(req) as {
        code: string;
        state: string;
      };

      const oauthState = oauthStates.get(body.state);
      if (!oauthState) {
        jsonResponse(res, 400, { error: "Invalid state" });
        return true;
      }

      oauthStates.delete(body.state);

      const serverConfig = manager.getServerConfig(oauthState.serverId);
      if (!serverConfig?.auth?.tokenUrl) {
        jsonResponse(res, 400, { error: "No token URL configured" });
        return true;
      }

      // Exchange code for token
      const tokenResponse = await fetch(serverConfig.auth.tokenUrl, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          grant_type: "authorization_code",
          code: body.code,
          client_id: serverConfig.auth.clientId ?? "",
          client_secret: serverConfig.auth.clientSecret ?? "",
          redirect_uri: oauthState.redirectUri,
        }),
      });

      if (!tokenResponse.ok) {
        const error = await tokenResponse.text();
        jsonResponse(res, 400, { error: `Token exchange failed: ${error}` });
        return true;
      }

      const tokens = await tokenResponse.json();
      jsonResponse(res, 200, {
        success: true,
        serverId: oauthState.serverId,
        tokens,
      });
      return true;
    }

    // POST /api/mcp/auth/:serverId/token - Set access token
    const tokenMatch = matchPattern(url, "/api/mcp/auth/:serverId/token");
    if (tokenMatch.matched && method === "POST") {
      const { serverId } = tokenMatch.params!;
      if (!serverId) {
        jsonResponse(res, 400, { error: "Server ID is required" });
        return true;
      }
      const body = await parseBody(req) as {
        accessToken: string;
        refreshToken?: string;
        expiresAt?: string;
      };

      // Update server config with token
      const config = manager.getServerConfig(serverId);
      if (config) {
        config.auth = {
          ...config.auth,
          type: "bearer",
        };
        config.transport.headers = {
          ...config.transport.headers,
          "Authorization": `Bearer ${body.accessToken}`,
        };
        await manager.saveConfig();
      }

      jsonResponse(res, 200, { success: true });
      return true;
    }

    // ===== HEALTH CHECK =====

    // GET /api/mcp/health - Health check all servers
    if (url === "/api/mcp/health" && method === "GET") {
      const results = await manager.healthCheckAll();
      jsonResponse(res, 200, { results });
      return true;
    }

    // Route not found
    jsonResponse(res, 404, { error: "MCP API endpoint not found" });
    return true;

  } catch (error) {
    jsonResponse(res, 500, {
      error: error instanceof Error ? error.message : "Internal server error",
    });
    return true;
  }
}

// Set up event handlers for SSE streaming
export function setupMCPEvents(manager: MCPManager, req: IncomingMessage, res: ServerResponse): void {
  res.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache",
    "Connection": "keep-alive",
  });

  const sendEvent = (event: string, data: unknown) => {
    res.write(`event: ${event}\n`);
    res.write(`data: ${JSON.stringify(data)}\n\n`);
  };

  const listeners: Array<{ event: string; handler: (data: unknown) => void }> = [];

  const onConnected = (data: unknown) => sendEvent("server:connected", data);
  const onDisconnected = (data: unknown) => sendEvent("server:disconnected", data);
  const onError = (data: unknown) => sendEvent("server:error", data);
  const onToolsChanged = (data: unknown) => sendEvent("tools:changed", data);
  const onResourcesChanged = (data: unknown) => sendEvent("resources:changed", data);
  const onPromptsChanged = (data: unknown) => sendEvent("prompts:changed", data);
  const onElicit = (data: unknown) => sendEvent("elicit", data);

  manager.on("server:connected", onConnected);
  manager.on("server:disconnected", onDisconnected);
  manager.on("server:error", onError);
  manager.on("tools:changed", onToolsChanged);
  manager.on("resources:changed", onResourcesChanged);
  manager.on("prompts:changed", onPromptsChanged);
  manager.on("elicit", onElicit);

  req.on("close", () => {
    manager.off("server:connected", onConnected);
    manager.off("server:disconnected", onDisconnected);
    manager.off("server:error", onError);
    manager.off("tools:changed", onToolsChanged);
    manager.off("resources:changed", onResourcesChanged);
    manager.off("prompts:changed", onPromptsChanged);
    manager.off("elicit", onElicit);
  });
}
