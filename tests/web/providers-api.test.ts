/**
 * Web API Provider Tests
 *
 * Tests the provider-related API endpoints:
 * - GET /api/providers - List all providers with status
 * - POST /api/providers/:name/test - Test provider connection
 * - GET /api/providers/:name/models - List provider models
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';

// Mock the MRoute client
const mockListProviders = vi.fn();
const mockGetManager = vi.fn();
const mockInitialize = vi.fn();

vi.mock('mroute', () => ({
  MRoute: vi.fn().mockImplementation(() => ({
    initialize: mockInitialize,
    listProviders: mockListProviders,
    getManager: mockGetManager,
  })),
}));

// Mock Nuxt's Nitro utilities
const mockGetMethod = vi.fn();
const mockGetRouterParam = vi.fn();
const mockCreateError = vi.fn((args) => new Error(args.statusMessage));
const mockDefineEventHandler = vi.fn((handler) => handler);

global.defineEventHandler = mockDefineEventHandler;
global.getMethod = mockGetMethod;
global.getRouterParam = mockGetRouterParam;
global.createError = mockCreateError;

describe('Web API Provider Endpoints', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockInitialize.mockResolvedValue(undefined);
  });

  // ============================================================================
  // GET /api/providers Tests
  // ============================================================================

  describe('GET /api/providers', () => {
    it('should return list of all providers', async () => {
      // Mock providers from MRoute
      mockListProviders.mockReturnValue([
        { name: 'anthropic', available: true },
        { name: 'openai', available: true },
        { name: 'ollama', available: false },
      ]);

      // Set environment variables
      process.env.ANTHROPIC_API_KEY = 'test-anthropic-key';
      process.env.OPENAI_API_KEY = 'test-openai-key';

      mockGetMethod.mockReturnValue('GET');

      // Import and test the handler
      const { default: handler } = await import('../../../apps/web/server/api/providers/index.get.ts');
      const mockEvent = {};

      const result = await handler(mockEvent);

      expect(result.providers).toBeDefined();
      expect(result.count).toBeGreaterThan(0);
      expect(result.providers.some((p: any) => p.name === 'anthropic')).toBe(true);
      expect(result.providers.some((p: any) => p.name === 'openai')).toBe(true);
    });

    it('should check provider configuration from env vars', async () => {
      mockListProviders.mockReturnValue([
        { name: 'anthropic', available: true },
        { name: 'openai', available: false },
      ]);

      process.env.ANTHROPIC_API_KEY = 'test-key';
      delete process.env.OPENAI_API_KEY;

      mockGetMethod.mockReturnValue('GET');

      const { default: handler } = await import('../../../apps/web/server/api/providers/index.get.ts');
      const mockEvent = {};

      const result = await handler(mockEvent);

      const anthropicProvider = result.providers.find((p: any) => p.name === 'anthropic');
      const openaiProvider = result.providers.find((p: any) => p.name === 'openai');

      expect(anthropicProvider?.configured).toBe(true);
      expect(openaiProvider?.configured).toBe(false);
    });

    it('should return 405 for non-GET methods', async () => {
      mockGetMethod.mockReturnValue('POST');

      const { default: handler } = await import('../../../apps/web/server/api/providers/index.get.ts');
      const mockEvent = {};

      await expect(handler(mockEvent)).rejects.toThrow('Method not allowed');
      expect(mockCreateError).toHaveBeenCalledWith({
        statusCode: 405,
        statusMessage: 'Method not allowed',
      });
    });

    it('should return counts of available/configured providers', async () => {
      mockListProviders.mockReturnValue([
        { name: 'anthropic', available: true },
        { name: 'openai', available: true },
        { name: 'ollama', available: false },
      ]);

      process.env.ANTHROPIC_API_KEY = 'test-key';
      process.env.OPENAI_API_KEY = 'test-key';

      mockGetMethod.mockReturnValue('GET');

      const { default: handler } = await import('../../../apps/web/server/api/providers/index.get.ts');
      const mockEvent = {};

      const result = await handler(mockEvent);

      expect(result.available).toBeGreaterThanOrEqual(0);
      expect(result.configured).toBeGreaterThanOrEqual(0);
    });

    it('should handle provider capabilities', async () => {
      mockListProviders.mockReturnValue([
        { name: 'anthropic', available: true },
      ]);

      process.env.ANTHROPIC_API_KEY = 'test-key';

      mockGetMethod.mockReturnValue('GET');

      const { default: handler } = await import('../../../apps/web/server/api/providers/index.get.ts');
      const mockEvent = {};

      const result = await handler(mockEvent);

      const anthropic = result.providers.find((p: any) => p.name === 'anthropic');
      expect(anthropic?.capabilities).toBeDefined();
      expect(anthropic?.capabilities?.supportsStreaming).toBeDefined();
      expect(anthropic?.capabilities?.supportsToolCalling).toBeDefined();
    });
  });

  // ============================================================================
  // POST /api/providers/:name/test Tests
  // ============================================================================

  describe('POST /api/providers/:name/test', () => {
    it('should test provider connection successfully', async () => {
      const mockProvider = {
        healthCheck: vi.fn().mockResolvedValue({
          healthy: true,
          latency: 150,
          timestamp: new Date(),
        }),
        getStatus: vi.fn().mockReturnValue({
          available: true,
          currentLoad: 0,
          activeRequests: 0,
        }),
      };

      mockGetManager.mockReturnValue({
        getProvider: vi.fn().mockReturnValue(mockProvider),
      });

      mockGetMethod.mockReturnValue('POST');
      mockGetRouterParam.mockReturnValue('anthropic');

      const { default: handler } = await import('../../../apps/web/server/api/providers/[name]/test.post.ts');
      const mockEvent = {};

      const result = await handler(mockEvent);

      expect(result.success).toBe(true);
      expect(result.provider).toBe('anthropic');
      expect(result.latency).toBeGreaterThan(0);
      expect(result.status?.available).toBe(true);
    });

    it('should return failure for unhealthy provider', async () => {
      const mockProvider = {
        healthCheck: vi.fn().mockResolvedValue({
          healthy: false,
          latency: 5000,
          error: 'Connection timeout',
          timestamp: new Date(),
        }),
        getStatus: vi.fn().mockReturnValue({
          available: false,
          currentLoad: 0,
          activeRequests: 0,
        }),
      };

      mockGetManager.mockReturnValue({
        getProvider: vi.fn().mockReturnValue(mockProvider),
      });

      mockGetMethod.mockReturnValue('POST');
      mockGetRouterParam.mockReturnValue('openai');

      const { default: handler } = await import('../../../apps/web/server/api/providers/[name]/test.post.ts');
      const mockEvent = {};

      const result = await handler(mockEvent);

      expect(result.success).toBe(false);
      expect(result.error).toBe('Connection timeout');
    });

    it('should return 404 for non-existent provider', async () => {
      mockGetManager.mockReturnValue({
        getProvider: vi.fn().mockReturnValue(undefined),
      });

      mockGetMethod.mockReturnValue('POST');
      mockGetRouterParam.mockReturnValue('nonexistent');

      const { default: handler } = await import('../../../apps/web/server/api/providers/[name]/test.post.ts');
      const mockEvent = {};

      await expect(handler(mockEvent)).rejects.toThrow('not found');
    });

    it('should return 405 for non-POST methods', async () => {
      mockGetMethod.mockReturnValue('GET');
      mockGetRouterParam.mockReturnValue('anthropic');

      const { default: handler } = await import('../../../apps/web/server/api/providers/[name]/test.post.ts');
      const mockEvent = {};

      await expect(handler(mockEvent)).rejects.toThrow('Method not allowed');
    });

    it('should return 400 when provider name is missing', async () => {
      mockGetMethod.mockReturnValue('POST');
      mockGetRouterParam.mockReturnValue(undefined);

      const { default: handler } = await import('../../../apps/web/server/api/providers/[name]/test.post.ts');
      const mockEvent = {};

      await expect(handler(mockEvent)).rejects.toThrow('Provider name required');
    });

    it('should include timestamp in response', async () => {
      const mockProvider = {
        healthCheck: vi.fn().mockResolvedValue({
          healthy: true,
          latency: 200,
          timestamp: new Date('2024-01-15T10:00:00Z'),
        }),
        getStatus: vi.fn().mockReturnValue({
          available: true,
          currentLoad: 0.5,
          activeRequests: 3,
        }),
      };

      mockGetManager.mockReturnValue({
        getProvider: vi.fn().mockReturnValue(mockProvider),
      });

      mockGetMethod.mockReturnValue('POST');
      mockGetRouterParam.mockReturnValue('anthropic');

      const { default: handler } = await import('../../../apps/web/server/api/providers/[name]/test.post.ts');
      const mockEvent = {};

      const result = await handler(mockEvent);

      expect(result.timestamp).toBeDefined();
      expect(result.status?.currentLoad).toBe(0.5);
      expect(result.status?.activeRequests).toBe(3);
    });
  });

  // ============================================================================
  // GET /api/providers/:name/models Tests
  // ============================================================================

  describe('GET /api/providers/:name/models', () => {
    it('should return list of models for provider', async () => {
      const mockProvider = {
        listModels: vi.fn().mockResolvedValue([
          'claude-3-5-sonnet-20241022',
          'claude-3-opus-20240229',
          'claude-3-haiku-20240307',
        ]),
        getModelInfo: vi.fn().mockImplementation((modelId: string) =>
          Promise.resolve({
            model: modelId,
            name: modelId,
            description: 'Claude model',
            contextLength: 200000,
            maxOutputTokens: 4096,
            supportedFeatures: ['streaming', 'tool-calling', 'vision'],
            pricing: { promptCostPer1k: 0.003, completionCostPer1k: 0.015, currency: 'USD' },
          })
        ),
      };

      mockGetManager.mockReturnValue({
        getProvider: vi.fn().mockReturnValue(mockProvider),
      });

      mockGetMethod.mockReturnValue('GET');
      mockGetRouterParam.mockReturnValue('anthropic');

      const { default: handler } = await import('../../../apps/web/server/api/providers/[name]/models.get.ts');
      const mockEvent = {};

      const result = await handler(mockEvent);

      expect(result.provider).toBe('anthropic');
      expect(result.models).toBeInstanceOf(Array);
      expect(result.count).toBe(3);

      const firstModel = result.models[0];
      expect(firstModel.id).toContain('anthropic/');
      expect(firstModel.contextLength).toBeGreaterThan(0);
      expect(firstModel.supportedFeatures).toBeInstanceOf(Array);
    });

    it('should handle models with missing info gracefully', async () => {
      const mockProvider = {
        listModels: vi.fn().mockResolvedValue(['model-1', 'model-2']),
        getModelInfo: vi.fn().mockRejectedValue(new Error('Model info not available')),
      };

      mockGetManager.mockReturnValue({
        getProvider: vi.fn().mockReturnValue(mockProvider),
      });

      mockGetMethod.mockReturnValue('GET');
      mockGetRouterParam.mockReturnValue('openai');

      const { default: handler } = await import('../../../apps/web/server/api/providers/[name]/models.get.ts');
      const mockEvent = {};

      const result = await handler(mockEvent);

      // Should still return models with basic info
      expect(result.models).toHaveLength(2);
      expect(result.models[0].id).toContain('openai/');
      expect(result.models[0].name).toBeDefined();
    });

    it('should return 404 for non-existent provider', async () => {
      mockGetManager.mockReturnValue({
        getProvider: vi.fn().mockReturnValue(undefined),
      });

      mockGetMethod.mockReturnValue('GET');
      mockGetRouterParam.mockReturnValue('nonexistent');

      const { default: handler } = await import('../../../apps/web/server/api/providers/[name]/models.get.ts');
      const mockEvent = {};

      await expect(handler(mockEvent)).rejects.toThrow('not found');
    });

    it('should return 405 for non-GET methods', async () => {
      mockGetMethod.mockReturnValue('POST');
      mockGetRouterParam.mockReturnValue('anthropic');

      const { default: handler } = await import('../../../apps/web/server/api/providers/[name]/models.get.ts');
      const mockEvent = {};

      await expect(handler(mockEvent)).rejects.toThrow('Method not allowed');
    });

    it('should return 400 when provider name is missing', async () => {
      mockGetMethod.mockReturnValue('GET');
      mockGetRouterParam.mockReturnValue(undefined);

      const { default: handler } = await import('../../../apps/web/server/api/providers/[name]/models.get.ts');
      const mockEvent = {};

      await expect(handler(mockEvent)).rejects.toThrow('Provider name required');
    });

    it('should include pricing information when available', async () => {
      const mockProvider = {
        listModels: vi.fn().mockResolvedValue(['gpt-4o']),
        getModelInfo: vi.fn().mockResolvedValue({
          model: 'gpt-4o',
          name: 'GPT-4o',
          description: 'Most capable model',
          contextLength: 128000,
          maxOutputTokens: 16384,
          supportedFeatures: ['streaming', 'tool-calling', 'vision'],
          pricing: { promptCostPer1k: 0.0025, completionCostPer1k: 0.01, currency: 'USD' },
        }),
      };

      mockGetManager.mockReturnValue({
        getProvider: vi.fn().mockReturnValue(mockProvider),
      });

      mockGetMethod.mockReturnValue('GET');
      mockGetRouterParam.mockReturnValue('openai');

      const { default: handler } = await import('../../../apps/web/server/api/providers/[name]/models.get.ts');
      const mockEvent = {};

      const result = await handler(mockEvent);

      const model = result.models[0];
      expect(model.pricing).toBeDefined();
      expect(model.pricing?.promptCostPer1k).toBe(0.0025);
      expect(model.pricing?.completionCostPer1k).toBe(0.01);
    });

    it('should handle empty model list', async () => {
      const mockProvider = {
        listModels: vi.fn().mockResolvedValue([]),
        getModelInfo: vi.fn(),
      };

      mockGetManager.mockReturnValue({
        getProvider: vi.fn().mockReturnValue(mockProvider),
      });

      mockGetMethod.mockReturnValue('GET');
      mockGetRouterParam.mockReturnValue('custom');

      const { default: handler } = await import('../../../apps/web/server/api/providers/[name]/models.get.ts');
      const mockEvent = {};

      const result = await handler(mockEvent);

      expect(result.models).toEqual([]);
      expect(result.count).toBe(0);
    });
  });

  // ============================================================================
  // Error Handling Tests
  // ============================================================================

  describe('Error Handling', () => {
    it('should handle internal errors gracefully', async () => {
      mockGetManager.mockReturnValue({
        getProvider: vi.fn().mockImplementation(() => {
          throw new Error('Internal error');
        }),
      });

      mockGetMethod.mockReturnValue('GET');
      mockGetRouterParam.mockReturnValue('anthropic');

      const { default: handler } = await import('../../../apps/web/server/api/providers/[name]/models.get.ts');
      const mockEvent = {};

      await expect(handler(mockEvent)).rejects.toThrow();
    });

    it('should return 500 with error message on failure', async () => {
      mockListProviders.mockImplementation(() => {
        throw new Error('Database connection failed');
      });

      mockGetMethod.mockReturnValue('GET');

      const { default: handler } = await import('../../../apps/web/server/api/providers/index.get.ts');
      const mockEvent = {};

      await expect(handler(mockEvent)).rejects.toThrow('Database connection failed');
    });
  });
});
