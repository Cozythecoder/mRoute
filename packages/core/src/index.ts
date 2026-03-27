import { mkdir, readFile, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";

export type ModelSelectionModality = "text" | "vision";
export type KnownProviderId =
  | "openrouter"
  | "google-ai-studio"
  | "groq"
  | "qwen-dashscope"
  | "hugging-face"
  | "github-models";
export type ProviderId = string;
export type FreeTierKind =
  | "ongoing_free"
  | "rate_limited_included"
  | "monthly_credit"
  | "time_limited_credit";

export interface RawOpenRouterModel {
  id: string;
  name: string;
  description?: string | null;
  context_length?: number | null;
  architecture?: {
    modality?: string | null;
    input_modalities?: string[] | null;
    output_modalities?: string[] | null;
    tokenizer?: string | null;
    instruct_type?: string | null;
  } | null;
  supported_parameters?: string[] | null;
  pricing?: {
    prompt?: string | null;
    completion?: string | null;
  } | null;
  top_provider?: {
    context_length?: number | null;
    max_completion_tokens?: number | null;
    is_moderated?: boolean | null;
  } | null;
  per_request_limits?: Record<string, number | null> | null;
  [key: string]: unknown;
}

export interface OpenRouterModelsResponse {
  data: RawOpenRouterModel[];
}

export interface ProviderModelRaw {
  provider: ProviderId;
  docs: string;
  chatSupported: boolean;
}

export interface ModelsDevModelCost {
  input?: number;
  output?: number;
  cache_read?: number;
  cache_write?: number;
  [key: string]: unknown;
}

export interface ModelsDevModelRaw {
  id: string;
  name?: string;
  family?: string;
  attachment?: boolean;
  reasoning?: boolean;
  tool_call?: boolean;
  structured_output?: boolean;
  temperature?: boolean;
  knowledge?: string;
  release_date?: string;
  last_updated?: string;
  open_weights?: boolean;
  status?: string;
  modalities?: {
    input?: string[];
    output?: string[];
  };
  cost?: ModelsDevModelCost;
  limit?: {
    context?: number;
    input?: number;
    output?: number;
  };
  [key: string]: unknown;
}

export interface ModelsDevProviderRaw {
  id: string;
  env?: string[];
  npm?: string;
  api?: string;
  name?: string;
  doc?: string;
  models?: Record<string, ModelsDevModelRaw>;
  [key: string]: unknown;
}

export interface NormalizedModelPricing {
  prompt: string;
  completion: string;
}

export interface NormalizedModel {
  id: string;
  routeId: string;
  provider: ProviderId;
  name: string;
  description?: string;
  contextLength: number;
  inputModalities: string[];
  outputModalities: string[];
  supportedParameters: string[];
  pricing: NormalizedModelPricing;
  isFree: boolean;
  isRouterFallback: boolean;
  freeTierKind?: FreeTierKind;
  docs?: string;
  freeTierNotes?: string;
  executable?: boolean;
  source?: "openrouter-live" | "models.dev";
  raw: RawOpenRouterModel | ProviderModelRaw | ModelsDevModelRaw;
}

export interface ProviderCatalogEntry {
  id: ProviderId;
  modelsDevProviderId: string;
  name: string;
  description: string;
  freeTierKind: FreeTierKind;
  discoveryMode: "live" | "catalog";
  chatSupported: boolean;
  modelIdFormat: "provider/model";
  apiKeyEnvVars: string[];
  defaultBaseUrl?: string;
  documentationUrls: string[];
  notes: string[];
  source?: "static" | "models.dev";
  npmPackage?: string;
  executable?: boolean;
  catalogModelCount?: number;
}

export interface MRouteProviderConfig {
  apiKey?: string;
  apiKeyEnv?: string;
  baseUrl?: string;
  headers?: Record<string, string>;
  disabled?: boolean;
}

export interface MRouteServerTargetConfig {
  host?: string;
  port?: number;
}

export type PermissionEffect = "allow" | "ask" | "deny";
export type PermissionScope = "tool" | "filesystem" | "network" | "shell";
export type SecurityMode = "standard" | "secure";

export interface MRoutePermissionRule {
  id: string;
  effect: PermissionEffect;
  scope: PermissionScope;
  match: string;
  description?: string;
}

export interface MRouteAgentConfig {
  id: string;
  name: string;
  description?: string;
  provider?: ProviderId | string;
  model?: string;
  tools?: string[];
  permissions?: string[];
  rules?: string[];
  skills?: string[];
  channels?: string[];
  nodes?: string[];
  systemPrompt?: string;
}

export interface MRouteCommandConfig {
  name: string;
  prompt: string;
  description?: string;
  agent?: string;
  provider?: ProviderId | string;
  model?: string;
}

export interface MRoutePluginConfig {
  id: string;
  path?: string;
  package?: string;
  enabled?: boolean;
  description?: string;
}

export interface MRouteChannelConfig {
  id: string;
  type: string;
  label?: string;
  enabled?: boolean;
  endpoint?: string;
}

export interface MRouteNodeConfig {
  id: string;
  label?: string;
  transport?: string;
  endpoint?: string;
  enabled?: boolean;
  capabilities?: string[];
}

export interface MRouteSecurityPolicy {
  allowedHosts?: string[];
  allowedPaths?: string[];
  blockedShellPatterns?: string[];
  allowedShellCommands?: string[];
}

export interface MRouteCacheBridgeConfig {
  kind: "lmcache";
  engine?: "vllm" | "sglang";
  endpoint?: string;
  deployment?: string;
  mode?: "kv-offload" | "p2p" | "prefill";
}

export interface MRouteCacheConfig {
  backend?: "memory" | "file" | "redis" | "disabled";
  ttlMs?: number;
  filePath?: string;
  redisUrl?: string;
  namespace?: string;
  bridge?: MRouteCacheBridgeConfig;
}

export interface MRouteSecurityConfig {
  mode?: SecurityMode;
  sandboxProvider?: "mroute" | "native";
  policy?: MRouteSecurityPolicy;
  policyFile?: string;
  workspaceRoot?: string;
}

export interface MRouteConfig {
  $schema?: string;
  model?: string;
  provider?: Record<string, MRouteProviderConfig>;
  server?: {
    api?: MRouteServerTargetConfig;
    mcp?: MRouteServerTargetConfig;
    web?: MRouteServerTargetConfig;
  };
  agents?: MRouteAgentConfig[];
  permissions?: MRoutePermissionRule[];
  commands?: MRouteCommandConfig[];
  plugins?: MRoutePluginConfig[];
  channels?: MRouteChannelConfig[];
  nodes?: MRouteNodeConfig[];
  theme?: string;
  keybinds?: Record<string, string>;
  cache?: MRouteCacheConfig;
  security?: MRouteSecurityConfig;
}

export interface CacheOptions {
  ttlMs?: number;
  filePath?: string;
}

export interface CoreOptions {
  baseUrl?: string;
  fetchImpl?: typeof fetch;
  requestHeaders?: Record<string, string>;
  cache?: CacheOptions;
}

export interface GetModelsOptions extends CoreOptions {
  forceRefresh?: boolean;
}

export interface PickBestModelOptions extends GetModelsOptions {
  includeFallback?: boolean;
}

export interface PickBestModelCriteria {
  modality?: ModelSelectionModality;
  tools?: boolean;
  minContext?: number;
}

export interface CatalogModelOptions {
  provider?: Exclude<ProviderId, "openrouter">;
  fetchImpl?: typeof fetch;
  forceRefresh?: boolean;
  modelsDevApiUrl?: string;
  freeOnly?: boolean;
  executableOnly?: boolean;
  includeDeprecated?: boolean;
}

export type PickCatalogModelOptions = CatalogModelOptions;

interface CacheSnapshot {
  fetchedAt: number;
  models: NormalizedModel[];
}

interface ModelsDevCatalogSnapshot {
  fetchedAt: number;
  providers: ProviderCatalogEntry[];
  models: NormalizedModel[];
}

const DEFAULT_BASE_URL = "https://openrouter.ai/api/v1";
const DEFAULT_CACHE_TTL_MS = 10 * 60 * 1000;
const DEFAULT_MODEL_CATALOG_TTL_MS = 6 * 60 * 60 * 1000;
const DEFAULT_MODEL_CATALOG_URL = "https://models.dev/api.json";
const ROUTER_FALLBACK_ID = "openrouter/free";
const DEFAULT_CONFIG_FILE = "mroute.json";
const DEFAULT_CONFIG_SCHEMA = "https://mroute.dev/config.schema.json";
const DEFAULT_STATE_DIRNAME = "mroute";
const memoryCache = new Map<string, CacheSnapshot>();
const modelsDevCatalogCache = new Map<string, ModelsDevCatalogSnapshot>();
const OPENAI_COMPATIBLE_NPM_PACKAGE = "@ai-sdk/openai-compatible";
const fetchIdentityMap = new WeakMap<typeof fetch, number>();
let nextFetchIdentity = 1;

const PROVIDER_CATALOG: ProviderCatalogEntry[] = [
  {
    id: "openrouter",
    modelsDevProviderId: "openrouter",
    name: "OpenRouter",
    description: "Live discovery of current free OpenRouter models with mRoute's existing free-model picker.",
    freeTierKind: "ongoing_free",
    discoveryMode: "live",
    chatSupported: true,
    modelIdFormat: "provider/model",
    apiKeyEnvVars: ["OPENROUTER_API_KEY"],
    defaultBaseUrl: DEFAULT_BASE_URL,
    documentationUrls: [
      "https://openrouter.ai/docs/api-reference/limits",
      "https://openrouter.ai/docs/api-reference/overview"
    ],
    notes: [
      "Current free-model pool is dynamic and should be fetched live.",
      "Fresh accounts are rate limited; failed requests still count toward quota."
    ]
  },
  {
    id: "google-ai-studio",
    modelsDevProviderId: "google",
    name: "Google AI Studio",
    description: "Gemini free-tier access through Google AI Studio and the Gemini API.",
    freeTierKind: "ongoing_free",
    discoveryMode: "catalog",
    chatSupported: true,
    modelIdFormat: "provider/model",
    apiKeyEnvVars: ["GEMINI_API_KEY", "GOOGLE_API_KEY"],
    defaultBaseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
    documentationUrls: [
      "https://ai.google.dev/gemini-api/docs/openai",
      "https://ai.google.dev/gemini-api/docs/quota",
      "https://ai.google.dev/gemini-api/docs/billing"
    ],
    notes: [
      "AI Studio usage remains free unless you attach a paid key.",
      "Free-tier quotas vary by model and requests still count against quota even when they fail."
    ]
  },
  {
    id: "groq",
    modelsDevProviderId: "groq",
    name: "Groq",
    description: "Fast inference with a documented free plan and OpenAI-compatible chat endpoint.",
    freeTierKind: "ongoing_free",
    discoveryMode: "catalog",
    chatSupported: true,
    modelIdFormat: "provider/model",
    apiKeyEnvVars: ["GROQ_API_KEY"],
    defaultBaseUrl: "https://api.groq.com/openai/v1",
    documentationUrls: ["https://console.groq.com/docs/rate-limits"],
    notes: [
      "Groq free-plan limits are model specific.",
      "Good fit when you want faster free inference instead of the broadest model catalog."
    ]
  },
  {
    id: "qwen-dashscope",
    modelsDevProviderId: "alibaba",
    name: "Qwen DashScope",
    description: "Qwen access through Alibaba Cloud Model Studio / DashScope with OpenAI-compatible mode.",
    freeTierKind: "time_limited_credit",
    discoveryMode: "catalog",
    chatSupported: true,
    modelIdFormat: "provider/model",
    apiKeyEnvVars: ["DASHSCOPE_API_KEY", "QWEN_API_KEY"],
    defaultBaseUrl: "https://dashscope.aliyuncs.com/compatible-mode/v1",
    documentationUrls: [
      "https://help.aliyun.com/zh/model-studio/model-pricing",
      "https://help.aliyun.com/zh/model-studio/developer-reference/embedding-interfaces-compatible-with-openai"
    ],
    notes: [
      "China mainland deployment includes time-limited free quota for many Qwen models.",
      "International deployment is documented separately and does not carry the same free quota rules."
    ]
  },
  {
    id: "hugging-face",
    modelsDevProviderId: "huggingface",
    name: "Hugging Face Inference Providers",
    description: "Monthly starter credits across many routed providers.",
    freeTierKind: "monthly_credit",
    discoveryMode: "catalog",
    chatSupported: false,
    modelIdFormat: "provider/model",
    apiKeyEnvVars: ["HF_TOKEN"],
    documentationUrls: ["https://huggingface.co/docs/inference-providers/en/pricing"],
    notes: [
      "Free users receive small monthly credits, better for experimentation than primary routing.",
      "Bring-your-own-provider-key flows are supported through Hugging Face but change the billing model."
    ]
  },
  {
    id: "github-models",
    modelsDevProviderId: "github-models",
    name: "GitHub Models",
    description: "Rate-limited included model access for GitHub accounts.",
    freeTierKind: "rate_limited_included",
    discoveryMode: "catalog",
    chatSupported: false,
    modelIdFormat: "provider/model",
    apiKeyEnvVars: ["GITHUB_TOKEN"],
    documentationUrls: ["https://docs.github.com/en/billing/concepts/product-billing/github-models"],
    notes: [
      "Free usage varies by model and GitHub plan.",
      "Useful as an included prototyping surface, but the quota model is less predictable than Google or Groq."
    ]
  }
];

const PROVIDER_ALIASES: Record<string, ProviderId> = {
  openrouter: "openrouter",
  google: "google-ai-studio",
  "google-ai-studio": "google-ai-studio",
  groq: "groq",
  alibaba: "qwen-dashscope",
  dashscope: "qwen-dashscope",
  qwen: "qwen-dashscope",
  "qwen-dashscope": "qwen-dashscope",
  huggingface: "hugging-face",
  "hugging-face": "hugging-face",
  github: "github-models",
  "github-models": "github-models"
};

const STATIC_FREE_TIER_MODELS: NormalizedModel[] = [
  createCatalogModel({
    provider: "google-ai-studio",
    id: "gemini-2.5-flash",
    name: "Gemini 2.5 Flash",
    description: "General-purpose Gemini free-tier model with tool calling and multimodal input.",
    contextLength: 1_000_000,
    inputModalities: ["text", "image"],
    outputModalities: ["text"],
    supportedParameters: ["tools"],
    freeTierKind: "ongoing_free",
    docs: "https://ai.google.dev/gemini-api/docs/quota",
    freeTierNotes: "Documented free-tier quota includes 10 RPM, 250K TPM, and 250 RPD as of 2026-03-27."
  }),
  createCatalogModel({
    provider: "google-ai-studio",
    id: "gemini-2.5-flash-lite",
    name: "Gemini 2.5 Flash-Lite",
    description: "Cheaper Gemini free-tier model with a larger daily allowance than the main Flash tier.",
    contextLength: 1_000_000,
    inputModalities: ["text", "image"],
    outputModalities: ["text"],
    supportedParameters: ["tools"],
    freeTierKind: "ongoing_free",
    docs: "https://ai.google.dev/gemini-api/docs/quota",
    freeTierNotes: "Documented free-tier quota includes 15 RPM, 250K TPM, and 1000 RPD as of 2026-03-27."
  }),
  createCatalogModel({
    provider: "groq",
    id: "qwen/qwen3-32b",
    name: "Qwen 3 32B on Groq",
    description: "Fast hosted Qwen option on Groq's free plan.",
    contextLength: 131_072,
    inputModalities: ["text"],
    outputModalities: ["text"],
    supportedParameters: ["tools"],
    freeTierKind: "ongoing_free",
    docs: "https://console.groq.com/docs/rate-limits",
    freeTierNotes: "Groq documents free-plan model-specific limits; use this when you want Qwen via Groq."
  }),
  createCatalogModel({
    provider: "groq",
    id: "llama-3.1-8b-instant",
    name: "Llama 3.1 8B Instant",
    description: "A smaller Groq free-plan model with documented request limits.",
    contextLength: 131_072,
    inputModalities: ["text"],
    outputModalities: ["text"],
    supportedParameters: ["tools"],
    freeTierKind: "ongoing_free",
    docs: "https://console.groq.com/docs/rate-limits",
    freeTierNotes: "Groq documents 30 RPM and 14.4K RPD for this model on the free plan as of 2026-03-27."
  }),
  createCatalogModel({
    provider: "qwen-dashscope",
    id: "qwen-plus",
    name: "Qwen Plus",
    description: "Alibaba Cloud Qwen model with time-limited free quota in mainland deployment.",
    contextLength: 131_072,
    inputModalities: ["text"],
    outputModalities: ["text"],
    supportedParameters: [],
    freeTierKind: "time_limited_credit",
    docs: "https://help.aliyun.com/zh/model-studio/model-pricing",
    freeTierNotes: "Mainland deployment documents a free token allowance with a 90-day validity window after enabling Model Studio."
  })
];

function createCatalogModel(options: {
  provider: Exclude<KnownProviderId, "openrouter">;
  id: string;
  name: string;
  description?: string;
  contextLength: number;
  inputModalities: string[];
  outputModalities: string[];
  supportedParameters: string[];
  freeTierKind: FreeTierKind;
  docs: string;
  freeTierNotes: string;
}): NormalizedModel {
  return {
    id: options.id,
    routeId: createRouteId(options.provider, options.id),
    provider: options.provider,
    name: options.name,
    ...(options.description ? { description: options.description } : {}),
    contextLength: options.contextLength,
    inputModalities: options.inputModalities,
    outputModalities: options.outputModalities,
    supportedParameters: options.supportedParameters,
    pricing: {
      prompt: "0",
      completion: "0"
    },
    isFree: true,
    isRouterFallback: false,
    freeTierKind: options.freeTierKind,
    docs: options.docs,
    freeTierNotes: options.freeTierNotes,
    executable: true,
    source: "models.dev",
    raw: {
      provider: options.provider,
      docs: options.docs,
      chatSupported: true
    }
  };
}

function resolveFetch(fetchImpl?: typeof fetch): typeof fetch {
  const candidate = fetchImpl ?? globalThis.fetch;

  if (!candidate) {
    throw new Error("No fetch implementation available.");
  }

  return candidate;
}

function getBaseUrl(baseUrl?: string): string {
  return (baseUrl ?? DEFAULT_BASE_URL).replace(/\/+$/, "");
}

function getCacheKey(options: CoreOptions = {}): string {
  const baseUrl = getBaseUrl(options.baseUrl);
  const filePath = options.cache?.filePath ?? "memory-only";

  return `${baseUrl}::${filePath}`;
}

function getTtlMs(cache?: CacheOptions): number {
  return cache?.ttlMs ?? DEFAULT_CACHE_TTL_MS;
}

function createRouteId(provider: ProviderId, modelId: string): string {
  return `${getPublicProviderId(provider)}/${modelId}`;
}

export function getPublicProviderId(provider: ProviderId): string {
  const entry = PROVIDER_CATALOG.find((item) => item.id === provider);

  return entry?.modelsDevProviderId ?? provider;
}

export function parseRouteId(value: string): { provider: ProviderId; modelId: string } | undefined {
  const slashIndex = value.indexOf("/");

  if (slashIndex <= 0 || slashIndex === value.length - 1) {
    return undefined;
  }

  const providerAlias = value.slice(0, slashIndex);
  const modelId = value.slice(slashIndex + 1);
  const provider = resolveProviderId(providerAlias);

  if (!provider || !modelId) {
    return undefined;
  }

  return {
    provider,
    modelId
  };
}

export function resolveProviderId(value: string | ProviderId): ProviderId | undefined {
  const normalized = String(value).trim();

  if (!normalized) {
    return undefined;
  }

  return PROVIDER_ALIASES[normalized] ?? normalized;
}

function isZeroPricingValue(value?: string | null): boolean {
  if (value == null) {
    return false;
  }

  const normalized = value.trim();

  if (normalized === "0") {
    return true;
  }

  const parsed = Number(normalized);

  return Number.isFinite(parsed) && parsed === 0;
}

export function isModelFree(
  model: Pick<NormalizedModel, "id" | "pricing"> & Partial<Pick<NormalizedModel, "freeTierKind">>
): boolean {
  return (
    Boolean(model.freeTierKind) ||
    model.id.endsWith(":free") ||
    (isZeroPricingValue(model.pricing.prompt) && isZeroPricingValue(model.pricing.completion)) ||
    model.id === ROUTER_FALLBACK_ID
  );
}

export function normalizeModel(model: RawOpenRouterModel): NormalizedModel {
  const contextLength =
    model.context_length ??
    model.top_provider?.context_length ??
    model.top_provider?.max_completion_tokens ??
    0;
  const pricing: NormalizedModelPricing = {
    prompt: model.pricing?.prompt ?? "",
    completion: model.pricing?.completion ?? ""
  };
  const description = model.description ?? undefined;
  const isFree = isModelFree({
    id: model.id,
    pricing
  });

  return {
    id: model.id,
    routeId: createRouteId("openrouter", model.id),
    provider: "openrouter",
    name: model.name,
    ...(description ? { description } : {}),
    contextLength,
    inputModalities: model.architecture?.input_modalities ?? [],
    outputModalities: model.architecture?.output_modalities ?? [],
    supportedParameters: model.supported_parameters ?? [],
    pricing,
    isFree,
    isRouterFallback: model.id === ROUTER_FALLBACK_ID,
    ...(isFree ? { freeTierKind: "ongoing_free" as const } : {}),
    executable: true,
    source: "openrouter-live",
    raw: model
  };
}

function isFresh(snapshot: CacheSnapshot, ttlMs: number): boolean {
  return Date.now() - snapshot.fetchedAt < ttlMs;
}

async function readFileCache(filePath: string): Promise<CacheSnapshot | undefined> {
  try {
    const content = await readFile(filePath, "utf8");
    const parsed = JSON.parse(content) as CacheSnapshot;

    if (
      typeof parsed.fetchedAt === "number" &&
      Array.isArray(parsed.models) &&
      parsed.models.every((model) => typeof model.id === "string")
    ) {
      return parsed;
    }
  } catch {
    return undefined;
  }

  return undefined;
}

async function writeFileCache(filePath: string, snapshot: CacheSnapshot): Promise<void> {
  await mkdir(dirname(filePath), { recursive: true });
  await writeFile(filePath, JSON.stringify(snapshot, null, 2), "utf8");
}

async function fetchModelsFromApi(options: CoreOptions = {}): Promise<NormalizedModel[]> {
  const fetchImpl = resolveFetch(options.fetchImpl);
  const baseUrl = getBaseUrl(options.baseUrl);
  const response = await fetchImpl(`${baseUrl}/models`, options.requestHeaders ? { headers: options.requestHeaders } : undefined);

  if (!response.ok) {
    throw new Error(`Failed to fetch models from OpenRouter: ${response.status} ${response.statusText}`);
  }

  const payload = (await response.json()) as OpenRouterModelsResponse;

  if (!payload.data || !Array.isArray(payload.data)) {
    throw new Error("OpenRouter models response did not contain a data array.");
  }

  return payload.data.map(normalizeModel);
}

async function loadCacheSnapshot(options: CoreOptions = {}): Promise<CacheSnapshot | undefined> {
  const cacheKey = getCacheKey(options);
  const cached = memoryCache.get(cacheKey);

  if (cached) {
    return cached;
  }

  const filePath = options.cache?.filePath;

  if (!filePath) {
    return undefined;
  }

  const fileCache = await readFileCache(filePath);

  if (fileCache) {
    memoryCache.set(cacheKey, fileCache);
  }

  return fileCache;
}

async function saveCacheSnapshot(options: CoreOptions = {}, snapshot: CacheSnapshot): Promise<void> {
  const cacheKey = getCacheKey(options);
  memoryCache.set(cacheKey, snapshot);

  if (options.cache?.filePath) {
    await writeFileCache(options.cache.filePath, snapshot);
  }
}

function getModelsDevApiUrl(url?: string): string {
  return (url ?? DEFAULT_MODEL_CATALOG_URL).replace(/\/+$/, "");
}

function getFetchIdentity(fetchImpl?: typeof fetch): string {
  if (!fetchImpl) {
    return "global";
  }

  const cached = fetchIdentityMap.get(fetchImpl);

  if (cached) {
    return String(cached);
  }

  const created = nextFetchIdentity;
  nextFetchIdentity += 1;
  fetchIdentityMap.set(fetchImpl, created);
  return String(created);
}

function getModelsDevCatalogCacheKey(url?: string, fetchImpl?: typeof fetch): string {
  return `${getModelsDevApiUrl(url)}::${getFetchIdentity(fetchImpl)}`;
}

function isModelsDevSnapshotFresh(snapshot: ModelsDevCatalogSnapshot): boolean {
  return Date.now() - snapshot.fetchedAt < DEFAULT_MODEL_CATALOG_TTL_MS;
}

function asStringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}

