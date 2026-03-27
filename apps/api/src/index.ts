import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";

import {
  MRoute,
  type ChatRequest,
  type NormalizedModel,
  type OpenRouterChatResponse,
  type PickModelOptions,
  type ProviderId
} from "mroute";

export interface ApiClient {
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
  getRuntimePaths(): ReturnType<MRoute["getRuntimePaths"]>;
  listAgents(): Promise<Awaited<ReturnType<MRoute["listAgents"]>>>;
  listCommands(): Promise<Awaited<ReturnType<MRoute["listCommands"]>>>;
  listPermissions(): Promise<Awaited<ReturnType<MRoute["listPermissions"]>>>;
  createSession(options?: Parameters<MRoute["createSession"]>[0]): Promise<Awaited<ReturnType<MRoute["createSession"]>>>;
  listSessions(): Promise<Awaited<ReturnType<MRoute["listSessions"]>>>;
  getSession(sessionId: string): Promise<Awaited<ReturnType<MRoute["getSession"]>>>;
  sendSessionMessage(
    sessionId: string,
    input: Parameters<MRoute["sendSessionMessage"]>[1]
  ): Promise<Awaited<ReturnType<MRoute["sendSessionMessage"]>>>;
  listApprovals(filters?: Parameters<MRoute["listApprovals"]>[0]): Promise<Awaited<ReturnType<MRoute["listApprovals"]>>>;
  resolveApproval(
    id: string,
    status: Parameters<MRoute["resolveApproval"]>[1]
  ): Promise<Awaited<ReturnType<MRoute["resolveApproval"]>>>;
  listPlugins(): Promise<Awaited<ReturnType<MRoute["listPlugins"]>>>;
  listChannels(): Promise<Awaited<ReturnType<MRoute["listChannels"]>>>;
  listNodes(): Promise<Awaited<ReturnType<MRoute["listNodes"]>>>;
  getSecureStatus(): Promise<Awaited<ReturnType<MRoute["getSecureStatus"]>>>;
  listScenarioProjects(): Promise<Awaited<ReturnType<MRoute["listScenarioProjects"]>>>;
  createScenarioProject(input: Parameters<MRoute["createScenarioProject"]>[0]): Promise<Awaited<ReturnType<MRoute["createScenarioProject"]>>>;
  getScenarioProject(projectId: string): Promise<Awaited<ReturnType<MRoute["getScenarioProject"]>>>;
  buildScenarioWorld(
    projectId: string,
    options?: Parameters<MRoute["buildScenarioWorld"]>[1]
  ): Promise<Awaited<ReturnType<MRoute["buildScenarioWorld"]>>>;
  runScenario(projectId: string, options?: Parameters<MRoute["runScenario"]>[1]): Promise<Awaited<ReturnType<MRoute["runScenario"]>>>;
  listScenarioRuns(projectId?: string): Promise<Awaited<ReturnType<MRoute["listScenarioRuns"]>>>;
  getScenarioRun(runId: string): Promise<Awaited<ReturnType<MRoute["getScenarioRun"]>>>;
  generateScenarioReport(
    runId: string,
    options?: Parameters<MRoute["generateScenarioReport"]>[1]
  ): Promise<Awaited<ReturnType<MRoute["generateScenarioReport"]>>>;
  listScenarioReports(projectId?: string): Promise<Awaited<ReturnType<MRoute["listScenarioReports"]>>>;
  getScenarioReport(reportId: string): Promise<Awaited<ReturnType<MRoute["getScenarioReport"]>>>;
  chatWithScenarioPersona(
    runId: string,
    personaId: string,
    prompt: string,
    options?: Parameters<MRoute["chatWithScenarioPersona"]>[3]
  ): Promise<Awaited<ReturnType<MRoute["chatWithScenarioPersona"]>>>;
}

export interface RouteRequest {
  method: string;
  url: string;
  body?: string;
}

export interface RouteResponse {
  status: number;
  body: unknown;
  headers?: Record<string, string>;
}

export interface ApiServerOptions {
  client?: ApiClient;
  host?: string;
  port?: number;
}

interface OpenAiChatCompletionsRequest extends Record<string, unknown> {
  model?: string;
  messages?: ChatRequest["messages"];
  stream?: boolean;
}

interface ScenarioPromptRequest {
  prompt?: string;
  model?: string;
  provider?: string;
}

