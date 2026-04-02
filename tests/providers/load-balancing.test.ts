/**
 * Load Balancing Strategy Tests
 *
 * Tests all load balancing strategies for the ProviderManager:
 * - priority: Tries anthropic > openai > others
 * - cost-based: Routes to cheapest provider
 * - latency-based: Routes to provider with lowest historical latency
 * - round-robin: Cycles through available providers
 * - least-loaded: Picks provider with lowest current load
 * - Automatic failover between strategies
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { ProviderManager } from '@mroute/core';
import type { ILLMProvider, LLMProvider, LLMRequest, LLMResponse, LLMStreamEvent } from '@mroute/core';

// Mock provider factory
function createMockProvider(
  name: LLMProvider,
  options: {
    available?: boolean;
    latency?: number;
    cost?: number;
    models?: string[];
    load?: number;
  } = {}
): ILLMProvider {
  const {
    available = true,
    latency = 100,
    cost = 0.001,
    models = ['model-1', 'model-2'],
    load = 0,
  } = options;

  const mockProvider = {
    name,
    capabilities: {
      supportedModels: models,
      maxContextLength: { 'model-1': 4096, 'model-2': 8192 },
      maxOutputTokens: { 'model-1': 4096, 'model-2': 4096 },
      supportsStreaming: true,
      supportsToolCalling: true,
      supportsSystemMessages: true,
      supportsVision: true,
      supportsAudio: false,
      pricing: {
        'model-1': { promptCostPer1k: cost, completionCostPer1k: cost * 2, currency: 'USD' },
        'model-2': { promptCostPer1k: cost * 1.5, completionCostPer1k: cost * 3, currency: 'USD' },
      },
    },
    config: {
      provider: name,
      apiKey: 'test-key',
    },

    initialize: vi.fn().mockResolvedValue(undefined),
    complete: vi.fn().mockImplementation(async (): Promise<LLMResponse> => {
      await new Promise((resolve) => setTimeout(resolve, latency));
      return {
        id: `${name}-${Date.now()}`,
        model: 'model-1',
        provider: name,
        content: `Response from ${name}`,
        usage: { promptTokens: 10, completionTokens: 20, totalTokens: 30 },
        cost: {
          promptCost: cost / 100,
          completionCost: (cost * 2) / 100,
          totalCost: (cost * 3) / 100,
          currency: 'USD',
        },
        latency,
      };
    }),
    streamComplete: vi.fn().mockImplementation(async function* () {
      yield { type: 'content', delta: { content: `Stream from ${name}` } } as LLMStreamEvent;
      yield { type: 'done' } as LLMStreamEvent;
    }),
    healthCheck: vi.fn().mockResolvedValue({
      healthy: available,
      latency,
      timestamp: new Date(),
    }),
    getStatus: vi.fn().mockReturnValue({
      available,
      currentLoad: load,
      queueLength: 0,
      activeRequests: load > 0 ? Math.floor(load * 10) : 0,
    }),
    listModels: vi.fn().mockResolvedValue(models),
    getModelInfo: vi.fn().mockResolvedValue({
      model: 'model-1',
      name: 'Model 1',
      description: 'Test model',
      contextLength: 4096,
      maxOutputTokens: 4096,
      supportedFeatures: ['streaming'],
      pricing: { promptCostPer1k: cost, completionCostPer1k: cost * 2, currency: 'USD' },
    }),
    validateModel: vi.fn().mockReturnValue(true),
    estimateCost: vi.fn().mockResolvedValue({
      estimatedPromptTokens: 10,
      estimatedCompletionTokens: 20,
      estimatedTotalTokens: 30,
      estimatedCost: { prompt: cost / 100, completion: (cost * 2) / 100, total: (cost * 3) / 100, currency: 'USD' },
      confidence: 0.7,
    }),
    getUsage: vi.fn().mockResolvedValue({
      period: { start: new Date(), end: new Date() },
      requests: 1,
      tokens: { prompt: 10, completion: 20, total: 30 },
      cost: { prompt: 0.00001, completion: 0.00002, total: 0.00003, currency: 'USD' },
      errors: 0,
      averageLatency: latency,
      modelBreakdown: {},
    }),
    destroy: vi.fn(),
    on: vi.fn().mockReturnThis(),
    off: vi.fn().mockReturnThis(),
    emit: vi.fn().mockReturnValue(true),
    once: vi.fn().mockReturnThis(),
    removeListener: vi.fn().mockReturnThis(),
    removeAllListeners: vi.fn().mockReturnThis(),
    setMaxListeners: vi.fn().mockReturnThis(),
    getMaxListeners: vi.fn().mockReturnValue(10),
    listeners: vi.fn().mockReturnValue([]),
    rawListeners: vi.fn().mockReturnValue([]),
    listenerCount: vi.fn().mockReturnValue(0),
    prependListener: vi.fn().mockReturnThis(),
    prependOnceListener: vi.fn().mockReturnThis(),
    eventNames: vi.fn().mockReturnValue([]),
  };

  return mockProvider as unknown as ILLMProvider;
}

describe('Load Balancing Strategies', () => {
  let manager: ProviderManager;

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(async () => {
    if (manager) {
      await manager.shutdown();
    }
  });

  // ============================================================================
  // Round-Robin Strategy Tests
  // ============================================================================

  describe('Round-Robin Strategy', () => {
    it('should cycle through providers', async () => {
      const anthropic = createMockProvider('anthropic');
      const openai = createMockProvider('openai');
      const ollama = createMockProvider('ollama');

      manager = new ProviderManager({
        providers: [
          { provider: 'anthropic', apiKey: 'key-1' },
          { provider: 'openai', apiKey: 'key-2' },
          { provider: 'ollama', apiKey: '' },
        ],
        defaultProvider: 'anthropic',
        loadBalancing: { enabled: true, strategy: 'round-robin' },
      });

      (manager as any).providers.set('anthropic', anthropic);
      (manager as any).providers.set('openai', openai);
      (manager as any).providers.set('ollama', ollama);

      // Make 3 requests
      await manager.complete({ messages: [{ role: 'user', content: 'Test 1' }] });
      await manager.complete({ messages: [{ role: 'user', content: 'Test 2' }] });
      await manager.complete({ messages: [{ role: 'user', content: 'Test 3' }] });

      // Each provider should have been called once
      expect(anthropic.complete).toHaveBeenCalledTimes(1);
      expect(openai.complete).toHaveBeenCalledTimes(1);
      expect(ollama.complete).toHaveBeenCalledTimes(1);
    });

    it('should continue cycling with 4th request', async () => {
      const anthropic = createMockProvider('anthropic');
      const openai = createMockProvider('openai');

      manager = new ProviderManager({
        providers: [
          { provider: 'anthropic', apiKey: 'key-1' },
          { provider: 'openai', apiKey: 'key-2' },
        ],
        defaultProvider: 'anthropic',
        loadBalancing: { enabled: true, strategy: 'round-robin' },
      });

      (manager as any).providers.set('anthropic', anthropic);
      (manager as any).providers.set('openai', openai);

      // Make 4 requests
      await manager.complete({ messages: [{ role: 'user', content: 'Test 1' }] });
      await manager.complete({ messages: [{ role: 'user', content: 'Test 2' }] });
      await manager.complete({ messages: [{ role: 'user', content: 'Test 3' }] });
      await manager.complete({ messages: [{ role: 'user', content: 'Test 4' }] });

      // Should cycle back to first
      expect(anthropic.complete).toHaveBeenCalledTimes(2);
      expect(openai.complete).toHaveBeenCalledTimes(2);
    });

    it('should skip unavailable providers in round-robin', async () => {
      const available = createMockProvider('anthropic', { available: true });
      const unavailable = createMockProvider('openai', { available: false });

      manager = new ProviderManager({
        providers: [
          { provider: 'anthropic', apiKey: 'key-1' },
          { provider: 'openai', apiKey: 'key-2' },
        ],
        defaultProvider: 'anthropic',
        loadBalancing: { enabled: true, strategy: 'round-robin' },
      });

      (manager as any).providers.set('anthropic', available);
      (manager as any).providers.set('openai', unavailable);

      // Make 2 requests
      await manager.complete({ messages: [{ role: 'user', content: 'Test 1' }] });
      await manager.complete({ messages: [{ role: 'user', content: 'Test 2' }] });

      // Should only use the available provider
      expect(available.complete).toHaveBeenCalledTimes(2);
      expect(unavailable.complete).toHaveBeenCalledTimes(0);
    });
  });

  // ============================================================================
  // Priority Strategy Tests
  // ============================================================================

  describe('Priority Strategy', () => {
    it('should prefer anthropic over openai', async () => {
      const anthropic = createMockProvider('anthropic');
      const openai = createMockProvider('openai');

      manager = new ProviderManager({
        providers: [
          { provider: 'openai', apiKey: 'key-2' },
          { provider: 'anthropic', apiKey: 'key-1' },
        ],
        defaultProvider: 'openai',
        loadBalancing: { enabled: true, strategy: 'priority' },
      });

      (manager as any).providers.set('anthropic', anthropic);
      (manager as any).providers.set('openai', openai);

      const request: LLMRequest = {
        messages: [{ role: 'user', content: 'Hello' }],
      };

      await manager.complete(request);

      // Should prefer anthropic even though openai is default
      expect(anthropic.complete).toHaveBeenCalled();
      expect(openai.complete).not.toHaveBeenCalled();
    });

    it('should fallback to openai when anthropic unavailable', async () => {
      const anthropic = createMockProvider('anthropic', { available: false });
      const openai = createMockProvider('openai');

      manager = new ProviderManager({
        providers: [
          { provider: 'anthropic', apiKey: 'key-1' },
          { provider: 'openai', apiKey: 'key-2' },
        ],
        defaultProvider: 'anthropic',
        loadBalancing: { enabled: true, strategy: 'priority' },
      });

      (manager as any).providers.set('anthropic', anthropic);
      (manager as any).providers.set('openai', openai);

      const request: LLMRequest = {
        messages: [{ role: 'user', content: 'Hello' }],
      };

      await manager.complete(request);

      // Should fallback to openai
      expect(anthropic.complete).not.toHaveBeenCalled();
      expect(openai.complete).toHaveBeenCalled();
    });

    it('should fallback to others when both anthropic and openai unavailable', async () => {
      const anthropic = createMockProvider('anthropic', { available: false });
      const openai = createMockProvider('openai', { available: false });
      const ollama = createMockProvider('ollama');

      manager = new ProviderManager({
        providers: [
          { provider: 'anthropic', apiKey: 'key-1' },
          { provider: 'openai', apiKey: 'key-2' },
          { provider: 'ollama', apiKey: '' },
        ],
        defaultProvider: 'anthropic',
        loadBalancing: { enabled: true, strategy: 'priority' },
      });

      (manager as any).providers.set('anthropic', anthropic);
      (manager as any).providers.set('openai', openai);
      (manager as any).providers.set('ollama', ollama);

      const request: LLMRequest = {
        messages: [{ role: 'user', content: 'Hello' }],
      };

      await manager.complete(request);

      // Should use ollama
      expect(ollama.complete).toHaveBeenCalled();
    });
  });

  // ============================================================================
  // Cost-Based Strategy Tests
  // ============================================================================

  describe('Cost-Based Strategy', () => {
    it('should route to cheapest provider', async () => {
      const expensive = createMockProvider('anthropic', { cost: 0.01 });
      const cheap = createMockProvider('openai', { cost: 0.001 });

      manager = new ProviderManager({
        providers: [
          { provider: 'anthropic', apiKey: 'key-1' },
          { provider: 'openai', apiKey: 'key-2' },
        ],
        defaultProvider: 'anthropic',
        loadBalancing: { enabled: true, strategy: 'cost-based' },
      });

      (manager as any).providers.set('anthropic', expensive);
      (manager as any).providers.set('openai', cheap);

      const request: LLMRequest = {
        messages: [{ role: 'user', content: 'Hello' }],
      };

      await manager.complete(request);

      // Should prefer the cheaper option
      expect(cheap.complete).toHaveBeenCalled();
      expect(expensive.complete).not.toHaveBeenCalled();
    });

    it('should consider completion cost in total', async () => {
      // Provider A: expensive prompt, cheap completion
      const providerA = createMockProvider('providerA', {
        cost: 0.001, // prompt cost
      });
      // Override estimateCost to simulate different completion costs
      providerA.estimateCost = vi.fn().mockResolvedValue({
        estimatedPromptTokens: 100,
        estimatedCompletionTokens: 1000,
        estimatedTotalTokens: 1100,
        estimatedCost: {
          prompt: 0.0001, // 100 * 0.001 / 1000
          completion: 0.002, // 1000 * 0.002 / 1000
          total: 0.0021,
          currency: 'USD',
        },
        confidence: 0.7,
      });

      // Provider B: cheap prompt, expensive completion
      const providerB = createMockProvider('providerB', {
        cost: 0.0005,
      });
      providerB.estimateCost = vi.fn().mockResolvedValue({
        estimatedPromptTokens: 100,
        estimatedCompletionTokens: 1000,
        estimatedTotalTokens: 1100,
        estimatedCost: {
          prompt: 0.00005,
          completion: 0.003, // 1000 * 0.003 / 1000
          total: 0.00305,
          currency: 'USD',
        },
        confidence: 0.7,
      });

      manager = new ProviderManager({
        providers: [
          { provider: 'providerA' as any, apiKey: 'key-1' },
          { provider: 'providerB' as any, apiKey: 'key-2' },
        ],
        defaultProvider: 'providerA' as any,
        loadBalancing: { enabled: true, strategy: 'cost-based' },
      });

      (manager as any).providers.set('providerA' as any, providerA);
      (manager as any).providers.set('providerB' as any, providerB);

      const request: LLMRequest = {
        messages: [{ role: 'user', content: 'Hello' }],
        maxTokens: 1000,
      };

      await manager.complete(request);

      // Should choose providerA (0.0021) over providerB (0.00305)
      expect(providerA.complete).toHaveBeenCalled();
    });
  });

  // ============================================================================
  // Latency-Based Strategy Tests
  // ============================================================================

  describe('Latency-Based Strategy', () => {
    it('should route to provider with lowest latency', async () => {
      const slow = createMockProvider('anthropic', { latency: 500 });
      const fast = createMockProvider('openai', { latency: 100 });

      manager = new ProviderManager({
        providers: [
          { provider: 'anthropic', apiKey: 'key-1' },
          { provider: 'openai', apiKey: 'key-2' },
        ],
        defaultProvider: 'anthropic',
        loadBalancing: { enabled: true, strategy: 'latency-based' },
      });

      (manager as any).providers.set('anthropic', slow);
      (manager as any).providers.set('openai', fast);

      // Set up initial metrics
      (manager as any).metrics.set('anthropic', {
        latency: 500,
        errorRate: 0,
        cost: 0,
        lastUsed: Date.now(),
        successCount: 10,
        failureCount: 0,
      });
      (manager as any).metrics.set('openai', {
        latency: 100,
        errorRate: 0,
        cost: 0,
        lastUsed: Date.now(),
        successCount: 10,
        failureCount: 0,
      });

      const request: LLMRequest = {
        messages: [{ role: 'user', content: 'Hello' }],
      };

      await manager.complete(request);

      // Should prefer the faster option
      expect(fast.complete).toHaveBeenCalled();
      expect(slow.complete).not.toHaveBeenCalled();
    });

    it('should use historical metrics for routing', async () => {
      const provider1 = createMockProvider('provider1', { latency: 200 });
      const provider2 = createMockProvider('provider2', { latency: 200 });

      manager = new ProviderManager({
        providers: [
          { provider: 'provider1' as any, apiKey: 'key-1' },
          { provider: 'provider2' as any, apiKey: 'key-2' },
        ],
        defaultProvider: 'provider1' as any,
        loadBalancing: { enabled: true, strategy: 'latency-based' },
      });

      (manager as any).providers.set('provider1' as any, provider1);
      (manager as any).providers.set('provider2' as any, provider2);

      // Provider 1 has high historical latency
      (manager as any).metrics.set('provider1' as any, {
        latency: 500, // High historical latency
        errorRate: 0,
        cost: 0,
        lastUsed: Date.now(),
        successCount: 5,
        failureCount: 0,
      });

      // Provider 2 has low historical latency
      (manager as any).metrics.set('provider2' as any, {
        latency: 50, // Low historical latency
        errorRate: 0,
        cost: 0,
        lastUsed: Date.now(),
        successCount: 5,
        failureCount: 0,
      });

      const request: LLMRequest = {
        messages: [{ role: 'user', content: 'Hello' }],
      };

      await manager.complete(request);

      // Should prefer provider2 based on historical metrics
      expect(provider2.complete).toHaveBeenCalled();
    });

    it('should update latency metrics after requests', async () => {
      const provider = createMockProvider('anthropic', { latency: 100 });

      manager = new ProviderManager({
        providers: [{ provider: 'anthropic', apiKey: 'key-1' }],
        defaultProvider: 'anthropic',
        loadBalancing: { enabled: true, strategy: 'latency-based' },
      });

      (manager as any).providers.set('anthropic', provider);
      (manager as any).metrics.set('anthropic', {
        latency: 200,
        errorRate: 0,
        cost: 0,
        lastUsed: Date.now() - 1000,
        successCount: 5,
        failureCount: 0,
      });

      await manager.complete({ messages: [{ role: 'user', content: 'Hello' }] });

      const metrics = manager.getMetrics();
      const anthropicMetrics = metrics.get('anthropic')!;

      // Latency should be updated (moving average)
      expect(anthropicMetrics.latency).toBeLessThan(200);
      expect(anthropicMetrics.lastUsed).toBeGreaterThan(Date.now() - 1000);
    });
  });

  // ============================================================================
  // Least-Loaded Strategy Tests
  // ============================================================================

  describe('Least-Loaded Strategy', () => {
    it('should route to provider with lowest load', async () => {
      const busy = createMockProvider('anthropic', { load: 0.8 });
      const idle = createMockProvider('openai', { load: 0.1 });

      manager = new ProviderManager({
        providers: [
          { provider: 'anthropic', apiKey: 'key-1' },
          { provider: 'openai', apiKey: 'key-2' },
        ],
        defaultProvider: 'anthropic',
        loadBalancing: { enabled: true, strategy: 'least-loaded' },
      });

      (manager as any).providers.set('anthropic', busy);
      (manager as any).providers.set('openai', idle);

      const request: LLMRequest = {
        messages: [{ role: 'user', content: 'Hello' }],
      };

      await manager.complete(request);

      // Should prefer the idle provider
      expect(idle.complete).toHaveBeenCalled();
      expect(busy.complete).not.toHaveBeenCalled();
    });

    it('should consider queue length in load calculation', async () => {
      // Both have same currentLoad but different queue lengths
      const provider1 = createMockProvider('provider1', { load: 0.5 });
      provider1.getStatus = vi.fn().mockReturnValue({
        available: true,
        currentLoad: 0.5,
        queueLength: 10,
        activeRequests: 5,
      });

      const provider2 = createMockProvider('provider2', { load: 0.5 });
      provider2.getStatus = vi.fn().mockReturnValue({
        available: true,
        currentLoad: 0.5,
        queueLength: 2,
        activeRequests: 5,
      });

      manager = new ProviderManager({
        providers: [
          { provider: 'provider1' as any, apiKey: 'key-1' },
          { provider: 'provider2' as any, apiKey: 'key-2' },
        ],
        defaultProvider: 'provider1' as any,
        loadBalancing: { enabled: true, strategy: 'least-loaded' },
      });

      (manager as any).providers.set('provider1' as any, provider1);
      (manager as any).providers.set('provider2' as any, provider2);

      const request: LLMRequest = {
        messages: [{ role: 'user', content: 'Hello' }],
      };

      await manager.complete(request);

      // Should prefer provider2 (shorter queue)
      expect(provider2.complete).toHaveBeenCalled();
    });
  });

  // ============================================================================
  // Fallback Tests
  // ============================================================================

  describe('Strategy with Fallback', () => {
    it('should fallback when primary provider fails', async () => {
      const primary = createMockProvider('anthropic');
      primary.complete = vi.fn().mockRejectedValue(new Error('API Error'));

      const fallback = createMockProvider('openai');

      manager = new ProviderManager({
        providers: [
          { provider: 'anthropic', apiKey: 'key-1' },
          { provider: 'openai', apiKey: 'key-2' },
        ],
        defaultProvider: 'anthropic',
        loadBalancing: { enabled: true, strategy: 'priority' },
        fallback: { enabled: true, maxAttempts: 2 },
      });

      (manager as any).providers.set('anthropic', primary);
      (manager as any).providers.set('openai', fallback);

      const request: LLMRequest = {
        messages: [{ role: 'user', content: 'Hello' }],
      };

      const response = await manager.complete(request);

      // Should fallback to openai
      expect(response.provider).toBe('openai');
      expect(primary.complete).toHaveBeenCalled();
      expect(fallback.complete).toHaveBeenCalled();
    });

    it('should exhaust all fallbacks and throw', async () => {
      const provider1 = createMockProvider('provider1');
      provider1.complete = vi.fn().mockRejectedValue(new Error('Error 1'));

      const provider2 = createMockProvider('provider2');
      provider2.complete = vi.fn().mockRejectedValue(new Error('Error 2'));

      manager = new ProviderManager({
        providers: [
          { provider: 'provider1' as any, apiKey: 'key-1' },
          { provider: 'provider2' as any, apiKey: 'key-2' },
        ],
        defaultProvider: 'provider1' as any,
        loadBalancing: { enabled: true, strategy: 'round-robin' },
        fallback: { enabled: true, maxAttempts: 2 },
      });

      (manager as any).providers.set('provider1' as any, provider1);
      (manager as any).providers.set('provider2' as any, provider2);

      const exhaustedEvents: any[] = [];
      manager.on('fallback:exhausted', (data) => exhaustedEvents.push(data));

      const request: LLMRequest = {
        messages: [{ role: 'user', content: 'Hello' }],
      };

      await expect(manager.complete(request)).rejects.toThrow();

      expect(exhaustedEvents.length).toBeGreaterThan(0);
    });
  });

  // ============================================================================
  // Streaming Load Balancing Tests
  // ============================================================================

  describe('Streaming with Load Balancing', () => {
    it('should apply load balancing to streaming requests', async () => {
      const provider1 = createMockProvider('provider1');
      const provider2 = createMockProvider('provider2');

      manager = new ProviderManager({
        providers: [
          { provider: 'provider1' as any, apiKey: 'key-1' },
          { provider: 'provider2' as any, apiKey: 'key-2' },
        ],
        defaultProvider: 'provider1' as any,
        loadBalancing: { enabled: true, strategy: 'round-robin' },
      });

      (manager as any).providers.set('provider1' as any, provider1);
      (manager as any).providers.set('provider2' as any, provider2);

      const request: LLMRequest = {
        messages: [{ role: 'user', content: 'Hello' }],
        stream: true,
      };

      // First streaming request
      for await (const event of manager.streamComplete(request)) {
        // consume
      }

      // Second streaming request
      for await (const event of manager.streamComplete(request)) {
        // consume
      }

      // Should have used both providers via round-robin
      expect(provider1.streamComplete).toHaveBeenCalledTimes(1);
      expect(provider2.streamComplete).toHaveBeenCalledTimes(1);
    });
  });

  // ============================================================================
  // Metrics Update Tests
  // ============================================================================

  describe('Metrics Updates', () => {
    it('should update error rate on failures', async () => {
      const provider = createMockProvider('anthropic');
      provider.complete = vi.fn().mockRejectedValue(new Error('API Error'));

      manager = new ProviderManager({
        providers: [{ provider: 'anthropic', apiKey: 'key-1' }],
        defaultProvider: 'anthropic',
        loadBalancing: { enabled: true, strategy: 'latency-based' },
        fallback: { enabled: false },
      });

      (manager as any).providers.set('anthropic', provider);
      (manager as any).metrics.set('anthropic', {
        latency: 100,
        errorRate: 0,
        cost: 0,
        lastUsed: Date.now(),
        successCount: 0,
        failureCount: 0,
      });

      try {
        await manager.complete({ messages: [{ role: 'user', content: 'Test' }] });
      } catch {
        // Expected
      }

      const metrics = manager.getMetrics();
      const anthropicMetrics = metrics.get('anthropic')!;

      expect(anthropicMetrics.failureCount).toBe(1);
      expect(anthropicMetrics.errorRate).toBe(1);
    });

    it('should update success count on successful requests', async () => {
      const provider = createMockProvider('anthropic');

      manager = new ProviderManager({
        providers: [{ provider: 'anthropic', apiKey: 'key-1' }],
        defaultProvider: 'anthropic',
        loadBalancing: { enabled: true, strategy: 'latency-based' },
      });

      (manager as any).providers.set('anthropic', provider);
      (manager as any).metrics.set('anthropic', {
        latency: 100,
        errorRate: 0,
        cost: 0,
        lastUsed: Date.now(),
        successCount: 0,
        failureCount: 0,
      });

      await manager.complete({ messages: [{ role: 'user', content: 'Test' }] });

      const metrics = manager.getMetrics();
      const anthropicMetrics = metrics.get('anthropic')!;

      expect(anthropicMetrics.successCount).toBe(1);
      expect(anthropicMetrics.errorRate).toBe(0);
    });

    it('should accumulate cost over multiple requests', async () => {
      const provider = createMockProvider('anthropic', { cost: 0.001 });

      manager = new ProviderManager({
        providers: [{ provider: 'anthropic', apiKey: 'key-1' }],
        defaultProvider: 'anthropic',
        loadBalancing: { enabled: true, strategy: 'cost-based' },
      });

      (manager as any).providers.set('anthropic', provider);
      (manager as any).metrics.set('anthropic', {
        latency: 100,
        errorRate: 0,
        cost: 0,
        lastUsed: Date.now(),
        successCount: 0,
        failureCount: 0,
      });

      // Make 3 requests
      await manager.complete({ messages: [{ role: 'user', content: 'Test 1' }] });
      await manager.complete({ messages: [{ role: 'user', content: 'Test 2' }] });
      await manager.complete({ messages: [{ role: 'user', content: 'Test 3' }] });

      const metrics = manager.getMetrics();
      const anthropicMetrics = metrics.get('anthropic')!;

      expect(anthropicMetrics.cost).toBeGreaterThan(0);
    });
  });
});