function normalizeCostValue(value: unknown): string {
  return typeof value === "number" && Number.isFinite(value) ? String(value) : "";
}

function isModelsDevZeroCost(model: ModelsDevModelRaw): boolean {
  return typeof model.cost?.input === "number" && model.cost.input === 0 && typeof model.cost?.output === "number" && model.cost.output === 0;
}

function isExecutableProviderEntry(entry: ModelsDevProviderRaw): boolean {
  if (entry.id === "openrouter") {
    return true;
  }

  const known = PROVIDER_CATALOG.find((item) => item.modelsDevProviderId === entry.id);

  if (known?.chatSupported && known.defaultBaseUrl) {
    return true;
  }

  return entry.npm === OPENAI_COMPATIBLE_NPM_PACKAGE && typeof entry.api === "string";
}

function buildModelsDevNotes(entry: ModelsDevProviderRaw, executable: boolean): string[] {
  const known = PROVIDER_CATALOG.find((item) => item.modelsDevProviderId === entry.id);

  if (known) {
    return [...known.notes];
  }

  if (executable) {
    return ["Imported from Models.dev with an OpenAI-compatible endpoint."];
  }

  return ["Imported from Models.dev as a catalog-only provider in the current mRoute runtime."];
}

function inferProviderFreeTierKind(entry: ModelsDevProviderRaw): FreeTierKind {
  const known = PROVIDER_CATALOG.find((item) => item.modelsDevProviderId === entry.id);

  if (known) {
    return known.freeTierKind;
  }

  const models = Object.values(entry.models ?? {});
  return models.some((model) => isModelsDevZeroCost(model)) ? "rate_limited_included" : "monthly_credit";
}