function normalizeScenarioSeeds(value: unknown): Parameters<MRoute["createScenarioProject"]>[0]["seeds"] | undefined {
  if (!Array.isArray(value) || value.length === 0) {
    return undefined;
  }

  const normalized = value
    .map((entry, index) => {
      if (typeof entry === "string" && entry.trim().length > 0) {
        return {
          title: `Seed ${index + 1}`,
          kind: "note" as const,
          content: entry.trim()
        };
      }

      if (
        entry &&
        typeof entry === "object" &&
        typeof (entry as { title?: unknown }).title === "string" &&
        typeof (entry as { kind?: unknown }).kind === "string" &&
        typeof (entry as { content?: unknown }).content === "string"
      ) {
        return {
          title: (entry as { title: string }).title,
          kind: (entry as { kind: "text" | "note" | "report" | "article" }).kind,
          content: (entry as { content: string }).content,
          ...((entry as { source?: string }).source ? { source: (entry as { source: string }).source } : {})
        };
      }

      return undefined;
    })
    .filter((entry): entry is Parameters<MRoute["createScenarioProject"]>[0]["seeds"][number] => Boolean(entry));

  return normalized.length > 0 ? normalized : undefined;
}

function createApiClient(): ApiClient {
  return new MRoute({
    ...(process.env.OPENROUTER_API_KEY ? { apiKey: process.env.OPENROUTER_API_KEY } : {}),
    ...(process.env.OPENROUTER_BASE_URL ? { baseUrl: process.env.OPENROUTER_BASE_URL } : {})
  });
}

function jsonResponse(status: number, body: unknown, headers?: Record<string, string>): RouteResponse {
  return {
    status,
    body,
    ...(headers ? { headers } : {})
  };
}

function parseBoolean(value: string | null): boolean | undefined {
  if (value == null) {
    return undefined;
  }

  if (value === "1" || value.toLowerCase() === "true") {
    return true;
  }

  if (value === "0" || value.toLowerCase() === "false") {
    return false;
  }

  return undefined;
}

function parseNumber(value: string | null): number | undefined {
  if (value == null || value.trim() === "") {
    return undefined;
  }

  const parsed = Number(value);

  return Number.isFinite(parsed) ? parsed : undefined;
}

function parseProvider(value: string | null): ProviderId | undefined {
  return (value ?? undefined) as ProviderId | undefined;
}

async function listCompatibleModels(
  client: ApiClient,
  options: {
    provider?: ProviderId;
    refresh?: boolean;
  } = {}
): Promise<NormalizedModel[]> {
  return client.listModels({
    ...(options.provider ? { provider: options.provider } : {}),
    ...(typeof options.refresh === "boolean" ? { refresh: options.refresh } : {}),
    executableOnly: true
  });
}

function toOpenAiModel(model: NormalizedModel): {
  id: string;
  object: "model";
  created: number;
  owned_by: string;
} {
  return {
    id: model.routeId,
    object: "model",
    created: 0,
    owned_by: model.provider
  };
}

function toOpenAiChatCompletion(
  response: OpenRouterChatResponse,
  requestedModel?: string
): {
  id: string;
  object: "chat.completion";
  created: number;
  model: string;
  choices: Array<{
    index: number;
    message: {
      role: string;
      content: unknown;
    };
    finish_reason: string | null;
  }>;
  usage?: OpenRouterChatResponse["usage"];
} {
  return {
    id: response.id,
    object: "chat.completion",
    created: typeof response.created === "number" ? response.created : Math.floor(Date.now() / 1000),
    model: requestedModel ?? response.model,
    choices: response.choices.map((choice) => ({
      index: choice.index,
      message: {
        role: choice.message.role,
        content: choice.message.content
      },
      finish_reason: choice.finish_reason ?? "stop"
    })),
    ...(response.usage ? { usage: response.usage } : {})
  };
}

function pickOptionsFromQuery(url: URL): PickModelOptions {
  const provider = parseProvider(url.searchParams.get("provider"));
  const options: PickModelOptions = {
    ...(provider ? { provider } : {}),
    modality: url.searchParams.get("modality") === "vision" ? "vision" : "text"
  };
  const tools = parseBoolean(url.searchParams.get("tools"));
  const minContext = parseNumber(url.searchParams.get("minContext"));
  const refresh = parseBoolean(url.searchParams.get("refresh"));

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

function withCorsHeaders(headers?: Record<string, string>): Record<string, string> {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    ...(headers ?? {})
  };
}

