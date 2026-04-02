/**
 * Provider Router - Advanced multi-provider routing with:
 * - Cost-based routing decisions
 * - Automatic failover
 * - Health checking
 * - Latency tracking
 * - Load balancing
 *
 * Supports 6 providers: Anthropic, OpenAI, Google, Cohere, Ollama, Local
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
  HealthCheckResult,
  ProviderStatus,
  CostEstimate,
  UsagePeriod,
  UsageStats,
} from "./types.js";
import { ProviderUnavailableError, LLMProviderError } from "./types.js";
import { AnthropicProvider } from "./providers/anthropic.js";
import { OpenAIProvider } from "./providers/openai.js";
import { GoogleProvider } from "./providers/google.js";
import { CohereProvider } from "./providers/cohere.js";
import { OllamaProvider } from "./providers/ollama.js";
import { LocalProvider } from "./providers/local.js";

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

/**
 * Provider metrics for routing decisions
 */
interface ProviderMetrics {
  latency: number;           // Average response time (ms)
  errorRate: number;         // Error rate (0-1)
  cost: number;             // Total cost incurred
  lastUsed: number;         // Timestamp of last use
  successCount: number;     // Successful requests
  failureCount: number;     // Failed requests
  healthScore: number;      // 0-100 health score
  estimatedTokensPerSecond: number; // Throughput estimation
}

/**
 * Routing decision with reasoning
 */
interface RoutingDecision {
  provider: LLMProvider;
  reason: string;
  confidence: number;
  estimatedCost: number;
  estimatedLatency: number;
}

/**
 * Failover chain entry
 */
interface FailoverEntry {
  provider: LLMProvider;
  attempts: number;
  maxAttempts: number;
  lastError?: string;
}

/**
 * Health check configuration
 */
interface HealthCheckConfig {
  enabled: boolean;
  intervalMs: number;
  timeoutMs: number;
  unhealthyThreshold: number;
  healthyThreshold: number;
}

/**
 * Latency tracking configuration
 */
interface LatencyTrackingConfig {
  enabled: boolean;
  windowSize: number;       // Number of samples to keep
  percentileP95: boolean;     // Track P95 latency
  percentileP99: boolean;     // Track P99 latency
}

/**
 * ProviderRouter - Advanced multi-provider routing system
 */
export class ProviderRouter extends EventEmitter {
  private providers: Map<LLMProvider, ILLMProvider> = new Map();
  private metrics: Map<LLMProvider, ProviderMetrics> = new Map();
  private latencyHistory: Map<LLMProvider, number[]> = new Map();
  private healthChecks: Map<LLMProvider, HealthCheckResult> = new Map();
  private config: ProviderManagerConfig;
  private logger: ILogger;
  private roundRobinIndex = 0;
  private healthCheckInterval?: ReturnType<typeof setInterval>;

  // Configuration
  private healthCheckConfig: HealthCheckConfig;
  private latencyConfig: LatencyTrackingConfig;

  constructor(
    config: ProviderManagerConfig,
    logger?: ILogger,
    healthCheckConfig?: Partial<HealthCheckConfig>,
    latencyConfig?: Partial<LatencyTrackingConfig>
  ) {
    super();
    this.config = config;
    this.logger = logger || consoleLogger;

    this.healthCheckConfig = {
      enabled: true,
      intervalMs: 30000,      // 30 seconds
      timeoutMs: 10000,       // 10 seconds
      unhealthyThreshold: 3,  // 3 consecutive failures
      healthyThreshold: 2,    // 2 consecutive successes
      ...healthCheckConfig,
    };

    this.latencyConfig = {
      enabled: true,
      windowSize: 100,        // Keep last 100 samples
      percentileP95: true,
      percentileP99: true,
      ...latencyConfig,
    };
  }

