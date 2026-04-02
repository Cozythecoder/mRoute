/**
 * MCP Manager - High-level API for managing multiple MCP servers
 * Provides server registration, tool discovery, and caching
 */

import { EventEmitter } from "node:events";
import type {
  MCPServerConfig,
  MCPServerStatus,
  MCPTool,
  MCPToolResult,
  MCPResource,
  MCPResourceContent,
  MCPPrompt,
  MCPPromptResult,
  MCPElicitationRequest,
  MCPEventMap,
} from "./types.js";
import { MCPClient } from "./client.js";

export interface MCPManagerOptions {
  configPath?: string;
  requestTimeout?: number;
  autoConnect?: boolean;
}

export class MCPManager extends EventEmitter {
  private client: MCPClient;
  private serverConfigs = new Map<string, MCPServerConfig>();
  private options: MCPManagerOptions;

  constructor(options: MCPManagerOptions = {}) {
    super();
    this.options = options;
    this.client = new MCPClient({ requestTimeout: options.requestTimeout });

    // Forward events from client
    this.client.on("server:connected", (data) => {
      this.emit("server:connected", data);
    });
    this.client.on("server:disconnected", (data) => {
      this.emit("server:disconnected", data);
    });
    this.client.on("server:error", (data) => {
      this.emit("server:error", data);
    });
    this.client.on("tools:changed", (data) => {
      this.emit("tools:changed", data);
    });
    this.client.on("resources:changed", (data) => {
      this.emit("resources:changed", data);
    });
    this.client.on("prompts:changed", (data) => {
      this.emit("prompts:changed", data);
    });
    this.client.on("elicit", (data) => {
      this.emit("elicit", data);
    });
  }

  // ===== SERVER REGISTRY =====

  registerServer(config: MCPServerConfig): void {
    this.serverConfigs.set(config.id, config);
  }

  unregisterServer(serverId: string): void {
    this.serverConfigs.delete(serverId);
  }

  getServerConfig(serverId: string): MCPServerConfig | undefined {
    return this.serverConfigs.get(serverId);
  }

  listServers(): MCPServerConfig[] {
    return Array.from(this.serverConfigs.values());
  }

  // ===== CONNECTION MANAGEMENT =====

  async connectServer(serverId: string): Promise<MCPServerStatus> {
    const config = this.serverConfigs.get(serverId);
    if (!config) {
      throw new Error(`Server ${serverId} not found`);
    }
    return this.client.connectServer(config);
  }

  async disconnectServer(serverId: string): Promise<void> {
    return this.client.disconnectServer(serverId);
  }

  async connectAll(): Promise<MCPServerStatus[]> {
    const results: MCPServerStatus[] = [];
    const configs = Array.from(this.serverConfigs.values());
    for (const config of configs) {
      if (config.enabled && (config.autoConnect ?? true)) {
        try {
          const status = await this.client.connectServer(config);
          results.push(status);
        } catch (error) {
          results.push({
            id: config.id,
            connected: false,
            healthy: false,
            lastError: error instanceof Error ? error.message : String(error),
          });
        }
      }
    }
    return results;
  }

  async disconnectAll(): Promise<void> {
    return this.client.disconnectAll();
  }

  getServerStatus(serverId: string): MCPServerStatus | undefined {
    return this.client.getServerStatus(serverId);
  }

  getAllServerStatuses(): MCPServerStatus[] {
    return this.client.getAllServerStatuses();
  }

  async healthCheck(serverId: string): Promise<boolean> {
    return this.client.healthCheck(serverId);
  }

  async healthCheckAll(): Promise<Array<{ serverId: string; healthy: boolean }>> {
    return this.client.healthCheckAll();
  }

  // ===== TOOL OPERATIONS =====

  async listTools(serverId: string): Promise<MCPTool[]> {
    return this.client.listTools(serverId);
  }

  async listAllTools(): Promise<Array<{ serverId: string; tool: MCPTool }>> {
    return this.client.listAllTools();
  }

  async callTool(
    serverId: string,
    toolName: string,
    args: Record<string, unknown>
  ): Promise<MCPToolResult> {
    return this.client.callTool(serverId, toolName, args);
  }

  async callToolByName(toolName: string, args: Record<string, unknown>): Promise<{
    serverId: string;
    result: MCPToolResult;
  }> {
    // Find server with this tool
    const allTools = await this.client.listAllTools();
    const found = allTools.find(t => t.tool.name === toolName);
    if (!found) {
      throw new Error(`Tool ${toolName} not found`);
    }
    const result = await this.client.callTool(found.serverId, toolName, args);
    return { serverId: found.serverId, result };
  }

  // ===== RESOURCE OPERATIONS =====

  async listResources(serverId: string): Promise<MCPResource[]> {
    return this.client.listResources(serverId);
  }

  async listAllResources(): Promise<Array<{ serverId: string; resource: MCPResource }>> {
    return this.client.listAllResources();
  }

  async readResource(serverId: string, uri: string): Promise<MCPResourceContent[]> {
    return this.client.readResource(serverId, uri);
  }

  // ===== PROMPT OPERATIONS =====

  async listPrompts(serverId: string): Promise<MCPPrompt[]> {
    return this.client.listPrompts(serverId);
  }

  async listAllPrompts(): Promise<Array<{ serverId: string; prompt: MCPPrompt }>> {
    return this.client.listAllPrompts();
  }

  async getPrompt(
    serverId: string,
    name: string,
    args?: Record<string, string>
  ): Promise<MCPPromptResult> {
    return this.client.getPrompt(serverId, name, args);
  }

  // ===== ELICITATION =====

  async handleElicitation(
    serverId: string,
    request: MCPElicitationRequest
  ): Promise<unknown> {
    return this.client.handleElicitation(serverId, request);
  }

  respondToElicitation(requestId: string, value: unknown): void {
    this.client.respondToElicitation(requestId, value);
  }

  // ===== PERSISTENCE =====

  async saveConfig(): Promise<void> {
    if (!this.options.configPath) return;

    const { writeFile } = await import("node:fs/promises");
    const config = {
      servers: Array.from(this.serverConfigs.values()),
    };
    await writeFile(
      this.options.configPath,
      JSON.stringify(config, null, 2),
      "utf8"
    );
  }

  async loadConfig(): Promise<void> {
    if (!this.options.configPath) return;

    try {
      const { readFile } = await import("node:fs/promises");
      const content = await readFile(this.options.configPath, "utf8");
      const config = JSON.parse(content) as { servers: MCPServerConfig[] };

      for (const server of config.servers) {
        this.serverConfigs.set(server.id, server);
      }
    } catch {
      // Config doesn't exist yet
    }
  }

  // ===== CLEANUP =====

  async destroy(): Promise<void> {
    await this.client.disconnectAll();
    this.removeAllListeners();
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