function pathSegments(pathname: string): string[] {
  return pathname.split("/").filter(Boolean);
}

function classifyRouteError(error: unknown): RouteResponse | undefined {
  const message = error instanceof Error ? error.message : String(error);

  if (/does not have a built world yet/i.test(message)) {
    return jsonResponse(409, { error: message }, withCorsHeaders());
  }

  if (/was not found|not found/i.test(message)) {
    return jsonResponse(404, { error: message }, withCorsHeaders());
  }

  if (/approval required/i.test(message)) {
    return jsonResponse(403, { error: message }, withCorsHeaders());
  }

  return undefined;
}

export async function routeApiRequest(request: RouteRequest, client: ApiClient): Promise<RouteResponse> {
  const url = new URL(request.url, "http://localhost");
  const segments = pathSegments(url.pathname);

  try {
    if (request.method === "OPTIONS") {
      return jsonResponse(204, "", withCorsHeaders());
    }

    if (request.method === "GET" && url.pathname === "/") {
      return jsonResponse(
        200,
        {
          name: "mRoute API",
          version: "0.1.0",
          endpoints: [
            "/health",
            "/providers",
            "/providers/free",
            "/models",
            "/models/free",
            "/pick",
            "/chat",
            "/cache",
            "/runtime",
            "/security",
            "/agents",
            "/commands",
            "/permissions",
            "/plugins",
            "/channels",
            "/nodes",
            "/sessions",
            "/approvals",
            "/scenarios",
            "/scenario-runs",
            "/scenario-reports",
            "/v1/models",
            "/v1/chat/completions"
          ]
        },
        withCorsHeaders()
      );
    }

    if (request.method === "GET" && url.pathname === "/health") {
      return jsonResponse(200, { ok: true, service: "mroute-api" }, withCorsHeaders());
    }

    if (request.method === "GET" && url.pathname === "/cache") {
      return jsonResponse(200, { cache: client.getCacheStatus() }, withCorsHeaders());
    }

    if (request.method === "GET" && url.pathname === "/runtime") {
      const [security, agents, commands, permissions, plugins, channels, nodes, sessions, approvals] = await Promise.all([
        client.getSecureStatus(),
        client.listAgents(),
        client.listCommands(),
        client.listPermissions(),
        client.listPlugins(),
        client.listChannels(),
        client.listNodes(),
        client.listSessions(),
        client.listApprovals({ status: "pending" })
      ]);

      return jsonResponse(
        200,
        {
          runtime: {
            paths: client.getRuntimePaths(),
            cache: client.getCacheStatus(),
            security,
            counts: {
              agents: agents.length,
              commands: commands.length,
              permissions: permissions.length,
              plugins: plugins.length,
              channels: channels.length,
              nodes: nodes.length,
              sessions: sessions.length,
              pendingApprovals: approvals.length
            }
          }
        },
        withCorsHeaders()
      );
    }

    if (request.method === "GET" && url.pathname === "/security") {
      return jsonResponse(200, { security: await client.getSecureStatus() }, withCorsHeaders());
    }

    if (request.method === "GET" && url.pathname === "/agents") {
      return jsonResponse(200, { agents: await client.listAgents() }, withCorsHeaders());
    }

    if (request.method === "GET" && url.pathname === "/commands") {
      return jsonResponse(200, { commands: await client.listCommands() }, withCorsHeaders());
    }

    if (request.method === "GET" && url.pathname === "/permissions") {
      return jsonResponse(200, { permissions: await client.listPermissions() }, withCorsHeaders());
    }

    if (request.method === "GET" && url.pathname === "/plugins") {
      return jsonResponse(200, { plugins: await client.listPlugins() }, withCorsHeaders());
    }

    if (request.method === "GET" && url.pathname === "/channels") {
      return jsonResponse(200, { channels: await client.listChannels() }, withCorsHeaders());
    }

    if (request.method === "GET" && url.pathname === "/nodes") {
      return jsonResponse(200, { nodes: await client.listNodes() }, withCorsHeaders());
    }

    if (request.method === "GET" && url.pathname === "/sessions") {
      return jsonResponse(200, { sessions: await client.listSessions() }, withCorsHeaders());
    }

    if (request.method === "POST" && url.pathname === "/sessions") {
      let payload: Parameters<MRoute["createSession"]>[0] = {};

      try {
        payload = JSON.parse(request.body ?? "{}") as Parameters<MRoute["createSession"]>[0];
      } catch {
        return jsonResponse(400, { error: "Request body must be valid JSON." }, withCorsHeaders());
      }

      return jsonResponse(201, { session: await client.createSession(payload) }, withCorsHeaders());
    }

    if (segments[0] === "sessions" && segments.length === 2 && request.method === "GET") {
      const session = await client.getSession(segments[1]!);

      if (!session) {
        return jsonResponse(404, { error: "Session not found." }, withCorsHeaders());
      }

      return jsonResponse(200, { session }, withCorsHeaders());
    }

    if (segments[0] === "sessions" && segments[2] === "messages" && request.method === "POST") {
      let payload: Parameters<MRoute["sendSessionMessage"]>[1];

      try {
        payload = JSON.parse(request.body ?? "{}") as Parameters<MRoute["sendSessionMessage"]>[1];
      } catch {
        return jsonResponse(400, { error: "Request body must be valid JSON." }, withCorsHeaders());
      }

      if (!payload?.content) {
        return jsonResponse(400, { error: "Session message requests require content." }, withCorsHeaders());
      }

      return jsonResponse(200, await client.sendSessionMessage(segments[1]!, payload), withCorsHeaders());
    }

    if (request.method === "GET" && url.pathname === "/approvals") {
      const status = url.searchParams.get("status");
      const sessionId = url.searchParams.get("sessionId") ?? undefined;
      const approvals = await client.listApprovals({
        ...(sessionId ? { sessionId } : {}),
        ...(status === "pending" || status === "approved" || status === "denied" ? { status } : {})
      });
      return jsonResponse(200, { approvals }, withCorsHeaders());
    }

    if (segments[0] === "approvals" && segments.length === 2 && request.method === "POST") {
      let payload: { status?: "approved" | "denied" };

      try {
        payload = JSON.parse(request.body ?? "{}") as { status?: "approved" | "denied" };
      } catch {
        return jsonResponse(400, { error: "Request body must be valid JSON." }, withCorsHeaders());
      }

      if (payload.status !== "approved" && payload.status !== "denied") {
        return jsonResponse(400, { error: 'Approval resolution requires status "approved" or "denied".' }, withCorsHeaders());
      }

      return jsonResponse(200, { approval: await client.resolveApproval(segments[1]!, payload.status) }, withCorsHeaders());
    }

    if (request.method === "GET" && url.pathname === "/providers/free") {
      return jsonResponse(200, { providers: await client.listProviders({ executableOnly: true }) }, withCorsHeaders());
    }

    if (request.method === "GET" && url.pathname === "/providers") {
      const refresh = parseBoolean(url.searchParams.get("refresh"));
      const executableOnly = parseBoolean(url.searchParams.get("executableOnly"));

      return jsonResponse(
        200,
        {
          providers: await client.listProviders({
            ...(typeof refresh === "boolean" ? { refresh } : {}),
            ...(typeof executableOnly === "boolean" ? { executableOnly } : {})
          })
        },
        withCorsHeaders()
      );
    }

    if (request.method === "GET" && url.pathname === "/models/free") {
      const refresh = parseBoolean(url.searchParams.get("refresh"));
      const provider = parseProvider(url.searchParams.get("provider"));
      const models = await client.listFreeModels({
        ...(typeof refresh === "boolean" ? { refresh } : {}),
        ...(provider ? { provider } : {})
      });

      return jsonResponse(200, { models }, withCorsHeaders());
    }

    if (request.method === "GET" && url.pathname === "/models") {
      const refresh = parseBoolean(url.searchParams.get("refresh"));
      const provider = parseProvider(url.searchParams.get("provider"));
      const executableOnly = parseBoolean(url.searchParams.get("executableOnly"));
      const models = await client.listModels({
        ...(typeof refresh === "boolean" ? { refresh } : {}),
        ...(provider ? { provider } : {}),
        ...(typeof executableOnly === "boolean" ? { executableOnly } : {})
      });

      return jsonResponse(200, { models }, withCorsHeaders());
    }

    if (request.method === "GET" && url.pathname === "/v1/models") {
      const refresh = parseBoolean(url.searchParams.get("refresh"));
      const provider = parseProvider(url.searchParams.get("provider"));
      const models = await listCompatibleModels(client, {
        ...(typeof refresh === "boolean" ? { refresh } : {}),
        ...(provider ? { provider } : {})
      });

      return jsonResponse(
        200,
        {
          object: "list",
          data: models.map(toOpenAiModel)
        },
        withCorsHeaders()
      );
    }

    if (request.method === "GET" && url.pathname === "/pick") {
      const model = await client.pickModel(pickOptionsFromQuery(url));

      if (!model) {
        return jsonResponse(404, { error: "No free model matched the supplied criteria." }, withCorsHeaders());
      }

      return jsonResponse(200, { model }, withCorsHeaders());
    }

    if (request.method === "POST" && url.pathname === "/chat") {
      let payload: ChatRequest;

      try {
        payload = JSON.parse(request.body ?? "{}") as ChatRequest;
      } catch {
        return jsonResponse(400, { error: "Request body must be valid JSON." }, withCorsHeaders());
      }

      if (!Array.isArray(payload.messages) || payload.messages.length === 0) {
        return jsonResponse(400, { error: "The chat request must include a non-empty messages array." }, withCorsHeaders());
      }

      const response = await client.chat(payload);
      return jsonResponse(200, response, withCorsHeaders());
    }

    if (request.method === "POST" && url.pathname === "/v1/chat/completions") {
      let payload: OpenAiChatCompletionsRequest;

      try {
        payload = JSON.parse(request.body ?? "{}") as OpenAiChatCompletionsRequest;
      } catch {
        return jsonResponse(400, { error: "Request body must be valid JSON." }, withCorsHeaders());
      }

      if (payload.stream === true) {
        return jsonResponse(400, { error: "Streaming is not supported yet. Send stream=false." }, withCorsHeaders());
      }

      if (!Array.isArray(payload.messages) || payload.messages.length === 0) {
        return jsonResponse(400, { error: "The request must include a non-empty messages array." }, withCorsHeaders());
      }

      const response = await client.chat(payload as ChatRequest);

      return jsonResponse(
        200,
        toOpenAiChatCompletion(response, typeof payload.model === "string" ? payload.model : undefined),
        withCorsHeaders()
      );
    }

    if (request.method === "GET" && url.pathname === "/scenarios") {
      return jsonResponse(200, { projects: await client.listScenarioProjects() }, withCorsHeaders());
    }

    if (request.method === "POST" && url.pathname === "/scenarios") {
      let payload: Parameters<MRoute["createScenarioProject"]>[0];

      try {
        payload = JSON.parse(request.body ?? "{}") as Parameters<MRoute["createScenarioProject"]>[0];
      } catch {
        return jsonResponse(400, { error: "Request body must be valid JSON." }, withCorsHeaders());
      }

      const seeds = normalizeScenarioSeeds(payload?.seeds);

      if (!payload?.title || !payload.requirement || !seeds) {
        return jsonResponse(
          400,
          { error: "Scenario creation requires title, requirement, and a non-empty seeds array of strings or seed objects." },
          withCorsHeaders()
        );
      }

      return jsonResponse(
        201,
        {
          project: await client.createScenarioProject({
            ...payload,
            seeds
          })
        },
        withCorsHeaders()
      );
    }

    if (segments[0] === "scenarios" && segments.length === 2 && request.method === "GET") {
      const project = await client.getScenarioProject(segments[1]!);

      if (!project) {
        return jsonResponse(404, { error: "Scenario project not found." }, withCorsHeaders());
      }

      return jsonResponse(200, { project }, withCorsHeaders());
    }

    if (segments[0] === "scenarios" && segments[2] === "build" && request.method === "POST") {
      let payload: { model?: string; provider?: string } = {};

      try {
        payload = JSON.parse(request.body ?? "{}") as { model?: string; provider?: string };
      } catch {
        return jsonResponse(400, { error: "Request body must be valid JSON." }, withCorsHeaders());
      }

      return jsonResponse(
        200,
        {
          project: await client.buildScenarioWorld(segments[1]!, payload)
        },
        withCorsHeaders()
      );
    }

    if (segments[0] === "scenarios" && segments[2] === "run" && request.method === "POST") {
      let payload: Parameters<MRoute["runScenario"]>[1] = {};

      try {
        payload = JSON.parse(request.body ?? "{}") as Parameters<MRoute["runScenario"]>[1];
      } catch {
        return jsonResponse(400, { error: "Request body must be valid JSON." }, withCorsHeaders());
      }

      return jsonResponse(
        200,
        {
          run: await client.runScenario(segments[1]!, payload)
        },
        withCorsHeaders()
      );
    }

    if (request.method === "GET" && url.pathname === "/scenario-runs") {
      const projectId = url.searchParams.get("projectId") ?? undefined;
      return jsonResponse(200, { runs: await client.listScenarioRuns(projectId) }, withCorsHeaders());
    }

    if (segments[0] === "scenario-runs" && segments.length === 2 && request.method === "GET") {
      const run = await client.getScenarioRun(segments[1]!);

      if (!run) {
        return jsonResponse(404, { error: "Scenario run not found." }, withCorsHeaders());
      }

      return jsonResponse(200, { run }, withCorsHeaders());
    }

    if (segments[0] === "scenario-runs" && segments[2] === "report" && request.method === "POST") {
      let payload: { model?: string; provider?: string } = {};

      try {
        payload = JSON.parse(request.body ?? "{}") as { model?: string; provider?: string };
      } catch {
        return jsonResponse(400, { error: "Request body must be valid JSON." }, withCorsHeaders());
      }

      return jsonResponse(
        200,
        {
          report: await client.generateScenarioReport(segments[1]!, payload)
        },
        withCorsHeaders()
      );
    }

    if (segments[0] === "scenario-runs" && segments[2] === "personas" && segments[4] === "chat" && request.method === "POST") {
      let payload: ScenarioPromptRequest;

      try {
        payload = JSON.parse(request.body ?? "{}") as ScenarioPromptRequest;
      } catch {
        return jsonResponse(400, { error: "Request body must be valid JSON." }, withCorsHeaders());
      }

      if (!payload.prompt) {
        return jsonResponse(400, { error: "Scenario persona chat requires a prompt." }, withCorsHeaders());
      }

      return jsonResponse(
        200,
        {
          reply: await client.chatWithScenarioPersona(segments[1]!, segments[3]!, payload.prompt, payload)
        },
        withCorsHeaders()
      );
    }

    if (request.method === "GET" && url.pathname === "/scenario-reports") {
      const projectId = url.searchParams.get("projectId") ?? undefined;
      return jsonResponse(200, { reports: await client.listScenarioReports(projectId) }, withCorsHeaders());
    }

    if (segments[0] === "scenario-reports" && segments.length === 2 && request.method === "GET") {
      const report = await client.getScenarioReport(segments[1]!);

      if (!report) {
        return jsonResponse(404, { error: "Scenario report not found." }, withCorsHeaders());
      }

      return jsonResponse(200, { report }, withCorsHeaders());
    }

    return jsonResponse(404, { error: "Not found." }, withCorsHeaders());
  } catch (error) {
    const classified = classifyRouteError(error);

    if (classified) {
      return classified;
    }

    throw error;
  }
}

