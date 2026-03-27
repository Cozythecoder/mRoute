import { createAdapterContext, type AdapterContext, type AdapterMetadata } from "@mroute/adapter-contracts";
import {
  getCatalogModelByRouteId,
  getCatalogModels,
  getCatalogProviderEntry,
  getCatalogProviders,
  getProviderEntry,
  parseRouteId,
  pickCatalogModel,
  type MRouteAgentConfig,
  type MRouteCacheConfig,
  type MRouteCommandConfig,
  type MRouteConfig,
  type MRoutePermissionRule,
  type MRouteSecurityConfig,
  resolveProviderId,
  type CacheOptions,
  type GetModelsOptions,
  type ModelSelectionModality,
  type NormalizedModel,
  type PickBestModelCriteria,
  type ProviderCatalogEntry,
  type ProviderId
} from "@mroute/core";
import {
  createLlmCacheController,
  type CacheableChatRequest,
  type LlmCacheController,
  type LlmCacheStatus
} from "@mroute/llm-cache";
import {
  ScenarioWorkspace,
  type CreateScenarioProjectInput,
  type RunScenarioOptions,
  type ScenarioProject,
  type ScenarioReport,
  type ScenarioRun
} from "@mroute/scenario-engine";
import {
  MRouteRuntime,
  type ApprovalRecord,
  type BootstrapResult,
  type ChannelRecord,
  type CredentialRecord,
  type MediaRecord,
  type NodeRecord,
  type PluginRecord,
  type SessionEventRecord,
  type SessionRecord
} from "./runtime";

export interface ProviderTransportOptions {
  apiKey?: string;
  apiKeyEnv?: string;
  baseUrl?: string;
  headers?: Record<string, string>;
}

export interface MRouteOptions {
  apiKey?: string;
  baseUrl?: string;
  headers?: Record<string, string>;
  cache?: CacheOptions;
  fetchImpl?: typeof fetch;
  providers?: Record<string, ProviderTransportOptions>;
  config?: MRouteConfig;
  configPath?: string;
  stateDir?: string;
  llmCache?: MRouteCacheConfig | LlmCacheController<OpenRouterChatResponse>;
}

export interface ListFreeModelsOptions {
  refresh?: boolean;
  provider?: ProviderId;
}

export interface ListProvidersOptions {
  refresh?: boolean;
  executableOnly?: boolean;
}

export interface ListModelsOptions extends ListFreeModelsOptions {
  executableOnly?: boolean;
}

export interface PickModelOptions extends PickBestModelCriteria, ListFreeModelsOptions {}

export interface ChatMessage {
  role: "system" | "user" | "assistant" | "tool";
  content: string | Array<Record<string, unknown>>;
  name?: string;
  tool_call_id?: string;
}

export interface ChatRequest {
  messages: ChatMessage[];
  model?: string;
  provider?: ProviderId;
  modality?: ModelSelectionModality;
  tools?: boolean;
  minContext?: number;
  stream?: boolean;
  sessionId?: string;
  [key: string]: unknown;
}

export interface OpenRouterChatResponse {
  id: string;
  model: string;
  choices: Array<{
    index: number;
    message: {
      role: string;
      content: unknown;
    };
    finish_reason?: string | null;
  }>;
  usage?: {
    prompt_tokens?: number;
    completion_tokens?: number;
    total_tokens?: number;
  };
  [key: string]: unknown;
}

const DEFAULT_BASE_URL = "https://openrouter.ai/api/v1";
const PROVIDER_ENV_KEYS: Record<string, string[]> = {
  openrouter: ["OPENROUTER_API_KEY"],
  "google-ai-studio": ["GEMINI_API_KEY", "GOOGLE_API_KEY"],
  groq: ["GROQ_API_KEY"],
  "qwen-dashscope": ["DASHSCOPE_API_KEY", "QWEN_API_KEY"]
};
const PROVIDER_ENV_BASE_URLS: Record<string, string[]> = {
  openrouter: ["OPENROUTER_BASE_URL"],
  "google-ai-studio": ["GEMINI_BASE_URL", "GOOGLE_AI_STUDIO_BASE_URL"],
  groq: ["GROQ_BASE_URL"],
  "qwen-dashscope": ["DASHSCOPE_BASE_URL", "QWEN_BASE_URL"]
};

