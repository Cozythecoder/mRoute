import { access, mkdir, readdir, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

import {
  createMRouteConfigTemplate,
  getDefaultConfigPath,
  MRoute,
  readMRouteConfig,
  type ChatRequest,
  type PickModelOptions,
  type ProviderId
} from "mroute";
import { renderInitSummary, starterTemplates, type StarterTemplate } from "./templates";

interface ParsedFlags {
  json: boolean;
  refresh: boolean;
  vision: boolean;
  tools: boolean;
  executableOnly: boolean;
  provider?: string;
  template?: StarterTemplate["name"];
  model?: string;
  minContext?: number;
  title?: string;
  requirement?: string;
  seed?: string;
  rounds?: number;
}

export interface CliIo {
  stdout(message: string): void;
  stderr(message: string): void;
  env: NodeJS.ProcessEnv;
}

export interface CliClient {
  listProviders(options?: { refresh?: boolean; executableOnly?: boolean }): Promise<Awaited<ReturnType<MRoute["listProviders"]>>>;
  listModels(options?: { refresh?: boolean; provider?: ProviderId; executableOnly?: boolean }): Promise<Awaited<ReturnType<MRoute["listModels"]>>>;
  listFreeModels(options?: { refresh?: boolean; provider?: ProviderId }): Promise<Awaited<ReturnType<MRoute["listFreeModels"]>>>;
  pickModel(options?: PickModelOptions): Promise<Awaited<ReturnType<MRoute["pickModel"]>>>;
  chat(request: ChatRequest): Promise<Awaited<ReturnType<MRoute["chat"]>>>;
  getCacheStatus(): ReturnType<MRoute["getCacheStatus"]>;
  createScenarioProject(input: Parameters<MRoute["createScenarioProject"]>[0]): Promise<Awaited<ReturnType<MRoute["createScenarioProject"]>>>;
  listScenarioProjects(): Promise<Awaited<ReturnType<MRoute["listScenarioProjects"]>>>;
  getScenarioProject(projectId: string): Promise<Awaited<ReturnType<MRoute["getScenarioProject"]>>>;
  buildScenarioWorld(
    projectId: string,
    options?: Parameters<MRoute["buildScenarioWorld"]>[1]
  ): Promise<Awaited<ReturnType<MRoute["buildScenarioWorld"]>>>;
  runScenario(projectId: string, options?: Parameters<MRoute["runScenario"]>[1]): Promise<Awaited<ReturnType<MRoute["runScenario"]>>>;
  getScenarioRun(runId: string): Promise<Awaited<ReturnType<MRoute["getScenarioRun"]>>>;
  listScenarioRuns(projectId?: string): Promise<Awaited<ReturnType<MRoute["listScenarioRuns"]>>>;
  generateScenarioReport(
    runId: string,
    options?: Parameters<MRoute["generateScenarioReport"]>[1]
  ): Promise<Awaited<ReturnType<MRoute["generateScenarioReport"]>>>;
  chatWithScenarioPersona(
    runId: string,
    personaId: string,
    prompt: string,
    options?: Parameters<MRoute["chatWithScenarioPersona"]>[3]
  ): Promise<Awaited<ReturnType<MRoute["chatWithScenarioPersona"]>>>;
}

export interface RunOptions {
  io?: CliIo;
  clientFactory?: (options: ConstructorParameters<typeof MRoute>[0]) => CliClient;
}

const defaultIo: CliIo = {
  stdout: (message) => process.stdout.write(`${message}\n`),
  stderr: (message) => process.stderr.write(`${message}\n`),
  env: process.env
};

function printHelp(io: CliIo): void {
  io.stdout(`mRoute

Usage:
  mroute providers [--json] [--refresh] [--executable-only]
  mroute list [--provider <id>] [--json] [--refresh]
  mroute models [--provider <id>] [--json] [--refresh] [--executable-only]
  mroute pick [--provider <id>] [--vision] [--tools] [--min-context <n>] [--json] [--refresh]
  mroute run "<prompt>" [--provider <id>] [--model <provider/model|model>] [--vision] [--tools] [--min-context <n>] [--json]
  mroute chat "<prompt>" [--provider <id>] [--model <provider/model|model>] [--vision] [--tools] [--min-context <n>] [--json]
  mroute cache status [--json]
  mroute scenario list [--json]
  mroute scenario create --title "<title>" --requirement "<goal>" --seed "<seed text>" [--json]
  mroute scenario build <project-id> [--model <provider/model>] [--json]
  mroute scenario run <project-id> [--rounds <n>] [--model <provider/model>] [--json]
  mroute scenario report <run-id> [--model <provider/model>] [--json]
  mroute scenario ask <run-id> <persona-id> "<prompt>" [--model <provider/model>] [--json]
  mroute serve api
  mroute serve mcp
  mroute config init [path]
  mroute config show [--json]
  mroute init [target] [--template node|python|mcp]

API:
  mroute serve api exposes:
    GET  /v1/models
    POST /v1/chat/completions

Model IDs:
  Use AI SDK / Models.dev style route IDs such as:
    google/gemini-2.5-flash
    groq/qwen/qwen3-32b
    openrouter/openrouter/free
    openai/gpt-5.4-mini
    github-models/mistral-ai/ministral-3b

Environment:
  OPENROUTER_API_KEY   OpenRouter chat requests
  GEMINI_API_KEY       Google AI Studio / Gemini
  GROQ_API_KEY         Groq
  DASHSCOPE_API_KEY    Qwen DashScope
  MROUTE_CACHE_PATH    Optional file path for persisted OpenRouter model cache
  MROUTE_STATE_DIR     Optional override for local mRoute runtime state
  MROUTE_CONFIG_PATH   Optional override for mroute.json location`);
}

function getDefaultCachePath(env: NodeJS.ProcessEnv): string | undefined {
  const explicit = env.MROUTE_CACHE_PATH;

  if (explicit) {
    return explicit;
  }

  const home = env.HOME ?? homedir();

  return home ? join(home, ".cache", "mroute", "models.json") : undefined;
}

function parseFlags(args: string[]): { flags: ParsedFlags; rest: string[] } {
  const flags: ParsedFlags = {
    json: false,
    refresh: false,
    vision: false,
    tools: false,
    executableOnly: false
  };
  const rest: string[] = [];

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];

    if (!arg?.startsWith("--")) {
      rest.push(arg ?? "");
      continue;
    }

    if (arg === "--json") {
      flags.json = true;
      continue;
    }

    if (arg === "--refresh") {
      flags.refresh = true;
      continue;
    }

    if (arg === "--vision") {
      flags.vision = true;
      continue;
    }

    if (arg === "--tools") {
      flags.tools = true;
      continue;
    }

    if (arg === "--executable-only") {
      flags.executableOnly = true;
      continue;
    }

    if (arg === "--provider") {
      const value = args[index + 1];
      index += 1;

      if (!value) {
        throw new Error("--provider requires a value.");
      }

      flags.provider = value;
      continue;
    }

    if (arg === "--model") {
      const value = args[index + 1];
      index += 1;

      if (!value) {
        throw new Error("--model requires a value.");
      }

      flags.model = value;
      continue;
    }

    if (arg === "--template") {
      const value = args[index + 1];
      index += 1;

      if (value !== "node" && value !== "python" && value !== "mcp") {
        throw new Error("--template must be one of: node, python, mcp.");
      }

      flags.template = value;
      continue;
    }

    if (arg === "--min-context") {
      const value = args[index + 1];
      index += 1;

      if (!value || Number.isNaN(Number(value))) {
        throw new Error("--min-context requires a numeric value.");
      }

      flags.minContext = Number(value);
      continue;
    }

    if (arg === "--title") {
      const value = args[index + 1];
      index += 1;

      if (!value) {
        throw new Error("--title requires a value.");
      }

      flags.title = value;
      continue;
    }

    if (arg === "--requirement") {
      const value = args[index + 1];
      index += 1;

      if (!value) {
        throw new Error("--requirement requires a value.");
      }

      flags.requirement = value;
      continue;
    }

    if (arg === "--seed") {
      const value = args[index + 1];
      index += 1;

      if (!value) {
        throw new Error("--seed requires a value.");
      }

      flags.seed = value;
      continue;
    }

    if (arg === "--rounds") {
      const value = args[index + 1];
      index += 1;

      if (!value || Number.isNaN(Number(value))) {
        throw new Error("--rounds requires a numeric value.");
      }

      flags.rounds = Number(value);
      continue;
    }

    throw new Error(`Unknown flag: ${arg}`);
  }

  return {
    flags,
    rest
  };
}

