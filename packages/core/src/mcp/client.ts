/**
 * MCP Client - Manages MCP server connections and provides high-level API
 */

import { EventEmitter } from "node:events";
import type {
  MCPServerConfig,
  MCPServerStatus,
  MCPTool,
  MCPToolCall,
  MCPToolResult,
  MCPResource,
  MCPResourceContent,
  MCPPrompt,
  MCPPromptResult,
  MCPElicitationRequest,
  MCPEventMap,
  MCPMessage,
  MCPTransportConfig,
} from "./types.js";
import { StdioTransport } from "./stdio-transport.js";
import { HttpSseTransport } from "./http-transport.js";
import { WebSocketTransport } from "./websocket-transport.js";
import type { MCPTransport } from "./transport.js";

export class MCPClient extends EventEmitter {
  private servers = new Map<string, MCPServerConnection>();
  private messageId = 0;
  private pendingRequests = new Map<string, {
    resolve: (value: unknown) => void;
    reject: (error: Error) => void;
    timeout: ReturnType<typeof setTimeout>;
  }>();
  private requestTimeout = 30000;

  constructor(options?: { requestTimeout?: number }) {
    super();
    this.requestTimeout = options?.requestTimeout ?? 30000;
  }

  // ===== SERVER MANAGEMENT =====

  async connectServer(config: MCPServerConfig): Promise<MCPServerStatus> {
    if (this.servers.has(config.id)) {
      await this.disconnectServer(config.id);
    }

    const transport = this.createTransport(config.transport);
    const connection = new MCPServerConnection(config, transport, this);

    this.servers.set(config.id, connection);

    try {
      await connection.connect();
      this.emit("server:connected", { serverId: config.id });
      return connection.getStatus();
    } catch (error) {
      this.servers.delete(config.id);
      throw error;
    }
  }

  async disconnectServer(serverId: string): Promise<void> {
    const connection = this.servers.get(serverId);
    if (connection) {
      await connection.disconnect();
      this.servers.delete(serverId);
      this.emit("server:disconnected", { serverId });
    }
  }

  async disconnectAll(): Promise<void> {
    const disconnects = Array.from(this.servers.keys()).map(id =>
      this.disconnectServer(id)
    );
    await Promise.all(disconnects);
  }

  getServerStatus(serverId: string): MCPServerStatus | undefined {
    return this.servers.get(serverId)?.getStatus();
  }

  getAllServerStatuses(): MCPServerStatus[] {
    return Array.from(this.servers.values()).map(conn => conn.getStatus());
  }

  isServerConnected(serverId: string): boolean {
    return this.servers.get(serverId)?.isConnected() ?? false;
  }

  // ===== TOOL OPERATIONS =====

  async listTools(serverId: string): Promise<MCPTool[]> {
    const connection = this.getConnectedServer(serverId);
    return connection.listTools();
  }

  async listAllTools(): Promise<Array<{ serverId: string; tool: MCPTool }>> {
    const results: Array<{ serverId: string; tool: MCPTool }> = [];
    const entries = Array.from(this.servers.entries());
    for (const [serverId, connection] of entries) {
      if (connection.isConnected()) {
        const tools = await connection.listTools();
        for (const tool of tools) {
          results.push({ serverId, tool });
        }
      }
    }
    return results;
  }

  async callTool(
    serverId: string,
    toolName: string,
    args: Record<string, unknown>
  ): Promise<MCPToolResult> {
    const connection = this.getConnectedServer(serverId);
    return connection.callTool(toolName, args);
  }

  // ===== RESOURCE OPERATIONS =====

  async listResources(serverId: string): Promise<MCPResource[]> {
    const connection = this.getConnectedServer(serverId);
    return connection.listResources();
  }

  async listAllResources(): Promise<Array<{ serverId: string; resource: MCPResource }>> {
    const results: Array<{ serverId: string; resource: MCPResource }> = [];
    const entries = Array.from(this.servers.entries());
    for (const [serverId, connection] of entries) {
      if (connection.isConnected()) {
        const resources = await connection.listResources();
        for (const resource of resources) {
          results.push({ serverId, resource });
        }
      }
    }
    return results;
  }

  async readResource(serverId: string, uri: string): Promise<MCPResourceContent[]> {
    const connection = this.getConnectedServer(serverId);
    return connection.readResource(uri);
  }

  // ===== PROMPT OPERATIONS =====

  async listPrompts(serverId: string): Promise<MCPPrompt[]> {
    const connection = this.getConnectedServer(serverId);
    return connection.listPrompts();
  }

  async listAllPrompts(): Promise<Array<{ serverId: string; prompt: MCPPrompt }>> {
    const results: Array<{ serverId: string; prompt: MCPPrompt }> = [];
    const entries = Array.from(this.servers.entries());
    for (const [serverId, connection] of entries) {
      if (connection.isConnected()) {
        const prompts = await connection.listPrompts();
        for (const prompt of prompts) {
          results.push({ serverId, prompt });
        }
      }
    }
    return results;
  }

  async getPrompt(
    serverId: string,
    name: string,
    args?: Record<string, string>
  ): Promise<MCPPromptResult> {
    const connection = this.getConnectedServer(serverId);
    return connection.getPrompt(name, args);
  }

