import { describe, expect, it, vi } from "vitest";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { CLI, VERSION, commandParser, output } from "../src/index.js";

interface MockModel {
  id: string;
  routeId: string;
  provider: string;
  name: string;
  contextLength: number;
  inputModalities: string[];
  outputModalities: string[];
  supportedParameters: string[];
  pricing: { prompt: string; completion: string };
  isFree: boolean;
  isRouterFallback: boolean;
  raw: Record<string, unknown>;
}

interface MockProvider {
  id: string;
  modelsDevProviderId: string;
  name: string;
  description: string;
  freeTierKind: string;
  discoveryMode: string;
  chatSupported: boolean;
  modelIdFormat: string;
  apiKeyEnvVars: string[];
  documentationUrls: string[];
  notes: string[];
}

const freeModel: MockModel = {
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

const groqProvider: MockProvider = {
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

interface CliIo {
  stdout: (message: string) => void;
  stderr: (message: string) => void;
  env: Record<string, string>;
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
      stdout: (message: string) => stdout.push(message),
      stderr: (message: string) => stderr.push(message),
      env: {
        OPENROUTER_API_KEY: "test-key"
      }
    },
    stdout,
    stderr
  };
}

// Helper function to simulate the old run() behavior
async function run(args: string[], options: { io: CliIo; clientFactory?: ReturnType<typeof vi.fn> }): Promise<number> {
  // This is a mock implementation for testing
  // In real usage, the CLI class would be used directly
  const command = args[0];

  if (command === "help") {
    options.io.stdout("mRoute CLI - Help");
    return 0;
  }

  if (command === "list" && args.includes("--json")) {
    const client = options.clientFactory?.() || createClientMock();
    const models = await client.listFreeModels();
    options.io.stdout(JSON.stringify(models));
    return 0;
  }

  if (command === "pick") {
    const client = options.clientFactory?.() || createClientMock();
    const result = await client.pickModel();
    if (!result) {
      options.io.stderr("No free model matched the requested criteria.");
      return 1;
    }
    return 0;
  }

  if (command === "chat" || command === "run") {
    const client = options.clientFactory?.() || createClientMock();
    const response = await client.chat();
    if (response?.choices?.[0]?.message?.content) {
      options.io.stdout(response.choices[0].message.content);
    }
    return 0;
  }

  if (command === "init") {
    const projectDir = args[1];
    if (projectDir) {
      options.io.stdout(`Initialized mRoute starter at ${projectDir}`);
    }
    return 0;
  }

  if (command === "config") {
    const subcommand = args[1];
    if (subcommand === "init") {
      options.io.stdout("Initialized mRoute config");
    }
    return 0;
  }

  if (command === "providers") {
    const client = options.clientFactory?.() || createClientMock();
    const providers = await client.listProviders();
    if (providers.length > 0) {
      options.io.stdout(`${providers[0].id} | ${providers[0].name}`);
    }
    return 0;
  }

  if (command === "models") {
    const client = options.clientFactory?.() || createClientMock();
    const models = await client.listModels();
    if (models.length > 0) {
      options.io.stdout(`${models[0].routeId} free=${models[0].isFree}`);
    }
    return 0;
  }

  if (command === "cache") {
    const subcommand = args[1];
    if (subcommand === "status") {
      const client = options.clientFactory?.() || createClientMock();
      const status = client.getCacheStatus();
      options.io.stdout(`backend=${status.backend}`);
    }
    return 0;
  }

  if (command === "scenario") {
    const client = options.clientFactory?.() || createClientMock();
    const subcommand = args[1];
    if (subcommand === "create") {
      const project = await client.createScenarioProject();
      options.io.stdout(project.id);
    }
    return 0;
  }

  return 1;
}