const STATIC_FREE_MODEL_OVERRIDES = new Map(
  STATIC_FREE_TIER_MODELS.map((model) => [
    model.routeId,
    {
      freeTierKind: model.freeTierKind,
      docs: model.docs,
      freeTierNotes: model.freeTierNotes
    }
  ])
);

function normalizeModelsDevProvider(entry: ModelsDevProviderRaw): ProviderCatalogEntry {
  const resolvedId = resolveProviderId(entry.id) ?? entry.id;
  const known = PROVIDER_CATALOG.find((item) => item.modelsDevProviderId === entry.id);
  const executable = isExecutableProviderEntry(entry);
  const defaultBaseUrl =
    known?.defaultBaseUrl ??
    (entry.npm === OPENAI_COMPATIBLE_NPM_PACKAGE && typeof entry.api === "string" ? entry.api : undefined);

  return {
    id: resolvedId,
    modelsDevProviderId: entry.id,
    name: entry.name ?? known?.name ?? entry.id,
    description:
      known?.description ??
      (executable
        ? "Imported from Models.dev and executable through mRoute's OpenAI-compatible routing layer."
        : "Imported from Models.dev for catalog discovery."),
    freeTierKind: inferProviderFreeTierKind(entry),
    discoveryMode: entry.id === "openrouter" ? "live" : "catalog",
    chatSupported: executable,
    modelIdFormat: "provider/model",
    apiKeyEnvVars: [...new Set([...(known?.apiKeyEnvVars ?? []), ...asStringArray(entry.env)])],
    ...(defaultBaseUrl ? { defaultBaseUrl } : {}),
    documentationUrls: [...new Set([...(known?.documentationUrls ?? []), ...(entry.doc ? [entry.doc] : [])])],
    notes: buildModelsDevNotes(entry, executable),
    source: "models.dev",
    ...(entry.npm ? { npmPackage: entry.npm } : {}),
    executable,
    catalogModelCount: Object.keys(entry.models ?? {}).length
  };
}