async function createClientOptions(io: CliIo): Promise<ConstructorParameters<typeof MRoute>[0]> {
  const cachePath = getDefaultCachePath(io.env);
  const configPath = io.env.MROUTE_CONFIG_PATH ?? getDefaultConfigPath(process.cwd());
  const config = await readMRouteConfig(configPath);

  return {
    ...(io.env.OPENROUTER_API_KEY ? { apiKey: io.env.OPENROUTER_API_KEY } : {}),
    ...(io.env.OPENROUTER_BASE_URL ? { baseUrl: io.env.OPENROUTER_BASE_URL } : {}),
    ...(config ? { config } : {}),
    ...(io.env.MROUTE_STATE_DIR ? { stateDir: io.env.MROUTE_STATE_DIR } : {}),
    ...(cachePath
      ? {
          cache: {
            filePath: cachePath
          }
        }
      : {})
  };
}

function renderJson(io: CliIo, payload: unknown): void {
  io.stdout(JSON.stringify(payload, null, 2));
}

function renderChatContent(content: unknown): string {
  if (typeof content === "string") {
    return content;
  }

  return JSON.stringify(content, null, 2);
}

function providerFlag(flags: ParsedFlags): ProviderId | undefined {
  return flags.provider as ProviderId | undefined;
}

function modelExecutionOptions(flags: ParsedFlags): { model?: string; provider?: string } {
  const parsed: { model?: string; provider?: string } = {};

  if (flags.model) {
    parsed.model = flags.model;
  }

  if (flags.provider) {
    parsed.provider = flags.provider;
  }

  return parsed;
}

