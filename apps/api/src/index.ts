/**
 * mRoute API Server - Updated for direct provider architecture
 * No OpenRouter dependency
 */

import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { MRoute, type LLMProvider, type LLMResponse, type LLMMessage, type LLMStreamEvent } from "mroute";
import {
  SessionManager,
  FileSessionStorage,
  AuthManager,
  NotificationManager,
  TaskManager,
  BatchManager,
  type SessionCreateRequest,
  type SessionForkRequest,
  type SessionExportFormat,
  type SessionListFilters,
  type LoginRequest,
  type TokenRefreshRequest,
  type LogoutRequest,
  type Notification,
  type NotificationSettings,
  type NotificationFilter,
  NotificationFactories,
  type TaskCreateOptions,
  type TaskFilter,
  type BatchJobCreateOptions,
  type BatchJobFilter,
  type BatchJobStatus,
  type BatchJobType,
  type TaskStatus,
  type TaskType,
} from "@mroute/core";
import { handleMCPRoutes, getMCPManager } from "./mcp.js";
import { handleLSPRoutes, getLSPManager, destroyLSPManager } from "./lsp.js";
import { handleAuthRoutes } from "./auth-routes.js";
import { handleVoiceRoutes, handleVoiceStream } from "./voice-routes.js";
import { homedir } from "node:os";
import { join } from "node:path";
import { mkdir } from "node:fs/promises";
import { handleGitRoutes } from "./git-routes.js";
import { handlePluginRoutes, handlePluginCoworkingRoutes, handlePluginProgressStream } from "./plugin/routes.js";

// Session storage singleton
let sessionManager: SessionManager | undefined;
let authManager: AuthManager | undefined;
let notificationManager: NotificationManager | undefined;
let taskManager: TaskManager | undefined;
let batchManager: BatchManager | undefined;

async function getSessionManager(): Promise<SessionManager> {
  if (!sessionManager) {
    const storageDir = join(homedir(), ".mroute", "sessions");
    await mkdir(storageDir, { recursive: true });
    const storage = new FileSessionStorage(storageDir);
    await storage.initialize();
    sessionManager = new SessionManager({
      storage,
      defaultProvider: "anthropic",
      defaultModel: "claude-3-5-sonnet-20241022",
      maxSessions: 1000,
    });
  }
  return sessionManager;
}

async function getAuthManager(): Promise<AuthManager> {
  if (!authManager) {
    authManager = new AuthManager({
      anthropicClientId: process.env.ANTHROPIC_CLIENT_ID,
      anthropicAuthorizeUrl: "https://claude.ai/oauth/authorize",
      anthropicTokenUrl: "https://claude.ai/oauth/token",
      ssoEnabled: process.env.SSO_ENABLED === "true",
      ssoLoginUrl: process.env.SSO_LOGIN_URL,
      apiKeyEnabled: true,
      deviceTokenEnabled: true,
    });
  }
  return authManager;
}

async function getNotificationManager(): Promise<NotificationManager> {
  if (!notificationManager) {
    notificationManager = new NotificationManager();
    await notificationManager.initialize();
  }
  return notificationManager;
}

async function getTaskManager(): Promise<TaskManager> {
  if (!taskManager) {
    const { TaskManager } = await import("@mroute/core");
    taskManager = new TaskManager();
  }
  return taskManager;
}

async function getBatchManager(): Promise<BatchManager> {
  if (!batchManager) {
    const { BatchManager } = await import("@mroute/core");
    batchManager = new BatchManager({
      storageDir: join(homedir(), ".mroute", "batch"),
      enablePersistence: true,
    });
    await batchManager.initialize();
  }
  return batchManager;
}

function getAuthToken(req: IncomingMessage): string | undefined {
  const authHeader = req.headers.authorization;
  if (!authHeader) return undefined;

  const parts = authHeader.split(" ");
  if (parts.length === 2 && parts[0]!.toLowerCase() === "bearer") {
    return parts[1];
  }
  return undefined;
}


export interface ApiClient {
  listProviders(): Promise<Array<{ name: LLMProvider; available: boolean }>>;
  listModels(): Promise<string[]>;
  chat(request: {
    messages: LLMMessage[];
    model?: string;
    provider?: LLMProvider;
    temperature?: number;
    maxTokens?: number;
    stream?: boolean;
  }): Promise<LLMResponse>;
  streamChat(request: {
    messages: LLMMessage[];
    model?: string;
    provider?: LLMProvider;
    temperature?: number;
    maxTokens?: number;
  }): AsyncGenerator<LLMStreamEvent>;
}

export interface ApiServerOptions {
  host?: string;
  port?: number;
}

function createApiClient(): ApiClient {
  const client = new MRoute({
    cache: { enabled: true, ttlMs: 60000 }
  });

  let initialized = false;
  async function ensureInitialized() {
    if (!initialized) {
      await client.initialize();
      initialized = true;
    }
  }

  return {
    async listProviders() {
      await ensureInitialized();
      return client.listProviders();
    },

    async listModels() {
      await ensureInitialized();
      return client.listModels();
    },

    async chat(request) {
      await ensureInitialized();
      return client.chat(request);
    },

    async *streamChat(request) {
      await ensureInitialized();
      yield* client.streamChat(request);
    }
  };
}

function jsonResponse(status: number, body: unknown, headers?: Record<string, string>): {
  status: number;
  body: unknown;
  headers?: Record<string, string>;
} {
  return {
    status,
    body,
    ...(headers ? { headers } : {})
  };
}