async function readRequestBody(request: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];

  for await (const chunk of request) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }

  return Buffer.concat(chunks).toString("utf8");
}

function writeRouteResponse(response: ServerResponse, routeResponse: RouteResponse): void {
  const isEmpty = routeResponse.status === 204 || routeResponse.body === "";
  const body = isEmpty ? "" : JSON.stringify(routeResponse.body, null, 2);

  response.writeHead(routeResponse.status, {
    "Content-Type": "application/json; charset=utf-8",
    ...withCorsHeaders(routeResponse.headers)
  });
  response.end(body);
}

export function createApiServer(options: ApiServerOptions = {}): Server {
  const client = options.client ?? createApiClient();

  return createServer(async (request, response) => {
    try {
      const body = await readRequestBody(request);
      const routeResponse = await routeApiRequest(
        {
          method: request.method ?? "GET",
          url: request.url ?? "/",
          body
        },
        client
      );

      writeRouteResponse(response, routeResponse);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unexpected server error.";
      writeRouteResponse(response, jsonResponse(500, { error: message }, withCorsHeaders()));
    }
  });
}

export async function startApiServer(options: ApiServerOptions = {}): Promise<Server> {
  const server = createApiServer(options);
  const host = options.host ?? process.env.HOST ?? "127.0.0.1";
  const port = options.port ?? Number(process.env.PORT ?? "8787");

  await new Promise<void>((resolve) => {
    server.listen(port, host, () => resolve());
  });

  return server;
}

if (import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  const host = process.env.HOST ?? "127.0.0.1";
  const port = Number(process.env.PORT ?? "8787");

  void startApiServer({ host, port }).then(() => {
    process.stdout.write(`mRoute API listening on http://${host}:${port}\n`);
  });
}