function normalizeBaseUrl(baseUrl?: string): string {
  return (baseUrl ?? DEFAULT_BASE_URL).replace(/\/+$/, "");
}

function mergeHeaders(
  defaultHeaders: Record<string, string> | undefined,
  runtimeHeaders: Record<string, string> | undefined
): Record<string, string> {
  return {
    ...(defaultHeaders ?? {}),
    ...(runtimeHeaders ?? {})
  };
}

function createDiscoveryOptions(
  clientOptions: {
    baseUrl: string;
    fetchImpl: typeof fetch;
    headers?: Record<string, string>;
    cache?: CacheOptions;
  },
  runtimeOptions?: ListFreeModelsOptions
): GetModelsOptions {
  const options: GetModelsOptions = {
    baseUrl: clientOptions.baseUrl,
    fetchImpl: clientOptions.fetchImpl
  };

  if (clientOptions.headers) {
    options.requestHeaders = clientOptions.headers;
  }

  if (clientOptions.cache) {
    options.cache = clientOptions.cache;
  }

  if (runtimeOptions?.refresh) {
    options.forceRefresh = true;
  }

  return options;
}

function createPickCriteria(options: PickModelOptions): PickBestModelCriteria {
  const criteria: PickBestModelCriteria = {};

  if (options.modality) {
    criteria.modality = options.modality;
  }

  if (typeof options.tools === "boolean") {
    criteria.tools = options.tools;
  }

  if (typeof options.minContext === "number") {
    criteria.minContext = options.minContext;
  }

  return criteria;
}

function getProcessEnv(): NodeJS.ProcessEnv {
  if (typeof process === "undefined") {
    return {};
  }

  return process.env;
}

function firstDefined(values: Array<string | undefined>): string | undefined {
  return values.find((value) => typeof value === "string" && value.length > 0);
}

function createProviderTransportMap(
  config: MRouteConfig | undefined,
  overrides: Record<string, ProviderTransportOptions> | undefined
): Record<string, ProviderTransportOptions> {
  const configured: Record<string, ProviderTransportOptions> = {};

  for (const [providerKey, providerConfig] of Object.entries(config?.provider ?? {})) {
    const resolved = resolveProviderId(providerKey);

    if (!resolved || providerConfig.disabled) {
      continue;
    }

    configured[resolved] = {
      ...(providerConfig.apiKey ? { apiKey: providerConfig.apiKey } : {}),
      ...(providerConfig.apiKeyEnv ? { apiKeyEnv: providerConfig.apiKeyEnv } : {}),
      ...(providerConfig.baseUrl ? { baseUrl: providerConfig.baseUrl } : {}),
      ...(providerConfig.headers ? { headers: providerConfig.headers } : {})
    };
  }

  return {
    ...configured,
    ...(overrides ?? {})
  };
}

async function parseErrorResponse(response: Response): Promise<string> {
  try {
    const payload = (await response.json()) as { error?: { message?: string } | string; message?: string };

    if (typeof payload.error === "string") {
      return payload.error;
    }

    if (typeof payload.error?.message === "string") {
      return payload.error.message;
    }

    if (typeof payload.message === "string") {
      return payload.message;
    }
  } catch {
    return response.statusText;
  }

  return response.statusText;
}

function expandEnvTemplates(value: string, env: NodeJS.ProcessEnv): string {
  return value.replace(/\$\{([A-Z0-9_]+)\}/g, (_match, name: string) => env[name] ?? `\${${name}}`);
}

function createCompatibleChatEndpoint(baseUrl: string): string {
  const normalized = baseUrl.replace(/\/+$/, "");

  if (normalized.endsWith("/chat/completions")) {
    return normalized;
  }

  return `${normalized}/chat/completions`;
}

export class MRoute {
  private readonly adapterContext: AdapterContext;
  private readonly apiKey: string | undefined;
  private readonly baseUrl: string;
  private readonly headers: Record<string, string> | undefined;
  private readonly fetchImpl: typeof fetch;
  private readonly cache: CacheOptions | undefined;
  private readonly providers: Record<string, ProviderTransportOptions>;
  private readonly defaultModelRoute: string | undefined;
  private readonly runtime: MRouteRuntime;
  private readonly llmCache: LlmCacheController<OpenRouterChatResponse>;
  private readonly scenarioWorkspace: ScenarioWorkspace;