  // ===== ELICITATION =====

  async handleElicitation(
    serverId: string,
    request: MCPElicitationRequest
  ): Promise<unknown> {
    this.emit("elicit", { serverId, request });
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        reject(new Error("Elicitation timeout"));
      }, this.requestTimeout);

      const handler = (response: { requestId: string; value: unknown }) => {
        if (response.requestId === request.id) {
          clearTimeout(timeout);
          this.off("elicit_response", handler as (response: unknown) => void);
          resolve(response.value);
        }
      };

      this.on("elicit_response", handler as (response: unknown) => void);
    });
  }

  respondToElicitation(requestId: string, value: unknown): void {
    this.emit("elicit_response", { requestId, value });
  }

  // ===== HEALTH CHECK =====

  async healthCheck(serverId: string): Promise<boolean> {
    const connection = this.getConnectedServer(serverId);
    return connection.healthCheck();
  }

  async healthCheckAll(): Promise<Array<{ serverId: string; healthy: boolean }>> {
    const results: Array<{ serverId: string; healthy: boolean }> = [];
    const entries = Array.from(this.servers.entries());
    for (const [serverId, connection] of entries) {
      if (connection.isConnected()) {
        try {
          const healthy = await connection.healthCheck();
          results.push({ serverId, healthy });
        } catch {
          results.push({ serverId, healthy: false });
        }
      }
    }
    return results;
  }

  // ===== INTERNAL METHODS =====

  private createTransport(config: MCPTransportConfig): MCPTransport {
    switch (config.type) {
      case "stdio":
        return new StdioTransport(config);
      case "http":
      case "sse":
        return new HttpSseTransport(config);
      case "websocket":
        return new WebSocketTransport(config);
      default:
        throw new Error(`Unsupported transport type: ${config.type}`);
    }
  }

  private getConnectedServer(serverId: string): MCPServerConnection {
    const connection = this.servers.get(serverId);
    if (!connection) {
      throw new Error(`Server ${serverId} not found`);
    }
    if (!connection.isConnected()) {
      throw new Error(`Server ${serverId} not connected`);
    }
    return connection;
  }

  // Typed event emitters
  emit<K extends keyof MCPEventMap>(event: K, data: MCPEventMap[K]): boolean;
  emit(event: string | symbol, ...args: unknown[]): boolean {
    return super.emit(event, ...args);
  }

  on<K extends keyof MCPEventMap>(
    event: K,
    listener: (data: MCPEventMap[K]) => void
  ): this;
  on(event: string | symbol, listener: (...args: unknown[]) => void): this {
    return super.on(event, listener);
  }

  off<K extends keyof MCPEventMap>(
    event: K,
    listener: (data: MCPEventMap[K]) => void
  ): this;
  off(event: string | symbol, listener: (...args: unknown[]) => void): this {
    return super.off(event, listener);
  }
}

// ===== SERVER CONNECTION =====

class MCPServerConnection extends EventEmitter {
  private config: MCPServerConfig;
  private transport: MCPTransport;
  private client: MCPClient;
  private connected = false;
  private messageId = 0;
  private pendingRequests = new Map<string, {
    resolve: (value: unknown) => void;
    reject: (error: Error) => void;
    timeout: ReturnType<typeof setTimeout>;
  }>();
  private cachedTools: MCPTool[] = [];
  private cachedResources: MCPResource[] = [];
  private cachedPrompts: MCPPrompt[] = [];

  constructor(config: MCPServerConfig, transport: MCPTransport, client: MCPClient) {
    super();
    this.config = config;
    this.transport = transport;
    this.client = client;

    this.transport.on("message", this.handleMessage.bind(this));
    this.transport.on("error", this.handleError.bind(this));
    this.transport.on("disconnected", () => {
      this.connected = false;
    });
  }

  async connect(): Promise<void> {
    await this.transport.connect();

    // Send initialize message
    const initResponse = await this.sendRequest({
      jsonrpc: "2.0",
      id: this.generateId(),
      method: "initialize",
      params: {
        protocolVersion: "2024-11-05",
        capabilities: {
          tools: true,
          resources: true,
          prompts: true,
        },
        clientInfo: {
          name: "mroute-mcp",
          version: "1.0.0",
        },
      },
    });

    this.connected = true;

    // Cache initial data
    await this.refreshCache();
  }

  async disconnect(): Promise<void> {
    // Clear pending requests
    const entries = Array.from(this.pendingRequests.entries());
    for (const [, pending] of entries) {
      clearTimeout(pending.timeout);
      pending.reject(new Error("Connection closed"));
    }
    this.pendingRequests.clear();

    await this.transport.disconnect();
    this.connected = false;
  }

  isConnected(): boolean {
    return this.connected && this.transport.isConnected();
  }

  getStatus(): MCPServerStatus {
    return {
      id: this.config.id,
      connected: this.isConnected(),
      healthy: this.connected,
      version: "1.0.0",
      capabilities: {
        tools: this.cachedTools.length > 0,
        resources: this.cachedResources.length > 0,
        prompts: this.cachedPrompts.length > 0,
      },
    };
  }

