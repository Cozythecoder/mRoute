import { describe, expect, it, vi } from "vitest";

import { MRouteMcpServer, type McpClient } from "../src/index";

function createClient(): McpClient {
  return {
    listProviders: vi.fn(() => [
      { name: "anthropic" as const, available: true },
      { name: "openai" as const, available: false }
    ]),
    listModels: vi.fn(async () => ["anthropic/claude-3-5-sonnet-20241022", "openai/gpt-4o"]),
    chat: vi.fn(async () => ({
      id: "chat_123",
      model: "anthropic/claude-3-5-sonnet-20241022",
      provider: "anthropic",
      content: "hello from mcp",
      usage: {
        promptTokens: 10,
        completionTokens: 20,
        totalTokens: 30
      }
    })),
    initialize: vi.fn(async () => {}),
    shutdown: vi.fn(async () => {})
  };
}

describe("@mroute/mcp", () => {
  it("reports tools during initialization and listing", async () => {
    const server = new MRouteMcpServer(createClient());
    const initialize = await server.handleRequest({
      jsonrpc: "2.0",
      id: 1,
      method: "initialize"
    });
    const tools = await server.handleRequest({
      jsonrpc: "2.0",
      id: 2,
      method: "tools/list"
    });

    expect((initialize?.result as { serverInfo: { name: string } }).serverInfo.name).toBe("mroute-mcp");
    expect((tools?.result as { tools: Array<{ name: string }> }).tools.map((tool) => tool.name)).toContain(
      "list_providers"
    );
  });

  it("lists providers", async () => {
    const client = createClient();
    const server = new MRouteMcpServer(client);
    const response = await server.handleRequest({
      jsonrpc: "2.0",
      id: 5,
      method: "tools/call",
      params: {
        name: "list_providers",
        arguments: {}
      }
    });

    expect(client.listProviders).toHaveBeenCalled();
    expect((response?.result as { content: Array<{ text: string }> }).content[0]?.text).toContain("anthropic");
  });

  it("lists models", async () => {
    const client = createClient();
    const server = new MRouteMcpServer(client);
    const response = await server.handleRequest({
      jsonrpc: "2.0",
      id: 3,
      method: "tools/call",
      params: {
        name: "list_models",
        arguments: {}
      }
    });

    expect(client.listModels).toHaveBeenCalled();
    expect((response?.result as { content: Array<{ text: string }> }).content[0]?.text).toContain("claude-3-5-sonnet");
  });

  it("calls chat_with_model", async () => {
    const server = new MRouteMcpServer(createClient());
    const response = await server.handleRequest({
      jsonrpc: "2.0",
      id: 4,
      method: "tools/call",
      params: {
        name: "chat",
        arguments: {
          prompt: "hello"
        }
      }
    });

    expect((response?.result as { content: Array<{ text: string }> }).content[0]?.text).toContain("hello from mcp");
  });
});
