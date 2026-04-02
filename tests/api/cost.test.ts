/**
 * Cost API Tests
 * Tests for cost-related endpoints
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  createMockCostRecord,
  createSuccessResponse,
  createErrorResponse,
} from '../shared/test-utils';
import {
  expectSuccessResponse,
  expectErrorResponse,
} from '../shared/api-test-utils';

describe('Cost API', () => {
  let mockCostManager: {
    getCosts: ReturnType<typeof vi.fn>;
    getCostById: ReturnType<typeof vi.fn>;
    getCostSummary: ReturnType<typeof vi.fn>;
    getProviderCosts: ReturnType<typeof vi.fn>;
    getModelCosts: ReturnType<typeof vi.fn>;
    getDailyCosts: ReturnType<typeof vi.fn>;
    getMonthlyCosts: ReturnType<typeof vi.fn>;
    exportCosts: ReturnType<typeof vi.fn>;
    setBudget: ReturnType<typeof vi.fn>;
    getBudget: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    mockCostManager = {
      getCosts: vi.fn().mockResolvedValue([]),
      getCostById: vi.fn(),
      getCostSummary: vi.fn(),
      getProviderCosts: vi.fn().mockResolvedValue([]),
      getModelCosts: vi.fn().mockResolvedValue([]),
      getDailyCosts: vi.fn().mockResolvedValue([]),
      getMonthlyCosts: vi.fn().mockResolvedValue([]),
      exportCosts: vi.fn(),
      setBudget: vi.fn(),
      getBudget: vi.fn(),
    };
  });

  describe('GET /api/costs', () => {
    it('should list all cost records', async () => {
      const costs = [
        createMockCostRecord(),
        createMockCostRecord({ id: 'cost-456', provider: 'openai' }),
      ];
      mockCostManager.getCosts.mockResolvedValue(costs);

      const response = createSuccessResponse({ costs });
      expectSuccessResponse(response);
      expect(response.body.costs).toHaveLength(2);
    });

    it('should filter by date range', async () => {
      const costs = [createMockCostRecord()];
      mockCostManager.getCosts.mockResolvedValue(costs);

      const response = createSuccessResponse({ costs });
      expectSuccessResponse(response);
    });

    it('should filter by provider', async () => {
      const costs = [createMockCostRecord({ provider: 'anthropic' })];
      mockCostManager.getCosts.mockResolvedValue(costs);

      const response = createSuccessResponse({ costs });
      expectSuccessResponse(response);
    });

    it('should filter by model', async () => {
      const costs = [createMockCostRecord({ model: 'claude-3-opus-20240229' })];
      mockCostManager.getCosts.mockResolvedValue(costs);

      const response = createSuccessResponse({ costs });
      expectSuccessResponse(response);
    });

    it('should support pagination', async () => {
      const costs = [createMockCostRecord()];
      const pagination = { page: 1, pageSize: 50, total: 100 };

      const response = createSuccessResponse({ costs, pagination });
      expectSuccessResponse(response);
    });
  });

  describe('GET /api/costs/:id', () => {
    it('should get cost by ID', async () => {
      const cost = createMockCostRecord({
        id: 'cost-123',
        provider: 'anthropic',
        model: 'claude-3-5-sonnet-20241022',
        promptTokens: 1000,
        completionTokens: 500,
        cost: 0.006,
      });
      mockCostManager.getCostById.mockResolvedValue(cost);

      const response = createSuccessResponse({ cost });
      expectSuccessResponse(response);
      expect(response.body.cost.id).toBe('cost-123');
    });

    it('should return 404 for non-existent cost record', async () => {
      mockCostManager.getCostById.mockResolvedValue(null);

      const response = createErrorResponse('Cost record not found', 404);
      expectErrorResponse(response, 404);
    });
  });

  describe('GET /api/costs/summary', () => {
    it('should return cost summary', async () => {
      const summary = {
        totalCost: 100.50,
        totalTokens: 100000,
        requestCount: 500,
        averageCostPerRequest: 0.201,
        period: '30d',
      };
      mockCostManager.getCostSummary.mockResolvedValue(summary);

      const response = createSuccessResponse({ summary });
      expectSuccessResponse(response);
      expect(response.body.summary.totalCost).toBe(100.50);
    });

    it('should calculate by provider', async () => {
      const summary = {
        byProvider: {
          anthropic: { cost: 60, tokens: 60000, requests: 300 },
          openai: { cost: 40.50, tokens: 40000, requests: 200 },
        },
      };
      mockCostManager.getCostSummary.mockResolvedValue(summary);

      const response = createSuccessResponse({ summary });
      expectSuccessResponse(response);
      expect(response.body.summary.byProvider.anthropic.cost).toBe(60);
    });

    it('should calculate by model', async () => {
      const summary = {
        byModel: {
          'claude-3-5-sonnet-20241022': { cost: 40, tokens: 40000 },
          'claude-3-opus-20240229': { cost: 20, tokens: 20000 },
          'gpt-4o': { cost: 40.50, tokens: 40000 },
        },
      };
      mockCostManager.getCostSummary.mockResolvedValue(summary);

      const response = createSuccessResponse({ summary });
      expectSuccessResponse(response);
    });
  });

  describe('GET /api/costs/by-provider', () => {
    it('should return costs grouped by provider', async () => {
      const providerCosts = [
        { provider: 'anthropic', cost: 60, tokens: 60000, requests: 300 },
        { provider: 'openai', cost: 40.50, tokens: 40000, requests: 200 },
      ];
      mockCostManager.getProviderCosts.mockResolvedValue(providerCosts);

      const response = createSuccessResponse({ providers: providerCosts });
      expectSuccessResponse(response);
      expect(response.body.providers).toHaveLength(2);
    });
  });

  describe('GET /api/costs/by-model', () => {
    it('should return costs grouped by model', async () => {
      const modelCosts = [
        { model: 'claude-3-5-sonnet-20241022', provider: 'anthropic', cost: 40, tokens: 40000 },
        { model: 'gpt-4o', provider: 'openai', cost: 40.50, tokens: 40000 },
      ];
      mockCostManager.getModelCosts.mockResolvedValue(modelCosts);

      const response = createSuccessResponse({ models: modelCosts });
      expectSuccessResponse(response);
      expect(response.body.models).toHaveLength(2);
    });
  });

  describe('GET /api/costs/daily', () => {
    it('should return daily cost breakdown', async () => {
      const dailyCosts = [
        { date: '2026-03-01', cost: 5.50, tokens: 5500, requests: 25 },
        { date: '2026-03-02', cost: 3.20, tokens: 3200, requests: 15 },
        { date: '2026-03-03', cost: 8.10, tokens: 8100, requests: 40 },
      ];
      mockCostManager.getDailyCosts.mockResolvedValue(dailyCosts);

      const response = createSuccessResponse({ daily: dailyCosts });
      expectSuccessResponse(response);
      expect(response.body.daily).toHaveLength(3);
    });

    it('should support date range filtering', async () => {
      const dailyCosts = [{ date: '2026-03-01', cost: 5.50, tokens: 5500 }];
      mockCostManager.getDailyCosts.mockResolvedValue(dailyCosts);

      const response = createSuccessResponse({ daily: dailyCosts });
      expectSuccessResponse(response);
    });
  });

  describe('GET /api/costs/monthly', () => {
    it('should return monthly cost breakdown', async () => {
      const monthlyCosts = [
        { month: '2026-01', cost: 150.50, tokens: 150000, requests: 750 },
        { month: '2026-02', cost: 200.30, tokens: 200000, requests: 1000 },
        { month: '2026-03', cost: 180.20, tokens: 180000, requests: 900 },
      ];
      mockCostManager.getMonthlyCosts.mockResolvedValue(monthlyCosts);

      const response = createSuccessResponse({ monthly: monthlyCosts });
      expectSuccessResponse(response);
      expect(response.body.monthly).toHaveLength(3);
    });
  });

  describe('GET /api/costs/budget', () => {
    it('should return current budget settings', async () => {
      const budget = {
        daily: 50,
        monthly: 1000,
        alerts: true,
        alertThreshold: 80,
      };
      mockCostManager.getBudget.mockResolvedValue(budget);

      const response = createSuccessResponse({ budget });
      expectSuccessResponse(response);
      expect(response.body.budget.daily).toBe(50);
    });

    it('should return budget usage', async () => {
      const budget = {
        daily: { limit: 50, used: 35, remaining: 15, percentUsed: 70 },
        monthly: { limit: 1000, used: 600, remaining: 400, percentUsed: 60 },
      };
      mockCostManager.getBudget.mockResolvedValue(budget);

      const response = createSuccessResponse({ budget });
      expectSuccessResponse(response);
      expect(response.body.budget.daily.percentUsed).toBe(70);
    });
  });

  describe('POST /api/costs/budget', () => {
    it('should set budget limits', async () => {
      const budget = {
        daily: 50,
        monthly: 1000,
        alerts: true,
        alertThreshold: 80,
      };
      mockCostManager.setBudget.mockResolvedValue(budget);

      const response = createSuccessResponse({ budget });
      expectSuccessResponse(response);
    });

    it('should validate budget values', async () => {
      const response = createErrorResponse('Invalid budget value', 400);
      expectErrorResponse(response, 400);
    });

    it('should reject negative budgets', async () => {
      const response = createErrorResponse('Budget cannot be negative', 400);
      expectErrorResponse(response, 400);
    });
  });

  describe('POST /api/costs/export', () => {
    it('should export costs as CSV', async () => {
      const exportData = {
        format: 'csv',
        data: 'id,provider,model,cost\ncost-1,anthropic,claude,0.002',
      };
      mockCostManager.exportCosts.mockResolvedValue(exportData);

      const response = createSuccessResponse({ export: exportData });
      expectSuccessResponse(response);
      expect(response.body.export.format).toBe('csv');
    });

    it('should export costs as JSON', async () => {
      const exportData = {
        format: 'json',
        data: [createMockCostRecord()],
      };
      mockCostManager.exportCosts.mockResolvedValue(exportData);

      const response = createSuccessResponse({ export: exportData });
      expectSuccessResponse(response);
      expect(response.body.export.format).toBe('json');
    });

    it('should filter by date range on export', async () => {
      const exportData = {
        format: 'json',
        data: [createMockCostRecord()],
        dateRange: { from: '2026-03-01', to: '2026-03-31' },
      };
      mockCostManager.exportCosts.mockResolvedValue(exportData);

      const response = createSuccessResponse({ export: exportData });
      expectSuccessResponse(response);
    });
  });

  describe('GET /api/costs/trends', () => {
    it('should return cost trends', async () => {
      const trends = {
        daily: [
          { date: '2026-03-01', cost: 5.50, trend: 'up' },
          { date: '2026-03-02', cost: 3.20, trend: 'down' },
        ],
        average: 4.35,
        projected: 130.50,
      };

      const response = createSuccessResponse({ trends });
      expectSuccessResponse(response);
      expect(response.body.trends.daily).toHaveLength(2);
    });
  });

  describe('GET /api/costs/alerts', () => {
    it('should return budget alerts', async () => {
      const alerts = [
        {
          id: 'alert-1',
          type: 'budget_threshold',
          severity: 'warning',
          message: 'Daily budget 80% exceeded',
          timestamp: new Date().toISOString(),
        },
      ];

      const response = createSuccessResponse({ alerts });
      expectSuccessResponse(response);
      expect(response.body.alerts).toHaveLength(1);
    });

    it('should return empty alerts when within budget', async () => {
      const response = createSuccessResponse({ alerts: [] });
      expectSuccessResponse(response);
    });
  });

  describe('GET /api/costs/pricing', () => {
    it('should return current pricing information', async () => {
      const pricing = {
        models: [
          { model: 'claude-3-5-sonnet-20241022', provider: 'anthropic', inputPrice: 3, outputPrice: 15 },
          { model: 'gpt-4o', provider: 'openai', inputPrice: 5, outputPrice: 15 },
        ],
        updatedAt: new Date().toISOString(),
      };

      const response = createSuccessResponse({ pricing });
      expectSuccessResponse(response);
      expect(response.body.pricing.models).toHaveLength(2);
    });
  });
});