async function initializeConfig(io: CliIo, targetArg: string | undefined): Promise<number> {
  const configPath = resolve(process.cwd(), targetArg ?? "mroute.json");

  try {
    await access(configPath);
    io.stderr(`Refusing to overwrite existing config: ${configPath}`);
    return 1;
  } catch {
    await writeFile(configPath, `${JSON.stringify(createMRouteConfigTemplate(), null, 2)}\n`, "utf8");
    io.stdout(`Initialized mRoute config at ${configPath}`);
    return 0;
  }
}

async function showConfig(io: CliIo): Promise<number> {
  const configPath = io.env.MROUTE_CONFIG_PATH ?? getDefaultConfigPath(process.cwd());
  const config = await readMRouteConfig(configPath);

  if (!config) {
    io.stderr(`No mRoute config found at ${configPath}`);
    return 1;
  }

  renderJson(io, {
    path: configPath,
    config
  });
  return 0;
}

async function serveCommand(io: CliIo, target: string | undefined): Promise<number> {
  const configPath = io.env.MROUTE_CONFIG_PATH ?? getDefaultConfigPath(process.cwd());
  const config = await readMRouteConfig(configPath);

  if (target === "api") {
    const { startApiServer } = await import("@mroute/api");
    const host = config?.server?.api?.host ?? io.env.HOST ?? "127.0.0.1";
    const port = config?.server?.api?.port ?? Number(io.env.PORT ?? "8787");
    await startApiServer({ host, port });
    io.stdout(`mRoute API listening on http://${host}:${port}`);
    return 0;
  }

  if (target === "mcp") {
    const { runStdioServer } = await import("@mroute/mcp");
    await runStdioServer();
    return 0;
  }

  io.stderr("mroute serve requires one target: api or mcp.");
  return 1;
}

async function initializeStarter(io: CliIo, targetArg: string | undefined, templateName: StarterTemplate["name"]): Promise<number> {
  const template = starterTemplates[templateName];
  const targetDir = resolve(process.cwd(), targetArg ?? `mroute-${templateName}-starter`);

  await mkdir(targetDir, { recursive: true });
  const existing = await readdir(targetDir);

  if (existing.length > 0) {
    io.stderr(`Refusing to initialize into non-empty directory: ${targetDir}`);
    return 1;
  }

  for (const [relativePath, contents] of Object.entries(template.files)) {
    const filePath = join(targetDir, relativePath);
    await mkdir(dirname(filePath), { recursive: true });
    await writeFile(filePath, contents, "utf8");
  }

  if (templateName === "node") {
    const packageJsonPath = join(targetDir, "package.json");
    const packageName = basename(targetDir).replace(/[^a-zA-Z0-9-_]/g, "-") || "my-mroute-app";
    const templatePackageJson = JSON.parse(template.files["package.json"] ?? "{}") as Record<string, unknown>;
    templatePackageJson.name = packageName;
    await writeFile(packageJsonPath, `${JSON.stringify(templatePackageJson, null, 2)}\n`, "utf8");
  }

  io.stdout(renderInitSummary(template, targetDir));
  io.stdout("Next steps:");
  io.stdout(`  cd ${targetDir}`);

  if (templateName === "node") {
    io.stdout("  npm install");
    io.stdout("  OPENROUTER_API_KEY=... npm run start");
  } else if (templateName === "python") {
    io.stdout("  Copy the Python SDK into vendor/mroute-sdk-python or install it once published.");
    io.stdout("  OPENROUTER_API_KEY=... python3 main.py");
  } else {
    io.stdout("  Replace the placeholder API key in mcp-config.json and point your MCP client at it.");
  }

  return 0;
}