function normalizeModelsDevModel(entry: ModelsDevProviderRaw, provider: ProviderCatalogEntry, model: ModelsDevModelRaw): NormalizedModel {
  const routeId = createRouteId(provider.id, model.id);
  const override = STATIC_FREE_MODEL_OVERRIDES.get(routeId);
  const supportedParameters = [
    ...(model.tool_call ? ["tools"] : []),
    ...(model.structured_output ? ["structured_output"] : []),
    ...(model.temperature ? ["temperature"] : [])
  ];

  return {
    id: model.id,
    routeId,
    provider: provider.id,
    name: model.name ?? model.id,
    contextLength: model.limit?.context ?? model.limit?.input ?? model.limit?.output ?? 0,
    inputModalities: asStringArray(model.modalities?.input),
    outputModalities: asStringArray(model.modalities?.output),
    supportedParameters,
    pricing: {
      prompt: normalizeCostValue(model.cost?.input),
      completion: normalizeCostValue(model.cost?.output)
    },
    isFree: Boolean(override) || isModelsDevZeroCost(model),
    isRouterFallback: false,
    ...(override?.freeTierKind ? { freeTierKind: override.freeTierKind } : {}),
    ...(override?.docs ? { docs: override.docs } : entry.doc ? { docs: entry.doc } : {}),
    ...(override?.freeTierNotes
      ? { freeTierNotes: override.freeTierNotes }
      : isModelsDevZeroCost(model)
        ? { freeTierNotes: "Imported from Models.dev with zero listed input and output cost." }
        : {}),
    executable: provider.chatSupported,
    source: "models.dev",
    raw: model
  };
}

