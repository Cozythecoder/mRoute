import { stdin, stdout } from "node:process";

import { MRoute, type ChatRequest, type PickModelOptions, type ProviderId } from "mroute";

type JsonRpcId = string | number | null;

interface JsonRpcRequest {
  jsonrpc: "2.0";
  id?: JsonRpcId;
  method: string;
  params?: Record<string, unknown>;
}

interface JsonRpcResponse {
  jsonrpc: "2.0";
  id: JsonRpcId;
  result?: unknown;
  error?: {
    code: number;
    message: string;
  };
}

export interface McpClient {
  listProviders(options?: { refresh?: boolean; executableOnly?: boolean }): Promise<Awaited<ReturnType<MRoute["listProviders"]>>>;
  listModels(options?: {
    refresh?: boolean;
    provider?: ProviderId;
    executableOnly?: boolean;
  }): Promise<Awaited<ReturnType<MRoute["listModels"]>>>;
  listFreeModels(options?: { refresh?: boolean; provider?: ProviderId }): Promise<Awaited<ReturnType<MRoute["listFreeModels"]>>>;
  pickModel(options?: PickModelOptions): Promise<Awaited<ReturnType<MRoute["pickModel"]>>>;
  chat(request: ChatRequest): Promise<Awaited<ReturnType<MRoute["chat"]>>>;
  getCacheStatus(): ReturnType<MRoute["getCacheStatus"]>;
  listScenarioProjects(): Promise<Awaited<ReturnType<MRoute["listScenarioProjects"]>>>;
  createScenarioProject(input: Parameters<MRoute["createScenarioProject"]>[0]): Promise<Awaited<ReturnType<MRoute["createScenarioProject"]>>>;
  buildScenarioWorld(
    projectId: string,
    options?: Parameters<MRoute["buildScenarioWorld"]>[1]
  ): Promise<Awaited<ReturnType<MRoute["buildScenarioWorld"]>>>;
  runScenario(projectId: string, options?: Parameters<MRoute["runScenario"]>[1]): Promise<Awaited<ReturnType<MRoute["runScenario"]>>>;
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

function createMcpClient(): McpClient {
  return new MRoute({
    ...(process.env.OPENROUTER_API_KEY ? { apiKey: process.env.OPENROUTER_API_KEY } : {}),
    ...(process.env.OPENROUTER_BASE_URL ? { baseUrl: process.env.OPENROUTER_BASE_URL } : {})
  });
}

function textResult(value: unknown, isError = false): { content: Array<{ type: "text"; text: string }>; isError: boolean } {
  return {
    content: [
      {
        type: "text",
        text: JSON.stringify(value, null, 2)
      }
    ],
    isError
  };
}

function asBoolean(value: unknown): boolean | undefined {
  return typeof value === "boolean" ? value : undefined;
}

function asNumber(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

function asString(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined;
}

function buildPickOptions(params: Record<string, unknown> | undefined): PickModelOptions {
  const options: PickModelOptions = {};
  const modality = asString(params?.modality);
  const tools = asBoolean(params?.tools);
  const minContext = asNumber(params?.minContext);
  const refresh = asBoolean(params?.refresh);
  const provider = asString(params?.provider) as ProviderId | undefined;

  if (provider) {
    options.provider = provider;
  }

  if (modality === "text" || modality === "vision") {
    options.modality = modality;
  }

  if (typeof tools === "boolean") {
    options.tools = tools;
  }

  if (typeof minContext === "number") {
    options.minContext = minContext;
  }

  if (typeof refresh === "boolean") {
    options.refresh = refresh;
  }

  return options;
}

export class MRouteMcpServer {
  public constructor(private readonly client: McpClient = createMcpClient()) {}

  public async handleRequest(message: JsonRpcRequest): Promise<JsonRpcResponse | undefined> {
    if (message.method === "notifications/initialized") {
      return undefined;
    }

    if (message.method === "initialize") {
      return {
        jsonrpc: "2.0",
        id: message.id ?? null,
        result: {
          protocolVersion: "2025-06-18",
          serverInfo: {
            name: "mroute-mcp",
            version: "0.1.0"
          },
          capabilities: {
            tools: {
              listChanged: false
            }
          }
        }
      };
    }

    if (message.method === "tools/list") {
      return {
        jsonrpc: "2.0",
        id: message.id ?? null,
        result: {
          tools: [
            {
              name: "cache_status",
              title: "Cache Status",
              description: "Return the active mRoute LLM cache backend and LMCache bridge status.",
              inputSchema: {
                type: "object",
                properties: {}
              }
            },
            {
              name: "list_free_providers",
              title: "List Free Providers",
              description: "Return mRoute's current provider catalog for free-tier routing.",
              inputSchema: {
                type: "object",
                properties: {}
              }
            },
            {
              name: "list_free_models",
              title: "List Free Models",
              description: "Return free models from OpenRouter or free-tier catalog offers from another provider.",
              inputSchema: {
                type: "object",
                properties: {
                  provider: { type: "string", description: "Provider ID such as openrouter, google, groq, or alibaba." },
                  refresh: { type: "boolean", description: "Bypass cache and refresh live OpenRouter discovery." }
                }
              }
            },
            {
              name: "pick_best_model",
              title: "Pick Best Model",
              description: "Pick the best free model for the requested provider, modality, tools, and context needs.",
              inputSchema: {
                type: "object",
                properties: {
                  provider: { type: "string" },
                  modality: { type: "string", enum: ["text", "vision"] },
                  tools: { type: "boolean" },
                  minContext: { type: "number" },
                  refresh: { type: "boolean" }
                }
              }
            },
            {
              name: "chat_with_model",
              title: "Chat With Model",
              description: "Send a chat request through mRoute using a validated free model or provider/model route ID.",
              inputSchema: {
                type: "object",
                properties: {
                  prompt: { type: "string" },
                  messages: { type: "array" },
                  provider: { type: "string" },
                  model: { type: "string" },
                  modality: { type: "string", enum: ["text", "vision"] },
                  tools: { type: "boolean" },
                  minContext: { type: "number" }
                }
              }
            },
            {
              name: "create_scenario",
              title: "Create Scenario",
              description: "Create a scenario project from a title, requirement, and seed material.",
              inputSchema: {
                type: "object",
                properties: {
                  title: { type: "string" },
                  requirement: { type: "string" },
                  seed: { type: "string" }
                },
                required: ["title", "requirement", "seed"]
              }
            },
            {
              name: "list_scenarios",
              title: "List Scenarios",
              description: "List stored scenario projects.",
              inputSchema: {
                type: "object",
                properties: {}
              }
            },
            {
              name: "build_scenario_world",
              title: "Build Scenario World",
              description: "Extract entities and personas for a stored scenario project.",
              inputSchema: {
                type: "object",
                properties: {
                  projectId: { type: "string" },
                  model: { type: "string" },
                  provider: { type: "string" }
                },
                required: ["projectId"]
              }
            },
            {
              name: "run_scenario",
              title: "Run Scenario",
              description: "Run the scenario simulation for a stored project.",
              inputSchema: {
                type: "object",
                properties: {
                  projectId: { type: "string" },
                  rounds: { type: "number" },
                  model: { type: "string" },
                  provider: { type: "string" }
                },
                required: ["projectId"]
              }
            },
            {
              name: "generate_scenario_report",
              title: "Generate Scenario Report",
              description: "Generate a report from a completed scenario run.",
              inputSchema: {
                type: "object",
                properties: {
                  runId: { type: "string" },
                  model: { type: "string" },
                  provider: { type: "string" }
                },
                required: ["runId"]
              }
            },
            {
              name: "chat_with_scenario_persona",
              title: "Chat With Scenario Persona",
              description: "Chat with a persona inside a stored scenario run.",
              inputSchema: {
                type: "object",
                properties: {
                  runId: { type: "string" },
                  personaId: { type: "string" },
                  prompt: { type: "string" },
                  model: { type: "string" },
                  provider: { type: "string" }
                },
                required: ["runId", "personaId", "prompt"]
              }
            }
          ]
        }
      };
    }

    if (message.method === "tools/call") {
      try {
        const name = asString(message.params?.name);
        const args = (message.params?.arguments as Record<string, unknown> | undefined) ?? {};

        if (name === "cache_status") {
          return {
            jsonrpc: "2.0",
            id: message.id ?? null,
            result: textResult({ cache: this.client.getCacheStatus() })
          };
        }

        if (name === "list_free_providers") {
          return {
            jsonrpc: "2.0",
            id: message.id ?? null,
            result: textResult({ providers: await this.client.listProviders({ executableOnly: true }) })
          };
        }

        if (name === "list_free_models") {
          const models = await this.client.listFreeModels({
            ...(typeof args.refresh === "boolean" ? { refresh: args.refresh } : {}),
            ...(typeof args.provider === "string" ? { provider: args.provider as ProviderId } : {})
          });

          return {
            jsonrpc: "2.0",
            id: message.id ?? null,
            result: textResult({ models })
          };
        }

        if (name === "pick_best_model") {
          const model = await this.client.pickModel(buildPickOptions(args));

          return {
            jsonrpc: "2.0",
            id: message.id ?? null,
            result: textResult(
              model ?? {
                error: "No free model matched the supplied criteria."
              },
              !model
            )
          };
        }

        if (name === "chat_with_model") {
          const prompt = asString(args.prompt);
          const rawMessages = Array.isArray(args.messages) ? args.messages : undefined;
          const request: ChatRequest = {
            messages: rawMessages
              ? (rawMessages as ChatRequest["messages"])
              : prompt
                ? [{ role: "user", content: prompt }]
                : []
          };

          if (typeof args.provider === "string") {
            request.provider = args.provider as NonNullable<ChatRequest["provider"]>;
          }

          if (typeof args.model === "string") {
            request.model = args.model;
          }

          if (args.modality === "vision" || args.modality === "text") {
            request.modality = args.modality;
          }

          if (typeof args.tools === "boolean") {
            request.tools = args.tools;
          }

          if (typeof args.minContext === "number") {
            request.minContext = args.minContext;
          }

          if (request.messages.length === 0) {
            return {
              jsonrpc: "2.0",
              id: message.id ?? null,
              result: textResult({ error: "Provide either prompt or messages." }, true)
            };
          }

          const response = await this.client.chat(request);

          return {
            jsonrpc: "2.0",
            id: message.id ?? null,
            result: textResult({
              model: response.model,
              response
            })
          };
        }

        if (name === "create_scenario") {
          const title = asString(args.title);
          const requirement = asString(args.requirement);
          const seed = asString(args.seed);

          if (!title || !requirement || !seed) {
            throw new Error("create_scenario requires title, requirement, and seed.");
          }

          return {
            jsonrpc: "2.0",
            id: message.id ?? null,
            result: textResult(
              await this.client.createScenarioProject({
                title,
                requirement,
                seeds: [
                  {
                    title: "MCP Seed",
                    kind: "note",
                    content: seed
                  }
                ]
              })
            )
          };
        }

        if (name === "list_scenarios") {
          return {
            jsonrpc: "2.0",
            id: message.id ?? null,
            result: textResult({ projects: await this.client.listScenarioProjects() })
          };
        }

        if (name === "build_scenario_world") {
          const projectId = asString(args.projectId);
          const model = asString(args.model);
          const provider = asString(args.provider);

          if (!projectId) {
            throw new Error("build_scenario_world requires projectId.");
          }

          return {
            jsonrpc: "2.0",
            id: message.id ?? null,
            result: textResult(
              await this.client.buildScenarioWorld(projectId, {
                ...(model ? { model } : {}),
                ...(provider ? { provider } : {})
              })
            )
          };
        }

        if (name === "run_scenario") {
          const projectId = asString(args.projectId);
          const rounds = asNumber(args.rounds);
          const model = asString(args.model);
          const provider = asString(args.provider);

          if (!projectId) {
            throw new Error("run_scenario requires projectId.");
          }

          return {
            jsonrpc: "2.0",
            id: message.id ?? null,
            result: textResult(
              await this.client.runScenario(projectId, {
                ...(typeof rounds === "number" ? { rounds } : {}),
                ...(model ? { model } : {}),
                ...(provider ? { provider } : {})
              })
            )
          };
        }

        if (name === "generate_scenario_report") {
          const runId = asString(args.runId);
          const model = asString(args.model);
          const provider = asString(args.provider);

          if (!runId) {
            throw new Error("generate_scenario_report requires runId.");
          }

          return {
            jsonrpc: "2.0",
            id: message.id ?? null,
            result: textResult(
              await this.client.generateScenarioReport(runId, {
                ...(model ? { model } : {}),
                ...(provider ? { provider } : {})
              })
            )
          };
        }

        if (name === "chat_with_scenario_persona") {
          const runId = asString(args.runId);
          const personaId = asString(args.personaId);
          const prompt = asString(args.prompt);
          const model = asString(args.model);
          const provider = asString(args.provider);

          if (!runId || !personaId || !prompt) {
            throw new Error("chat_with_scenario_persona requires runId, personaId, and prompt.");
          }

          return {
            jsonrpc: "2.0",
            id: message.id ?? null,
            result: textResult({
              reply: await this.client.chatWithScenarioPersona(runId, personaId, prompt, {
                ...(model ? { model } : {}),
                ...(provider ? { provider } : {})
              })
            })
          };
        }

        return {
          jsonrpc: "2.0",
          id: message.id ?? null,
          result: textResult({ error: `Unknown tool: ${name ?? "undefined"}` }, true)
        };
      } catch (error) {
        return {
          jsonrpc: "2.0",
          id: message.id ?? null,
          result: textResult({ error: error instanceof Error ? error.message : "Tool call failed." }, true)
        };
      }
    }

    return {
      jsonrpc: "2.0",
      id: message.id ?? null,
      error: {
        code: -32601,
        message: `Method not found: ${message.method}`
      }
    };
  }
}

function encodeMessage(message: JsonRpcResponse): string {
  const payload = JSON.stringify(message);
  const contentLength = Buffer.byteLength(payload, "utf8");

  return `Content-Length: ${contentLength}\r\n\r\n${payload}`;
}

async function* decodeMessages(): AsyncGenerator<JsonRpcRequest> {
  let buffer = "";

  for await (const chunk of stdin) {
    buffer += chunk.toString("utf8");

    while (true) {
      const separator = buffer.indexOf("\r\n\r\n");

      if (separator === -1) {
        break;
      }

      const headerBlock = buffer.slice(0, separator);
      const headers = new Map(
        headerBlock.split("\r\n").map((line) => {
          const [name, ...rest] = line.split(":");
          return [name?.toLowerCase() ?? "", rest.join(":").trim()];
        })
      );
      const contentLength = Number(headers.get("content-length") ?? "0");
      const bodyStart = separator + 4;
      const bodyEnd = bodyStart + contentLength;

      if (buffer.length < bodyEnd) {
        break;
      }

      const body = buffer.slice(bodyStart, bodyEnd);
      buffer = buffer.slice(bodyEnd);

      yield JSON.parse(body) as JsonRpcRequest;
    }
  }
}

export async function runStdioServer(server = new MRouteMcpServer()): Promise<void> {
  for await (const message of decodeMessages()) {
    const response = await server.handleRequest(message);

    if (response) {
      stdout.write(encodeMessage(response));
    }
  }
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  void runStdioServer();
}
