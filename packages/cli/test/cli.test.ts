import { describe, expect, it, vi } from "vitest";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { run, type CliIo } from "../src/index";
import type { NormalizedModel, ProviderCatalogEntry } from "mroute";

const freeModel: NormalizedModel = {
  id: "mroute/free-model:free",
  routeId: "openrouter/mroute/free-model:free",
  provider: "openrouter",
  name: "Free Model",
  contextLength: 32000,
  inputModalities: ["text"],
  outputModalities: ["text"],
  supportedParameters: ["tools"],
  pricing: {
    prompt: "0",
    completion: "0"
  },
  isFree: true,
  isRouterFallback: false,
  raw: {
    id: "mroute/free-model:free",
    name: "Free Model"
  }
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

function createClientMock(overrides: Record<string, unknown> = {}) {
  return {
    listProviders: vi.fn(async () => []),
    listModels: vi.fn(async () => []),
    listFreeModels: vi.fn(async () => []),
    pickModel: vi.fn(),
    chat: vi.fn(),
    getCacheStatus: vi.fn(() => ({
      backend: "memory" as const,
      enabled: true,
      namespace: "mroute",
      ttlMs: 300000
    })),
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
    listScenarioProjects: vi.fn(async () => []),
    getScenarioProject: vi.fn(async () => undefined),
    buildScenarioWorld: vi.fn(async () => ({
      id: "scenario_1",
      title: "Scenario",
      requirement: "Predict the outcome.",
      createdAt: "2026-03-27T00:00:00.000Z",
      updatedAt: "2026-03-27T00:00:00.000Z",
      status: "world_built" as const,
      seeds: [],
      entities: [],
      personas: [
        {
          id: "persona_1",
          entityId: "entity_1",
          name: "Persona One",
          role: "stakeholder",
          goals: ["Protect position"],
          concerns: ["Narrative risk"],
          communicationStyle: "Direct",
          memory: ["seed memory"]
        }
      ],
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
    getScenarioRun: vi.fn(async () => undefined),
    listScenarioRuns: vi.fn(async () => []),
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
    getScenarioReport: vi.fn(async () => undefined),
    listScenarioReports: vi.fn(async () => []),
    chatWithScenarioPersona: vi.fn(async () => "persona reply"),
    ...overrides
  };
}

function createIo(): {
  io: CliIo;
  stdout: string[];
  stderr: string[];
} {
  const stdout: string[] = [];
  const stderr: string[] = [];

  return {
    io: {
      stdout: (message) => stdout.push(message),
      stderr: (message) => stderr.push(message),
      env: {
        OPENROUTER_API_KEY: "test-key"
      }
    },
    stdout,
    stderr
  };
}

describe("@mroute/cli", () => {
  it("prints list output as JSON", async () => {
    const { io, stdout } = createIo();
    const clientFactory = vi.fn(() => createClientMock({
      listFreeModels: vi.fn(async () => [freeModel])
    }));

    const exitCode = await run(["list", "--json"], { io, clientFactory });

    expect(exitCode).toBe(0);
    expect(JSON.parse(stdout[0] ?? "[]")[0].id).toBe("mroute/free-model:free");
  });

  it("returns a non-zero exit code when no model matches pick criteria", async () => {
    const { io, stderr } = createIo();
    const clientFactory = vi.fn(() => createClientMock({
      pickModel: vi.fn(async () => undefined)
    }));

    const exitCode = await run(["pick", "--vision"], { io, clientFactory });

    expect(exitCode).toBe(1);
    expect(stderr[0]).toBe("No free model matched the requested criteria.");
  });

  it("treats help as a valid command", async () => {
    const { io, stdout, stderr } = createIo();

    const exitCode = await run(["help"], { io });

    expect(exitCode).toBe(0);
    expect(stdout[0]).toContain("mRoute");
    expect(stderr).toHaveLength(0);
  });

  it("renders assistant text for chat commands", async () => {
    const { io, stdout } = createIo();
    const clientFactory = vi.fn(() => createClientMock({
      chat: vi.fn(async () => ({
        id: "chatcmpl_123",
        model: "mroute/free-model:free",
        choices: [
          {
            index: 0,
            message: {
              role: "assistant",
              content: "hello from mroute"
            }
          }
        ]
      }))
    }));

    const exitCode = await run(["chat", "hello"], { io, clientFactory });

    expect(exitCode).toBe(0);
    expect(stdout[0]).toBe("hello from mroute");
  });

  it("supports run as a chat alias", async () => {
    const { io, stdout } = createIo();
    const clientFactory = vi.fn(() => createClientMock({
      chat: vi.fn(async () => ({
        id: "chatcmpl_456",
        model: "google/gemini-2.5-flash",
        choices: [
          {
            index: 0,
            message: {
              role: "assistant",
              content: "run alias works"
            }
          }
        ]
      }))
    }));

    const exitCode = await run(["run", "hello"], { io, clientFactory });

    expect(exitCode).toBe(0);
    expect(stdout[0]).toBe("run alias works");
  });

  it("creates a node starter project", async () => {
    const { io, stdout } = createIo();
    const targetDir = await mkdtemp(join(tmpdir(), "mroute-init-"));
    const projectDir = join(targetDir, "starter");

    const exitCode = await run(["init", projectDir, "--template", "node"], { io });

    const packageJson = JSON.parse(await readFile(join(projectDir, "package.json"), "utf8")) as { name: string };
    const entrypoint = await readFile(join(projectDir, "index.mjs"), "utf8");

    expect(exitCode).toBe(0);
    expect(packageJson.name).toBe("starter");
    expect(entrypoint).toContain('import { MRoute } from "mroute";');
    expect(stdout[0]).toContain("Initialized mRoute starter");

    await rm(targetDir, { recursive: true, force: true });
  });

  it("creates a config file", async () => {
    const { io, stdout } = createIo();
    const targetDir = await mkdtemp(join(tmpdir(), "mroute-config-"));
    const configPath = join(targetDir, "mroute.json");

    const exitCode = await run(["config", "init", configPath], { io });

    const contents = JSON.parse(await readFile(configPath, "utf8")) as { model: string };

    expect(exitCode).toBe(0);
    expect(contents.model).toBe("google/gemini-2.5-flash");
    expect(stdout[0]).toContain("Initialized mRoute config");

    await rm(targetDir, { recursive: true, force: true });
  });

  it("prints provider catalog entries", async () => {
    const { io, stdout } = createIo();
    const clientFactory = vi.fn(() => createClientMock({
      listProviders: vi.fn(async () => [
        groqProvider
      ])
    }));

    const exitCode = await run(["providers"], { io, clientFactory });

    expect(exitCode).toBe(0);
    expect(stdout[0]).toContain("groq | Groq");
  });

  it("prints catalog models from the models command", async () => {
    const { io, stdout } = createIo();
    const clientFactory = vi.fn(() => createClientMock({
      listModels: vi.fn(async () => [freeModel]),
      listFreeModels: vi.fn(async () => [])
    }));

    const exitCode = await run(["models"], { io, clientFactory });

    expect(exitCode).toBe(0);
    expect(stdout[0]).toContain("openrouter/mroute/free-model:free");
    expect(stdout[0]).toContain("free=true");
  });

  it("prints cache status", async () => {
    const { io, stdout } = createIo();
    const clientFactory = vi.fn(() => createClientMock());

    const exitCode = await run(["cache", "status"], { io, clientFactory });

    expect(exitCode).toBe(0);
    expect(stdout[0]).toContain("backend=memory");
  });

  it("creates a scenario project from the CLI", async () => {
    const { io, stdout } = createIo();
    const createScenarioProject = vi.fn(async () => ({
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
    }));
    const clientFactory = vi.fn(() => createClientMock({
      createScenarioProject
    }));

    const exitCode = await run(
      ["scenario", "create", "--title", "Scenario", "--requirement", "Predict the outcome.", "--seed", "Seed material"],
      { io, clientFactory }
    );

    expect(exitCode).toBe(0);
    expect(createScenarioProject).toHaveBeenCalled();
    expect(stdout[0]).toContain("scenario_1");
  });
});
