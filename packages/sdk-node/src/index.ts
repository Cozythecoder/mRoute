/**
 * mRoute Node SDK - Provider-agnostic LLM client
 * Fully rewritten with direct provider connections
 * No OpenRouter dependency
 */

import type {
  ILLMProvider,
  LLMProvider,
  LLMRequest,
  LLMResponse,
  LLMStreamEvent,
  LLMProviderConfig,
  ProviderManagerConfig,
} from "@mroute/core";
import { ProviderManager, createProviderManagerFromEnv } from "@mroute/core";

// Re-export core types
export type {
  ILLMProvider,
  LLMProvider,
  LLMRequest,
  LLMResponse,
  LLMStreamEvent,
  LLMMessage,
  LLMTool,
  LLMToolCall,
  LLMProviderConfig,
  ProviderManagerConfig,
  LoadBalancingStrategy,
  ModelInfo,
  HealthCheckResult,
  ProviderStatus,
  CostEstimate,
  UsageStats,
  LLMProviderError,
  RateLimitError,
  AuthenticationError,
  ModelNotFoundError,
  ProviderUnavailableError,
} from "@mroute/core";

export {
  BaseProvider,
  AnthropicProvider,
  OpenAIProvider,
  BedrockProvider,
  VertexProvider,
  CustomProvider,
  ProviderManager,
  isLLMResponse,
  isLLMStreamEvent,
  isLLMProviderError,
  isRateLimitError,
} from "@mroute/core";

// Legacy compatibility types
/** @deprecated Use LLMResponse instead */
export type OpenRouterChatResponse = LLMResponse;

/** @deprecated Use LLMProvider instead */
export type ProviderId = LLMProvider;

/** @deprecated Use LLMMessage instead */
export interface ChatMessage {
  role: "system" | "user" | "assistant" | "tool";
  content: string | Array<Record<string, unknown>>;
  name?: string;
  tool_call_id?: string;
}

/** @deprecated Use LLMRequest instead */
export interface ChatRequest {
  messages: LLMRequest["messages"];
  model?: string;
  provider?: LLMProvider;
  temperature?: number;
  maxTokens?: number;
  topP?: number;
  stream?: boolean;
  tools?: LLMRequest["tools"] | boolean;
  toolChoice?: LLMRequest["toolChoice"];
  modality?: "text" | "vision";
  /** @deprecated Not used in new architecture */
  minContext?: number;
}

/** @deprecated Model selection is now done via chat() with explicit model */
export interface PickModelOptions {
  provider?: LLMProvider;
  modality?: "text" | "vision";
  tools?: boolean;
  minContext?: number;
  refresh?: boolean;
}

export interface MRouteConfig {
  provider?: ProviderManagerConfig;
  cache?: {
    enabled?: boolean;
    ttlMs?: number;
  };
  /** @deprecated Not used - providers configured via env or ProviderManagerConfig */
  apiKey?: string;
  /** @deprecated Not used - providers configured via env or ProviderManagerConfig */
  baseUrl?: string;
  /** @deprecated Not used - providers configured via env or ProviderManagerConfig */
  headers?: Record<string, string>;
  /** For testing - custom fetch implementation */
  fetchImpl?: typeof fetch;
}

export interface MRouteCacheEntry {
  request: ChatRequest;
  response: LLMResponse;
  timestamp: number;
}

export interface MRouteCacheController {
  get(key: string): Promise<MRouteCacheEntry | undefined>;
  set(key: string, entry: MRouteCacheEntry): Promise<void>;
  clear(): Promise<void>;
}

/**
 * Main MRoute client class
 * Wraps ProviderManager with simplified interface
 */
export class MRoute {
  private manager!: ProviderManager;
  private cache?: MRouteCacheController;
  private config: MRouteConfig;
  private initialized = false;

  constructor(config: MRouteConfig = {}) {
    this.config = config;

    // Initialize cache if enabled
    if (config.cache?.enabled) {
      this.cache = createMemoryCache(config.cache.ttlMs || 60000);
    }
  }

  async initialize(): Promise<void> {
    if (this.initialized) return;

    // Initialize from environment if no explicit config with providers
    if (!this.config.provider || this.config.provider.providers.length === 0) {
      this.manager = await createProviderManagerFromEnv();
    } else {
      this.manager = new ProviderManager(this.config.provider);
      await this.manager.initialize();
    }

    this.initialized = true;
  }

  async shutdown(): Promise<void> {
    await this.manager.shutdown();
  }

