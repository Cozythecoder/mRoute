/**
 * Provider Manager - Orchestrates multiple LLM providers
 * Based on ruflo architecture with load balancing and automatic failover
 */

import { EventEmitter } from "node:events";
import type {
  ILLMProvider,
  LLMProvider,
  LLMProviderConfig,
  LLMRequest,
  LLMResponse,
  LLMStreamEvent,
  LoadBalancingStrategy,
  ProviderManagerConfig,
} from "./types.js";
import { LLMProviderError, ProviderUnavailableError } from "./types.js";
import { AnthropicProvider } from "./providers/anthropic.js";
import { OpenAIProvider } from "./providers/openai.js";
import { GoogleProvider } from "./providers/google.js";
import { CohereProvider } from "./providers/cohere.js";
import { OllamaProvider } from "./providers/ollama.js";
import { LocalProvider } from "./providers/local.js";
import { BedrockProvider } from "./providers/bedrock.js";
import { VertexProvider } from "./providers/vertex.js";
import { CustomProvider } from "./providers/custom.js";
import { CLIProvider, type CLIProviderConfig } from "./providers/cli.js";

interface ILogger {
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

interface ProviderMetrics {
  latency: number;
  errorRate: number;
  cost: number;
  lastUsed: number;
  successCount: number;
  failureCount: number;
}

export class ProviderManager extends EventEmitter {
  private providers: Map<LLMProvider, ILLMProvider> = new Map();
  private metrics: Map<LLMProvider, ProviderMetrics> = new Map();
  private config: ProviderManagerConfig;
  private logger: ILogger;
  private roundRobinIndex = 0;

  constructor(config: ProviderManagerConfig, logger?: ILogger) {
    super();
    this.config = config;
    this.logger = logger || consoleLogger;
  }

  async initialize(): Promise<void> {
    this.logger.info("Initializing ProviderManager", {
      providerCount: this.config.providers.length,
      defaultProvider: this.config.defaultProvider,
    });

    for (const providerConfig of this.config.providers) {
      try {
        const provider = this.createProvider(providerConfig);
        await provider.initialize();
        this.providers.set(providerConfig.provider, provider);
        this.metrics.set(providerConfig.provider, {
          latency: 0,
          errorRate: 0,
          cost: 0,
          lastUsed: 0,
          successCount: 0,
          failureCount: 0,
        });

        // Listen to provider events
        provider.on("response", (data) => {
          this.emit("provider:response", { provider: providerConfig.provider, ...data });
        });

        provider.on("error", (data) => {
          this.emit("provider:error", { provider: providerConfig.provider, ...data });
        });

        this.logger.info(`Initialized provider: ${providerConfig.provider}`);
      } catch (error) {
        this.logger.error(
          `Failed to initialize ${providerConfig.provider}`,
          error
        );
        this.emit("provider:init_failed", {
          provider: providerConfig.provider,
          error,
        });
      }
    }

    if (this.providers.size === 0) {
      throw new Error("No providers could be initialized");
    }

    this.logger.info(`ProviderManager initialized with ${this.providers.size} providers`);
  }

  /**
   * Factory method for creating provider instances
   */
  private createProvider(config: LLMProviderConfig): ILLMProvider {
    const options = { config, logger: this.logger };

    switch (config.provider) {
      case "anthropic":
        return new AnthropicProvider(options);
      case "openai":
        return new OpenAIProvider(options);
      case "google":
        return new GoogleProvider(options);
      case "cohere":
        return new CohereProvider(options);
      case "ollama":
        return new OllamaProvider(options);
      case "local":
        return new LocalProvider(options);
      case "bedrock":
        return new BedrockProvider(options);
      case "vertex":
        return new VertexProvider(options);
      case "custom":
        return new CustomProvider(options);
      case "cli":
        return new CLIProvider(options.config as CLIProviderConfig);
      default:
        throw new Error(`Unknown provider: ${config.provider}`);
    }
  }