async function fetchModelsDevCatalog(options: CatalogModelOptions = {}): Promise<ModelsDevCatalogSnapshot> {
  const fetchImpl = resolveFetch(options.fetchImpl);
  const url = getModelsDevApiUrl(options.modelsDevApiUrl);
  const response = await fetchImpl(url);

  if (!response.ok) {
    throw new Error(`Failed to fetch model catalog from Models.dev: ${response.status} ${response.statusText}`);
  }

  const payload = (await response.json()) as Record<string, ModelsDevProviderRaw>;
  const providers: ProviderCatalogEntry[] = [];
  const models: NormalizedModel[] = [];

  for (const entry of Object.values(payload)) {
    if (!entry || typeof entry !== "object" || typeof entry.id !== "string") {
      continue;
    }

    const providerEntry = normalizeModelsDevProvider(entry);
    providers.push(providerEntry);

    for (const model of Object.values(entry.models ?? {})) {
      if (!model || typeof model !== "object" || typeof model.id !== "string") {
        continue;
      }

      models.push(normalizeModelsDevModel(entry, providerEntry, model));
    }
  }

  return {
    fetchedAt: Date.now(),
    providers: providers.sort((left, right) => left.modelsDevProviderId.localeCompare(right.modelsDevProviderId)),
    models: models.sort((left, right) => left.routeId.localeCompare(right.routeId))
  };
}