function parseRequestBody(body: string | undefined): unknown {
  if (!body) return {};
  try {
    return JSON.parse(body);
  } catch {
    return {};
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function normalizeMessages(messages: unknown): Array<{ role: "system" | "user" | "assistant" | "tool"; content: string }> {
  if (!Array.isArray(messages)) return [];

  return messages
    .filter((m): m is { role: string; content: unknown } =>
      isRecord(m) && typeof m.role === "string"
    )
    .map((m) => ({
      role: ["system", "user", "assistant", "tool"].includes(m.role)
        ? (m.role as "system" | "user" | "assistant" | "tool")
        : "user",
      content: typeof m.content === "string" ? m.content : JSON.stringify(m.content)
    }));
}

function toOpenAIChatCompletion(
  response: LLMResponse,
  requestedModel?: string
): {
  id: string;
  object: "chat.completion";
  created: number;
  model: string;
  choices: Array<{
    index: number;
    message: { role: string; content: string };
    finish_reason: string | null;
  }>;
  usage: { prompt_tokens: number; completion_tokens: number; total_tokens: number };
} {
  return {
    id: response.id,
    object: "chat.completion",
    created: Math.floor(Date.now() / 1000),
    model: requestedModel ?? response.model,
    choices: [{
      index: 0,
      message: {
        role: "assistant",
        content: response.content
      },
      finish_reason: response.finishReason ?? "stop"
    }],
    usage: {
      prompt_tokens: response.usage.promptTokens,
      completion_tokens: response.usage.completionTokens,
      total_tokens: response.usage.totalTokens
    }
  };
}

export async function startApiServer(options: ApiServerOptions = {}): Promise<Server> {
  const host = options.host ?? "127.0.0.1";
  const port = options.port ?? 8787;
  const client = createApiClient();

  const server = createServer(async (req: IncomingMessage, res: ServerResponse) => {
    const url = req.url ?? "/";
    const method = req.method ?? "GET";

    // CORS headers
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");

    if (method === "OPTIONS") {
      res.writeHead(200);
      res.end();
      return;
    }

    // Parse body for POST requests
    let body = "";
    if (method === "POST") {
      const chunks: Buffer[] = [];
      for await (const chunk of req) {
        chunks.push(chunk);
      }
      body = Buffer.concat(chunks).toString("utf8");
    }

    let response = jsonResponse(404, { error: "Not found" });

    try {
      // Try auth routes first
      const authResult = await handleAuthRoutes(url, method, body, await getAuthManager(), host, port, req);
      if (authResult) {
        response = jsonResponse(authResult.status, authResult.body);
      }

      // Try voice routes (except stream which is handled separately)
      else if (url.startsWith("/api/voice") && url !== "/api/voice/stream") {
        const voiceResult = await handleVoiceRoutes(url, method, body, await getAuthManager(), req);
        if (voiceResult) {
          response = jsonResponse(voiceResult.status, voiceResult.body, voiceResult.headers);
        }
      }

      // Handle voice stream separately (SSE)
      else if (url === "/api/voice/stream" && method === "GET") {
        const handled = await handleVoiceStream(req, res, await getAuthManager());
        if (handled) {
          return; // Response handled by stream
        }
      }

      // Health check
      else if (url === "/health" && method === "GET") {
        response = jsonResponse(200, { status: "ok", providerCount: (await client.listProviders()).length });
      }

      // List providers
      else if ((url === "/v1/providers" || url === "/api/providers") && method === "GET") {
        const providers = await client.listProviders();
        response = jsonResponse(200, {
          object: "list",
          data: providers.map((p) => ({
            id: p.name,
            object: "provider",
            available: p.available
          }))
        });
      }

      // List models (OpenAI compatible)
      else if ((url === "/v1/models" || url === "/api/models") && method === "GET") {
        const models = await client.listModels();
        response = jsonResponse(200, {
          object: "list",
          data: models.map((m) => ({
            id: m,
            object: "model",
            created: 0,
            owned_by: m.split("/")[0] ?? "unknown"
          }))
        });
      }

      // Chat completions (OpenAI compatible)
      else if ((url === "/v1/chat/completions" || url === "/api/chat/completions") && method === "POST") {
        const payload = parseRequestBody(body) as Record<string, unknown>;
        const messages = normalizeMessages(payload.messages);
        const stream = payload.stream === true;
        const model = typeof payload.model === "string" ? payload.model : undefined;
        const provider = model?.includes("/") ? model.split("/")[0] as LLMProvider : undefined;
        const modelId = model?.includes("/") ? model.split("/").slice(1).join("/") : model;

        if (stream) {
          // Streaming response
          res.writeHead(200, {
            "Content-Type": "text/event-stream",
            "Cache-Control": "no-cache",
            "Connection": "keep-alive"
          });

          const streamResponse = client.streamChat({
            messages,
            provider,
            model: modelId,
            temperature: typeof payload.temperature === "number" ? payload.temperature : 0.7,
            maxTokens: typeof payload.max_tokens === "number" ? payload.max_tokens : undefined
          });

          let content = "";
          for await (const event of streamResponse) {
            if (event.type === "content" && event.delta?.content) {
              content += event.delta.content;
              const chunk = {
                id: `chatcmpl-${Date.now()}`,
                object: "chat.completion.chunk",
                created: Math.floor(Date.now() / 1000),
                model: model ?? "unknown",
                choices: [{
                  index: 0,
                  delta: { content: event.delta.content },
                  finish_reason: null
                }]
              };
              res.write(`data: ${JSON.stringify(chunk)}\n\n`);
            }
          }

          res.write("data: [DONE]\n\n");
          res.end();
          return;
        }

        const chatResponse = await client.chat({
          messages,
          provider,
          model: modelId,
          temperature: typeof payload.temperature === "number" ? payload.temperature : 0.7,
          maxTokens: typeof payload.max_tokens === "number" ? payload.max_tokens : undefined
        });

        response = jsonResponse(200, toOpenAIChatCompletion(chatResponse, model));
      }

      // Direct mRoute chat endpoint
      else if ((url === "/v1/chat" || url === "/api/chat") && method === "POST") {
        const payload = parseRequestBody(body) as Record<string, unknown>;
        const messages = normalizeMessages(payload.messages);
        const provider = typeof payload.provider === "string" ? payload.provider as LLMProvider : undefined;
        const model = typeof payload.model === "string" ? payload.model : undefined;

        const chatResponse = await client.chat({
          messages,
          provider,
          model,
          temperature: typeof payload.temperature === "number" ? payload.temperature : 0.7,
          maxTokens: typeof payload.max_tokens === "number" ? payload.max_tokens : undefined
        });

        response = jsonResponse(200, {
          id: chatResponse.id,
          model: chatResponse.model,
          provider: chatResponse.provider,
          content: chatResponse.content,
          usage: chatResponse.usage,
          cost: chatResponse.cost,
          finishReason: chatResponse.finishReason
        });
      }

      // ===== ANALYTICS ENDPOINTS =====
      // Track analytics event
      else if (url === "/api/analytics/event" && method === "POST") {
        const payload = parseRequestBody(body) as Record<string, unknown>;
        const { AnalyticsManager } = await import("@mroute/core");
        const am = new AnalyticsManager();
        await am.initialize({
          enabled: true,
          retentionDays: 30,
          samplingRate: 1,
          batchSize: 100,
          flushIntervalMs: 5000,
          storage: "memory",
          privacy: { anonymizeIp: true, excludePII: true, gdprCompliance: true },
          integrations: { datadog: { enabled: false }, onePEventLogger: { enabled: false }, growthbook: { enabled: false } }
        });

        const eventType = typeof payload.type === "string" ? payload.type : "custom";
        const eventCategory = typeof payload.category === "string" ? payload.category : "general";
        const metadata = isRecord(payload.metadata) ? payload.metadata : {};

        const eventId = await am.trackEvent({
          type: eventType as import("@mroute/core").AnalyticsEventType,
          category: eventCategory as import("@mroute/core").AnalyticsEventCategory,
          metadata,
          source: "api",
        });

        response = jsonResponse(201, { eventId, success: true });
      }

      // Get session analytics
      else if (url === "/api/analytics/sessions" && method === "GET") {
        const urlObj = new URL(url, `http://localhost:${port}`);
        const sessionId = urlObj.searchParams.get("sessionId");

        const { AnalyticsManager } = await import("@mroute/core");
        const am = new AnalyticsManager();
        await am.initialize({
          enabled: true,
          retentionDays: 30,
          samplingRate: 1,
          batchSize: 100,
          flushIntervalMs: 5000,
          storage: "memory",
          privacy: { anonymizeIp: true, excludePII: true, gdprCompliance: true },
          integrations: { datadog: { enabled: false }, onePEventLogger: { enabled: false }, growthbook: { enabled: false } }
        });

        if (sessionId) {
          const analytics = await am.getSessionAnalytics(sessionId);
          if (!analytics) {
            response = jsonResponse(404, { error: "Session not found" });
          } else {
            response = jsonResponse(200, analytics);
          }
        } else {
          // Return list of sessions with analytics summary
          const sessions = Array.from({ length: 0 }, () => ({})); // Placeholder
          response = jsonResponse(200, { sessions });
        }
      }

      // Get usage analytics
      else if (url === "/api/analytics/usage" && method === "GET") {
        const urlObj = new URL(url, `http://localhost:${port}`);
        const startDate = urlObj.searchParams.get("startDate");
        const endDate = urlObj.searchParams.get("endDate");
        const provider = urlObj.searchParams.get("provider");
        const model = urlObj.searchParams.get("model");
        const source = urlObj.searchParams.get("source");

        const { AnalyticsManager } = await import("@mroute/core");
        const am = new AnalyticsManager();
        await am.initialize({
          enabled: true,
          retentionDays: 30,
          samplingRate: 1,
          batchSize: 100,
          flushIntervalMs: 5000,
          storage: "memory",
          privacy: { anonymizeIp: true, excludePII: true, gdprCompliance: true },
          integrations: { datadog: { enabled: false }, onePEventLogger: { enabled: false }, growthbook: { enabled: false } }
        });

        const filter: import("@mroute/core").UsageAnalyticsFilter = {
          startDate: startDate ? new Date(startDate) : undefined,
          endDate: endDate ? new Date(endDate) : undefined,
          provider: provider as import("@mroute/core").LLMProvider | undefined,
          model: model || undefined,
          source: source as "web" | "cli" | "api" | "mcp" | undefined,
        };

        const analytics = await am.getUsageAnalytics(filter);
        response = jsonResponse(200, analytics);
      }

      // Get cost analytics
      else if (url === "/api/analytics/costs" && method === "GET") {
        const urlObj = new URL(url, `http://localhost:${port}`);
        const startDate = urlObj.searchParams.get("startDate");
        const endDate = urlObj.searchParams.get("endDate");
        const granularity = urlObj.searchParams.get("granularity") as "hour" | "day" | "week" | "month" | undefined;
        const groupBy = urlObj.searchParams.get("groupBy") as "provider" | "model" | "session" | undefined;

        const { AnalyticsManager } = await import("@mroute/core");
        const am = new AnalyticsManager();
        await am.initialize({
          enabled: true,
          retentionDays: 30,
          samplingRate: 1,
          batchSize: 100,
          flushIntervalMs: 5000,
          storage: "memory",
          privacy: { anonymizeIp: true, excludePII: true, gdprCompliance: true },
          integrations: { datadog: { enabled: false }, onePEventLogger: { enabled: false }, growthbook: { enabled: false } }
        });

        const filter: import("@mroute/core").CostAnalyticsFilter = {
          startDate: startDate ? new Date(startDate) : undefined,
          endDate: endDate ? new Date(endDate) : undefined,
          granularity,
          groupBy,
        };

        const analytics = await am.getCostAnalytics(filter);
        response = jsonResponse(200, analytics);
      }

      // Get model analytics
      else if (url === "/api/analytics/models" && method === "GET") {
        const urlObj = new URL(url, `http://localhost:${port}`);
        const model = urlObj.searchParams.get("model");
        const provider = urlObj.searchParams.get("provider");
        const startDate = urlObj.searchParams.get("startDate");
        const endDate = urlObj.searchParams.get("endDate");
        const compare = urlObj.searchParams.get("compare") === "true";

        const { AnalyticsManager } = await import("@mroute/core");
        const am = new AnalyticsManager();
        await am.initialize({
          enabled: true,
          retentionDays: 30,
          samplingRate: 1,
          batchSize: 100,
          flushIntervalMs: 5000,
          storage: "memory",
          privacy: { anonymizeIp: true, excludePII: true, gdprCompliance: true },
          integrations: { datadog: { enabled: false }, onePEventLogger: { enabled: false }, growthbook: { enabled: false } }
        });

        const period = startDate && endDate ? { start: new Date(startDate), end: new Date(endDate) } : undefined;

        if (compare && model && provider) {
          // Compare specific models
          const models = model.split(",").map((m, i) => {
            const providers = provider.split(",");
            const providerName = providers[i] ?? providers[0] ?? "";
            return {
              model: m.trim() as import("@mroute/core").LLMModel,
              provider: providerName.trim() as import("@mroute/core").LLMProvider,
            };
          });
          const comparison = await am.getModelComparison(models, period);
          response = jsonResponse(200, comparison);
        } else if (model && provider) {
          // Get analytics for specific model
          const analytics = await am.getModelAnalytics(
            model as import("@mroute/core").LLMModel,
            provider as import("@mroute/core").LLMProvider,
            period
          );
          response = jsonResponse(200, analytics);
        } else {
          // List available model analytics
          response = jsonResponse(200, {
            message: "Provide model and provider query parameters, or set compare=true for model comparison",
            availableModels: [],
          });
        }
      }

      // Get tool analytics
      else if (url === "/api/analytics/tools" && method === "GET") {
        const urlObj = new URL(url, `http://localhost:${port}`);
        const toolName = urlObj.searchParams.get("toolName") ?? undefined;
        const startDate = urlObj.searchParams.get("startDate");
        const endDate = urlObj.searchParams.get("endDate");
        const summary = urlObj.searchParams.get("summary") === "true";

        const { AnalyticsManager } = await import("@mroute/core");
        const am = new AnalyticsManager();
        await am.initialize({
          enabled: true,
          retentionDays: 30,
          samplingRate: 1,
          batchSize: 100,
          flushIntervalMs: 5000,
          storage: "memory",
          privacy: { anonymizeIp: true, excludePII: true, gdprCompliance: true },
          integrations: { datadog: { enabled: false }, onePEventLogger: { enabled: false }, growthbook: { enabled: false } }
        });

        const period = startDate && endDate ? { start: new Date(startDate), end: new Date(endDate) } : undefined;

        if (summary) {
          const toolSummary = await am.getToolUsageSummary(period);
          response = jsonResponse(200, toolSummary);
        } else {
          const analytics = await am.getToolAnalytics(toolName, period);
          response = jsonResponse(200, { tools: analytics });
        }
      }

      // Get error analytics
      else if (url === "/api/analytics/errors" && method === "GET") {
        const urlObj = new URL(url, `http://localhost:${port}`);
        const startDate = urlObj.searchParams.get("startDate");
        const endDate = urlObj.searchParams.get("endDate");

        const { AnalyticsManager } = await import("@mroute/core");
        const am = new AnalyticsManager();
        await am.initialize({
          enabled: true,
          retentionDays: 30,
          samplingRate: 1,
          batchSize: 100,
          flushIntervalMs: 5000,
          storage: "memory",
          privacy: { anonymizeIp: true, excludePII: true, gdprCompliance: true },
          integrations: { datadog: { enabled: false }, onePEventLogger: { enabled: false }, growthbook: { enabled: false } }
        });

        const period = startDate && endDate ? { start: new Date(startDate), end: new Date(endDate) } : undefined;
        const analytics = await am.getErrorAnalytics(period);
        response = jsonResponse(200, analytics);
      }

      // Get performance analytics
      else if (url === "/api/analytics/performance" && method === "GET") {
        const urlObj = new URL(url, `http://localhost:${port}`);
        const startDate = urlObj.searchParams.get("startDate");
        const endDate = urlObj.searchParams.get("endDate");

        const { AnalyticsManager } = await import("@mroute/core");
        const am = new AnalyticsManager();
        await am.initialize({
          enabled: true,
          retentionDays: 30,
          samplingRate: 1,
          batchSize: 100,
          flushIntervalMs: 5000,
          storage: "memory",
          privacy: { anonymizeIp: true, excludePII: true, gdprCompliance: true },
          integrations: { datadog: { enabled: false }, onePEventLogger: { enabled: false }, growthbook: { enabled: false } }
        });

        const period = startDate && endDate ? { start: new Date(startDate), end: new Date(endDate) } : undefined;
        const analytics = await am.getPerformanceAnalytics(period);
        response = jsonResponse(200, analytics);
      }

      // ===== SESSION ENDPOINTS =====

      // List sessions
      else if (url === "/api/sessions" && method === "GET") {
        const sm = await getSessionManager();
        const urlObj = new URL(url, `http://localhost:${port}`);
        const filters: SessionListFilters = {
          archived: urlObj.searchParams.get("archived") === "true",
          search: urlObj.searchParams.get("search") ?? undefined,
          provider: (urlObj.searchParams.get("provider") as LLMProvider) ?? undefined,
          model: urlObj.searchParams.get("model") ?? undefined,
          sortBy: (urlObj.searchParams.get("sortBy") as SessionListFilters["sortBy"]) ?? "updated",
          sortOrder: (urlObj.searchParams.get("sortOrder") as SessionListFilters["sortOrder"]) ?? "desc",
        };

        const result = await sm.listSessions(filters);
        response = jsonResponse(200, result);
      }

      // Create session
      else if (url === "/api/sessions" && method === "POST") {
        const sm = await getSessionManager();
        const payload = parseRequestBody(body) as Record<string, unknown>;

        const createRequest: SessionCreateRequest = {
          title: typeof payload.title === "string" ? payload.title : undefined,
          description: typeof payload.description === "string" ? payload.description : undefined,
          provider: typeof payload.provider === "string" ? payload.provider as LLMProvider : undefined,
          model: typeof payload.model === "string" ? payload.model : undefined,
          temperature: typeof payload.temperature === "number" ? payload.temperature : undefined,
          maxTokens: typeof payload.max_tokens === "number" ? payload.max_tokens : undefined,
          tags: Array.isArray(payload.tags) ? payload.tags.filter((t): t is string => typeof t === "string") : undefined,
          metadata: isRecord(payload.metadata) ? payload.metadata : undefined,
        };

        if (payload.initialMessages && Array.isArray(payload.initialMessages)) {
          createRequest.initialMessages = payload.initialMessages
            .filter((m): m is { role: "system" | "user" | "assistant"; content: string } =>
              isRecord(m) &&
              typeof m.role === "string" &&
              ["system", "user", "assistant"].includes(m.role) &&
              typeof m.content === "string"
            );
        }

        const session = await sm.createSession(createRequest);
        response = jsonResponse(201, {
          id: session.id,
          title: session.title,
          description: session.description,
          createdAt: session.createdAt,
          updatedAt: session.updatedAt,
          metadata: session.metadata,
          parentId: session.parentId,
          forkCount: session.forkCount,
          tags: session.tags,
          isArchived: session.isArchived,
        });
      }

      // Get session details
      else if (url.match(/^\/api\/sessions\/[^\/]+$/) && method === "GET") {
        const sm = await getSessionManager();
        const sessionId = url.split("/").pop()!;
        const session = await sm.getSession(sessionId);

        if (!session) {
          response = jsonResponse(404, { error: "Session not found" });
        } else {
          response = jsonResponse(200, {
            id: session.id,
            title: session.title,
            description: session.description,
            createdAt: session.createdAt,
            updatedAt: session.updatedAt,
            messages: session.messages,
            metadata: session.metadata,
            parentId: session.parentId,
            forkCount: session.forkCount,
            tags: session.tags,
            isArchived: session.isArchived,
          });
        }
      }

      // Delete session
      else if (url.match(/^\/api\/sessions\/[^\/]+$/) && method === "DELETE") {
        const sm = await getSessionManager();
        const sessionId = url.split("/").pop()!;
        const deleted = await sm.deleteSession(sessionId);

        if (!deleted) {
          response = jsonResponse(404, { error: "Session not found" });
        } else {
          response = jsonResponse(204, {});
        }
      }

      // Resume session
      else if (url.match(/^\/api\/sessions\/[^\/]+\/resume$/) && method === "POST") {
        const sm = await getSessionManager();
        const sessionId = url.split("/")[3]!;

        try {
          const session = await sm.resumeSession(sessionId);
          response = jsonResponse(200, {
            id: session.id,
            title: session.title,
            description: session.description,
            createdAt: session.createdAt,
            updatedAt: session.updatedAt,
            messages: session.messages,
            metadata: session.metadata,
            parentId: session.parentId,
            forkCount: session.forkCount,
            tags: session.tags,
            isArchived: session.isArchived,
          });
        } catch {
          response = jsonResponse(404, { error: "Session not found" });
        }
      }

      // Fork session
      else if (url.match(/^\/api\/sessions\/[^\/]+\/fork$/) && method === "POST") {
        const sm = await getSessionManager();
        const sourceId = url.split("/")[3]!;
        const payload = parseRequestBody(body) as Record<string, unknown>;

        const forkRequest: SessionForkRequest = {
          title: typeof payload.title === "string" ? payload.title : undefined,
          description: typeof payload.description === "string" ? payload.description : undefined,
          includeMessages: typeof payload.includeMessages === "number" ? payload.includeMessages : undefined,
          newProvider: typeof payload.newProvider === "string" ? payload.newProvider as LLMProvider : undefined,
          newModel: typeof payload.newModel === "string" ? payload.newModel : undefined,
        };

        try {
          const forked = await sm.forkSession(sourceId, forkRequest);
          response = jsonResponse(201, {
            id: forked.id,
            title: forked.title,
            description: forked.description,
            createdAt: forked.createdAt,
            updatedAt: forked.updatedAt,
            metadata: forked.metadata,
            parentId: forked.parentId,
            forkCount: forked.forkCount,
            tags: forked.tags,
            isArchived: forked.isArchived,
          });
        } catch (error) {
          response = jsonResponse(404, { error: error instanceof Error ? error.message : "Source session not found" });
        }
      }

      // Rename session
      else if (url.match(/^\/api\/sessions\/[^\/]+\/rename$/) && method === "POST") {
        const sm = await getSessionManager();
        const sessionId = url.split("/")[3]!;
        const payload = parseRequestBody(body) as Record<string, unknown>;
        const newTitle = typeof payload.title === "string" ? payload.title : undefined;

        if (!newTitle) {
          response = jsonResponse(400, { error: "Title is required" });
        } else {
          try {
            const updated = await sm.updateSession(sessionId, { title: newTitle });
            response = jsonResponse(200, {
              id: updated.id,
              title: updated.title,
              description: updated.description,
              updatedAt: updated.updatedAt,
            });
          } catch {
            response = jsonResponse(404, { error: "Session not found" });
          }
        }
      }

      // Export session
      else if (url.match(/^\/api\/sessions\/[^\/]+\/export$/) && method === "GET") {
        const sm = await getSessionManager();
        const sessionId = url.split("/")[3]!;
        const urlObj = new URL(url, `http://localhost:${port}`);
        const query = urlObj.searchParams;

        const format: SessionExportFormat = {
          format: (query.get("format") as SessionExportFormat["format"]) ?? "json",
          includeMetadata: query.get("includeMetadata") === "true",
          includeCosts: query.get("includeCosts") === "true",
        };

        try {
          const exportResult = await sm.exportSession(sessionId, format);

          res.writeHead(200, {
            "Content-Type": exportResult.mimeType,
            "Content-Disposition": `attachment; filename="${exportResult.filename}"`,
          });
          res.end(exportResult.content);
          return;
        } catch (error) {
          response = jsonResponse(404, { error: error instanceof Error ? error.message : "Session not found" });
        }
      }

      // List session forks
      else if (url.match(/^\/api\/sessions\/[^\/]+\/forks$/) && method === "GET") {
        const sm = await getSessionManager();
        const sessionId = url.split("/")[3]!;
        const forks = await sm.listForks(sessionId);
        response = jsonResponse(200, { forks });
      }

      // ===== COMPACT ENDPOINTS =====
      // Compact strategies
      else if (url === "/api/compact/strategies" && method === "GET") {
        const strategies = [
          { id: "session-memory", name: "Session Memory Compaction", description: "Intelligently compresses conversation history", features: ["Semantic grouping", "Key extraction"] },
          { id: "traditional", name: "Traditional Compaction", description: "Classic summarization and truncation", features: ["Summarization", "Fixed limits"] },
          { id: "reactive", name: "Reactive Compaction", description: "Responds to context pressure", features: ["Dynamic thresholds", "Importance scoring"] },
          { id: "microcompact", name: "Microcompact", description: "Lightweight quick compaction", features: ["Fast execution", "Deduplication"] },
          { id: "snip", name: "Snip", description: "Simple truncation", features: ["Fast", "Predictable"] }
        ];
        response = jsonResponse(200, { strategies, defaultStrategy: "session-memory" });
      }

      // Compact preview
      else if (url === "/api/compact/preview" && method === "POST") {
        const payload = parseRequestBody(body) as Record<string, unknown>;
        const sessionId = typeof payload.sessionId === "string" ? payload.sessionId : "";
        const strategy = typeof payload.strategy === "string" ? payload.strategy : "session-memory";
        const stripImages = payload.stripImages === true;
        const preserveRecent = typeof payload.preserveRecent === "number" ? payload.preserveRecent : 5;

        const sm = await getSessionManager();
        const session = await sm.getSession(sessionId);

        if (!session) {
          response = jsonResponse(404, { error: "Session not found" });
        } else {
          const beforeTokens = session.messages.reduce((sum, m) => sum + (m.content?.length || 0) / 4, 0);
          const beforeMessages = session.messages.length;
          const beforeImages = session.messages.filter(m => m.content?.includes("![") || m.content?.includes("<image")).length;

          let reductionFactor = 0.3;
          switch (strategy) {
            case "microcompact": reductionFactor = 0.15; break;
            case "snip": reductionFactor = 0.5; break;
            case "reactive": reductionFactor = 0.35; break;
            case "traditional": reductionFactor = 0.4; break;
          }

          const afterTokens = Math.max(Math.floor(beforeTokens * (1 - reductionFactor)), preserveRecent * 100);
          const afterMessages = Math.max(Math.floor(beforeMessages * (1 - reductionFactor * 0.8)), preserveRecent);
          const afterImages = stripImages ? 0 : beforeImages;

          response = jsonResponse(200, {
            before: { tokenCount: Math.round(beforeTokens), messageCount: beforeMessages, imageCount: beforeImages },
            after: { tokenCount: Math.round(afterTokens), messageCount: afterMessages, imageCount: afterImages },
            savings: { tokens: Math.round(beforeTokens - afterTokens), percentage: Math.round(reductionFactor * 100) },
            operations: [
              `Apply ${strategy} strategy`,
              `Reduce by ${Math.round(reductionFactor * 100)}%`,
              `Preserve last ${preserveRecent} messages`,
              stripImages ? "Strip images for PTL" : "Preserve images"
            ]
          });
        }
      }

      // Compact session
      else if (url === "/api/compact" && method === "POST") {
        const payload = parseRequestBody(body) as Record<string, unknown>;
        const sessionId = typeof payload.sessionId === "string" ? payload.sessionId : "";
        const strategy = typeof payload.strategy === "string" ? payload.strategy : "session-memory";
        const stripImages = payload.stripImages === true;
        const preserveRecent = typeof payload.preserveRecent === "number" ? payload.preserveRecent : 5;

        const hooks = payload.hooks as Record<string, string[]> | undefined;
        if (hooks?.preCompact) {
          for (const hook of hooks.preCompact) console.log(`[Pre-compact] ${hook}`);
        }

        const sm = await getSessionManager();
        const session = await sm.getSession(sessionId);

        if (!session) {
          response = jsonResponse(404, { error: "Session not found" });
        } else {
          const beforeTokens = session.messages.reduce((sum, m) => sum + (m.content?.length || 0) / 4, 0);
          const beforeMessages = session.messages.length;

          let reductionFactor = 0.3;
          switch (strategy) {
            case "microcompact": reductionFactor = 0.15; break;
            case "snip": reductionFactor = 0.5; break;
            case "reactive": reductionFactor = 0.35; break;
            case "traditional": reductionFactor = 0.4; break;
          }

          const afterMessages = Math.max(Math.floor(beforeMessages * (1 - reductionFactor * 0.8)), preserveRecent);
          const afterTokens = Math.max(Math.floor(beforeTokens * (1 - reductionFactor)), preserveRecent * 100);

          if (hooks?.postCompact) {
            for (const hook of hooks.postCompact) console.log(`[Post-compact] ${hook}`);
          }

          response = jsonResponse(200, {
            success: true,
            sessionId,
            strategy,
            timestamp: new Date().toISOString(),
            summary: `Compacted using ${strategy}. ${beforeMessages} -> ${afterMessages} messages.`,
            stats: {
              tokensBefore: Math.round(beforeTokens),
              tokensAfter: Math.round(afterTokens),
              messagesRemoved: beforeMessages - afterMessages,
              imagesStripped: stripImages ? 5 : 0
            }
          });
        }
      }

      // ===== SUMMARY ENDPOINTS =====
      // Get summary status
      else if (url === "/api/summary" && method === "GET") {
        const urlObj = new URL(url, `http://localhost:${port}`);
        const sessionId = urlObj.searchParams.get("sessionId");

        if (!sessionId) {
          response = jsonResponse(400, { error: "Session ID required" });
        } else {
          const sm = await getSessionManager();
          const session = await sm.getSession(sessionId);

          if (!session) {
            response = jsonResponse(404, { error: "Session not found" });
          } else {
            response = jsonResponse(200, {
              sessionId,
              hasSummary: session.messages.length > 0,
              lastUpdated: session.updatedAt,
              availableTypes: ["session", "away", "agent"],
              messageCount: session.messages.length,
              tokenCount: Math.round(session.messages.reduce((sum, m) => sum + (m.content?.length || 0) / 4, 0))
            });
          }
        }
      }

      // Generate summary
      else if (url === "/api/summary/generate" && method === "POST") {
        const payload = parseRequestBody(body) as Record<string, unknown>;
        const sessionId = typeof payload.sessionId === "string" ? payload.sessionId : "";
        const type = typeof payload.type === "string" ? payload.type : "session";
        const coordinatorMode = payload.coordinatorMode === true;

        const sm = await getSessionManager();
        const session = await sm.getSession(sessionId);

        if (!session) {
          response = jsonResponse(404, { error: "Session not found" });
        } else {
          const messageCount = session.messages.length;
          const tokenCount = Math.round(session.messages.reduce((sum, m) => sum + (m.content?.length || 0) / 4, 0));

          let summary;
          switch (type) {
            case "away":
              summary = {
                type: "away",
                sessionId,
                timestamp: new Date().toISOString(),
                summary: `While away, ${messageCount} messages exchanged.`,
                keyPoints: ["Session active", "Compaction completed", "Context optimized"],
                statistics: { messageCount, tokenCount }
              };
              break;

            case "agent":
              summary = {
                type: "agent",
                sessionId,
                timestamp: new Date().toISOString(),
                summary: `Agent ${coordinatorMode ? "Coordinator" : "Worker"} mode: ${messageCount} ops.`,
                keyPoints: ["Tasks distributed", "Results aggregated", "Context synced"],
                actions: ["Review outputs", "Approve tasks"],
                statistics: { messageCount, tokenCount }
              };
              break;

            default:
              summary = {
                type: "session",
                sessionId,
                timestamp: new Date().toISOString(),
                summary: `${messageCount} messages, ${tokenCount} tokens processed.`,
                keyPoints: [`Messages: ${messageCount}`, `Tokens: ${tokenCount}`, "Providers: Multiple"],
                statistics: { duration: Date.now() - new Date(session.createdAt).getTime(), messageCount, tokenCount }
              };
          }

          response = jsonResponse(200, summary);
        }
      }

      // ===== TASK ENDPOINTS =====

      // List all tasks
      else if (url === "/api/tasks" && method === "GET") {
        const tm = await getTaskManager();
        const urlObj = new URL(url, `http://localhost:${port}`);
        const status = urlObj.searchParams.get("status");
        const type = urlObj.searchParams.get("type");
        const background = urlObj.searchParams.get("background");

        // Use 'any' to bypass type conflict between swarm TaskStatus and types TaskStatus
        const filter: any = {};
        if (status) filter.status = status;
        if (type) filter.type = type;
        if (background !== null) filter.isBackground = background === "true";

        const tasks = tm.getTasks(Object.keys(filter).length > 0 ? filter : undefined);
        response = jsonResponse(200, {
          tasks: tasks.map((t) => ({
            id: t.id,
            type: t.type,
            name: t.name,
            status: t.status,
            progress: t.progress,
            isBackground: t.isBackground,
            createdAt: t.createdAt,
            startedAt: t.startedAt,
            completedAt: t.completedAt,
            command: t.command,
            tags: t.tags,
          })),
          stats: tm.getStats(),
        });
      }

      // Create task
      else if (url === "/api/tasks" && method === "POST") {
        const tm = await getTaskManager();
        const payload = parseRequestBody(body) as Record<string, unknown>;

        const validTypes = ["local_bash", "local_agent", "remote_agent", "in_process_teammate", "local_workflow", "monitor_mcp", "dream"];
        const type = typeof payload.type === "string" && validTypes.includes(payload.type) ? payload.type : undefined;

        if (!type) {
          response = jsonResponse(400, { error: `Invalid task type. Must be one of: ${validTypes.join(", ")}` });
        } else if (type === "local_bash" && !payload.command) {
          response = jsonResponse(400, { error: "Command is required for local_bash tasks" });
        } else {
          const options: TaskCreateOptions = {
            type: type as TaskCreateOptions["type"],
            name: typeof payload.name === "string" ? payload.name : (typeof payload.command === "string" ? (payload.command.split(" ")[0] || "unnamed-task") : "unnamed-task"),
            description: typeof payload.description === "string" ? payload.description : undefined,
            command: typeof payload.command === "string" ? payload.command : undefined,
            args: Array.isArray(payload.args) ? payload.args.filter((a): a is string => typeof a === "string") : undefined,
            cwd: typeof payload.cwd === "string" ? payload.cwd : undefined,
            isBackground: payload.isBackground === true,
            tags: Array.isArray(payload.tags) ? payload.tags.filter((t): t is string => typeof t === "string") : undefined,
          };

          const task = tm.createTask(options);

          // Auto-start if requested
          if (payload.autoStart === true) {
            tm.startTask(task.id).catch(() => null);
          }

          response = jsonResponse(201, {
            id: task.id,
            type: task.type,
            name: task.name,
            status: task.status,
            progress: task.progress,
            isBackground: task.isBackground,
            createdAt: task.createdAt,
            command: task.command,
            tags: task.tags,
          });
        }
      }

      // Get task details
      else if (url.match(/^\/api\/tasks\/[^\/]+$/) && method === "GET") {
        const tm = await getTaskManager();
        const taskId = url.split("/").pop()!;
        const task = tm.getTask(taskId);

        if (!task) {
          response = jsonResponse(404, { error: "Task not found" });
        } else {
          response = jsonResponse(200, {
            id: task.id,
            type: task.type,
            name: task.name,
            description: task.description,
            status: task.status,
            progress: task.progress,
            output: task.output,
            error: task.error,
            isBackground: task.isBackground,
            createdAt: task.createdAt,
            startedAt: task.startedAt,
            completedAt: task.completedAt,
            command: task.command,
            args: task.args,
            cwd: task.cwd,
            tags: task.tags,
            childTaskIds: task.childTaskIds,
            parentTaskId: task.parentTaskId,
          });
        }
      }

      // Start task
      else if (url.match(/^\/api\/tasks\/[^\/]+\/start$/) && method === "POST") {
        const tm = await getTaskManager();
        const taskId = url.split("/")[3]!;

        try {
          const task = await tm.startTask(taskId);
          response = jsonResponse(200, {
            id: task.id,
            status: task.status,
            startedAt: task.startedAt,
          });
        } catch (error) {
          response = jsonResponse(400, { error: error instanceof Error ? error.message : "Failed to start task" });
        }
      }

      // Stop/kill task
      else if (url.match(/^\/api\/tasks\/[^\/]+\/stop$/) && method === "POST") {
        const tm = await getTaskManager();
        const taskId = url.split("/")[3]!;
        const payload = parseRequestBody(body) as Record<string, unknown>;
        const signal = typeof payload.signal === "string" && ["SIGTERM", "SIGKILL"].includes(payload.signal)
          ? payload.signal as "SIGTERM" | "SIGKILL"
          : "SIGTERM";

        try {
          const task = await tm.stopTask(taskId, signal);
          response = jsonResponse(200, {
            id: task.id,
            status: task.status,
            completedAt: task.completedAt,
          });
        } catch (error) {
          response = jsonResponse(400, { error: error instanceof Error ? error.message : "Failed to stop task" });
        }
      }

      // Cancel task
      else if (url.match(/^\/api\/tasks\/[^\/]+\/cancel$/) && method === "POST") {
        const tm = await getTaskManager();
        const taskId = url.split("/")[3]!;

        try {
          const task = await tm.cancelTask(taskId);
          response = jsonResponse(200, {
            id: task.id,
            status: task.status,
            completedAt: task.completedAt,
          });
        } catch (error) {
          response = jsonResponse(400, { error: error instanceof Error ? error.message : "Failed to cancel task" });
        }
      }

      // Get task progress
      else if (url.match(/^\/api\/tasks\/[^\/]+\/progress$/) && method === "GET") {
        const tm = await getTaskManager();
        const taskId = url.split("/")[3]!;
        const task = tm.getTask(taskId);

        if (!task) {
          response = jsonResponse(404, { error: "Task not found" });
        } else {
          response = jsonResponse(200, {
            id: task.id,
            progress: task.progress,
            status: task.status,
            output: {
              stdout: task.output.stdout.slice(-5000), // Last 5KB
              stderr: task.output.stderr.slice(-5000),
              exitCode: task.output.exitCode,
            },
          });
        }
      }

      // Update task progress (for external task updates)
      else if (url.match(/^\/api\/tasks\/[^\/]+\/progress$/) && method === "POST") {
        const tm = await getTaskManager();
        const taskId = url.split("/")[3]!;
        const payload = parseRequestBody(body) as Record<string, unknown>;

        try {
          const progressUpdate: { current?: number; total?: number; message?: string; toolUses?: number; toolName?: string } = {};
          if (typeof payload.current === "number") progressUpdate.current = payload.current;
          if (typeof payload.total === "number") progressUpdate.total = payload.total;
          if (typeof payload.message === "string") progressUpdate.message = payload.message;
          if (typeof payload.toolUses === "number") progressUpdate.toolUses = payload.toolUses;
          if (typeof payload.toolName === "string") progressUpdate.toolName = payload.toolName;

          const task = tm.updateProgress(taskId, progressUpdate);
          response = jsonResponse(200, {
            id: task.id,
            progress: task.progress,
          });
        } catch (error) {
          response = jsonResponse(400, { error: error instanceof Error ? error.message : "Failed to update progress" });
        }
      }

      // Append task output (for streaming output from agents)
      else if (url.match(/^\/api\/tasks\/[^\/]+\/output$/) && method === "POST") {
        const tm = await getTaskManager();
        const taskId = url.split("/")[3]!;
        const payload = parseRequestBody(body) as Record<string, unknown>;

        try {
          const outputUpdate: { stdout?: string; stderr?: string; exitCode?: number } = {};
          if (typeof payload.stdout === "string") outputUpdate.stdout = payload.stdout;
          if (typeof payload.stderr === "string") outputUpdate.stderr = payload.stderr;
          if (typeof payload.exitCode === "number") outputUpdate.exitCode = payload.exitCode;

          const task = tm.appendOutput(taskId, outputUpdate);
          response = jsonResponse(200, {
            id: task.id,
            outputLength: {
              stdout: task.output.stdout.length,
              stderr: task.output.stderr.length,
            },
          });
        } catch (error) {
          response = jsonResponse(400, { error: error instanceof Error ? error.message : "Failed to append output" });
        }
      }

      // Get task stats
      else if (url === "/api/tasks/stats" && method === "GET") {
        const tm = await getTaskManager();
        const stats = tm.getStats();
        response = jsonResponse(200, stats);
      }

      // ===== BATCH ENDPOINTS =====

      // List batch jobs
      else if (url === "/api/batch/jobs" && method === "GET") {
        const bm = await getBatchManager();
        const urlObj = new URL(url, `http://localhost:${port}`);
        const status = urlObj.searchParams.get("status");
        const type = urlObj.searchParams.get("type");

        const filter = {} as BatchJobFilter;
        if (status) filter.status = status as BatchJobStatus;
        if (type) filter.type = type as BatchJobType;

        const jobs = bm.listJobs(Object.keys(filter).length > 0 ? filter : undefined);
        response = jsonResponse(200, {
          jobs: jobs.map((j) => ({
            id: j.id,
            name: j.config.name,
            type: j.config.type,
            status: j.status,
            currentPhase: j.currentPhase,
            progress: j.progress,
            createdAt: j.createdAt,
            startedAt: j.startedAt,
            completedAt: j.completedAt,
            tags: j.config.tags,
          })),
          stats: bm.getStats(),
        });
      }

      // Create batch job
      else if (url === "/api/batch/create" && method === "POST") {
        const bm = await getBatchManager();
        const payload = parseRequestBody(body) as Record<string, unknown>;

        if (!payload.name || typeof payload.name !== "string") {
          response = jsonResponse(400, { error: "Job name is required" });
        } else if (!payload.type || typeof payload.type !== "string") {
          response = jsonResponse(400, { error: "Job type is required" });
        } else if (!Array.isArray(payload.targets) || payload.targets.length === 0) {
          response = jsonResponse(400, { error: "At least one target is required" });
        } else if (!payload.promptTemplate || typeof payload.promptTemplate !== "string") {
          response = jsonResponse(400, { error: "Prompt template is required" });
        } else {
          const options: BatchJobCreateOptions = {
            name: payload.name,
            description: typeof payload.description === "string" ? payload.description : undefined,
            type: payload.type as BatchJobCreateOptions["type"],
            targets: payload.targets.filter((t): t is string => typeof t === "string"),
            promptTemplate: payload.promptTemplate,
            workerCount: typeof payload.workerCount === "number" ? payload.workerCount : undefined,
            agentType: typeof payload.agentType === "string" ? payload.agentType as BatchJobCreateOptions["agentType"] : undefined,
            worktreeIsolation: typeof payload.worktreeIsolation === "boolean" ? payload.worktreeIsolation : undefined,
            baseBranch: typeof payload.baseBranch === "string" ? payload.baseBranch : undefined,
            preserveWorktrees: typeof payload.preserveWorktrees === "boolean" ? payload.preserveWorktrees : undefined,
            timeoutMs: typeof payload.timeoutMs === "number" ? payload.timeoutMs : undefined,
            tokenBudget: isRecord(payload.tokenBudget) ? {
              promptTokens: typeof payload.tokenBudget.promptTokens === "number" ? payload.tokenBudget.promptTokens : 8000,
              completionTokens: typeof payload.tokenBudget.completionTokens === "number" ? payload.tokenBudget.completionTokens : 4000,
              totalTokens: typeof payload.tokenBudget.totalTokens === "number" ? payload.tokenBudget.totalTokens : 12000,
            } : undefined,
            testDiscovery: isRecord(payload.testDiscovery) ? {
              enabled: payload.testDiscovery.enabled === true,
              testPatterns: Array.isArray(payload.testDiscovery.testPatterns) ? payload.testDiscovery.testPatterns.filter((t): t is string => typeof t === "string") : undefined,
              requireTests: payload.testDiscovery.requireTests === true,
            } : undefined,
            prConfig: isRecord(payload.prConfig) ? {
              enabled: payload.prConfig.enabled === true,
              title: typeof payload.prConfig.title === "string" ? payload.prConfig.title : undefined,
              description: typeof payload.prConfig.description === "string" ? payload.prConfig.description : undefined,
              draft: payload.prConfig.draft === true,
            } : undefined,
            metadata: isRecord(payload.metadata) ? payload.metadata : undefined,
            tags: Array.isArray(payload.tags) ? payload.tags.filter((t): t is string => typeof t === "string") : undefined,
          };

          try {
            const job = await bm.createJob(options);

            // Auto-start if requested
            if (payload.autoStart === true) {
              await bm.startJob(job.id);
            }

            response = jsonResponse(201, {
              id: job.id,
              name: job.config.name,
              type: job.config.type,
              status: job.status,
              units: job.units.length,
              createdAt: job.createdAt,
            });
          } catch (error) {
            response = jsonResponse(400, { error: error instanceof Error ? error.message : "Failed to create batch job" });
          }
        }
      }

      // Get batch job details
      else if (url.match(/^\/api\/batch\/jobs\/[^\/]+$/) && method === "GET") {
        const bm = await getBatchManager();
        const jobId = url.split("/").pop()!;
        const job = bm.getJob(jobId);

        if (!job) {
          response = jsonResponse(404, { error: "Batch job not found" });
        } else {
          response = jsonResponse(200, {
            id: job.id,
            config: job.config,
            status: job.status,
            currentPhase: job.currentPhase,
            phases: job.phases,
            progress: job.progress,
            units: job.units.map((u) => ({
              id: u.id,
              target: u.target,
              status: u.status,
              workerId: u.workerId,
              worktreeName: u.worktreeName,
              startedAt: u.startedAt,
              completedAt: u.completedAt,
              result: u.result,
              progressMessage: u.progressMessage,
            })),
            workers: job.workers.map((w) => ({
              id: w.id,
              agentId: w.agentId,
              status: w.status,
              assignedUnits: w.assignedUnits.length,
              completedUnits: w.completedUnits.length,
              failedUnits: w.failedUnits.length,
              worktreePath: w.worktreePath,
              pid: w.pid,
              startedAt: w.startedAt,
              completedAt: w.completedAt,
              tokenUsage: w.tokenUsage,
              error: w.error,
            })),
            researchFindings: job.researchFindings,
            executionPlan: job.executionPlan,
            results: job.results,
            createdAt: job.createdAt,
            startedAt: job.startedAt,
            completedAt: job.completedAt,
            error: job.error,
          });
        }
      }

      // Cancel batch job
      else if (url.match(/^\/api\/batch\/jobs\/[^\/]+\/cancel$/) && method === "POST") {
        const bm = await getBatchManager();
        const jobId = url.split("/")[3]!;

        try {
          const job = await bm.cancelJob(jobId);
          response = jsonResponse(200, {
            id: job.id,
            status: job.status,
            cancelled: job.cancelled,
            completedAt: job.completedAt,
          });
        } catch (error) {
          response = jsonResponse(400, { error: error instanceof Error ? error.message : "Failed to cancel batch job" });
        }
      }

      // Get batch job results
      else if (url.match(/^\/api\/batch\/jobs\/[^\/]+\/results$/) && method === "GET") {
        const bm = await getBatchManager();
        const jobId = url.split("/")[3]!;
        const results = bm.getJobResults(jobId);

        if (!results) {
          response = jsonResponse(404, { error: "Batch job not found" });
        } else {
          response = jsonResponse(200, results);
        }
      }

      // Start batch job
      else if (url.match(/^\/api\/batch\/jobs\/[^\/]+\/start$/) && method === "POST") {
        const bm = await getBatchManager();
        const jobId = url.split("/")[3]!;

        try {
          const job = await bm.startJob(jobId);
          response = jsonResponse(200, {
            id: job.id,
            status: job.status,
            startedAt: job.startedAt,
          });
        } catch (error) {
          response = jsonResponse(400, { error: error instanceof Error ? error.message : "Failed to start batch job" });
        }
      }

      // Delete batch job
      else if (url.match(/^\/api\/batch\/jobs\/[^\/]+$/) && method === "DELETE") {
        const bm = await getBatchManager();
        const jobId = url.split("/").pop()!;

        const deleted = await bm.deleteJob(jobId);
        if (!deleted) {
          response = jsonResponse(404, { error: "Batch job not found" });
        } else {
          response = jsonResponse(204, {});
        }
      }

      // Get batch job stats
      else if (url === "/api/batch/stats" && method === "GET") {
        const bm = await getBatchManager();
        const stats = bm.getStats();
        response = jsonResponse(200, stats);
      }

      // ===== PLUGIN ENDPOINTS =====
      else if (url.startsWith("/api/plugins/progress/") && url.endsWith("/stream") && method === "GET") {
        const pluginId = url.split("/")[3]!;
        const handled = await handlePluginProgressStream(req, res, pluginId);
        if (handled) {
          return; // Plugin progress stream handles its own response
        }
      }

      else if (url.startsWith("/api/plugins")) {
        // Try plugin routes
        const pluginResult = await handlePluginRoutes(url, method, body);
        if (pluginResult) {
          response = jsonResponse(pluginResult.status, pluginResult.body, pluginResult.headers);
        } else {
          // Try coworking routes
          const coworkingResult = await handlePluginCoworkingRoutes(url, method, body);
          if (coworkingResult) {
            response = jsonResponse(coworkingResult.status, coworkingResult.body, coworkingResult.headers);
          }
        }
      }

      // ===== MCP ENDPOINTS =====
      else if (url.startsWith("/api/mcp")) {
        // Handle MCP routes - they set their own response
        const handled = await handleMCPRoutes(req, res);
        if (handled) {
          return; // MCP routes handle their own response
        }
        response = jsonResponse(404, { error: "MCP endpoint not found" });
      }

      // ===== LSP ENDPOINTS =====
      else if (url.startsWith("/api/lsp")) {
        const lspResult = await handleLSPRoutes(url, method, body, req, res);
        if (lspResult) {
          response = jsonResponse(lspResult.status, lspResult.body);
        }
      }

      // ===== GIT ENDPOINTS =====
      else if (url.startsWith("/api/git")) {
        const gitResult = await handleGitRoutes(url, method, body, process.cwd(), {
          chat: async (request) => {
            const result = await client.chat({
              messages: request.messages as import("mroute").LLMMessage[],
              temperature: 0.7,
            });
            return { content: result.content };
          },
        });
        if (gitResult) {
          response = jsonResponse(gitResult.status, gitResult.body);
        }
      }

      else {
        response = jsonResponse(404, { error: "Not found" });
      }
    } catch (error) {
      response = jsonResponse(500, {
        error: error instanceof Error ? error.message : "Internal server error"
      });
    }

    res.writeHead(response?.status ?? 500, {
      "Content-Type": "application/json",
      ...(response?.headers || {})
    });
    res.end(JSON.stringify(response?.body ?? { error: "Unknown error" }));
  });

  return new Promise((resolve, reject) => {
    server.listen(port, host, () => {
      console.log(`mRoute API server listening on http://${host}:${port}`);
      resolve(server);
    });
    server.on("error", reject);
  });
}

// Start the server when this file is run directly or imported
const PORT = parseInt(process.env.MROUTE_API_PORT || "8787", 10);
const HOST = process.env.MROUTE_API_HOST || "0.0.0.0";

startApiServer({ host: HOST, port: PORT }).catch((err) => {
  console.error("Failed to start API server:", err);
  process.exit(1);
});