  public constructor(options: MRouteOptions = {}) {
    const metadata: AdapterMetadata = {
      name: "mroute-sdk-node",
      version: "0.1.0",
      capabilities: {
        chat: true
      }
    };

    this.apiKey = options.apiKey;
    this.baseUrl = normalizeBaseUrl(options.baseUrl);
    this.headers = options.headers;
    this.fetchImpl = options.fetchImpl ?? globalThis.fetch;
    this.cache = options.cache;
    this.providers = createProviderTransportMap(options.config, options.providers);
    this.defaultModelRoute = options.config?.model;

    if (!this.fetchImpl) {
      throw new Error("No fetch implementation available.");
    }

    this.adapterContext = createAdapterContext({
      metadata,
      defaults: {
        baseUrl: this.baseUrl,
        fetchImpl: this.fetchImpl,
        ...(this.headers ? { requestHeaders: this.headers } : {}),
        ...(this.cache ? { cache: this.cache } : {})
      }
    });
    this.runtime = new MRouteRuntime(
      {
        chat: (request) => this.chat(request as ChatRequest),
        pickModel: (request) => this.pickModel(request),
        listProviders: (request) => this.listProviders(request)
      },
      {
        ...(options.config ? { config: options.config } : {}),
        ...(options.configPath ? { configPath: options.configPath } : {}),
        ...(options.stateDir ? { stateRoot: options.stateDir } : {})
      }
    );
    const explicitCacheController =
      typeof (options.llmCache as LlmCacheController<OpenRouterChatResponse> | undefined)?.get === "function"
        ? (options.llmCache as LlmCacheController<OpenRouterChatResponse>)
        : undefined;
    const explicitCacheConfig = explicitCacheController ? undefined : (options.llmCache as MRouteCacheConfig | undefined);
    this.llmCache =
      explicitCacheController ??
      createLlmCacheController<OpenRouterChatResponse>(explicitCacheConfig ?? options.config?.cache);
    this.scenarioWorkspace = new ScenarioWorkspace(`${this.runtime.getPaths().stateRoot}/scenarios`, {
      cache: createLlmCacheController<string>({
        ...(options.config?.cache ?? {}),
        namespace: "mroute-scenario"
      }),
      driver: {
        complete: async (prompt, driverOptions) => {
          const response = await this.chat({
            messages: [{ role: "user", content: prompt }],
            ...(driverOptions?.model ? { model: driverOptions.model } : {}),
            ...(driverOptions?.provider ? { provider: driverOptions.provider as ProviderId } : {})
          });
          const content = response.choices[0]?.message.content;
          return typeof content === "string" ? content : JSON.stringify(content ?? "", null, 2);
        }
      }
    });
  }

  private getDiscoveryConfig(): {
    baseUrl: string;
    fetchImpl: typeof fetch;
    headers?: Record<string, string>;
    cache?: CacheOptions;
  } {
    return {
      baseUrl: this.baseUrl,
      fetchImpl: this.fetchImpl,
      ...(this.headers ? { headers: this.headers } : {}),
      ...(this.cache ? { cache: this.cache } : {})
    };
  }