async function loadModelsDevCatalog(options: CatalogModelOptions = {}): Promise<ModelsDevCatalogSnapshot> {
  const cacheKey = getModelsDevCatalogCacheKey(options.modelsDevApiUrl, options.fetchImpl);
  const cached = modelsDevCatalogCache.get(cacheKey);

  if (!options.forceRefresh && cached && isModelsDevSnapshotFresh(cached)) {
    return cached;
  }

  const snapshot = await fetchModelsDevCatalog(options);
  modelsDevCatalogCache.set(cacheKey, snapshot);
  return snapshot;
}

export async function getCatalogProviders(options: Omit<CatalogModelOptions, "provider"> = {}): Promise<ProviderCatalogEntry[]> {
  const snapshot = await loadModelsDevCatalog(options);
  const providers = options.executableOnly
    ? snapshot.providers.filter((provider) => provider.chatSupported)
    : snapshot.providers;

  return providers.map((provider) => ({
    ...provider,
    apiKeyEnvVars: [...provider.apiKeyEnvVars],
    documentationUrls: [...provider.documentationUrls],
    notes: [...provider.notes]
  }));
}

export function getProviderCatalog(): ProviderCatalogEntry[] {
  return PROVIDER_CATALOG.map((entry) => ({
    ...entry,
    apiKeyEnvVars: [...entry.apiKeyEnvVars],
    documentationUrls: [...entry.documentationUrls],
    notes: [...entry.notes]
  }));
}