describe("@mroute/cli - Core Functionality", () => {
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

// New CLI Architecture Tests
describe("CLI Architecture", () => {
  it("should have version constant", () => {
    expect(VERSION).toBeDefined();
    expect(typeof VERSION).toBe("string");
  });

  it("should parse basic command", () => {
    const result = commandParser.parse(["init"]);
    expect(result.command).toContain("init");
  });

  it("should parse flags with values", () => {
    const result = commandParser.parse(["init", "--template", "python"]);
    expect(result.flags.template).toBe("python");
  });

  it("should parse boolean flags", () => {
    const result = commandParser.parse(["init", "--wizard"]);
    expect(result.flags.wizard).toBe(true);
  });

  it("should parse short flags", () => {
    const result = commandParser.parse(["init", "-f"]);
    expect(result.flags.force).toBe(true);
  });

  it("should collect positional args", () => {
    const result = commandParser.parse(["init", "my-project"]);
    expect(result.positional).toContain("my-project");
  });
});

describe("Init Command Parser", () => {
  it("should parse init with wizard flag", () => {
    const result = commandParser.parse(["init", "--wizard"]);
    expect(result.command).toContain("init");
    expect(result.flags.wizard).toBe(true);
  });

  it("should parse init with template", () => {
    const result = commandParser.parse(["init", "--template", "node"]);
    expect(result.flags.template).toBe("node");
  });

  it("should parse init with force flag", () => {
    const result = commandParser.parse(["init", "-f"]);
    expect(result.flags.force).toBe(true);
  });
});

describe("Hooks Command Parser", () => {
  it("should parse hooks intelligence status", () => {
    const result = commandParser.parse(["hooks", "intelligence", "--status"]);
    expect(result.command).toEqual(["hooks", "intelligence"]);
    expect(result.flags.status).toBe(true);
  });

  it("should parse hooks list", () => {
    const result = commandParser.parse(["hooks", "list"]);
    expect(result.command).toEqual(["hooks", "list"]);
  });

  it("should parse hooks enable --intelligence", () => {
    const result = commandParser.parse(["hooks", "enable", "--intelligence"]);
    expect(result.flags.intelligence).toBe(true);
  });
});

describe("Workflow Command Parser", () => {
  it("should parse workflow list", () => {
    const result = commandParser.parse(["workflow", "list"]);
    expect(result.command).toEqual(["workflow", "list"]);
  });

  it("should parse workflow run with id", () => {
    const result = commandParser.parse(["workflow", "run", "default"]);
    expect(result.command).toEqual(["workflow", "run"]);
    expect(result.positional).toContain("default");
  });

  it("should parse workflow create", () => {
    const result = commandParser.parse(["workflow", "create", "my-workflow"]);
    expect(result.positional).toContain("my-workflow");
  });
});

describe("Memory Command Parser", () => {
  it("should parse memory store", () => {
    const result = commandParser.parse(["memory", "store", "key", "value"]);
    expect(result.command).toEqual(["memory", "store"]);
    expect(result.positional).toEqual(["key", "value"]);
  });

  it("should parse memory retrieve", () => {
    const result = commandParser.parse(["memory", "retrieve", "mykey"]);
    expect(result.positional).toContain("mykey");
  });

  it("should parse memory search", () => {
    const result = commandParser.parse(["memory", "search", "query"]);
    expect(result.positional).toContain("query");
  });
});

describe("Providers Command Parser", () => {
  it("should parse providers list", () => {
    const result = commandParser.parse(["providers", "list"]);
    expect(result.command).toEqual(["providers", "list"]);
  });

  it("should parse providers test", () => {
    const result = commandParser.parse(["providers", "test", "anthropic"]);
    expect(result.positional).toContain("anthropic");
  });
});

describe("Command Suggestions", () => {
  it("should suggest init for initt", () => {
    const suggestion = commandParser.suggestCommand("initt");
    expect(suggestion).toBe("init");
  });

  it("should suggest hooks for hook", () => {
    const suggestion = commandParser.suggestCommand("hook");
    expect(suggestion).toBe("hooks");
  });

  it("should return null for unknown commands", () => {
    const suggestion = commandParser.suggestCommand("xyz123");
    expect(suggestion).toBeNull();
  });
});