  private async resolveProviderRuntime(
    provider: ProviderId
  ): Promise<Required<Pick<ProviderTransportOptions, "apiKey" | "baseUrl">> & {
    headers?: Record<string, string>;
  }> {
    const env = getProcessEnv();
    const configured = this.providers[provider];
    const providerEntry =
      getProviderEntry(provider) ??
      (await getCatalogProviderEntry(provider, {
        fetchImpl: this.fetchImpl
      }));
    const runtimeCredential = await this.runtime.getCredential(provider);
    const providerEnvKeys = providerEntry?.apiKeyEnvVars ?? PROVIDER_ENV_KEYS[provider] ?? [];
    const providerBaseUrl =
      providerEntry?.defaultBaseUrl ??
      (provider === "openrouter" ? this.baseUrl : undefined) ??
      firstDefined((PROVIDER_ENV_BASE_URLS[provider] ?? []).map((name) => env[name])) ??
      runtimeCredential?.baseUrl;
    const apiKey =
      configured?.apiKey ??
      (configured?.apiKeyEnv ? env[configured.apiKeyEnv] : undefined) ??
      (provider === "openrouter" ? this.apiKey : undefined) ??
      firstDefined(providerEnvKeys.map((name) => env[name])) ??
      runtimeCredential?.apiKey;
    const baseUrl =
      configured?.baseUrl ??
      providerBaseUrl;
    const headers = mergeHeaders(provider === "openrouter" ? this.headers : undefined, configured?.headers);

    if (!apiKey) {
      throw new Error(
        `Missing API key for ${provider}. Expected one of: ${providerEnvKeys.length > 0 ? providerEnvKeys.join(", ") : "the provider configuration env vars from Models.dev or mroute.json"}.`
      );
    }

    if (!baseUrl) {
      throw new Error(`Provider "${provider}" does not declare an executable base URL in the current mRoute runtime.`);
    }

    return {
      apiKey,
      baseUrl: expandEnvTemplates(baseUrl, env).replace(/\/+$/, ""),
      ...(Object.keys(headers).length > 0 ? { headers } : {})
    };
  }

  private normalizeProvider(provider?: string | ProviderId): ProviderId | undefined {
    if (!provider) {
      return undefined;
    }

    return resolveProviderId(provider);
  }

