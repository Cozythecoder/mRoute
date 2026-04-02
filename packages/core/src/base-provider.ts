/**
 * Abstract base provider with circuit breaker pattern
 * Implements common functionality for all LLM providers
 */

import { EventEmitter } from "node:events";
import type {
  ILLMProvider,
  LLMProviderConfig,
  LLMRequest,
  LLMResponse,
  LLMStreamEvent,
  HealthCheckResult,
  ProviderStatus,
  CostEstimate,
  UsageStats,
  UsagePeriod,
  LLMProvider,
} from "./types.js";
import {
  LLMProviderError,
  RateLimitError,
  ProviderUnavailableError,
} from "./types.js";

export interface ILogger {
  info(message: string, meta?: Record<string, unknown>): void;
  warn(message: string, meta?: Record<string, unknown>): void;
  error(message: string, error?: unknown): void;
  debug(message: string, meta?: Record<string, unknown>): void;
}

const consoleLogger: ILogger = {
  info: console.log,
  warn: console.warn,
  error: console.error,
  debug: () => {},
};

export interface BaseProviderOptions {
  logger?: ILogger;
  config: LLMProviderConfig;
  circuitBreakerOptions?: {
    threshold?: number;
    resetTimeout?: number;
  };
}

// Circuit breaker for fault tolerance
class CircuitBreaker {
  private failures = 0;
  private lastFailure = 0;
  private state: "closed" | "open" | "half-open" = "closed";

  constructor(
    private readonly name: string,
    private readonly threshold: number = 5,
    private readonly resetTimeout: number = 60000
  ) {}

  async execute<T>(fn: () => Promise<T>): Promise<T> {
    if (this.state === "open") {
      if (Date.now() - this.lastFailure > this.resetTimeout) {
        this.state = "half-open";
      } else {
        throw new Error(`Circuit breaker ${this.name} is open`);
      }
    }

    try {
      const result = await fn();
      this.onSuccess();
      return result;
    } catch (error) {
      this.onFailure();
      throw error;
    }
  }

  private onSuccess(): void {
    this.failures = 0;
    this.state = "closed";
  }

  private onFailure(): void {
    this.failures++;
    this.lastFailure = Date.now();
    if (this.failures >= this.threshold) this.state = "open";
  }

  getState(): "closed" | "open" | "half-open" {
    return this.state;
  }
}

export abstract class BaseProvider extends EventEmitter implements ILLMProvider {
  abstract readonly name: LLMProvider;
  abstract readonly capabilities: {
    supportedModels: string[];
    maxContextLength: Record<string, number>;
    maxOutputTokens: Record<string, number>;
    supportsStreaming: boolean;
    supportsToolCalling: boolean;
    supportsSystemMessages: boolean;
    supportsVision: boolean;
    supportsAudio: boolean;
    pricing: Record<string, {
      promptCostPer1k: number;
      completionCostPer1k: number;
      currency: string;
    }>;
  };

  protected logger: ILogger;
  protected circuitBreaker: CircuitBreaker;
  public config: LLMProviderConfig;

  // Metrics tracking
  protected requestCount = 0;
  protected errorCount = 0;
  protected totalTokens = 0;
  protected totalCost = 0;
  private usageHistory: Array<{
    timestamp: Date;
    requests: number;
    tokens: { prompt: number; completion: number; total: number };
    cost: number;
    latency: number;
  }> = [];

  constructor(options: BaseProviderOptions) {
    super();
    this.logger = options.logger || consoleLogger;
    this.config = options.config;
    this.circuitBreaker = new CircuitBreaker(
      `llm-${this.config.provider}`,
      options.circuitBreakerOptions?.threshold || 5,
      options.circuitBreakerOptions?.resetTimeout || 60000
    );
  }

  // Template method pattern
  async initialize(): Promise<void> {
    this.validateConfig();
    await this.doInitialize();
    const health = await this.healthCheck();
    if (!health.healthy) {
      this.logger.warn(`${this.name} provider initialized with unhealthy status`, health as unknown as Record<string, unknown>);
    }
  }

  async complete(request: LLMRequest): Promise<LLMResponse> {
    const startTime = Date.now();
    try {
      const response = await this.circuitBreaker.execute(() => this.doComplete(request));
      const latency = Date.now() - startTime;
      this.trackRequest(request, response, latency);
      this.emit("response", {
        provider: this.name,
        model: response.model,
        latency,
      });
      return response;
    } catch (error) {
      this.errorCount++;
      const providerError = this.transformError(error);
      this.emit("error", { provider: this.name, error: providerError });
      throw providerError;
    }
  }

  async *streamComplete(request: LLMRequest): AsyncIterable<LLMStreamEvent> {
    if (!this.capabilities.supportsStreaming) {
      throw new Error(`Streaming not supported by ${this.name}`);
    }
    try {
      const stream = await this.circuitBreaker.execute(
        async () => this.doStreamComplete(request) as unknown as Promise<AsyncIterable<LLMStreamEvent>>
      );
      for await (const event of stream as AsyncIterable<LLMStreamEvent>) {
        yield event;
      }
    } catch (error) {
      yield { type: "error", error: this.transformError(error) };
    }
  }

