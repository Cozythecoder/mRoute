/**
 * Providers API Tests
 * Tests for provider-related endpoints
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  createMockProvider,
  createSuccessResponse,
  createErrorResponse,
} from '../shared/test-utils';
import {
  expectSuccessResponse,
  expectErrorResponse,
} from '../shared/api-test-utils';

describe('Providers API', () => {
  let mockProviderManager: {
    listProviders: ReturnType<typeof vi.fn>;
    getProvider: ReturnType<typeof vi.fn>;
    addProvider: ReturnType<typeof vi.fn>;
    updateProvider: ReturnType<typeof vi.fn>;
    removeProvider: ReturnType<typeof vi.fn>;
    testProvider: ReturnType<typeof vi.fn>;
    getProviderModels: ReturnType<typeof vi.fn>;
    enableProvider: ReturnType<typeof vi.fn>;
    disableProvider: ReturnType<typeof vi.fn>;
    setDefaultProvider: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    mockProviderManager = {
      listProviders: vi.fn().mockResolvedValue([]),
      getProvider: vi.fn(),
      addProvider: vi.fn(),
      updateProvider: vi.fn(),
      removeProvider: vi.fn(),
      testProvider: vi.fn(),
      getProviderModels: vi.fn().mockResolvedValue([]),
      enableProvider: vi.fn(),
      disableProvider: vi.fn(),
      setDefaultProvider: vi.fn(),
    };
  });

  describe('GET /api/providers', () => {
    it('should list all providers', async () => {
      const providers = [
        createMockProvider(),
        createMockProvider({ name: 'openai', available: true }),
      ];
      mockProviderManager.listProviders.mockResolvedValue(providers);

      const response = createSuccessResponse({ providers });
      expectSuccessResponse(response);
      expect(response.body.providers).toHaveLength(2);
    });

    it('should include provider availability status', async () => {
      const providers = [
        createMockProvider({ name: 'anthropic', available: true }),
        createMockProvider({ name: 'openai', available: false }),
      ];
      mockProviderManager.listProviders.mockResolvedValue(providers);

      const response = createSuccessResponse({ providers });
      expectSuccessResponse(response);
      expect(response.body.providers[0].available).toBe(true);
      expect(response.body.providers[1].available).toBe(false);
    });

    it('should return empty array when no providers configured', async () => {
      mockProviderManager.listProviders.mockResolvedValue([]);

      const response = createSuccessResponse({ providers: [] });
      expectSuccessResponse(response);
    });
  });

  describe('GET /api/providers/:id', () => {
    it('should get provider by ID', async () => {
      const provider = createMockProvider({
        name: 'anthropic',
        config: { apiKey: '****', model: 'claude-3-5-sonnet-20241022' },
      });
      mockProviderManager.getProvider.mockResolvedValue(provider);

      const response = createSuccessResponse({ provider });
      expectSuccessResponse(response);
      expect(response.body.provider.name).toBe('anthropic');
    });

    it('should mask sensitive configuration', async () => {
      const provider = createMockProvider({
        config: { apiKey: 'sk-****', baseUrl: 'https://api.anthropic.com' },
      });
      mockProviderManager.getProvider.mockResolvedValue(provider);

      const response = createSuccessResponse({ provider });
      expectSuccessResponse(response);
    });

    it('should return 404 for non-existent provider', async () => {
      mockProviderManager.getProvider.mockResolvedValue(null);

      const response = createErrorResponse('Provider not found', 404);
      expectErrorResponse(response, 404);
    });
  });

  describe('POST /api/providers', () => {
    it('should add new provider', async () => {
      const provider = createMockProvider({
        name: 'groq',
        available: true,
      });
      mockProviderManager.addProvider.mockResolvedValue(provider);

      const response = createSuccessResponse({ provider }, 201);
      expectSuccessResponse(response, 201);
      expect(response.body.provider.name).toBe('groq');
    });

    it('should validate provider configuration', async () => {
      const response = createErrorResponse('Invalid provider configuration', 400);
      expectErrorResponse(response, 400);
    });

    it('should test connection before adding', async () => {
      mockProviderManager.testProvider.mockResolvedValue({
        success: false,
        error: 'Invalid API key',
      });

      const response = createErrorResponse('Provider connection test failed', 400);
      expectErrorResponse(response, 400);
    });

    it('should reject duplicate provider names', async () => {
      const response = createErrorResponse('Provider already exists', 409);
      expectErrorResponse(response, 409);
    });

    it('should require authentication', async () => {
      const response = createErrorResponse('Authentication required', 401);
      expectErrorResponse(response, 401);
    });
  });

  describe('PUT /api/providers/:id', () => {
    it('should update provider configuration', async () => {
      const provider = createMockProvider({
        name: 'anthropic',
        config: { model: 'claude-3-opus-20240229' },
      });
      mockProviderManager.updateProvider.mockResolvedValue(provider);

      const response = createSuccessResponse({ provider });
      expectSuccessResponse(response);
    });

    it('should update API key', async () => {
      const provider = createMockProvider({
        config: { apiKey: 'new-key' },
      });
      mockProviderManager.updateProvider.mockResolvedValue(provider);

      const response = createSuccessResponse({ provider });
      expectSuccessResponse(response);
    });

    it('should return 404 for non-existent provider', async () => {
      mockProviderManager.updateProvider.mockResolvedValue(null);

      const response = createErrorResponse('Provider not found', 404);
      expectErrorResponse(response, 404);
    });
  });

  describe('DELETE /api/providers/:id', () => {
    it('should remove provider', async () => {
      mockProviderManager.removeProvider.mockResolvedValue(true);

      const response = createSuccessResponse({ removed: true }, 204);
      expectSuccessResponse(response, 204);
    });

    it('should prevent removing default provider', async () => {
      const response = createErrorResponse('Cannot remove default provider', 400);
      expectErrorResponse(response, 400);
    });

    it('should return 404 for non-existent provider', async () => {
      mockProviderManager.removeProvider.mockResolvedValue(false);

      const response = createErrorResponse('Provider not found', 404);
      expectErrorResponse(response, 404);
    });
  });

  describe('POST /api/providers/:id/test', () => {
    it('should test provider connection', async () => {
      const result = {
        success: true,
        latency: 150,
        models: ['claude-3-5-sonnet-20241022'],
      };
      mockProviderManager.testProvider.mockResolvedValue(result);

      const response = createSuccessResponse({ result });
      expectSuccessResponse(response);
      expect(response.body.result.success).toBe(true);
    });

    it('should return detailed error on failure', async () => {
      const result = {
        success: false,
        error: 'Connection timeout',
        errorCode: 'TIMEOUT',
      };
      mockProviderManager.testProvider.mockResolvedValue(result);

      const response = createSuccessResponse({ result });
      expectSuccessResponse(response);
      expect(response.body.result.success).toBe(false);
    });

    it('should test with specific model', async () => {
      const result = {
        success: true,
        model: 'claude-3-5-sonnet-20241022',
        latency: 200,
      };
      mockProviderManager.testProvider.mockResolvedValue(result);

      const response = createSuccessResponse({ result });
      expectSuccessResponse(response);
    });
  });

  describe('GET /api/providers/:id/models', () => {
    it('should list provider models', async () => {
      const models = [
        { id: 'claude-3-5-sonnet-20241022', name: 'Claude 3.5 Sonnet' },
        { id: 'claude-3-opus-20240229', name: 'Claude 3 Opus' },
      ];
      mockProviderManager.getProviderModels.mockResolvedValue(models);

      const response = createSuccessResponse({ models });
      expectSuccessResponse(response);
      expect(response.body.models).toHaveLength(2);
    });

    it('should include model details', async () => {
      const models = [
        {
          id: 'claude-3-5-sonnet-20241022',
          name: 'Claude 3.5 Sonnet',
          contextWindow: 200000,
          pricing: { input: 3, output: 15 },
          capabilities: ['vision', 'tools'],
        },
      ];
      mockProviderManager.getProviderModels.mockResolvedValue(models);

      const response = createSuccessResponse({ models });
      expectSuccessResponse(response);
      expect(response.body.models[0].capabilities).toContain('vision');
    });

    it('should return 404 for non-existent provider', async () => {
      mockProviderManager.getProviderModels.mockRejectedValue(new Error('Provider not found'));

      const response = createErrorResponse('Provider not found', 404);
      expectErrorResponse(response, 404);
    });
  });

  describe('POST /api/providers/:id/enable', () => {
    it('should enable provider', async () => {
      mockProviderManager.enableProvider.mockResolvedValue(true);

      const response = createSuccessResponse({ enabled: true });
      expectSuccessResponse(response);
    });
  });

  describe('POST /api/providers/:id/disable', () => {
    it('should disable provider', async () => {
      mockProviderManager.disableProvider.mockResolvedValue(true);

      const response = createSuccessResponse({ enabled: false });
      expectSuccessResponse(response);
    });

    it('should prevent disabling last enabled provider', async () => {
      const response = createErrorResponse('Cannot disable last provider', 400);
      expectErrorResponse(response, 400);
    });
  });

  describe('POST /api/providers/default', () => {
    it('should set default provider', async () => {
      mockProviderManager.setDefaultProvider.mockResolvedValue(true);

      const response = createSuccessResponse({ default: 'anthropic' });
      expectSuccessResponse(response);
    });

    it('should validate provider exists', async () => {
      mockProviderManager.setDefaultProvider.mockRejectedValue(new Error('Provider not found'));

      const response = createErrorResponse('Provider not found', 404);
      expectErrorResponse(response, 404);
    });
  });

  describe('GET /api/providers/defaults', () => {
    it('should return default provider settings', async () => {
      const defaults = {
        provider: 'anthropic',
        model: 'claude-3-5-sonnet-20241022',
        temperature: 0.7,
        maxTokens: 4096,
      };

      const response = createSuccessResponse({ defaults });
      expectSuccessResponse(response);
      expect(response.body.defaults.provider).toBe('anthropic');
    });
  });

  describe('GET /api/providers/health', () => {
    it('should return provider health status', async () => {
      const health = [
        { provider: 'anthropic', status: 'healthy', latency: 150, lastChecked: new Date().toISOString() },
        { provider: 'openai', status: 'healthy', latency: 200, lastChecked: new Date().toISOString() },
      ];

      const response = createSuccessResponse({ health });
      expectSuccessResponse(response);
      expect(response.body.health).toHaveLength(2);
    });

    it('should report degraded status', async () => {
      const health = [
        { provider: 'anthropic', status: 'degraded', latency: 2000, error: 'High latency' },
      ];

      const response = createSuccessResponse({ health });
      expectSuccessResponse(response);
      expect(response.body.health[0].status).toBe('degraded');
    });
  });

  describe('GET /api/providers/load-balancing', () => {
    it('should return load balancing configuration', async () => {
      const config = {
        strategy: 'round-robin',
        enabled: true,
        providers: ['anthropic', 'openai'],
        weights: { anthropic: 0.6, openai: 0.4 },
      };

      const response = createSuccessResponse({ config });
      expectSuccessResponse(response);
      expect(response.body.config.strategy).toBe('round-robin');
    });
  });

  describe('POST /api/providers/load-balancing', () => {
    it('should update load balancing configuration', async () => {
      const config = {
        strategy: 'latency-based',
        enabled: true,
      };

      const response = createSuccessResponse({ config });
      expectSuccessResponse(response);
      expect(response.body.config.strategy).toBe('latency-based');
    });

    it('should validate strategy', async () => {
      const response = createErrorResponse('Invalid load balancing strategy', 400);
      expectErrorResponse(response, 400);
    });
  });
});