  private async sendCompatibleChat(
    provider: ProviderId,
    modelId: string,
    request: ChatRequest
  ): Promise<OpenRouterChatResponse> {
    const runtime = await this.resolveProviderRuntime(provider);
    const { messages, ...rest } = request;
    const endpoint = createCompatibleChatEndpoint(runtime.baseUrl);

    await this.runtime.ensureOutboundHostAllowed(
      new URL(endpoint).host,
      typeof request.sessionId === "string" ? request.sessionId : undefined
    );

    delete rest.model;
    delete rest.provider;
    delete rest.modality;
    delete rest.tools;
    delete rest.minContext;
    delete rest.sessionId;

    const cacheRequest: CacheableChatRequest = {
      provider,
      model: modelId,
      messages: messages.map((message) => ({
        role: message.role,
        content: message.content
      })),
      params: {
        ...(request.modality ? { modality: request.modality } : {}),
        ...(typeof request.tools === "boolean" ? { tools: request.tools } : {}),
        ...(typeof request.minContext === "number" ? { minContext: request.minContext } : {}),
        ...rest
      }
    };
    const cached = request.stream === true ? undefined : await this.llmCache.get(cacheRequest);

    if (cached?.response) {
      return cached.response;
    }

    const response = await this.fetchImpl(endpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${runtime.apiKey}`,
        "Content-Type": "application/json",
        ...(runtime.headers ?? {})
      },
      body: JSON.stringify({
        ...rest,
        model: modelId,
        messages
      })
    });

    if (!response.ok) {
      const message = await parseErrorResponse(response);
      throw new Error(`${provider} chat request failed: ${response.status} ${message}`);
    }

    const payload = (await response.json()) as OpenRouterChatResponse;

    if (request.stream !== true) {
      await this.llmCache.set(cacheRequest, payload);
    }

    return payload;
  }

  public async listProviders(options: ListProvidersOptions = {}): Promise<ProviderCatalogEntry[]> {
    return getCatalogProviders({
      fetchImpl: this.fetchImpl,
      ...(options.refresh ? { forceRefresh: true } : {}),
      ...(typeof options.executableOnly === "boolean" ? { executableOnly: options.executableOnly } : {})
    });
  }

  public async listModels(options: ListModelsOptions = {}): Promise<NormalizedModel[]> {
    const provider = this.normalizeProvider(options.provider);

    return getCatalogModels({
      fetchImpl: this.fetchImpl,
      ...(provider ? { provider } : {}),
      ...(options.refresh ? { forceRefresh: true } : {}),
      ...(typeof options.executableOnly === "boolean" ? { executableOnly: options.executableOnly } : {})
    });
  }

  public async listFreeModels(options: ListFreeModelsOptions = {}): Promise<NormalizedModel[]> {
    const provider = this.normalizeProvider(options.provider);

    if (provider && provider !== "openrouter") {
      return getCatalogModels({
        provider,
        fetchImpl: this.fetchImpl,
        freeOnly: true,
        executableOnly: true,
        ...(options.refresh ? { forceRefresh: true } : {})
      });
    }

    return this.adapterContext.getFreeModels(createDiscoveryOptions(this.getDiscoveryConfig(), options));
  }

  public async pickModel(options: PickModelOptions = {}): Promise<NormalizedModel | undefined> {
    const { refresh } = options;
    const provider = this.normalizeProvider(options.provider);

    if (provider && provider !== "openrouter") {
      return pickCatalogModel(createPickCriteria(options), {
        provider,
        fetchImpl: this.fetchImpl,
        ...(typeof refresh === "boolean" ? { forceRefresh: refresh } : {})
      });
    }

    return this.adapterContext.pickModel(
      createPickCriteria(options),
      createDiscoveryOptions(
        this.getDiscoveryConfig(),
        typeof refresh === "boolean" ? { refresh } : undefined
      )
    );
  }

  public async chat(request: ChatRequest): Promise<OpenRouterChatResponse> {
    let provider = this.normalizeProvider(request.provider);
    let explicitModelId = request.model;
    let explicitRouteId: string | undefined;

    if (!explicitModelId && this.defaultModelRoute) {
      const parsedDefault = parseRouteId(this.defaultModelRoute);

      if (parsedDefault) {
        provider = parsedDefault.provider;
        explicitModelId = parsedDefault.modelId;
        explicitRouteId = this.defaultModelRoute;
      }
    }

    if (explicitModelId) {
      const parsed = parseRouteId(explicitModelId);

      if (parsed) {
        const catalogProvider =
          getProviderEntry(parsed.provider) ??
          (await getCatalogProviderEntry(parsed.provider, {
            fetchImpl: this.fetchImpl
          }));

        if (catalogProvider) {
          provider = parsed.provider;
          explicitModelId = parsed.modelId;
          explicitRouteId = request.model;
        }
      }
    }

    if (provider && explicitModelId) {
      const routeId = explicitRouteId ?? `${provider}/${explicitModelId}`;
      const catalogModel = await getCatalogModelByRouteId(routeId, {
        fetchImpl: this.fetchImpl
      });

      if (!catalogModel) {
        throw new Error(`Model "${routeId}" is not in mRoute's current Models.dev catalog.`);
      }

      if (!catalogModel.executable) {
        throw new Error(`Provider "${catalogModel.provider}" is catalog-only in mRoute and cannot execute chat requests yet.`);
      }

      return this.sendCompatibleChat(catalogModel.provider, catalogModel.id, request);
    }

    if (!provider || provider === "openrouter") {
      let selectedModel: NormalizedModel | undefined;

      if (explicitModelId) {
        selectedModel = await this.adapterContext.assertFreeModel(
          explicitModelId,
          createDiscoveryOptions(this.getDiscoveryConfig())
        );
      } else {
        selectedModel = await this.pickModel({
          provider: "openrouter",
          ...(request.modality ? { modality: request.modality } : {}),
          ...(typeof request.tools === "boolean" ? { tools: request.tools } : {}),
          ...(typeof request.minContext === "number" ? { minContext: request.minContext } : {})
        });
      }

      if (!selectedModel) {
        throw new Error("No free model matched the supplied chat criteria.");
      }

      return this.sendCompatibleChat("openrouter", selectedModel.id, request);
    }

    const selectedModel = await this.pickModel({
      provider,
      ...(request.modality ? { modality: request.modality } : {}),
      ...(typeof request.tools === "boolean" ? { tools: request.tools } : {}),
      ...(typeof request.minContext === "number" ? { minContext: request.minContext } : {})
    });

    if (!selectedModel) {
      throw new Error(`No free-tier catalog model matched the supplied criteria for ${provider}.`);
    }