  /**
   * Send a chat request
   */
  async chat(request: ChatRequest): Promise<LLMResponse> {
    // Check cache
    if (this.cache && !request.stream) {
      const cacheKey = generateCacheKey(request);
      const cached = await this.cache.get(cacheKey);
      if (cached && Date.now() - cached.timestamp < (this.config.cache?.ttlMs || 60000)) {
        return cached.response;
      }
    }

    const llmRequest: LLMRequest = {
      messages: request.messages,
      model: request.model as any,
      temperature: request.temperature,
      maxTokens: request.maxTokens,
      topP: request.topP,
      stream: request.stream,
      tools: typeof request.tools === "boolean" ? undefined : request.tools,
      toolChoice: request.toolChoice,
    };

    const response = await this.manager.complete(
      llmRequest,
      request.provider
    );

    // Cache response
    if (this.cache && !request.stream) {
      const cacheKey = generateCacheKey(request);
      await this.cache.set(cacheKey, {
        request,
        response,
        timestamp: Date.now(),
      });
    }

    return response;
  }

  /**
   * Stream a chat request
   */
  async *streamChat(request: ChatRequest): AsyncIterable<LLMStreamEvent> {
    const llmRequest: LLMRequest = {
      messages: request.messages,
      model: request.model as any,
      temperature: request.temperature,
      maxTokens: request.maxTokens,
      topP: request.topP,
      stream: true,
      tools: typeof request.tools === "boolean" ? undefined : request.tools,
      toolChoice: request.toolChoice,
    };

    yield* this.manager.streamComplete(llmRequest, request.provider);
  }

  /**
   * List available providers
   */
  listProviders(): Array<{ name: LLMProvider; available: boolean }> {
    return this.manager.getAllProviders().map((p) => ({
      name: p.name as LLMProvider,
      available: p.getStatus().available,
    }));
  }

  /**
   * List available models
   */
  async listModels(): Promise<string[]> {
    const models = new Set<string>();
    for (const provider of this.manager.getAllProviders()) {
      const providerModels = await provider.listModels();
      for (const model of providerModels) {
        models.add(`${provider.name}/${model}`);
      }
    }
    return Array.from(models);
  }

  /**
   * Get model info
   */
  async getModelInfo(provider: LLMProvider, model: string): Promise<{
    name: string;
    description: string;
    contextLength: number;
    pricing?: { prompt: number; completion: number };
  }> {
    const p = this.manager.getProvider(provider);
    if (!p) {
      throw new Error(`Provider ${provider} not found`);
    }

    const info = await p.getModelInfo(model);
    return {
      name: info.name,
      description: info.description,
      contextLength: info.contextLength,
      pricing: info.pricing
        ? {
            prompt: info.pricing.promptCostPer1k / 1000,
            completion: info.pricing.completionCostPer1k / 1000,
          }
        : undefined,
    };
  }

  /**
   * Get provider manager for advanced usage
   */
  getManager(): ProviderManager {
    return this.manager;
  }

  // Legacy compatibility methods
  /** @deprecated Use listProviders() instead */
  listFreeModels(_options?: unknown): Promise<never> {
    throw new Error("listFreeModels is deprecated. Use listProviders() or listModels() instead");
  }

  /** @deprecated Use chat() instead */
  pickModel(_options?: unknown): Promise<never> {
    throw new Error("pickModel is deprecated. Use chat() with specific model instead");
  }

  /** @deprecated Use getManager() instead */
  getRuntimePaths(_args?: unknown): never {
    throw new Error("getRuntimePaths is deprecated");
  }

  /** @deprecated Not implemented in new architecture */
  listAgents(_args?: unknown): never {
    throw new Error("listAgents is deprecated");
  }

  /** @deprecated Not implemented in new architecture */
  listCommands(_args?: unknown): never {
    throw new Error("listCommands is deprecated");
  }

  /** @deprecated Not implemented in new architecture */
  listPermissions(_args?: unknown): never {
    throw new Error("listPermissions is deprecated");
  }

  /** @deprecated Not implemented in new architecture */
  createSession(_args?: unknown): never {
    throw new Error("createSession is deprecated");
  }

  /** @deprecated Not implemented in new architecture */
  listSessions(_args?: unknown): never {
    throw new Error("listSessions is deprecated");
  }

  /** @deprecated Not implemented in new architecture */
  getSession(_args?: unknown): never {
    throw new Error("getSession is deprecated");
  }

  /** @deprecated Not implemented in new architecture */
  sendSessionMessage(_args?: unknown): never {
    throw new Error("sendSessionMessage is deprecated");
  }

  /** @deprecated Not implemented in new architecture */
  listApprovals(_args?: unknown): never {
    throw new Error("listApprovals is deprecated");
  }

  /** @deprecated Not implemented in new architecture */
  resolveApproval(_args?: unknown): never {
    throw new Error("resolveApproval is deprecated");
  }

  /** @deprecated Not implemented in new architecture */
  listPlugins(_args?: unknown): never {
    throw new Error("listPlugins is deprecated");
  }

  /** @deprecated Not implemented in new architecture */
  listChannels(_args?: unknown): never {
    throw new Error("listChannels is deprecated");
  }

  /** @deprecated Not implemented in new architecture */
  listNodes(_args?: unknown): never {
    throw new Error("listNodes is deprecated");
  }