export async function run(argv: string[], options: RunOptions = {}): Promise<number> {
  const io = options.io ?? defaultIo;
  const clientFactory = options.clientFactory ?? ((clientOptions) => new MRoute(clientOptions));

  if (argv.length === 0 || argv.includes("--help") || argv.includes("-h") || argv[0] === "help") {
    printHelp(io);
    return 0;
  }

  const [command, ...restArgs] = argv;
  const { flags, rest } = parseFlags(restArgs);

  if (command === "config") {
    const subcommand = rest[0];

    if (subcommand === "init") {
      return initializeConfig(io, rest[1]);
    }

    if (subcommand === "show") {
      return showConfig(io);
    }

    io.stderr("mroute config requires one subcommand: init or show.");
    return 1;
  }

  if (command === "serve") {
    return serveCommand(io, rest[0]);
  }

  const client = clientFactory(await createClientOptions(io));

  if (command === "cache") {
    if (rest[0] !== "status") {
      io.stderr("mroute cache requires one subcommand: status.");
      return 1;
    }

    const payload = client.getCacheStatus();

    if (flags.json) {
      renderJson(io, payload);
      return 0;
    }

    io.stdout(
      `backend=${payload.backend} enabled=${payload.enabled} namespace=${payload.namespace} ttlMs=${payload.ttlMs}`
    );
    if (payload.bridge) {
      io.stdout(`bridge=${payload.bridge.kind} engine=${payload.bridge.engine ?? "vllm"} mode=${payload.bridge.mode ?? "kv-offload"}`);
    }
    return 0;
  }

  if (command === "scenario") {
    const subcommand = rest[0];

    if (subcommand === "list") {
      const projects = await client.listScenarioProjects();

      if (flags.json) {
        renderJson(io, projects);
        return 0;
      }

      for (const project of projects) {
        io.stdout(`${project.id} | ${project.title} | status=${project.status} | personas=${project.personas.length}`);
      }

      return 0;
    }

    if (subcommand === "create") {
      if (!flags.title || !flags.requirement || !flags.seed) {
        io.stderr("mroute scenario create requires --title, --requirement, and --seed.");
        return 1;
      }

      const project = await client.createScenarioProject({
        title: flags.title,
        requirement: flags.requirement,
        seeds: [
          {
            title: "CLI Seed",
            kind: "note",
            content: flags.seed
          }
        ]
      });

      if (flags.json) {
        renderJson(io, project);
        return 0;
      }

      io.stdout(`${project.id} | ${project.title} | status=${project.status}`);
      return 0;
    }

    if (subcommand === "build") {
      const projectId = rest[1];

      if (!projectId) {
        io.stderr("mroute scenario build requires a project id.");
        return 1;
      }

      const project = await client.buildScenarioWorld(projectId, modelExecutionOptions(flags));

      if (flags.json) {
        renderJson(io, project);
        return 0;
      }

      io.stdout(`${project.id} | ${project.title} | personas=${project.personas.length} | status=${project.status}`);
      return 0;
    }

    if (subcommand === "run") {
      const projectId = rest[1];

      if (!projectId) {
        io.stderr("mroute scenario run requires a project id.");
        return 1;
      }

      const run = await client.runScenario(projectId, {
        ...(typeof flags.rounds === "number" ? { rounds: flags.rounds } : {}),
        ...modelExecutionOptions(flags)
      });

      if (flags.json) {
        renderJson(io, run);
        return 0;
      }

      io.stdout(`${run.id} | ${run.title} | rounds=${run.rounds.length}/${run.totalRounds} | status=${run.status}`);
      return 0;
    }

    if (subcommand === "report") {
      const runId = rest[1];

      if (!runId) {
        io.stderr("mroute scenario report requires a run id.");
        return 1;
      }

      const report = await client.generateScenarioReport(runId, modelExecutionOptions(flags));

      if (flags.json) {
        renderJson(io, report);
        return 0;
      }

      io.stdout(report.markdown);
      return 0;
    }

    if (subcommand === "ask") {
      const runId = rest[1];
      const personaId = rest[2];
      const prompt = rest[3];

      if (!runId || !personaId || !prompt) {
        io.stderr('mroute scenario ask requires: <run-id> <persona-id> "<prompt>".');
        return 1;
      }

      const reply = await client.chatWithScenarioPersona(runId, personaId, prompt, modelExecutionOptions(flags));

      if (flags.json) {
        renderJson(io, { reply });
        return 0;
      }

      io.stdout(reply);
      return 0;
    }

    io.stderr("mroute scenario requires one subcommand: list, create, build, run, report, or ask.");
    return 1;
  }

  if (command === "providers") {
    const providers = await client.listProviders({
      ...(flags.refresh ? { refresh: true } : {}),
      ...(flags.executableOnly ? { executableOnly: true } : {})
    });

    if (flags.json) {
      renderJson(io, providers);
      return 0;
    }

    for (const provider of providers) {
      io.stdout(
        `${provider.modelsDevProviderId} | ${provider.name} | kind=${provider.freeTierKind} | discovery=${provider.discoveryMode} | chat=${provider.chatSupported}`
      );
    }

    return 0;
  }

  if (command === "list") {
    const provider = providerFlag(flags);
    const models = await client.listFreeModels({
      ...(flags.refresh ? { refresh: true } : {}),
      ...(provider ? { provider } : {})
    });

    if (flags.json) {
      renderJson(io, models);
      return 0;
    }

    for (const model of models) {
      io.stdout(
        `${model.routeId} | ${model.name} | context=${model.contextLength} | inputs=${model.inputModalities.join(",")} | tools=${model.supportedParameters.includes("tools")}`
      );
    }

    return 0;
  }

  if (command === "models") {
    const provider = providerFlag(flags);
    const models = await client.listModels({
      ...(flags.refresh ? { refresh: true } : {}),
      ...(provider ? { provider } : {}),
      ...(flags.executableOnly ? { executableOnly: true } : {})
    });

    if (flags.json) {
      renderJson(io, models);
      return 0;
    }

    for (const model of models) {
      io.stdout(
        `${model.routeId} | ${model.name} | context=${model.contextLength} | free=${model.isFree} | executable=${Boolean(model.executable)} | tools=${model.supportedParameters.includes("tools")}`
      );
    }

    return 0;
  }

  if (command === "pick") {
    const provider = providerFlag(flags);
    const model = await client.pickModel({
      ...(provider ? { provider } : {}),
      modality: flags.vision ? "vision" : "text",
      tools: flags.tools,
      ...(flags.refresh ? { refresh: true } : {}),
      ...(typeof flags.minContext === "number" ? { minContext: flags.minContext } : {})
    });

    if (!model) {
      io.stderr("No free model matched the requested criteria.");
      return 1;
    }

    if (flags.json) {
      renderJson(io, model);
      return 0;
    }

    io.stdout(`${model.routeId} (${model.name})`);
    return 0;
  }

  if (command === "chat" || command === "run") {
    const prompt = rest[0];

    if (!prompt) {
      io.stderr(`mroute ${command} requires a prompt string.`);
      return 1;
    }

    const provider = providerFlag(flags);
    const request: ChatRequest = {
      modality: flags.vision ? "vision" : "text",
      tools: flags.tools,
      messages: [
        {
          role: "user",
          content: prompt
        }
      ]
    };

    if (provider) {
      request.provider = provider as NonNullable<ChatRequest["provider"]>;
    }

    if (flags.model) {
      request.model = flags.model;
    }

    if (typeof flags.minContext === "number") {
      request.minContext = flags.minContext;
    }

    const response = await client.chat(request);

    if (flags.json) {
      renderJson(io, response);
      return 0;
    }

    const firstChoice = response.choices[0];
    io.stdout(renderChatContent(firstChoice?.message.content ?? ""));
    return 0;
  }

  if (command === "init") {
    const target = rest[0];
    const templateName = flags.template ?? "node";

    return initializeStarter(io, target, templateName);
  }

  io.stderr(`Unknown command: ${command}`);
  printHelp(io);
  return 1;
}

async function main(): Promise<void> {
  try {
    const exitCode = await run(process.argv.slice(2));
    process.exitCode = exitCode;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    process.stderr.write(`${message}\n`);
    process.exitCode = 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  void main();
}
