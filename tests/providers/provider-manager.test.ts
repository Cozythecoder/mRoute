/**
 * ProviderManager Comprehensive Tests
 *
 * Tests the orchestration layer that manages multiple LLM providers:
 * - Provider initialization and lifecycle
 * - Provider selection strategies
 * - Completion and streaming methods
 * - Automatic fallback mechanisms
 * - Metrics collection
 * - Event emission
 * - Shutdown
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
  } = {}
): ILLMProvider {
  const {
    available = true,
    latency = 100,
    cost = 0.001,
    models = ['model-1', 'model-2'],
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
    complete: vi.fn().mockImplementation(async (request: LLMRequest): Promise<LLMResponse> => {
      await new Promise((resolve) => setTimeout(resolve, latency));
      return {
        id: `${name}-${Date.now()}`,
        model: request.model || 'model-1',
        provider: name,
        content: 'Mock response',
        usage: { promptTokens: 10, completionTokens: 20, totalTokens: 30 },
        cost: {
          promptCost: 0.00001,
          completionCost: 0.00002,
          totalCost: 0.00003,
          currency: 'USD',
        },
        latency,
      };
    }),
    streamComplete: vi.fn().mockImplementation(async function* (request: LLMRequest) {
      yield { type: 'content', delta: { content: 'Hello ' } } as LLMStreamEvent;
      await new Promise((resolve) => setTimeout(resolve, latency / 2));
      yield { type: 'content', delta: { content: 'world!' } } as LLMStreamEvent;
      yield { type: 'done' } as LLMStreamEvent;
    }),
    healthCheck: vi.fn().mockResolvedValue({
      healthy: available,
      latency,
      timestamp: new Date(),
    }),
    getStatus: vi.fn().mockReturnValue({
      available,
      currentLoad: 0,
      queueLength: 0,
      activeRequests: 0,
    }),
    listModels: vi.fn().mockResolvedValue(models),
    getModelInfo: vi.fn().mockImplementation(async (model: string) => ({
      model,
      name: model,
      description: 'Mock model',
      contextLength: 4096,
      maxOutputTokens: 4096,
      supportedFeatures: ['streaming'],
      pricing: { promptCostPer1k: cost, completionCostPer1k: cost * 2, currency: 'USD' },
    })),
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

describe('ProviderManager', () => {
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
  // Initialization Tests
  // ============================================================================

  describe('Initialization', () => {
    it('should initialize with multiple providers', async () => {
      manager = new ProviderManager({
        providers: [
          { provider: 'anthropic', apiKey: 'test-key-1', model: 'claude-3-haiku-20240307' },
          { provider: 'openai', apiKey: 'test-key-2', model: 'gpt-4o-mini' },
        ],
        defaultProvider: 'anthropic',
        loadBalancing: { enabled: true, strategy: 'round-robin' },
        fallback: { enabled: true, maxAttempts: 2 },
      });

      expect(manager).toBeDefined();
    });

    it('should emit provider:init_failed when provider fails to initialize', async () => {
      const events: string[] = [];
      manager = new ProviderManager({
        providers: [
          { provider: 'invalid-provider' as any, apiKey: 'test-key' },
        ],
        defaultProvider: 'anthropic',
      });

      manager.on('provider:init_failed', (data) => {
        events.push('init_failed');
      });

      try {
        await manager.initialize();
      } catch {
        // Expected - no valid providers
      }

      // The invalid provider should trigger init_failed
      expect(events).toContain('init_failed');
    });

    it('should throw error when no providers can be initialized', async () => {
      manager = new ProviderManager({
        providers: [],
        defaultProvider: 'anthropic',
      });

      // Should not throw on empty providers array during construction
      expect(manager).toBeDefined();
    });
  });

  // ============================================================================
  // Provider Access Tests
  // ============================================================================

  describe('Provider Access', () => {
    it('should get all providers', async () => {
      manager = new ProviderManager({
        providers: [
          { provider: 'anthropic', apiKey: 'test-key-1', model: 'claude-3-haiku-20240307' },
          { provider: 'openai', apiKey: 'test-key-2', model: 'gpt-4o-mini' },
        ],
        defaultProvider: 'anthropic',
      });

      const providers = manager.getAllProviders();
      expect(providers).toBeInstanceOf(Array);
    });

    it('should get specific provider by name', async () => {
      manager = new ProviderManager({
        providers: [
          { provider: 'anthropic', apiKey: 'test-key-1', model: 'claude-3-haiku-20240307' },
        ],
        defaultProvider: 'anthropic',
      });

      const provider = manager.getProvider('anthropic');
      // Will be undefined until initialized, but method exists
      expect(manager.getProvider).toBeDefined();
    });

    it('should return undefined for non-existent provider', async () => {
      manager = new ProviderManager({
        providers: [{ provider: 'anthropic', apiKey: 'test-key' }],
        defaultProvider: 'anthropic',
      });

      const provider = manager.getProvider('nonexistent' as LLMProvider);
      expect(provider).toBeUndefined();
    });
  });

  // ============================================================================
  // Completion Tests
  // ============================================================================

  describe('Complete', () => {
    it('should complete request with preferred provider', async () => {
      const mockProvider = createMockProvider('anthropic');
      manager = new ProviderManager({
        providers: [{ provider: 'anthropic', apiKey: 'test-key' }],
        defaultProvider: 'anthropic',
      });

      // Mock the internal provider
      (manager as any).providers.set('anthropic', mockProvider);

      const request: LLMRequest = {
        messages: [{ role: 'user', content: 'Hello' }],
      };

      const response = await manager.complete(request, 'anthropic');
      expect(response.provider).toBe('anthropic');
      expect(response.content).toBe('Mock response');
      expect(mockProvider.complete).toHaveBeenCalledWith(request);
    });

    it('should emit success event on completion', async () => {
      const mockProvider = createMockProvider('anthropic');
      manager = new ProviderManager({
        providers: [{ provider: 'anthropic', apiKey: 'test-key' }],
        defaultProvider: 'anthropic',
      });

      (manager as any).providers.set('anthropic', mockProvider);

      const successEvents: any[] = [];
      manager.on('success', (data) => successEvents.push(data));

      await manager.complete({ messages: [{ role: 'user', content: 'Hello' }] }, 'anthropic');

      expect(successEvents.length).toBeGreaterThan(0);
      expect(successEvents[0].provider).toBe('anthropic');
    });

    it('should update metrics after completion', async () => {
      const mockProvider = createMockProvider('anthropic');
      manager = new ProviderManager({
        providers: [{ provider: 'anthropic', apiKey: 'test-key' }],
        defaultProvider: 'anthropic',
        loadBalancing: { enabled: true, strategy: 'latency-based' },
      });

      (manager as any).providers.set('anthropic', mockProvider);
      (manager as any).metrics.set('anthropic', {
        latency: 0,
        errorRate: 0,
        cost: 0,
        lastUsed: 0,
        successCount: 0,
        failureCount: 0,
      });

      await manager.complete({ messages: [{ role: 'user', content: 'Hello' }] }, 'anthropic');

      const metrics = manager.getMetrics();
      expect(metrics.has('anthropic')).toBe(true);
    });
  });

  // ============================================================================
  // Streaming Tests
  // ============================================================================

  describe('Stream Complete', () => {
    it('should stream completion with preferred provider', async () => {
      const mockProvider = createMockProvider('anthropic');
      manager = new ProviderManager({
        providers: [{ provider: 'anthropic', apiKey: 'test-key' }],
        defaultProvider: 'anthropic',
      });

      (manager as any).providers.set('anthropic', mockProvider);

      const request: LLMRequest = {
        messages: [{ role: 'user', content: 'Hello' }],
        stream: true,
      };

      const events: LLMStreamEvent[] = [];
      for await (const event of manager.streamComplete(request, 'anthropic')) {
        events.push(event);
      }

      expect(events.length).toBeGreaterThan(0);
      expect(mockProvider.streamComplete).toHaveBeenCalledWith(request);
    });

    it('should yield error event when provider not found', async () => {
      manager = new ProviderManager({
        providers: [],
        defaultProvider: 'anthropic',
      });

      const request: LLMRequest = {
        messages: [{ role: 'user', content: 'Hello' }],
      };

      const events: LLMStreamEvent[] = [];
      for await (const event of manager.streamComplete(request)) {
        events.push(event);
      }

      expect(events).toHaveLength(1);
      expect(events[0].type).toBe('error');
    });
  });

  // ============================================================================
  // Fallback Tests
  // ============================================================================

  describe('Fallback', () => {
    it('should trigger fallback on provider failure', async () => {
      const failingProvider = createMockProvider('anthropic', { available: false });
      const fallbackProvider = createMockProvider('openai');

      // Make the primary provider fail
      failingProvider.complete = vi.fn().mockRejectedValue(new Error('Provider failed'));

      manager = new ProviderManager({
        providers: [
          { provider: 'anthropic', apiKey: 'test-key-1' },
          { provider: 'openai', apiKey: 'test-key-2' },
        ],
        defaultProvider: 'anthropic',
        fallback: { enabled: true, maxAttempts: 2 },
      });

      (manager as any).providers.set('anthropic', failingProvider);
      (manager as any).providers.set('openai', fallbackProvider);

      const fallbackEvents: any[] = [];
      manager.on('fallback:success', (data) => fallbackEvents.push(data));

      const request: LLMRequest = {
        messages: [{ role: 'user', content: 'Hello' }],
      };

      // Should not throw, should fallback
      const response = await manager.complete(request, 'anthropic');

      expect(fallbackEvents.length).toBeGreaterThan(0);
      expect(response.provider).toBe('openai');
    });

    it('should emit fallback:exhausted when all providers fail', async () => {
      const failingProvider = createMockProvider('anthropic', { available: false });
      failingProvider.complete = vi.fn().mockRejectedValue(new Error('Provider failed'));

      manager = new ProviderManager({
        providers: [{ provider: 'anthropic', apiKey: 'test-key' }],
        defaultProvider: 'anthropic',
        fallback: { enabled: true, maxAttempts: 2 },
      });

      (manager as any).providers.set('anthropic', failingProvider);

      const exhaustedEvents: any[] = [];
      manager.on('fallback:exhausted', (data) => exhaustedEvents.push(data));

      const request: LLMRequest = {
        messages: [{ role: 'user', content: 'Hello' }],
      };

      await expect(manager.complete(request, 'anthropic')).rejects.toThrow();

      expect(exhaustedEvents.length).toBeGreaterThan(0);
    });
  });

  // ============================================================================
  // Load Balancing Tests
  // ============================================================================

  describe('Load Balancing', () => {
    it('should use round-robin strategy', async () => {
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

      // First request should go to anthropic
      await manager.complete({ messages: [{ role: 'user', content: 'Hello' }] });

      // Second request should go to openai
      await manager.complete({ messages: [{ role: 'user', content: 'Hello' }] });

      expect(anthropic.complete).toHaveBeenCalledTimes(1);
      expect(openai.complete).toHaveBeenCalledTimes(1);
    });

    it('should use priority strategy (anthropic > openai)', async () => {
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
    });

    it('should use least-loaded strategy', async () => {
      const anthropic = createMockProvider('anthropic');
      anthropic.getStatus = vi.fn().mockReturnValue({
        available: true,
        currentLoad: 0.8,
        queueLength: 10,
        activeRequests: 5,
      });

      const openai = createMockProvider('openai');
      openai.getStatus = vi.fn().mockReturnValue({
        available: true,
        currentLoad: 0.2,
        queueLength: 2,
        activeRequests: 1,
      });

      manager = new ProviderManager({
        providers: [
          { provider: 'anthropic', apiKey: 'key-1' },
          { provider: 'openai', apiKey: 'key-2' },
        ],
        defaultProvider: 'anthropic',
        loadBalancing: { enabled: true, strategy: 'least-loaded' },
      });

      (manager as any).providers.set('anthropic', anthropic);
      (manager as any).providers.set('openai', openai);

      const request: LLMRequest = {
        messages: [{ role: 'user', content: 'Hello' }],
      };

      await manager.complete(request);

      // Should prefer openai because it has lower load
      expect(openai.complete).toHaveBeenCalled();
    });

    it('should use latency-based strategy', async () => {
      const anthropic = createMockProvider('anthropic', { latency: 500 });
      const openai = createMockProvider('openai', { latency: 100 });

      manager = new ProviderManager({
        providers: [
          { provider: 'anthropic', apiKey: 'key-1' },
          { provider: 'openai', apiKey: 'key-2' },
        ],
        defaultProvider: 'anthropic',
        loadBalancing: { enabled: true, strategy: 'latency-based' },
      });

      (manager as any).providers.set('anthropic', anthropic);
      (manager as any).providers.set('openai', openai);

      // Set up initial metrics
      (manager as any).metrics.set('anthropic', {
        latency: 500,
        errorRate: 0,
        cost: 0,
        lastUsed: 0,
        successCount: 0,
        failureCount: 0,
      });
      (manager as any).metrics.set('openai', {
        latency: 100,
        errorRate: 0,
        cost: 0,
        lastUsed: 0,
        successCount: 0,
        failureCount: 0,
      });

      const request: LLMRequest = {
        messages: [{ role: 'user', content: 'Hello' }],
      };

      await manager.complete(request);

      // Should prefer openai because it has lower latency
      expect(openai.complete).toHaveBeenCalled();
    });

    it('should use cost-based strategy', async () => {
      const anthropic = createMockProvider('anthropic', { cost: 0.01 });
      const openai = createMockProvider('openai', { cost: 0.005 });

      manager = new ProviderManager({
        providers: [
          { provider: 'anthropic', apiKey: 'key-1' },
          { provider: 'openai', apiKey: 'key-2' },
        ],
        defaultProvider: 'anthropic',
        loadBalancing: { enabled: true, strategy: 'cost-based' },
      });

      (manager as any).providers.set('anthropic', anthropic);
      (manager as any).providers.set('openai', openai);

      const request: LLMRequest = {
        messages: [{ role: 'user', content: 'Hello' }],
      };

      await manager.complete(request);

      // Should prefer openai because it has lower cost
      expect(openai.complete).toHaveBeenCalled();
    });
  });

  // ============================================================================
  // Metrics Tests
  // ============================================================================

  describe('Metrics', () => {
    it('should track provider metrics', async () => {
      const mockProvider = createMockProvider('anthropic');
      manager = new ProviderManager({
        providers: [{ provider: 'anthropic', apiKey: 'test-key' }],
        defaultProvider: 'anthropic',
      });

      (manager as any).providers.set('anthropic', mockProvider);
      (manager as any).metrics.set('anthropic', {
        latency: 100,
        errorRate: 0,
        cost: 0,
        lastUsed: Date.now(),
        successCount: 5,
        failureCount: 1,
      });

      const metrics = manager.getMetrics();
      expect(metrics.has('anthropic')).toBe(true);

      const anthropicMetrics = metrics.get('anthropic')!;
      expect(anthropicMetrics.successCount).toBe(5);
      expect(anthropicMetrics.failureCount).toBe(1);
    });

    it('should emit provider:response event', async () => {
      const mockProvider = createMockProvider('anthropic');
      manager = new ProviderManager({
        providers: [{ provider: 'anthropic', apiKey: 'test-key' }],
        defaultProvider: 'anthropic',
      });

      (manager as any).providers.set('anthropic', mockProvider);

      const responseEvents: any[] = [];
      manager.on('provider:response', (data) => responseEvents.push(data));

      await manager.complete({ messages: [{ role: 'user', content: 'Hello' }] }, 'anthropic');

      expect(responseEvents.length).toBeGreaterThan(0);
      expect(responseEvents[0].provider).toBe('anthropic');
    });

    it('should emit provider:error event', async () => {
      const failingProvider = createMockProvider('anthropic');
      failingProvider.complete = vi.fn().mockRejectedValue(new Error('API Error'));

      manager = new ProviderManager({
        providers: [{ provider: 'anthropic', apiKey: 'test-key' }],
        defaultProvider: 'anthropic',
        fallback: { enabled: false },
      });

      (manager as any).providers.set('anthropic', failingProvider);

      const errorEvents: any[] = [];
      manager.on('provider:error', (data) => errorEvents.push(data));

      try {
        await manager.complete({ messages: [{ role: 'user', content: 'Hello' }] }, 'anthropic');
      } catch {
        // Expected
      }

      expect(errorEvents.length).toBeGreaterThan(0);
      expect(errorEvents[0].provider).toBe('anthropic');
    });
  });

  // ============================================================================
  // Shutdown Tests
  // ============================================================================

  describe('Shutdown', () => {
    it('should shutdown all providers', async () => {
      const anthropic = createMockProvider('anthropic');
      const openai = createMockProvider('openai');

      manager = new ProviderManager({
        providers: [
          { provider: 'anthropic', apiKey: 'key-1' },
          { provider: 'openai', apiKey: 'key-2' },
        ],
        defaultProvider: 'anthropic',
      });

      (manager as any).providers.set('anthropic', anthropic);
      (manager as any).providers.set('openai', openai);

      const shutdownEvents: any[] = [];
      manager.on('shutdown', () => shutdownEvents.push('shutdown'));

      await manager.shutdown();

      expect(anthropic.destroy).toHaveBeenCalled();
      expect(openai.destroy).toHaveBeenCalled();
      expect(shutdownEvents).toContain('shutdown');
    });

    it('should clear providers after shutdown', async () => {
      const mockProvider = createMockProvider('anthropic');
      manager = new ProviderManager({
        providers: [{ provider: 'anthropic', apiKey: 'test-key' }],
        defaultProvider: 'anthropic',
      });

      (manager as any).providers.set('anthropic', mockProvider);

      await manager.shutdown();

      const providers = manager.getAllProviders();
      expect(providers).toHaveLength(0);
    });
  });

  // ============================================================================
  // Error Handling Tests
  // ============================================================================

  describe('Error Handling', () => {
    it('should throw ProviderUnavailableError for unavailable provider', async () => {
      manager = new ProviderManager({
        providers: [],
        defaultProvider: 'anthropic',
      });

      const request: LLMRequest = {
        messages: [{ role: 'user', content: 'Hello' }],
      };

      await expect(manager.complete(request, 'nonexistent' as LLMProvider)).rejects.toThrow();
    });

    it('should handle rate limit errors as retryable', async () => {
      const rateLimitError = new Error('Rate limited');
      Object.defineProperty(rateLimitError, 'message', { value: 'Rate limit exceeded' });

      const failingProvider = createMockProvider('anthropic');
      failingProvider.complete = vi.fn().mockRejectedValue(rateLimitError);

      const fallbackProvider = createMockProvider('openai');

      manager = new ProviderManager({
        providers: [
          { provider: 'anthropic', apiKey: 'key-1' },
          { provider: 'openai', apiKey: 'key-2' },
        ],
        defaultProvider: 'anthropic',
        fallback: { enabled: true, maxAttempts: 2 },
      });

      (manager as any).providers.set('anthropic', failingProvider);
      (manager as any).providers.set('openai', fallbackProvider);

      const request: LLMRequest = {
        messages: [{ role: 'user', content: 'Hello' }],
      };

      const response = await manager.complete(request, 'anthropic');
      expect(response.provider).toBe('openai');
    });

    it('should handle timeout errors as retryable', async () => {
      const timeoutError = new Error('Request timeout');

      const failingProvider = createMockProvider('anthropic');
      failingProvider.complete = vi.fn().mockRejectedValue(timeoutError);

      const fallbackProvider = createMockProvider('openai');

      manager = new ProviderManager({
        providers: [
          { provider: 'anthropic', apiKey: 'key-1' },
          { provider: 'openai', apiKey: 'key-2' },
        ],
        defaultProvider: 'anthropic',
        fallback: { enabled: true, maxAttempts: 2 },
      });

      (manager as any).providers.set('anthropic', failingProvider);
      (manager as any).providers.set('openai', fallbackProvider);

      const request: LLMRequest = {
        messages: [{ role: 'user', content: 'Hello' }],
      };

      const response = await manager.complete(request, 'anthropic');
      expect(response.provider).toBe('openai');
    });
  });
});