  /** @deprecated Not implemented in new architecture */
  getSecureStatus(_args?: unknown): never {
    throw new Error("getSecureStatus is deprecated");
  }

  /** @deprecated Not implemented in new architecture */
  connectProviderAuth(_args?: unknown): never {
    throw new Error("connectProviderAuth is deprecated");
  }

  /** @deprecated Not implemented in new architecture */
  listAuth(_args?: unknown): never {
    throw new Error("listAuth is deprecated");
  }

  /** @deprecated Not implemented in new architecture */
  logoutProvider(_args?: unknown): never {
    throw new Error("logoutProvider is deprecated");
  }

  /** @deprecated Not implemented in new architecture */
  setSecureMode(_args?: unknown): never {
    throw new Error("setSecureMode is deprecated");
  }

  /** @deprecated Not implemented in new architecture */
  listScenarioProjects(_args?: unknown): never {
    throw new Error("listScenarioProjects is deprecated");
  }

  /** @deprecated Not implemented in new architecture */
  createScenarioProject(_args?: unknown): never {
    throw new Error("createScenarioProject is deprecated");
  }

  /** @deprecated Not implemented in new architecture */
  getScenarioProject(_args?: unknown): never {
    throw new Error("getScenarioProject is deprecated");
  }

  /** @deprecated Not implemented in new architecture */
  buildScenarioWorld(_args?: unknown): never {
    throw new Error("buildScenarioWorld is deprecated");
  }

  /** @deprecated Not implemented in new architecture */
  runScenario(_args?: unknown): never {
    throw new Error("runScenario is deprecated");
  }

  /** @deprecated Not implemented in new architecture */
  listScenarioRuns(_args?: unknown): never {
    throw new Error("listScenarioRuns is deprecated");
  }

  /** @deprecated Not implemented in new architecture */
  getScenarioRun(_args?: unknown): never {
    throw new Error("getScenarioRun is deprecated");
  }

  /** @deprecated Not implemented in new architecture */
  generateScenarioReport(_args?: unknown): never {
    throw new Error("generateScenarioReport is deprecated");
  }

  /** @deprecated Not implemented in new architecture */
  listScenarioReports(_args?: unknown): never {
    throw new Error("listScenarioReports is deprecated");
  }

  /** @deprecated Not implemented in new architecture */
  getScenarioReport(_args?: unknown): never {
    throw new Error("getScenarioReport is deprecated");
  }

  /** @deprecated Not implemented in new architecture */
  chatWithScenarioPersona(_args?: unknown): never {
    throw new Error("chatWithScenarioPersona is deprecated");
  }

  /** @deprecated Not implemented in new architecture */
  getCacheStatus(_args?: unknown): never {
    throw new Error("getCacheStatus is deprecated");
  }
}

// Memory cache implementation
function createMemoryCache(ttlMs: number): MRouteCacheController {
  const cache = new Map<string, MRouteCacheEntry>();

  // Cleanup expired entries periodically
  setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of cache) {
      if (now - entry.timestamp > ttlMs) {
        cache.delete(key);
      }
    }
  }, ttlMs);

  return {
    async get(key: string): Promise<MRouteCacheEntry | undefined> {
      return cache.get(key);
    },
    async set(key: string, entry: MRouteCacheEntry): Promise<void> {
      cache.set(key, entry);
    },
    async clear(): Promise<void> {
      cache.clear();
    },
  };
}

function generateCacheKey(request: ChatRequest): string {
  const key = JSON.stringify({
    messages: request.messages,
    model: request.model,
    provider: request.provider,
    temperature: request.temperature,
    maxTokens: request.maxTokens,
  });
  // Simple hash
  let hash = 0;
  for (let i = 0; i < key.length; i++) {
    const char = key.charCodeAt(i);
    hash = (hash << 5) - hash + char;
    hash = hash & hash;
  }
  return hash.toString(16);
}

// Factory function for easy instantiation
export async function createMRoute(config?: MRouteConfig): Promise<MRoute> {
  const mroute = new MRoute(config);
  await mroute.initialize();
  return mroute;
}

// Re-export settings from core package
export {
  SettingsManager,
  getSettingsManager,
  setSettingsManager,
  loadSettings,
  saveSettings,
  getSettingsPath,
  DEFAULT_SETTINGS,
  SETTINGS_SCHEMA,
  SETTING_CATEGORIES,
  getNestedValue,
  setNestedValue,
  validateSetting,
  validateSettings,
  type Settings,
  type SettingCategory,
  type SettingType,
  type SettingSchema,
  type GeneralSettings,
  type ModelSettings,
  type ProvidersSettings,
  type PermissionSettings,
  type MCPSettings,
  type SkillSettings,
  type ShortcutsSettings,
  type NotificationSettings,
  type SettingsChange,
  type SettingsDiff,
} from '@mroute/core';

// Default export
export default MRoute;