  // Abstract methods - must be implemented by concrete providers
  protected abstract doInitialize(): Promise<void>;
  protected abstract doComplete(request: LLMRequest): Promise<LLMResponse>;
  protected abstract doStreamComplete(
    request: LLMRequest
  ): AsyncIterable<LLMStreamEvent>;
  protected abstract doHealthCheck(): Promise<HealthCheckResult>;
  abstract listModels(): Promise<string[]>;
  abstract getModelInfo(model: string): Promise<{
    model: string;
    name: string;
    description: string;
    contextLength: number;
    maxOutputTokens: number;
    supportedFeatures: string[];
    pricing?: {
      promptCostPer1k: number;
      completionCostPer1k: number;
      currency: string;
    };
  }>;

  // Common implementations
  validateConfig(): void {
    if (!this.config.apiKey && !this.config.apiUrl?.includes("localhost")) {
      throw new Error(`${this.name} provider requires apiKey or local apiUrl`);
    }
  }

  validateModel(model: string): boolean {
    return this.capabilities.supportedModels.includes(model);
  }

  async healthCheck(): Promise<HealthCheckResult> {
    return this.circuitBreaker.execute(() => this.doHealthCheck());
  }

  getStatus(): ProviderStatus {
    return {
      available: this.circuitBreaker.getState() !== "open",
      currentLoad: this.requestCount > 0 ? this.errorCount / this.requestCount : 0,
      queueLength: 0,
      activeRequests: this.requestCount,
    };
  }

  async estimateCost(request: LLMRequest): Promise<CostEstimate> {
    const model = request.model || this.config.model || this.capabilities.supportedModels[0] || "";
    const pricing = this.capabilities.pricing[model];
    if (!pricing) {
      return {
        estimatedPromptTokens: 0,
        estimatedCompletionTokens: 0,
        estimatedTotalTokens: 0,
        estimatedCost: {
          prompt: 0,
          completion: 0,
          total: 0,
          currency: "USD",
        },
        confidence: 0,
      };
    }

    const promptTokens = this.estimateTokens(
      JSON.stringify(request.messages)
    );
    const completionTokens = request.maxTokens || 1000;

    return {
      estimatedPromptTokens: promptTokens,
      estimatedCompletionTokens: completionTokens,
      estimatedTotalTokens: promptTokens + completionTokens,
      estimatedCost: {
        prompt: (promptTokens / 1000) * pricing.promptCostPer1k,
        completion: (completionTokens / 1000) * pricing.completionCostPer1k,
        total:
          (promptTokens / 1000) * pricing.promptCostPer1k +
          (completionTokens / 1000) * pricing.completionCostPer1k,
        currency: pricing.currency,
      },
      confidence: 0.7,
    };
  }

  async getUsage(period?: UsagePeriod): Promise<UsageStats> {
    const now = new Date();
    let startDate = new Date(0);

    switch (period) {
      case "hour":
        startDate = new Date(now.getTime() - 60 * 60 * 1000);
        break;
      case "day":
        startDate = new Date(now.getTime() - 24 * 60 * 60 * 1000);
        break;
      case "week":
        startDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
        break;
      case "month":
        startDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
        break;
    }

    const relevant = this.usageHistory.filter((u) => u.timestamp >= startDate);

    return {
      period: { start: startDate, end: now },
      requests: relevant.reduce((sum, u) => sum + u.requests, 0),
      tokens: relevant.reduce(
        (sum, u) => ({
          prompt: sum.prompt + u.tokens.prompt,
          completion: sum.completion + u.tokens.completion,
          total: sum.total + u.tokens.total,
        }),
        { prompt: 0, completion: 0, total: 0 }
      ),
      cost: {
        prompt: 0,
        completion: 0,
        total: relevant.reduce((sum, u) => sum + u.cost, 0),
        currency: "USD",
      },
      errors: this.errorCount,
      averageLatency:
        relevant.length > 0
          ? relevant.reduce((sum, u) => sum + u.latency, 0) / relevant.length
          : 0,
      modelBreakdown: {},
    };
  }

  destroy(): void {
    this.removeAllListeners();
  }

  // Protected helpers
  protected transformError(error: unknown): LLMProviderError {
    // Error classes imported at top level
    if (error instanceof LLMProviderError) return error as LLMProviderError;
    if (error instanceof Error) {
      if (error.message.toLowerCase().includes("rate limit")) {
        return new RateLimitError(error.message, this.name);
      }
      if (
        error.message.toLowerCase().includes("timeout") ||
        error.message.toLowerCase().includes("abort")
      ) {
        return new LLMProviderError("Request timed out", "TIMEOUT", this.name, undefined, true);
      }
      if (
        error.message.includes("ECONNREFUSED") ||
        error.message.includes("ENOTFOUND") ||
        error.message.includes("socket hang up")
      ) {
        return new ProviderUnavailableError(this.name);
      }
    }
    return new LLMProviderError(String(error), "UNKNOWN", this.name, undefined, true);
  }

  protected estimateTokens(text: string): number {
    // Simple estimation: ~4 characters per token on average
    return Math.ceil(text.length / 4);
  }

  private trackRequest(
    request: LLMRequest,
    response: LLMResponse,
    latency: number
  ): void {
    this.requestCount++;
    this.totalTokens += response.usage.totalTokens;
    this.totalCost += response.cost?.totalCost || 0;

    this.usageHistory.push({
      timestamp: new Date(),
      requests: 1,
      tokens: {
        prompt: response.usage.promptTokens,
        completion: response.usage.completionTokens,
        total: response.usage.totalTokens,
      },
      cost: response.cost?.totalCost || 0,
      latency,
    });

    // Keep only last 24 hours of history
    const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000);
    this.usageHistory = this.usageHistory.filter((u) => u.timestamp >= cutoff);
  }
}
