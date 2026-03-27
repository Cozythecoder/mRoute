import { describe, expect, it, vi } from "vitest";
import type { NormalizedModel, ProviderCatalogEntry } from "mroute";

import { routeApiRequest, type ApiClient } from "../src/index";

const openrouterProvider: ProviderCatalogEntry = {
  id: "openrouter",
  modelsDevProviderId: "openrouter",
  name: "OpenRouter",
  description: "Live free discovery",
  freeTierKind: "ongoing_free",
  discoveryMode: "live",
  chatSupported: true,
  modelIdFormat: "provider/model",
  apiKeyEnvVars: ["OPENROUTER_API_KEY"],
  documentationUrls: ["https://openrouter.ai/docs/api-reference/overview"],
  notes: ["live discovery"]
};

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
  id: "qwen/qwen3-32b",
  routeId: "groq/qwen/qwen3-32b",
  provider: "groq",
  name: "Qwen 3 32B",
  contextLength: 32768,
  inputModalities: ["text"],
  outputModalities: ["text"],
  supportedParameters: ["tools"],
  pricing: { prompt: "0", completion: "0" },
  isFree: true,
  isRouterFallback: false,
  raw: { id: "qwen/qwen3-32b", name: "Qwen 3 32B" }
};

function createClient(): ApiClient {
  return {
    listProviders: vi.fn(async () => [openrouterProvider, groqProvider]),
    listModels: vi.fn(async () => [freeModel]),
    listFreeModels: vi.fn(async () => [freeModel]),
    pickModel: vi.fn(async () => freeModel),
    getCacheStatus: vi.fn(() => ({
      backend: "memory" as const,
      enabled: true,
      namespace: "mroute",
      ttlMs: 300000
    })),
    getRuntimePaths: vi.fn(() => ({
      configPath: "/tmp/mroute.json",
      stateRoot: "/tmp/mroute-state",
      sessionsRoot: "/tmp/mroute-state/sessions",
      registryPath: "/tmp/mroute-state/registry.json",
      credentialsPath: "/tmp/mroute-state/credentials.json",
      mediaRoot: "/tmp/mroute-state/media",
      securityPolicyPath: "/tmp/mroute-state/security-policy.json"
    })),
    listAgents: vi.fn(async () => [{ id: "main", name: "Main" }]),
    listCommands: vi.fn(async () => [{ name: "plan", prompt: "Create a plan." }]),
    listPermissions: vi.fn(async () => [{ id: "network-egress", effect: "ask" as const, scope: "network" as const, match: "*" }]),
    createSession: vi.fn(async () => ({
      id: "session_1",
      title: "Main Session",
      agentId: "main",
      status: "idle" as const,
      createdAt: "2026-03-27T00:00:00.000Z",
      updatedAt: "2026-03-27T00:00:00.000Z",
      messages: [],
      events: [],
      attachments: []
    })),
    listSessions: vi.fn(async () => [
      {
        id: "session_1",
        title: "Main Session",
        agentId: "main",
        status: "idle" as const,
        createdAt: "2026-03-27T00:00:00.000Z",
        updatedAt: "2026-03-27T00:00:00.000Z",
        messages: [],
        events: [],
        attachments: []
      }
    ]),
    getSession: vi.fn(async (sessionId: string) =>
      sessionId === "session_1"
        ? {
            id: "session_1",
            title: "Main Session",
            agentId: "main",
            status: "idle" as const,
            createdAt: "2026-03-27T00:00:00.000Z",
            updatedAt: "2026-03-27T00:00:00.000Z",
            messages: [],
            events: [],
            attachments: []
          }
        : undefined
    ),
    sendSessionMessage: vi.fn(async () => ({
      session: {
        id: "session_1",
        title: "Main Session",
        agentId: "main",
        status: "idle" as const,
        createdAt: "2026-03-27T00:00:00.000Z",
        updatedAt: "2026-03-27T00:00:00.000Z",
        messages: [],
        events: [],
        attachments: []
      },
      response: {
        id: "chat_session_1",
        model: "groq/qwen/qwen3-32b",
        choices: [
          {
            index: 0,
            message: {
              role: "assistant",
              content: "hello from session"
            }
          }
        ]
      }
    })),
    listApprovals: vi.fn(async () => []),
    resolveApproval: vi.fn(async (id: string, status: "approved" | "denied") => ({
      id,
      kind: "network" as const,
      status,
      effect: "ask" as const,
      target: "example.com",
      reason: "approval",
      createdAt: "2026-03-27T00:00:00.000Z",
      updatedAt: "2026-03-27T00:00:00.000Z"
    })),
    listPlugins: vi.fn(async () => []),
    listChannels: vi.fn(async () => []),
    listNodes: vi.fn(async () => []),
    getSecureStatus: vi.fn(async () => ({
      mode: "standard" as const,
      supported: true,
      platform: "linux" as const,
      policyPath: "/tmp/mroute-state/security-policy.json",
      allowedHosts: ["openrouter.ai", "models.dev"],
      allowedPaths: ["/tmp/mroute-state", "/tmp/workspace"],
      allowedShellCommands: []
    })),
    listScenarioProjects: vi.fn(async () => []),
    createScenarioProject: vi.fn(async () => ({
      id: "scenario_1",
      title: "Scenario",
      requirement: "Predict a narrative outcome.",
      createdAt: "2026-03-27T00:00:00.000Z",
      updatedAt: "2026-03-27T00:00:00.000Z",
      status: "draft" as const,
      seeds: [],
      entities: [],
      personas: [],
      graphEdges: []
    })),
    getScenarioProject: vi.fn(async () => undefined),
    buildScenarioWorld: vi.fn(async () => ({
      id: "scenario_1",
      title: "Scenario",
      requirement: "Predict a narrative outcome.",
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
    listScenarioRuns: vi.fn(async () => []),
    getScenarioRun: vi.fn(async () => undefined),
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
    listScenarioReports: vi.fn(async () => []),
    getScenarioReport: vi.fn(async () => undefined),
    chatWithScenarioPersona: vi.fn(async () => "persona reply"),
    chat: vi.fn(async () => ({
      id: "chat_123",
      model: "groq/qwen/qwen3-32b",
      choices: [
        {
          index: 0,
          message: {
            role: "assistant",
            content: "hello from api"
          }
        }
      ]
    }))
  };
}

describe("@mroute/api", () => {
  it("returns free models from the models endpoint", async () => {
    const response = await routeApiRequest(
      {
        method: "GET",
        url: "/models/free"
      },
      createClient()
    );

    expect(response.status).toBe(200);
    expect((response.body as { models: Array<{ id: string }> }).models[0]?.id).toBe("qwen/qwen3-32b");
  });

  it("returns a runtime summary for the local gateway", async () => {
    const response = await routeApiRequest(
      {
        method: "GET",
        url: "/runtime"
      },
      createClient()
    );

    expect(response.status).toBe(200);
    expect((response.body as { runtime: { counts: { agents: number; sessions: number } } }).runtime.counts).toEqual({
      agents: 1,
      commands: 1,
      permissions: 1,
      plugins: 0,
      channels: 0,
      nodes: 0,
      sessions: 1,
      pendingApprovals: 0
    });
  });

  it("returns provider catalog entries", async () => {
    const response = await routeApiRequest(
      {
        method: "GET",
        url: "/providers/free"
      },
      createClient()
    );

    expect(response.status).toBe(200);
    expect((response.body as { providers: Array<{ id: string }> }).providers.map((provider) => provider.id)).toEqual([
      "openrouter",
      "groq"
    ]);
  });

  it("returns full catalog models from the models endpoint", async () => {
    const client = createClient();
    const response = await routeApiRequest(
      {
        method: "GET",
        url: "/models?executableOnly=true"
      },
      client
    );

    expect(response.status).toBe(200);
    expect((response.body as { models: Array<{ routeId: string }> }).models[0]?.routeId).toBe("groq/qwen/qwen3-32b");
    expect(client.listModels).toHaveBeenCalledWith({ executableOnly: true });
  });

  it("returns a picked model from query criteria", async () => {
    const client = createClient();
    const response = await routeApiRequest(
      {
        method: "GET",
        url: "/pick?modality=vision&tools=true&minContext=2048"
      },
      client
    );

    expect(response.status).toBe(200);
    expect((response.body as { model: { id: string } }).model.id).toBe("qwen/qwen3-32b");
    expect(client.pickModel).toHaveBeenCalledWith({
      modality: "vision",
      tools: true,
      minContext: 2048
    });
  });

  it("handles chat requests", async () => {
    const response = await routeApiRequest(
      {
        method: "POST",
        url: "/chat",
        body: JSON.stringify({
          messages: [{ role: "user", content: "hello" }]
        })
      },
      createClient()
    );

    expect(response.status).toBe(200);
    expect((response.body as { choices: Array<{ message: { content: string } }> }).choices[0]?.message.content).toBe(
      "hello from api"
    );
  });

  it("requests executable providers for the free providers endpoint", async () => {
    const client = createClient();
    const response = await routeApiRequest(
      {
        method: "GET",
        url: "/providers/free"
      },
      client
    );

    expect(response.status).toBe(200);
    expect(client.listProviders).toHaveBeenCalledWith({ executableOnly: true });
  });

  it("maps missing scenario projects to 404 responses", async () => {
    const client = createClient();
    client.buildScenarioWorld = vi.fn(async () => {
      throw new Error('Scenario project "missing" was not found.');
    });

    const response = await routeApiRequest(
      {
        method: "POST",
        url: "/scenarios/missing/build",
        body: JSON.stringify({})
      },
      client
    );

    expect(response.status).toBe(404);
    expect((response.body as { error: string }).error).toContain('Scenario project "missing" was not found.');
  });

  it("maps unbuilt scenario runs to 409 responses", async () => {
    const client = createClient();
    client.runScenario = vi.fn(async () => {
      throw new Error('Scenario project "scenario_1" does not have a built world yet.');
    });

    const response = await routeApiRequest(
      {
        method: "POST",
        url: "/scenarios/scenario_1/run",
        body: JSON.stringify({})
      },
      client
    );

    expect(response.status).toBe(409);
    expect((response.body as { error: string }).error).toContain("does not have a built world yet");
  });

  it("returns OpenAI-compatible models for tool ecosystems", async () => {
    const client = createClient();
    const response = await routeApiRequest(
      {
        method: "GET",
        url: "/v1/models"
      },
      client
    );

    expect(response.status).toBe(200);
    expect((response.body as { data: Array<{ id: string }> }).data[0]?.id).toBe("groq/qwen/qwen3-32b");
    expect(client.listModels).toHaveBeenCalledWith({ executableOnly: true });
  });

  it("returns OpenAI-compatible chat completions", async () => {
    const response = await routeApiRequest(
      {
        method: "POST",
        url: "/v1/chat/completions",
        body: JSON.stringify({
          model: "groq/qwen/qwen3-32b",
          messages: [{ role: "user", content: "hello" }]
        })
      },
      createClient()
    );

    expect(response.status).toBe(200);
    expect((response.body as { object: string }).object).toBe("chat.completion");
    expect((response.body as { model: string }).model).toBe("groq/qwen/qwen3-32b");
    expect((response.body as { choices: Array<{ finish_reason: string | null }> }).choices[0]?.finish_reason).toBe(
      "stop"
    );
  });

  it("creates and sends session messages through the REST surface", async () => {
    const client = createClient();
    const createResponse = await routeApiRequest(
      {
        method: "POST",
        url: "/sessions",
        body: JSON.stringify({
          title: "Main Session"
        })
      },
      client
    );

    const messageResponse = await routeApiRequest(
      {
        method: "POST",
        url: "/sessions/session_1/messages",
        body: JSON.stringify({
          content: "hello"
        })
      },
      client
    );

    expect(createResponse.status).toBe(201);
    expect((createResponse.body as { session: { id: string } }).session.id).toBe("session_1");
    expect(messageResponse.status).toBe(200);
    expect((messageResponse.body as { response: { choices: Array<{ message: { content: string } }> } }).response.choices[0]?.message.content).toBe(
      "hello from session"
    );
  });

  it("returns cache status", async () => {
    const response = await routeApiRequest(
      {
        method: "GET",
        url: "/cache"
      },
      createClient()
    );

    expect(response.status).toBe(200);
    expect((response.body as { cache: { backend: string } }).cache.backend).toBe("memory");
  });

  it("creates and runs a scenario through the REST surface", async () => {
    const client = createClient();
    const createResponse = await routeApiRequest(
      {
        method: "POST",
        url: "/scenarios",
        body: JSON.stringify({
          title: "Scenario",
          requirement: "Predict the narrative.",
          seeds: [
            {
              title: "Seed",
              kind: "note",
              content: "Initial seed material."
            }
          ]
        })
      },
      client
    );
    const buildResponse = await routeApiRequest(
      {
        method: "POST",
        url: "/scenarios/scenario_1/build",
        body: JSON.stringify({})
      },
      client
    );
    const runResponse = await routeApiRequest(
      {
        method: "POST",
        url: "/scenarios/scenario_1/run",
        body: JSON.stringify({
          rounds: 2
        })
      },
      client
    );
    const reportResponse = await routeApiRequest(
      {
        method: "POST",
        url: "/scenario-runs/run_1/report",
        body: JSON.stringify({})
      },
      client
    );

    expect(createResponse.status).toBe(201);
    expect((createResponse.body as { project: { id: string } }).project.id).toBe("scenario_1");
    expect(buildResponse.status).toBe(200);
    expect(runResponse.status).toBe(200);
    expect(reportResponse.status).toBe(200);
    expect(client.createScenarioProject).toHaveBeenCalled();
    expect(client.runScenario).toHaveBeenCalledWith("scenario_1", { rounds: 2 });
  });

  it("normalizes string seed arrays for scenario creation", async () => {
    const client = createClient();
    await routeApiRequest(
      {
        method: "POST",
        url: "/scenarios",
        body: JSON.stringify({
          title: "Scenario",
          requirement: "Predict the narrative.",
          seeds: ["Initial seed material."]
        })
      },
      client
    );

    expect(client.createScenarioProject).toHaveBeenCalledWith({
      title: "Scenario",
      requirement: "Predict the narrative.",
      seeds: [
        {
          title: "Seed 1",
          kind: "note",
          content: "Initial seed material."
        }
      ]
    });
  });

  it("rejects streaming requests on the OpenAI-compatible endpoint", async () => {
    const response = await routeApiRequest(
      {
        method: "POST",
        url: "/v1/chat/completions",
        body: JSON.stringify({
          model: "groq/qwen/qwen3-32b",
          stream: true,
          messages: [{ role: "user", content: "hello" }]
        })
      },
      createClient()
    );

    expect(response.status).toBe(400);
    expect((response.body as { error: string }).error).toMatch(/Streaming is not supported/);
  });
});