  /**
   * Main completion method with automatic provider selection
   */
  async complete(
    request: LLMRequest,
    preferredProvider?: LLMProvider
  ): Promise<LLMResponse> {
    const provider = preferredProvider
      ? this.providers.get(preferredProvider)
      : await this.selectProvider(request);

    if (!provider) {
      throw new ProviderUnavailableError(
        preferredProvider || (this.config.defaultProvider as LLMProvider) || "unknown"
      );
    }

    const startTime = Date.now();
    try {
      const response = await provider.complete(request);
      this.updateMetrics(
        provider.name,
        Date.now() - startTime,
        false,
        response.cost?.totalCost || 0
      );
      this.emit("success", {
        provider: provider.name,
        model: response.model,
        latency: Date.now() - startTime,
      });
      return response;
    } catch (error) {
      this.updateMetrics(provider.name, Date.now() - startTime, true, 0);

      // Automatic fallback
      if (this.config.fallback?.enabled && this.isRetryableError(error)) {
        this.logger.warn(`Provider ${provider.name} failed, attempting fallback`, {
          error: String(error),
        });
        return this.completeWithFallback(request, provider.name, error as LLMProviderError);
      }

      throw error;
    }
  }

  /**
   * Stream completion with automatic provider selection
   */
  async *streamComplete(
    request: LLMRequest,
    preferredProvider?: LLMProvider
  ): AsyncIterable<LLMStreamEvent> {
    const provider = preferredProvider
      ? this.providers.get(preferredProvider)
      : await this.selectProvider(request);

    if (!provider) {
      yield {
        type: "error",
        error: new ProviderUnavailableError(
          preferredProvider || (this.config.defaultProvider as LLMProvider) || "unknown"
        ),
      };
      return;
    }

    const startTime = Date.now();
    let success = false;

    try {
      const stream = provider.streamComplete(request);
      for await (const event of stream) {
        if (event.type === "error") {
          throw event.error || new Error("Stream error");
        }
        yield event;
      }
      success = true;
    } catch (error) {
      this.updateMetrics(provider.name, Date.now() - startTime, true, 0);

      if (this.config.fallback?.enabled && this.isRetryableError(error)) {
        this.logger.warn(`Stream failed on ${provider.name}, attempting fallback`);
        yield* this.streamCompleteWithFallback(request, provider.name, error as LLMProviderError);
      } else {
        yield { type: "error", error: error as Error };
      }
    }

    if (success) {
      this.updateMetrics(provider.name, Date.now() - startTime, false, 0);
    }
  }

  /**
   * Provider selection strategies
   */
  private async selectProvider(
    request: LLMRequest
  ): Promise<ILLMProvider | undefined> {
    const available = Array.from(this.providers.values()).filter(
      (p) => p.getStatus().available
    );

    if (available.length === 0) {
      return this.providers.values().next().value;
    }

    const strategy = this.config.loadBalancing?.strategy || "round-robin";

    switch (strategy) {
      case "round-robin":
        return available[this.roundRobinIndex++ % available.length];

      case "least-loaded": {
        return available.reduce((best, current) =>
          current.getStatus().currentLoad < best.getStatus().currentLoad
            ? current
            : best
        );
      }

      case "latency-based": {
        return available.reduce((best, current) => {
          const bestMetrics = this.metrics.get(best.name);
          const currentMetrics = this.metrics.get(current.name);
          return (currentMetrics?.latency || Infinity) <
            (bestMetrics?.latency || Infinity)
            ? current
            : best;
        });
      }

      case "cost-based": {
        const estimates = await Promise.all(
          available.map(async (p) => ({
            provider: p,
            cost: (await p.estimateCost(request)).estimatedCost.total,
          }))
        );
        return estimates.reduce((best, current) =>
          current.cost < best.cost ? current : best
        ).provider;
      }

      case "priority": {
        // Priority: anthropic > openai > others
        const priority = ["anthropic", "openai"];
        for (const name of priority) {
          const provider = available.find((p) => p.name === name);
          if (provider) return provider;
        }
        return available[0];
      }

      default:
        return available[0];
    }
  }