    return this.sendCompatibleChat(provider, selectedModel.id, request);
  }

  public getRuntimePaths(): ReturnType<MRouteRuntime["getPaths"]> {
    return this.runtime.getPaths();
  }

  public async bootstrap(options: {
    provider?: string;
    apiKey?: string;
    baseUrl?: string;
  } = {}): Promise<BootstrapResult> {
    return this.runtime.bootstrap(options);
  }

  public async listAgents(): Promise<MRouteAgentConfig[]> {
    return this.runtime.listAgents();
  }

  public async listCommands(): Promise<MRouteCommandConfig[]> {
    return this.runtime.listCommands();
  }

  public async listPermissions(): Promise<MRoutePermissionRule[]> {
    return this.runtime.listPermissions();
  }

  public async createSession(options: {
    title?: string;
    agentId?: string;
    provider?: ProviderId;
    model?: string;
  } = {}): Promise<SessionRecord> {
    return this.runtime.createSession(options);
  }

  public async listSessions(): Promise<SessionRecord[]> {
    return this.runtime.listSessions();
  }

  public async getSession(sessionId: string): Promise<SessionRecord | undefined> {
    return this.runtime.getSession(sessionId);
  }

  public async sendSessionMessage(
    sessionId: string,
    input: {
      content: string;
      model?: string;
      provider?: ProviderId;
      modality?: "text" | "vision";
      tools?: boolean;
      minContext?: number;
      attachments?: string[];
    }
  ): Promise<{
    session: SessionRecord;
    response: OpenRouterChatResponse;
  }> {
    return this.runtime.sendSessionMessage(sessionId, input) as Promise<{
      session: SessionRecord;
      response: OpenRouterChatResponse;
    }>;
  }

  public subscribeToSession(sessionId: string, listener: (event: SessionEventRecord) => void): () => void {
    return this.runtime.subscribeToSession(sessionId, listener);
  }

  public async listApprovals(filters: { sessionId?: string; status?: ApprovalRecord["status"] } = {}): Promise<ApprovalRecord[]> {
    return this.runtime.listApprovals(filters);
  }

  public async createApproval(
    input: Parameters<MRouteRuntime["createApproval"]>[0]
  ): Promise<Awaited<ReturnType<MRouteRuntime["createApproval"]>>> {
    return this.runtime.createApproval(input);
  }

  public async resolveApproval(id: string, status: "approved" | "denied"): Promise<ApprovalRecord> {
    return this.runtime.resolveApproval(id, status);
  }

  public async connectProviderAuth(provider: string, apiKey: string, baseUrl?: string): Promise<CredentialRecord> {
    return this.runtime.connectAuth(provider, apiKey, baseUrl);
  }

  public async listAuth(): Promise<Array<Omit<CredentialRecord, "apiKey"> & { hasApiKey: boolean }>> {
    return this.runtime.listAuth();
  }

  public async logoutProvider(provider: string): Promise<boolean> {
    return this.runtime.logoutProvider(provider);
  }

  public async listPlugins(): Promise<PluginRecord[]> {
    return this.runtime.listPlugins();
  }

  public async installPlugin(source: string): Promise<PluginRecord> {
    return this.runtime.installPlugin(source);
  }

  public async listChannels(): Promise<ChannelRecord[]> {
    return this.runtime.listChannels();
  }

  public async connectChannel(type: string, label?: string): Promise<ChannelRecord> {
    return this.runtime.connectChannel(type, label);
  }

  public async listNodes(): Promise<NodeRecord[]> {
    return this.runtime.listNodes();
  }

  public async pairNode(label: string, transport?: string): Promise<NodeRecord> {
    return this.runtime.pairNode(label, transport);
  }

  public async storeMedia(input: {
    sessionId?: string;
    kind: MediaRecord["kind"];
    name: string;
    contentType?: string;
    text?: string;
  }): Promise<MediaRecord> {
    return this.runtime.storeMedia(input);
  }

  public async handleVoiceEntry(input: { transcript: string; sessionId?: string; title?: string }): Promise<{
    session: SessionRecord;
    response: OpenRouterChatResponse;
    media: MediaRecord;
  }> {
    return this.runtime.handleVoiceEntry(input) as Promise<{
      session: SessionRecord;
      response: OpenRouterChatResponse;
      media: MediaRecord;
    }>;
  }

  public async secureOnboard(): Promise<{
    mode: "standard" | "secure";
    supported: boolean;
    policyPath: string;
  }> {
    return this.runtime.secureOnboard();
  }

  public async getSecureStatus(): Promise<{
    mode: "standard" | "secure";
    supported: boolean;
    platform: NodeJS.Platform;
    policyPath: string;
    allowedHosts: string[];
    allowedPaths: string[];
    allowedShellCommands: string[];
  }> {
    return this.runtime.getSecureStatus();
  }

  public async setSecureMode(mode: "standard" | "secure"): Promise<MRouteConfig> {
    return this.runtime.setSecureMode(mode);
  }

  public async updateSecurityPolicy(policy: NonNullable<MRouteSecurityConfig["policy"]>): Promise<void> {
    return this.runtime.updateSecurityPolicy(policy);
  }

  public async runShellCommand(
    command: string,
    options: Parameters<MRouteRuntime["runShellCommand"]>[1] = {}
  ): Promise<Awaited<ReturnType<MRouteRuntime["runShellCommand"]>>> {
    return this.runtime.runShellCommand(command, options);
  }

  public getCacheStatus(): LlmCacheStatus {
    return this.llmCache.status();
  }

  public async createScenarioProject(input: CreateScenarioProjectInput): Promise<ScenarioProject> {
    return this.scenarioWorkspace.createProject(input);
  }

  public async listScenarioProjects(): Promise<ScenarioProject[]> {
    return this.scenarioWorkspace.listProjects();
  }

  public async getScenarioProject(projectId: string): Promise<ScenarioProject | undefined> {
    return this.scenarioWorkspace.getProject(projectId);
  }

  public async buildScenarioWorld(
    projectId: string,
    options: {
      model?: string;
      provider?: string;
    } = {}
  ): Promise<ScenarioProject> {
    return this.scenarioWorkspace.buildWorld(projectId, options);
  }

  public async runScenario(projectId: string, options: RunScenarioOptions = {}): Promise<ScenarioRun> {
    return this.scenarioWorkspace.runSimulation(projectId, options);
  }

  public async listScenarioRuns(projectId?: string): Promise<ScenarioRun[]> {
    return this.scenarioWorkspace.listRuns(projectId);
  }

  public async getScenarioRun(runId: string): Promise<ScenarioRun | undefined> {
    return this.scenarioWorkspace.getRun(runId);
  }

  public async generateScenarioReport(
    runId: string,
    options: {
      model?: string;
      provider?: string;
    } = {}
  ): Promise<ScenarioReport> {
    return this.scenarioWorkspace.generateReport(runId, options);
  }

  public async getScenarioReport(reportId: string): Promise<ScenarioReport | undefined> {
    return this.scenarioWorkspace.getReport(reportId);
  }

  public async listScenarioReports(projectId?: string): Promise<ScenarioReport[]> {
    return this.scenarioWorkspace.listReports(projectId);
  }

  public async chatWithScenarioPersona(
    runId: string,
    personaId: string,
    prompt: string,
    options: {
      model?: string;
      provider?: string;
    } = {}
  ): Promise<string> {
    return this.scenarioWorkspace.chatWithPersona(runId, personaId, prompt, options);
  }
}

export type {
  CacheOptions,
  MRouteCacheConfig,
  MRouteConfig,
  ModelSelectionModality,
  ModelsDevModelRaw,
  ModelsDevProviderRaw,
  NormalizedModel,
  PickBestModelCriteria,
  ProviderCatalogEntry,
  ProviderId
} from "@mroute/core";

export {
  createMRouteConfigTemplate,
  getDefaultConfigPath,
  readMRouteConfig
} from "@mroute/core";

export type {
  ApprovalRecord,
  ChannelRecord,
  CredentialRecord,
  MediaRecord,
  NodeRecord,
  PluginManifest,
  PluginRecord,
  ShellCommandResult,
  SessionEventRecord,
  SessionMessageRecord,
  SessionRecord
} from "./runtime";

export type { CacheableChatRequest, LlmCacheController, LlmCacheStatus } from "@mroute/llm-cache";
export type { ScenarioProject, ScenarioReport, ScenarioRun } from "@mroute/scenario-engine";
