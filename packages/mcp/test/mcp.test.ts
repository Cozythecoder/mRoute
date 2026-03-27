import { describe, expect, it, vi } from "vitest";
import type { NormalizedModel, ProviderCatalogEntry } from "mroute";

import { MRouteMcpServer } from "../src/index";

const groqProvider: ProviderCatalogEntry = {
  id: "groq",
  modelsDevProviderId: "groq",
  name: "Groq",
  description: "Fast free inference",
  freeTierKind: "ongoing_free",
  discoveryMode: "catalog",
  chatSupported: true,
  modelIdFormat: "provider/model",
  apiKeyEnvVars: ["GROQ_API_KEY"],
  documentationUrls: ["https://console.groq.com/docs/rate-limits"],
  notes: ["free plan"]
};

const freeModel: NormalizedModel = {
  id: "mroute/free-model:free",
  routeId: "openrouter/mroute/free-model:free",
  provider: "openrouter",
  name: "Free Model",
  contextLength: 32768,
  inputModalities: ["text"],
  outputModalities: ["text"],
  supportedParameters: ["tools"],
  pricing: { prompt: "0", completion: "0" },
  isFree: true,
  isRouterFallback: false,
  raw: { id: "mroute/free-model:free", name: "Free Model" }
};

function createClient() {
  return {
    listProviders: vi.fn(async () => [groqProvider]),
    listModels: vi.fn(async () => [freeModel]),
    listFreeModels: vi.fn(async () => [freeModel]),
    pickModel: vi.fn(async () => freeModel),
    getCacheStatus: vi.fn(() => ({
      backend: "memory" as const,
      enabled: true,
      namespace: "mroute",
      ttlMs: 300000
    })),
    listScenarioProjects: vi.fn(async () => []),
    createScenarioProject: vi.fn(async () => ({
      id: "scenario_1",
      title: "Scenario",
      requirement: "Predict the outcome.",
      createdAt: "2026-03-27T00:00:00.000Z",
      updatedAt: "2026-03-27T00:00:00.000Z",
      status: "draft" as const,
      seeds: [],
      entities: [],
      personas: [],
      graphEdges: []
    })),
    buildScenarioWorld: vi.fn(async () => ({
      id: "scenario_1",
      title: "Scenario",
      requirement: "Predict the outcome.",
      createdAt: "2026-03-27T00:00:00.000Z",
      updatedAt: "2026-03-27T00:00:00.000Z",
      status: "world_built" as const,
      seeds: [],
      entities: [],
      personas: [],
      graphEdges: []
    })),
    runScenario: vi.fn(async () => ({
      id: "run_1",
      projectId: "scenario_1",
      title: "Scenario Run",
      createdAt: "2026-03-27T00:00:00.000Z",
      updatedAt: "2026-03-27T00:00:00.000Z",
      rounds: [],
      status: "completed" as const,
      totalRounds: 4
    })),
    generateScenarioReport: vi.fn(async () => ({
      id: "report_1",
      projectId: "scenario_1",
      runId: "run_1",
      createdAt: "2026-03-27T00:00:00.000Z",
      executiveSummary: "summary",
      outcomes: [],
      risks: [],
      opportunities: [],
      markdown: "# report"
    })),
    chatWithScenarioPersona: vi.fn(async () => "persona reply"),
    chat: vi.fn(async () => ({
      id: "chat_123",
      model: "mroute/free-model:free",
      choices: [
        {
          index: 0,
          message: {
            role: "assistant",
            content: "hello from mcp"
          }
        }
      ]
    }))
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
      "list_free_models"
    );
  });

  it("lists free providers", async () => {
    const client = createClient();
    const server = new MRouteMcpServer(client);
    const response = await server.handleRequest({
      jsonrpc: "2.0",
      id: 5,
      method: "tools/call",
      params: {
        name: "list_free_providers",
        arguments: {}
      }
    });

    expect(client.listProviders).toHaveBeenCalledWith({ executableOnly: true });
    expect((response?.result as { content: Array<{ text: string }> }).content[0]?.text).toContain("\"id\": \"groq\"");
  });

  it("calls the pick tool", async () => {
    const client = createClient();
    const server = new MRouteMcpServer(client);
    const response = await server.handleRequest({
      jsonrpc: "2.0",
      id: 3,
      method: "tools/call",
      params: {
        name: "pick_best_model",
        arguments: {
          modality: "vision",
          tools: true
        }
      }
    });

    expect(client.pickModel).toHaveBeenCalledWith({
      modality: "vision",
      tools: true
    });
    expect((response?.result as { content: Array<{ text: string }> }).content[0]?.text).toContain("mroute/free-model:free");
  });

  it("calls chat_with_model", async () => {
    const server = new MRouteMcpServer(createClient());
    const response = await server.handleRequest({
      jsonrpc: "2.0",
      id: 4,
      method: "tools/call",
      params: {
        name: "chat_with_model",
        arguments: {
          prompt: "hello"
        }
      }
    });

    expect((response?.result as { content: Array<{ text: string }> }).content[0]?.text).toContain("hello from mcp");
  });

  it("creates a scenario through MCP", async () => {
    const server = new MRouteMcpServer(createClient());
    const response = await server.handleRequest({
      jsonrpc: "2.0",
      id: 6,
      method: "tools/call",
      params: {
        name: "create_scenario",
        arguments: {
          title: "Scenario",
          requirement: "Predict the outcome.",
          seed: "Seed material"
        }
      }
    });

    expect((response?.result as { content: Array<{ text: string }> }).content[0]?.text).toContain("\"scenario_1\"");
  });
});