  /**
   * Cascade fallback logic for completions
   */
  private async completeWithFallback(
    request: LLMRequest,
    failedProvider: LLMProvider,
    originalError: LLMProviderError
  ): Promise<LLMResponse> {
    const maxAttempts = this.config.fallback?.maxAttempts || 2;
    let attempts = 0;

    const remaining = Array.from(this.providers.values()).filter(
      (p) => p.name !== failedProvider && p.getStatus().available
    );

    for (const provider of remaining) {
      if (attempts >= maxAttempts) break;
      attempts++;

      this.logger.info(`Fallback attempt ${attempts} to ${provider.name}`);

      try {
        const response = await provider.complete(request);
        this.emit("fallback:success", {
          originalProvider: failedProvider,
          fallbackProvider: provider.name,
          request,
        });
        return response;
      } catch (error) {
        this.logger.warn(`Fallback to ${provider.name} failed`, { error: String(error) });
        continue;
      }
    }

    this.emit("fallback:exhausted", {
      originalProvider: failedProvider,
      attempts,
      originalError,
    });

    throw originalError;
  }

  /**
   * Cascade fallback logic for streaming
   */
  private async *streamCompleteWithFallback(
    request: LLMRequest,
    failedProvider: LLMProvider,
    originalError: LLMProviderError
  ): AsyncIterable<LLMStreamEvent> {
    const maxAttempts = this.config.fallback?.maxAttempts || 2;
    let attempts = 0;

    const remaining = Array.from(this.providers.values()).filter(
      (p) => p.name !== failedProvider && p.getStatus().available
    );

    for (const provider of remaining) {
      if (attempts >= maxAttempts) break;
      attempts++;

      this.logger.info(`Stream fallback attempt ${attempts} to ${provider.name}`);

      try {
        const stream = provider.streamComplete(request);
        for await (const event of stream) {
          yield event;
        }
        this.emit("fallback:success", {
          originalProvider: failedProvider,
          fallbackProvider: provider.name,
          request,
        });
        return;
      } catch (error) {
        this.logger.warn(`Stream fallback to ${provider.name} failed`, { error: String(error) });
        continue;
      }
    }

    this.emit("fallback:exhausted", {
      originalProvider: failedProvider,
      attempts,
      originalError,
    });

    yield { type: "error", error: originalError };
  }

  /**
   * Get a specific provider by name
   */
  getProvider(name: LLMProvider): ILLMProvider | undefined {
    return this.providers.get(name);
  }

  /**
   * Get all available providers
   */
  getAllProviders(): ILLMProvider[] {
    return Array.from(this.providers.values());
  }

  /**
   * Get provider metrics
   */
  getMetrics(): Map<LLMProvider, ProviderMetrics> {
    return new Map(this.metrics);
  }

  /**
   * Update provider metrics
   */
  private updateMetrics(
    provider: LLMProvider,
    latency: number,
    error: boolean,
    cost: number
  ): void {
    const current = this.metrics.get(provider);
    if (!current) return;

    const totalRequests = current.successCount + current.failureCount + 1;

    current.latency = (current.latency * (totalRequests - 1) + latency) / totalRequests;
    current.errorRate = (current.errorRate * (totalRequests - 1) + (error ? 1 : 0)) / totalRequests;
    current.cost += cost;
    current.lastUsed = Date.now();

    if (error) {
      current.failureCount++;
    } else {
      current.successCount++;
    }
  }

  /**
   * Check if an error is retryable/fallback-worthy
   */
  private isRetryableError(error: unknown): boolean {
    if (error instanceof LLMProviderError) {
      return error.retryable;
    }
    if (error instanceof Error) {
      const message = error.message.toLowerCase();
      return (
        message.includes("timeout") ||
        message.includes("rate limit") ||
        message.includes("unavailable") ||
        message.includes("econnrefused") ||
        message.includes("socket hang up")
      );
    }
    return false;
  }

  /**
   * Shutdown all providers
   */
  async shutdown(): Promise<void> {
    for (const [name, provider] of this.providers) {
      try {
        provider.destroy();
        this.logger.info(`Shutdown provider: ${name}`);
      } catch (error) {
        this.logger.error(`Error shutting down ${name}`, error);
      }
    }
    this.providers.clear();
    this.metrics.clear();
    this.emit("shutdown");
  }
}

export { AnthropicProvider, OpenAIProvider, GoogleProvider, CohereProvider, OllamaProvider, LocalProvider, BedrockProvider, VertexProvider, CustomProvider };