  // ===== TOOL OPERATIONS =====

  async listTools(): Promise<MCPTool[]> {
    if (this.cachedTools.length === 0) {
      const response = await this.sendRequest({
        jsonrpc: "2.0",
        id: this.generateId(),
        method: "tools/list",
      }) as { tools: MCPTool[] };
      this.cachedTools = response.tools;
      this.client.emit("tools:changed", { serverId: this.config.id, tools: this.cachedTools });
    }
    return this.cachedTools;
  }

  async callTool(name: string, args: Record<string, unknown>): Promise<MCPToolResult> {
    return this.sendRequest({
      jsonrpc: "2.0",
      id: this.generateId(),
      method: "tools/call",
      params: { name, arguments: args },
    }) as Promise<MCPToolResult>;
  }

  // ===== RESOURCE OPERATIONS =====

  async listResources(): Promise<MCPResource[]> {
    if (this.cachedResources.length === 0) {
      const response = await this.sendRequest({
        jsonrpc: "2.0",
        id: this.generateId(),
        method: "resources/list",
      }) as { resources: MCPResource[] };
      this.cachedResources = response.resources;
      this.client.emit("resources:changed", { serverId: this.config.id, resources: this.cachedResources });
    }
    return this.cachedResources;
  }

  async readResource(uri: string): Promise<MCPResourceContent[]> {
    const response = await this.sendRequest({
      jsonrpc: "2.0",
      id: this.generateId(),
      method: "resources/read",
      params: { uri },
    }) as { contents: MCPResourceContent[] };
    return response.contents;
  }

  // ===== PROMPT OPERATIONS =====

  async listPrompts(): Promise<MCPPrompt[]> {
    if (this.cachedPrompts.length === 0) {
      const response = await this.sendRequest({
        jsonrpc: "2.0",
        id: this.generateId(),
        method: "prompts/list",
      }) as { prompts: MCPPrompt[] };
      this.cachedPrompts = response.prompts;
      this.client.emit("prompts:changed", { serverId: this.config.id, prompts: this.cachedPrompts });
    }
    return this.cachedPrompts;
  }

  async getPrompt(name: string, args?: Record<string, string>): Promise<MCPPromptResult> {
    return this.sendRequest({
      jsonrpc: "2.0",
      id: this.generateId(),
      method: "prompts/get",
      params: { name, arguments: args },
    }) as Promise<MCPPromptResult>;
  }

  // ===== HEALTH CHECK =====

  async healthCheck(): Promise<boolean> {
    try {
      await this.sendRequest({
        jsonrpc: "2.0",
        id: this.generateId(),
        method: "ping",
      }, 5000);
      return true;
    } catch {
      return false;
    }
  }

  // ===== PRIVATE METHODS =====

  private async sendRequest(message: { jsonrpc: "2.0"; id?: string; method: string; params?: unknown }, timeout = 30000): Promise<unknown> {
    const id = message.id ?? this.generateId();
    const fullMessage = { ...message, id } as MCPMessage;

    return new Promise((resolve, reject) => {
      const timeoutHandle = setTimeout(() => {
        this.pendingRequests.delete(String(id));
        reject(new Error("Request timeout"));
      }, timeout);

      this.pendingRequests.set(String(id), {
        resolve,
        reject,
        timeout: timeoutHandle,
      });

      this.transport.send(fullMessage).catch((error) => {
        clearTimeout(timeoutHandle);
        this.pendingRequests.delete(String(id));
        reject(error);
      });
    });
  }

  private handleMessage(message: MCPMessage): void {
    // Handle responses
    if ("id" in message && message.id !== undefined) {
      const pending = this.pendingRequests.get(String(message.id));
      if (pending) {
        clearTimeout(pending.timeout);
        this.pendingRequests.delete(String(message.id));

        if ("error" in message && message.error) {
          pending.reject(new Error(message.error.message));
        } else if ("result" in message) {
          pending.resolve(message.result);
        }
      }
    }

    // Handle server-initiated messages
    if ("method" in message) {
      this.handleServerMessage(message);
    }
  }

  private handleServerMessage(message: MCPMessage): void {
    // Handle notifications from server
    if ("method" in message) {
      const method = message.method as string;
      switch (method) {
        case "notifications/tools/list_changed":
          this.refreshCache();
          break;
        case "notifications/resources/list_changed":
          this.refreshCache();
          break;
        case "notifications/prompts/list_changed":
          this.refreshCache();
          break;
      }
    }
  }

  private handleError(error: Error): void {
    this.client.emit("server:error", { serverId: this.config.id, error });
  }

  private async refreshCache(): Promise<void> {
    try {
      const [tools, resources, prompts] = await Promise.all([
        this.listTools().catch(() => []),
        this.listResources().catch(() => []),
        this.listPrompts().catch(() => []),
      ]);
      this.cachedTools = tools;
      this.cachedResources = resources;
      this.cachedPrompts = prompts;
    } catch (error) {
      // Cache refresh failed, but connection is still valid
    }
  }

  private generateId(): string {
    return `${this.config.id}-${++this.messageId}`;
  }
}