export function getProviderEntry(provider: ProviderId): ProviderCatalogEntry | undefined {
  return getProviderCatalog().find((entry) => entry.id === provider);
}

export async function getCatalogProviderEntry(
  provider: ProviderId,
  options: Omit<CatalogModelOptions, "provider"> = {}
): Promise<ProviderCatalogEntry | undefined> {
  const resolved = resolveProviderId(provider);

  if (!resolved) {
    return undefined;
  }

  const providers = await getCatalogProviders(options);
  return providers.find((entry) => entry.id === resolved);
}

function defaultPermissions(): MRoutePermissionRule[] {
  return [
    {
      id: "filesystem-read-workspace",
      effect: "allow",
      scope: "filesystem",
      match: "read:workspace",
      description: "Allow read-only access inside the current workspace."
    },
    {
      id: "git-read",
      effect: "allow",
      scope: "tool",
      match: "git:read",
      description: "Allow read-only git inspection commands."
    },
    {
      id: "filesystem-write",
      effect: "ask",
      scope: "filesystem",
      match: "write:*",
      description: "Ask before writing outside the approved workspace root."
    },
    {
      id: "network-egress",
      effect: "ask",
      scope: "network",
      match: "*",
      description: "Ask before connecting to new outbound hosts."
    },
    {
      id: "shell-dangerous",
      effect: "deny",
      scope: "shell",
      match: "rm -rf|sudo|curl |wget ",
      description: "Block obviously destructive shell patterns by default."
    }
  ];
}

function defaultAgents(): MRouteAgentConfig[] {
  return [
    {
      id: "main",
      name: "Main",
      description: "Default assistant for local chat, API, MCP, and UI sessions.",
      model: "google/gemini-2.5-flash",
      tools: ["chat", "filesystem.read", "git.read"],
      permissions: ["filesystem-read-workspace", "git-read", "filesystem-write", "network-egress"],
      skills: ["routing", "free-tier-selection"]
    }
  ];
}

function defaultCommands(): MRouteCommandConfig[] {
  return [
    {
      name: "summarize",
      prompt: "Summarize the current context and recommend the next action.",
      agent: "main",
      description: "Fast recap of the active session."
    },
    {
      name: "plan",
      prompt: "Create a concise implementation plan for the current task.",
      agent: "main",
      description: "Structured planning helper."
    }
  ];
}

function defaultSecurity(cwd = process.cwd()): MRouteSecurityConfig {
  return {
    mode: "standard",
    sandboxProvider: "mroute",
    workspaceRoot: cwd,
    policy: {
      allowedHosts: ["openrouter.ai", "models.dev"],
      allowedPaths: [cwd],
      blockedShellPatterns: ["rm -rf", "sudo", "mkfs", "dd if="],
      allowedShellCommands: []
    }
  };
}

export async function getCatalogModelByRouteId(
  routeId: string,
  options: Omit<CatalogModelOptions, "provider"> = {}
): Promise<NormalizedModel | undefined> {
  const parsed = parseRouteId(routeId);

  if (!parsed) {
    return undefined;
  }

  const models = await getCatalogModels({
    ...options,
    provider: parsed.provider
  });

  return models.find((model) => model.id === parsed.modelId);
}

export function createMRouteConfigTemplate(): MRouteConfig {
  return {
    $schema: DEFAULT_CONFIG_SCHEMA,
    model: "google/gemini-2.5-flash",
    provider: {
      openrouter: {
        apiKeyEnv: "OPENROUTER_API_KEY"
      },
      google: {
        apiKeyEnv: "GEMINI_API_KEY"
      },
      groq: {
        apiKeyEnv: "GROQ_API_KEY"
      },
      alibaba: {
        apiKeyEnv: "DASHSCOPE_API_KEY"
      }
    },
    server: {
      api: {
        host: "127.0.0.1",
        port: 8787
      },
      mcp: {
        host: "127.0.0.1",
        port: 8788
      },
      web: {
        host: "127.0.0.1",
        port: 4173
      }
    },
    agents: defaultAgents(),
    permissions: defaultPermissions(),
    commands: defaultCommands(),
    plugins: [],
    channels: [],
    nodes: [],
    theme: "mroute-graphite",
    keybinds: {
      send: "enter",
      newSession: "ctrl+n",
      commandPalette: "ctrl+k"
    },
    cache: {
      backend: "memory",
      ttlMs: 300000,
      bridge: {
        kind: "lmcache",
        engine: "vllm",
        mode: "kv-offload"
      }
    },
    security: defaultSecurity()
  };
}

export function getDefaultConfigPath(cwd = process.cwd()): string {
  return resolve(cwd, DEFAULT_CONFIG_FILE);
}

export function getDefaultStateRoot(home = homedir()): string {
  return resolve(home, ".local", "share", DEFAULT_STATE_DIRNAME);
}

export function getDefaultCredentialsPath(home = homedir()): string {
  return join(getDefaultStateRoot(home), "credentials.json");
}

export function getDefaultSessionsRoot(home = homedir()): string {
  return join(getDefaultStateRoot(home), "sessions");
}

export function getDefaultRegistryPath(home = homedir()): string {
  return join(getDefaultStateRoot(home), "registry.json");
}

export function getDefaultMediaRoot(home = homedir()): string {
  return join(getDefaultStateRoot(home), "media");
}