  /**
   * Initialize all providers and start health checking
   */
  async initialize(): Promise<void> {
    this.logger.info("Initializing ProviderRouter", {
      providerCount: this.config.providers.length,
      defaultProvider: this.config.defaultProvider,
      loadBalancingStrategy: this.config.loadBalancing?.strategy || "priority",
    });

    // Initialize all providers
    for (const providerConfig of this.config.providers) {
      try {
        const provider = this.createProvider(providerConfig);
        await provider.initialize();
        this.providers.set(providerConfig.provider, provider);

        // Initialize metrics
        this.metrics.set(providerConfig.provider, {
          latency: 0,
          errorRate: 0,
          cost: 0,
          lastUsed: 0,
          successCount: 0,
          failureCount: 0,
          healthScore: 100,
          estimatedTokensPerSecond: 0,
        });

        // Initialize latency history
        this.latencyHistory.set(providerConfig.provider, []);

        // Listen to provider events
        provider.on("response", (data) => {
          this.emit("provider:response", { provider: providerConfig.provider, ...data });
        });

        provider.on("error", (data) => {
          this.emit("provider:error", { provider: providerConfig.provider, ...data });
        });

        this.logger.info(`Initialized provider: ${providerConfig.provider}`);
      } catch (error) {
        this.logger.error(`Failed to initialize ${providerConfig.provider}`, error);
        this.emit("provider:init_failed", {
          provider: providerConfig.provider,
          error,
        });
      }
    }

    if (this.providers.size === 0) {
      throw new Error("No providers could be initialized");
    }

    // Start health checking
    if (this.healthCheckConfig.enabled) {
      await this.performHealthChecks();
      this.startHealthCheckLoop();
    }

    this.logger.info(`ProviderRouter initialized with ${this.providers.size} providers`);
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
      default:
        throw new Error(`Unknown provider: ${config.provider}`);
    }
  }

  // ==================== ROUTING METHODS ====================

  /**
   * Main completion method with intelligent provider selection and automatic failover
   */
  async complete(
    request: LLMRequest,
    preferredProvider?: LLMProvider
  ): Promise<LLMResponse> {
    // Get routing decision
    const decision = await this.selectProvider(request, preferredProvider);
    const provider = this.providers.get(decision.provider);

    if (!provider) {
      throw new ProviderUnavailableError(decision.provider);
    }

    this.logger.debug(`Routing to ${decision.provider}: ${decision.reason}`, {
      confidence: decision.confidence,
      estimatedCost: decision.estimatedCost,
      estimatedLatency: decision.estimatedLatency,
    });

    const startTime = Date.now();
    try {
      const response = await provider.complete(request);
      const latency = Date.now() - startTime;

      this.updateMetrics(decision.provider, latency, false, response.cost?.totalCost || 0);
      this.trackLatency(decision.provider, latency);

      this.emit("success", {
        provider: decision.provider,
        model: response.model,
        latency,
        routingDecision: decision,
      });

      return response;
    } catch (error) {
      const latency = Date.now() - startTime;
      this.updateMetrics(decision.provider, latency, true, 0);
      this.emit("provider:error", { provider: decision.provider, error, latency });

      // Automatic failover
      if (this.config.fallback?.enabled && this.isRetryableError(error)) {
        this.logger.warn(`Provider ${decision.provider} failed, attempting failover`, {
          error: String(error),
        });

        return this.completeWithFailover(request, decision.provider, error as LLMProviderError);
      }

      throw error;
    }
  }

  /**
   * Stream completion with intelligent provider selection and automatic failover
   */
  async *streamComplete(
    request: LLMRequest,
    preferredProvider?: LLMProvider
  ): AsyncIterable<LLMStreamEvent> {
    const decision = await this.selectProvider(request, preferredProvider);
    const provider = this.providers.get(decision.provider);

    if (!provider) {
      yield {
        type: "error",
        error: new ProviderUnavailableError(decision.provider),
      };
      return;
    }

    this.logger.debug(`Streaming via ${decision.provider}: ${decision.reason}`);

    const startTime = Date.now();
    let success = false;
    let tokenCount = 0;

    try {
      const stream = provider.streamComplete(request);
      for await (const event of stream) {
        if (event.type === "content" && event.delta?.content) {
          tokenCount += this.estimateTokens(event.delta.content);
        }
        if (event.type === "error") {
          throw event.error || new Error("Stream error");
        }
        yield event;
      }
      success = true;
    } catch (error) {
      const latency = Date.now() - startTime;
      this.updateMetrics(decision.provider, latency, true, 0);

      if (this.config.fallback?.enabled && this.isRetryableError(error)) {
        this.logger.warn(`Stream failed on ${decision.provider}, attempting failover`);
        yield* this.streamCompleteWithFailover(request, decision.provider, error as LLMProviderError);
        return;
      } else {
        yield { type: "error", error: error as Error };
        return;
      }
    }

    if (success) {
      const latency = Date.now() - startTime;
      this.updateMetrics(decision.provider, latency, false, 0);
      this.trackLatency(decision.provider, latency);

      this.emit("success", {
        provider: decision.provider,
        latency,
        tokenCount,
      });
    }
  }

  // ==================== ROUTING STRATEGIES ====================

  /**
   * Select the best provider for a request using configured strategy
   */
  private async selectProvider(
    request: LLMRequest,
    preferredProvider?: LLMProvider
  ): Promise<RoutingDecision> {
    // If preferred provider is specified and available, use it
    if (preferredProvider) {
      const preferred = this.providers.get(preferredProvider);
      if (preferred && this.isProviderHealthy(preferredProvider)) {
        return {
          provider: preferredProvider,
          reason: "User preferred",
          confidence: 1.0,
          estimatedCost: 0,
          estimatedLatency: this.getAverageLatency(preferredProvider),
        };
      }
    }

    const strategy = this.config.loadBalancing?.strategy || "priority";

    switch (strategy) {
      case "round-robin":
        return this.roundRobinSelection();
      case "least-loaded":
        return this.leastLoadedSelection();
      case "latency-based":
        return this.latencyBasedSelection(request);
      case "cost-based":
        return this.costBasedSelection(request);
      case "priority":
        return this.priorityBasedSelection();
      case "intelligent":
        return this.intelligentSelection(request);
      default:
        return this.priorityBasedSelection();
    }
  }

  /**
   * Simple round-robin selection
   */
  private roundRobinSelection(): RoutingDecision {
    const available = this.getHealthyProviders();
    if (available.length === 0) {
      const first = this.providers.keys().next().value as LLMProvider | undefined;
      if (!first) {
        throw new Error("No providers available");
      }
      return {
        provider: first,
        reason: "No healthy providers - fallback to first",
        confidence: 0.3,
        estimatedCost: 0,
        estimatedLatency: 0,
      };
    }

    const selected = available[this.roundRobinIndex++ % available.length]!;
    const avgLatency = this.getAverageLatency(selected.name);

    return {
      provider: selected.name,
      reason: "Round-robin selection",
      confidence: 0.7,
      estimatedCost: 0,
      estimatedLatency: avgLatency,
    };
  }

  /**
   * Select least-loaded provider based on active requests
   */
  private leastLoadedSelection(): RoutingDecision {
    const available = this.getHealthyProviders();
    if (available.length === 0) {
      const first = this.providers.keys().next().value as LLMProvider | undefined;
      if (!first) {
        throw new Error("No providers available");
      }
      return {
        provider: first,
        reason: "No healthy providers - fallback",
        confidence: 0.3,
        estimatedCost: 0,
        estimatedLatency: 0,
      };
    }

    const selected = available.reduce((best, current) =>
      current.getStatus().activeRequests < best.getStatus().activeRequests ? current : best
    );

    return {
      provider: selected.name,
      reason: "Least loaded provider",
      confidence: 0.8,
      estimatedCost: 0,
      estimatedLatency: this.getAverageLatency(selected.name),
    };
  }

  /**
   * Select based on lowest latency
   */
  private latencyBasedSelection(request: LLMRequest): RoutingDecision {
    const available = this.getHealthyProviders();
    if (available.length === 0) {
      const first = this.providers.keys().next().value as LLMProvider | undefined;
      if (!first) {
        throw new Error("No providers available");
      }
      return {
        provider: first,
        reason: "No healthy providers - fallback",
        confidence: 0.3,
        estimatedCost: 0,
        estimatedLatency: 0,
      };
    }

    // Sort by latency
    const sorted = available
      .map((p) => ({
        provider: p,
        latency: this.getAverageLatency(p.name),
        errorRate: this.metrics.get(p.name)?.errorRate || 1,
      }))
      .filter((p) => p.errorRate < 0.5) // Only consider providers with <50% error rate
      .sort((a, b) => a.latency - b.latency);

    if (sorted.length === 0) {
      // All providers have high error rates, use first available
      const first = available[0]!;
      return {
        provider: first.name,
        reason: "Fallback - all providers have high error rates",
        confidence: 0.3,
        estimatedCost: 0,
        estimatedLatency: this.getAverageLatency(first.name),
      };
    }

    const selected = sorted[0]!;
    return {
      provider: selected.provider.name,
      reason: "Lowest latency provider",
      confidence: 0.85,
      estimatedCost: 0,
      estimatedLatency: selected.latency,
    };
  }

  /**
   * Select based on lowest cost
   */
  private async costBasedSelection(request: LLMRequest): Promise<RoutingDecision> {
    const available = this.getHealthyProviders();
    if (available.length === 0) {
      const first = this.providers.keys().next().value as LLMProvider | undefined;
      if (!first) {
        throw new Error("No providers available");
      }
      return {
        provider: first,
        reason: "No healthy providers - fallback",
        confidence: 0.3,
        estimatedCost: 0,
        estimatedLatency: 0,
      };
    }

    // Get cost estimates from all providers
    const estimates = await Promise.all(
      available.map(async (p) => {
        try {
          const estimate = await p.estimateCost(request);
          return {
            provider: p,
            cost: estimate.estimatedCost.total,
            confidence: estimate.confidence,
            latency: this.getAverageLatency(p.name),
          };
        } catch {
          return {
            provider: p,
            cost: Infinity,
            confidence: 0,
            latency: Infinity,
          };
        }
      })
    );

    // Sort by cost, filtering out infinite costs
    const validEstimates = estimates.filter((e) => e.cost !== Infinity);
    if (validEstimates.length === 0) {
      const first = available[0]!;
      return {
        provider: first.name,
        reason: "Could not estimate costs - fallback",
        confidence: 0.3,
        estimatedCost: 0,
        estimatedLatency: this.getAverageLatency(first.name),
      };
    }

    const cheapest = validEstimates.sort((a, b) => a.cost - b.cost)[0]!;

    return {
      provider: cheapest.provider.name,
      reason: "Most cost-effective provider",
      confidence: cheapest.confidence,
      estimatedCost: cheapest.cost,
      estimatedLatency: cheapest.latency,
    };
  }

  /**
   * Priority-based selection (default)
   * Order: Anthropic > OpenAI > Google > Cohere > Ollama > Local
   */
  private priorityBasedSelection(): RoutingDecision {
    const priority: LLMProvider[] = ["anthropic", "openai", "google", "cohere", "ollama", "local"];

    for (const name of priority) {
      const provider = this.providers.get(name);
      if (provider && this.isProviderHealthy(name)) {
        return {
          provider: name,
          reason: `Priority selection (${name} is preferred)`,
          confidence: 0.9,
          estimatedCost: 0,
          estimatedLatency: this.getAverageLatency(name),
        };
      }
    }

    // Fallback to first available provider
    const first = this.providers.keys().next().value as LLMProvider | undefined;
    if (!first) {
      throw new Error("No providers available");
    }
    return {
      provider: first,
      reason: "No healthy providers in priority list - fallback",
      confidence: 0.3,
      estimatedCost: 0,
      estimatedLatency: this.getAverageLatency(first),
    };
  }

  /**
   * Intelligent selection combining multiple factors
   */
  private async intelligentSelection(request: LLMRequest): Promise<RoutingDecision> {
    const available = this.getHealthyProviders();
    if (available.length === 0) {
      const first = this.providers.keys().next().value as LLMProvider | undefined;
      if (!first) {
        throw new Error("No providers available");
      }
      return {
        provider: first,
        reason: "No healthy providers - fallback",
        confidence: 0.3,
        estimatedCost: 0,
        estimatedLatency: 0,
      };
    }

    // Score each provider
    const scored = await Promise.all(
      available.map(async (p) => {
        const metrics = this.metrics.get(p.name);
        const latency = this.getAverageLatency(p.name);

        // Get cost estimate
        let cost = 0;
        let costConfidence = 0.5;
        try {
          const estimate = await p.estimateCost(request);
          cost = estimate.estimatedCost.total;
          costConfidence = estimate.confidence;
        } catch {
          cost = 0.01; // Default assumption
        }

        // Calculate score (higher is better)
        // Factors: latency (40%), cost (30%), health (20%), error rate (10%)
        const latencyScore = Math.max(0, 1 - latency / 10000); // Normalize to 10s max
        const costScore = Math.max(0, 1 - cost / 0.1); // Normalize to $0.1 max
        const healthScore = (metrics?.healthScore || 50) / 100;
        const reliabilityScore = 1 - (metrics?.errorRate || 0);

        const totalScore =
          latencyScore * 0.4 +
          costScore * 0.3 +
          healthScore * 0.2 +
          reliabilityScore * 0.1;

        return {
          provider: p,
          score: totalScore,
          latency,
          cost,
          costConfidence,
        };
      })
    );

    // Sort by score
    const best = scored.sort((a, b) => b.score - a.score)[0]!;

    return {
      provider: best.provider.name,
      reason: `Intelligent routing (score: ${(best.score * 100).toFixed(1)}%)`,
      confidence: best.costConfidence,
      estimatedCost: best.cost,
      estimatedLatency: best.latency,
    };
  }

  // ==================== FAILOVER ====================

  /**
   * Failover logic for completions with cascading retries
   */
  private async completeWithFailover(
    request: LLMRequest,
    failedProvider: LLMProvider,
    originalError: LLMProviderError
  ): Promise<LLMResponse> {
    const maxAttempts = this.config.fallback?.maxAttempts || 2;
    let attempts = 0;

    // Build failover chain (healthy providers excluding the failed one)
    const failoverChain = this.buildFailoverChain(failedProvider);

    this.logger.info(`Starting failover from ${failedProvider}`, {
      failoverProviders: failoverChain.map((e) => e.provider).join(", "),
      maxAttempts,
    });

    for (const entry of failoverChain) {
      if (attempts >= maxAttempts) break;
      attempts++;

      const provider = this.providers.get(entry.provider);
      if (!provider) continue;

      this.logger.info(`Failover attempt ${attempts} to ${entry.provider}`);

      try {
        const response = await provider.complete(request);

        this.emit("failover:success", {
          originalProvider: failedProvider,
          failoverProvider: entry.provider,
          attempts,
          request,
        });

        return response;
      } catch (error) {
        entry.attempts++;
        entry.lastError = String(error);
        this.logger.warn(`Failover to ${entry.provider} failed`, { error: String(error) });
        continue;
      }
    }

    this.emit("failover:exhausted", {
      originalProvider: failedProvider,
      attempts,
      originalError,
      failoverChain,
    });

    throw originalError;
  }

  /**
   * Failover logic for streaming completions
   */
  private async *streamCompleteWithFailover(
    request: LLMRequest,
    failedProvider: LLMProvider,
    originalError: LLMProviderError
  ): AsyncIterable<LLMStreamEvent> {
    const maxAttempts = this.config.fallback?.maxAttempts || 2;
    let attempts = 0;

    const failoverChain = this.buildFailoverChain(failedProvider);

    for (const entry of failoverChain) {
      if (attempts >= maxAttempts) break;
      attempts++;

      const provider = this.providers.get(entry.provider);
      if (!provider) continue;

      this.logger.info(`Stream failover attempt ${attempts} to ${entry.provider}`);

      try {
        const stream = provider.streamComplete(request);
        for await (const event of stream) {
          yield event;
        }

        this.emit("failover:success", {
          originalProvider: failedProvider,
          failoverProvider: entry.provider,
          attempts,
          request,
        });

        return;
      } catch (error) {
        entry.attempts++;
        this.logger.warn(`Stream failover to ${entry.provider} failed`, { error: String(error) });
        continue;
      }
    }

    this.emit("failover:exhausted", {
      originalProvider: failedProvider,
      attempts,
      originalError,
    });

    yield { type: "error", error: originalError };
  }

  /**
   * Build failover chain ordered by preference
   */
  private buildFailoverChain(excludeProvider: LLMProvider): FailoverEntry[] {
    const priority: LLMProvider[] = ["anthropic", "openai", "google", "cohere", "ollama", "local"];

    const chain: FailoverEntry[] = [];

    for (const name of priority) {
      if (name === excludeProvider) continue;

      const provider = this.providers.get(name);
      if (!provider) continue;

      const status = provider.getStatus();
      const metrics = this.metrics.get(name);

      // Only include providers with reasonable health
      if (status.available && (metrics?.errorRate || 0) < 0.5) {
        chain.push({
          provider: name,
          attempts: 0,
          maxAttempts: 2,
        });
      }
    }

    // Sort by health score and latency
    return chain.sort((a, b) => {
      const aMetrics = this.metrics.get(a.provider);
      const bMetrics = this.metrics.get(b.provider);
      const aScore = (aMetrics?.healthScore || 0) - (aMetrics?.errorRate || 0) * 100;
      const bScore = (bMetrics?.healthScore || 0) - (bMetrics?.errorRate || 0) * 100;
      return bScore - aScore;
    });
  }

  // ==================== HEALTH CHECKING ====================

  /**
   * Start periodic health checks
   */
  private startHealthCheckLoop(): void {
    this.healthCheckInterval = setInterval(async () => {
      await this.performHealthChecks();
    }, this.healthCheckConfig.intervalMs);

    this.logger.info("Health check loop started", {
      intervalMs: this.healthCheckConfig.intervalMs,
    });
  }

  /**
   * Perform health checks on all providers
   */
  private async performHealthChecks(): Promise<void> {
    const checks = Array.from(this.providers.entries()).map(async ([name, provider]) => {
      const startTime = Date.now();
      try {
        const result = await Promise.race([
          provider.healthCheck(),
          new Promise<never>((_, reject) =>
            setTimeout(() => reject(new Error("Health check timeout")), this.healthCheckConfig.timeoutMs)
          ),
        ]);

        this.healthChecks.set(name, result);

        // Update health score
        const metrics = this.metrics.get(name);
        if (metrics) {
          if (result.healthy) {
            metrics.healthScore = Math.min(100, metrics.healthScore + 10);
          } else {
            metrics.healthScore = Math.max(0, metrics.healthScore - 20);
          }
        }

        this.emit("health:check", { provider: name, ...result });
      } catch (error) {
        const failedResult: HealthCheckResult = {
          healthy: false,
          latency: Date.now() - startTime,
          error: String(error),
          timestamp: new Date(),
        };
        this.healthChecks.set(name, failedResult);

        const metrics = this.metrics.get(name);
        if (metrics) {
          metrics.healthScore = Math.max(0, metrics.healthScore - 20);
        }

        this.emit("health:failed", { provider: name, error });
      }
    });

    await Promise.all(checks);
  }

  /**
   * Get health status for a specific provider
   */
  getProviderHealth(provider: LLMProvider): HealthCheckResult | undefined {
    return this.healthChecks.get(provider);
  }

  /**
   * Get all provider health statuses
   */
  getAllHealth(): Map<LLMProvider, HealthCheckResult> {
    return new Map(this.healthChecks);
  }

  /**
   * Check if a provider is healthy
   */
  private isProviderHealthy(provider: LLMProvider): boolean {
    const health = this.healthChecks.get(provider);
    const metrics = this.metrics.get(provider);

    if (!health) return true; // Assume healthy if not checked yet
    if (!health.healthy) return false;
    if (metrics && metrics.errorRate > 0.5) return false;
    if (metrics && metrics.healthScore < 30) return false;

    return true;
  }

  /**
   * Get list of healthy providers
   */
  private getHealthyProviders(): ILLMProvider[] {
    return Array.from(this.providers.values()).filter((p) =>
      this.isProviderHealthy(p.name)
    );
  }

  // ==================== LATENCY TRACKING ====================

  /**
   * Track latency for a provider
   */
  private trackLatency(provider: LLMProvider, latency: number): void {
    if (!this.latencyConfig.enabled) return;

    const history = this.latencyHistory.get(provider);
    if (!history) return;

    history.push(latency);

    // Keep only recent samples
    if (history.length > this.latencyConfig.windowSize) {
      history.shift();
    }

    this.latencyHistory.set(provider, history);
  }

  /**
   * Get average latency for a provider
   */
  getAverageLatency(provider: LLMProvider): number {
    const history = this.latencyHistory.get(provider);
    if (!history || history.length === 0) return 0;

    return history.reduce((a, b) => a + b, 0) / history.length;
  }

  /**
   * Get P95 latency for a provider
   */
  getP95Latency(provider: LLMProvider): number {
    if (!this.latencyConfig.percentileP95) return 0;

    const history = this.latencyHistory.get(provider);
    if (!history || history.length === 0) return 0;

    const sorted = [...history].sort((a, b) => a - b);
    const index = Math.ceil(sorted.length * 0.95) - 1;
    return sorted[Math.max(0, index)] ?? 0;
  }

  /**
   * Get P99 latency for a provider
   */
  getP99Latency(provider: LLMProvider): number {
    if (!this.latencyConfig.percentileP99) return 0;

    const history = this.latencyHistory.get(provider);
    if (!history || history.length === 0) return 0;

    const sorted = [...history].sort((a, b) => a - b);
    const index = Math.ceil(sorted.length * 0.99) - 1;
    return sorted[Math.max(0, index)] ?? 0;
  }

  /**
   * Get latency statistics for all providers
   */
  getLatencyStats(): Map<LLMProvider, { avg: number; p95?: number; p99?: number; samples: number }> {
    const stats = new Map();

    for (const name of this.providers.keys()) {
      const history = this.latencyHistory.get(name);
      const samples = history?.length || 0;

      stats.set(name, {
        avg: this.getAverageLatency(name),
        p95: this.latencyConfig.percentileP95 ? this.getP95Latency(name) : undefined,
        p99: this.latencyConfig.percentileP99 ? this.getP99Latency(name) : undefined,
        samples,
      });
    }

    return stats;
  }

  // ==================== METRICS ====================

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

    // Exponential moving average for latency
    current.latency = current.latency * 0.7 + latency * 0.3;
    current.errorRate = (current.errorRate * (totalRequests - 1) + (error ? 1 : 0)) / totalRequests;
    current.cost += cost;
    current.lastUsed = Date.now();

    if (error) {
      current.failureCount++;
      current.healthScore = Math.max(0, current.healthScore - 5);
    } else {
      current.successCount++;
      current.healthScore = Math.min(100, current.healthScore + 2);
    }

    // Calculate estimated throughput
    if (!error && latency > 0) {
      const tokensPerSecond = 1000 / latency * 100; // Rough estimate
      current.estimatedTokensPerSecond =
        current.estimatedTokensPerSecond * 0.9 + tokensPerSecond * 0.1;
    }
  }

  /**
   * Get metrics for all providers
   */
  getMetrics(): Map<LLMProvider, ProviderMetrics> {
    return new Map(this.metrics);
  }

  /**
   * Get metrics for a specific provider
   */
  getProviderMetrics(provider: LLMProvider): ProviderMetrics | undefined {
    return this.metrics.get(provider);
  }

  // ==================== UTILITY METHODS ====================

  /**
   * Get a specific provider by name
   */
  getProvider(name: LLMProvider): ILLMProvider | undefined {
    return this.providers.get(name);
  }

  /**
   * Get all registered providers
   */
  getAllProviders(): ILLMProvider[] {
    return Array.from(this.providers.values());
  }

  /**
   * Check if an error is retryable/failover-worthy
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
        message.includes("socket hang up") ||
        message.includes("circuit breaker")
      );
    }
    return false;
  }

  /**
   * Simple token estimation
   */
  private estimateTokens(text: string): number {
    return Math.ceil(text.length / 4);
  }

  /**
   * Shutdown all providers and cleanup
   */
  async shutdown(): Promise<void> {
    // Stop health checks
    if (this.healthCheckInterval) {
      clearInterval(this.healthCheckInterval);
      this.healthCheckInterval = undefined;
    }

    // Shutdown providers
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
    this.latencyHistory.clear();
    this.healthChecks.clear();

    this.emit("shutdown");
  }

  /**
   * Force a health check refresh
   */
  async forceHealthCheck(): Promise<Map<LLMProvider, HealthCheckResult>> {
    await this.performHealthChecks();
    return this.getAllHealth();
  }
}

// Export all providers
export { AnthropicProvider, OpenAIProvider, GoogleProvider, CohereProvider, OllamaProvider, LocalProvider };

// Re-export types
export type { RoutingDecision, ProviderMetrics, FailoverEntry };