export function getDefaultSecurityPolicyPath(home = homedir()): string {
  return join(getDefaultStateRoot(home), "security-policy.json");
}

export async function readMRouteConfig(filePath = getDefaultConfigPath()): Promise<MRouteConfig | undefined> {
  try {
    const content = await readFile(filePath, "utf8");
    const parsed = JSON.parse(content) as MRouteConfig;

    if (parsed && typeof parsed === "object") {
      return parsed;
    }
  } catch {
    return undefined;
  }

  return undefined;
}

export async function writeMRouteConfig(config: MRouteConfig, filePath = getDefaultConfigPath()): Promise<void> {
  await mkdir(dirname(filePath), { recursive: true });
  await writeFile(filePath, `${JSON.stringify(config, null, 2)}\n`, "utf8");
}

export async function getCatalogModels(options: CatalogModelOptions = {}): Promise<NormalizedModel[]> {
  const snapshot = await loadModelsDevCatalog(options);
  const models = snapshot.models.filter((model) => {
    if (options.provider && model.provider !== resolveProviderId(options.provider)) {
      return false;
    }

    if (options.freeOnly && !model.isFree) {
      return false;
    }

    if (options.executableOnly && !model.executable) {
      return false;
    }

    if (options.includeDeprecated !== true && String((model.raw as ModelsDevModelRaw).status ?? "").toLowerCase() === "deprecated") {
      return false;
    }

    return true;
  });

  return models.map((model) => ({
    ...model,
    inputModalities: [...model.inputModalities],
    outputModalities: [...model.outputModalities],
    supportedParameters: [...model.supportedParameters],
    pricing: {
      ...model.pricing
    }
  }));
}

export async function getModels(options: GetModelsOptions = {}): Promise<NormalizedModel[]> {
  const ttlMs = getTtlMs(options.cache);
  const cached = await loadCacheSnapshot(options);

  if (!options.forceRefresh && cached && isFresh(cached, ttlMs)) {
    return cached.models;
  }

  const models = await fetchModelsFromApi(options);
  const snapshot: CacheSnapshot = {
    fetchedAt: Date.now(),
    models
  };

  await saveCacheSnapshot(options, snapshot);

  return models;
}

export async function refreshCache(options: CoreOptions = {}): Promise<NormalizedModel[]> {
  return getModels({
    ...options,
    forceRefresh: true
  });
}

export async function getFreeModels(options: GetModelsOptions = {}): Promise<NormalizedModel[]> {
  const models = await getModels(options);

  return models.filter((model) => model.isFree);
}

function satisfiesCriteria(model: NormalizedModel, criteria: PickBestModelCriteria = {}): boolean {
  if (criteria.modality === "vision" && !model.inputModalities.includes("image")) {
    return false;
  }

  if (criteria.modality === "text" && !model.inputModalities.includes("text")) {
    return false;
  }

  if (criteria.tools && !model.supportedParameters.includes("tools")) {
    return false;
  }

  if (criteria.minContext && model.contextLength < criteria.minContext) {
    return false;
  }

  return true;
}

function scoreModel(model: NormalizedModel, criteria: PickBestModelCriteria = {}): number {
  let score = 0;

  if (!model.isRouterFallback) {
    score += 1_000_000;
  }

  if (criteria.modality === "vision" && model.inputModalities.includes("image")) {
    score += 100_000;
  }

  if (criteria.modality === "text") {
    if (model.inputModalities.includes("text")) {
      score += 100_000;
    }

    if (!model.inputModalities.includes("image")) {
      score += 25_000;
    }
  }

  if (criteria.tools && model.supportedParameters.includes("tools")) {
    score += 75_000;
  }

  score += Math.min(model.contextLength, 1_000_000);

  return score;
}

export async function pickCatalogModel(
  criteria: PickBestModelCriteria = {},
  options: PickCatalogModelOptions = {}
): Promise<NormalizedModel | undefined> {
  const matching = (await getCatalogModels({
    ...options,
    freeOnly: true,
    executableOnly: true
  })).filter((model) => satisfiesCriteria(model, criteria));

  if (matching.length === 0) {
    return undefined;
  }

  return [...matching].sort((left, right) => {
    const scoreDifference = scoreModel(right, criteria) - scoreModel(left, criteria);

    if (scoreDifference !== 0) {
      return scoreDifference;
    }

    return left.routeId.localeCompare(right.routeId);
  })[0];
}

export async function pickBestModel(
  criteria: PickBestModelCriteria = {},
  options: PickBestModelOptions = {}
): Promise<NormalizedModel | undefined> {
  const freeModels = await getFreeModels(options);
  const matching = freeModels.filter((model) => satisfiesCriteria(model, criteria));

  if (matching.length === 0) {
    return undefined;
  }

  const includeFallback = options.includeFallback ?? true;
  const filtered = includeFallback ? matching : matching.filter((model) => !model.isRouterFallback);
  const candidates = filtered.length > 0 ? filtered : matching;

  return [...candidates].sort((left, right) => {
    const scoreDifference = scoreModel(right, criteria) - scoreModel(left, criteria);

    if (scoreDifference !== 0) {
      return scoreDifference;
    }

    return left.id.localeCompare(right.id);
  })[0];
}

export const constants = {
  DEFAULT_BASE_URL,
  DEFAULT_CACHE_TTL_MS,
  DEFAULT_CONFIG_SCHEMA,
  DEFAULT_CONFIG_FILE,
  DEFAULT_STATE_DIRNAME,
  ROUTER_FALLBACK_ID
};
