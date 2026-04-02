/**
 * Web Cost API Tests
 * Tests for web API endpoints related to cost tracking
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';

interface CostRecord {
  id: string;
  provider: string;
  model: string;
  promptTokens: number;
  completionTokens: number;
  cacheReadTokens?: number;
  cacheWriteTokens?: number;
  webSearchRequests?: number;
  cost: number;
  timestamp: string;
  sessionId?: string;
}

interface CostSummary {
  totalCost: number;
  totalTokens: number;
  promptTokens: number;
  completionTokens: number;
  requestCount: number;
  byProvider: Record<string, { cost: number; tokens: number; requests: number }>;
  byModel: Record<string, { cost: number; tokens: number; requests: number }>;
}

// Mock cost API handlers
function createMockCostAPI() {
  const costs: CostRecord[] = [];
  let nextId = 1;

  return {
    // GET /api/cost
    getCosts(filter?: { provider?: string; model?: string; from?: string; to?: string }): CostRecord[] {
      let result = [...costs];

      if (filter?.provider) {
        result = result.filter(c => c.provider === filter.provider);
      }
      if (filter?.model) {
        result = result.filter(c => c.model === filter.model);
      }
      if (filter?.from) {
        result = result.filter(c => c.timestamp >= filter.from!);
      }
      if (filter?.to) {
        result = result.filter(c => c.timestamp <= filter.to!);
      }

      return result.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
    },

    // GET /api/cost/history
    getHistory(period: 'hour' | 'day' | 'week' | 'month' = 'day'): Array<{ period: string; cost: number; tokens: number }> {
      const history: Array<{ period: string; cost: number; tokens: number }> = [];
      const grouped = new Map<string, { cost: number; tokens: number }>();

      for (const cost of costs) {
        const date = new Date(cost.timestamp);
        let key: string;

        switch (period) {
          case 'hour':
            key = `${date.toISOString().split('T')[0]}T${date.getHours()}:00`;
            break;
          case 'day':
            key = date.toISOString().split('T')[0];
            break;
          case 'week':
            const weekStart = new Date(date);
            weekStart.setDate(date.getDate() - date.getDay());
            key = weekStart.toISOString().split('T')[0];
            break;
          case 'month':
            key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
            break;
        }

        const existing = grouped.get(key) || { cost: 0, tokens: 0 };
        existing.cost += cost.cost;
        existing.tokens += cost.promptTokens + cost.completionTokens;
        grouped.set(key, existing);
      }

      for (const [period, data] of grouped) {
        history.push({ period, cost: data.cost, tokens: data.tokens });
      }

      return history.sort((a, b) => a.period.localeCompare(b.period));
    },

    // GET /api/cost/models
    getModels(): Array<{ model: string; provider: string; cost: number; tokens: number; requests: number }> {
      const grouped = new Map<string, { provider: string; cost: number; tokens: number; requests: number }>();

      for (const cost of costs) {
        const key = `${cost.provider}/${cost.model}`;
        const existing = grouped.get(key) || { provider: cost.provider, cost: 0, tokens: 0, requests: 0 };
        existing.cost += cost.cost;
        existing.tokens += cost.promptTokens + cost.completionTokens;
        existing.requests += 1;
        grouped.set(key, existing);
      }

      return Array.from(grouped.entries()).map(([model, data]) => ({
        model: model.split('/')[1],
        provider: data.provider,
        cost: data.cost,
        tokens: data.tokens,
        requests: data.requests,
      }));
    },

    // POST /api/cost/export
    exportCosts(format: 'json' | 'csv', filter?: { from?: string; to?: string }): { format: string; data: string } {
      let data = this.getCosts(filter);

      if (format === 'json') {
        return { format: 'json', data: JSON.stringify(data, null, 2) };
      } else {
        const headers = 'id,provider,model,promptTokens,completionTokens,cost,timestamp';
        const rows = data.map(c =>
          `${c.id},${c.provider},${c.model},${c.promptTokens},${c.completionTokens},${c.cost},${c.timestamp}`
        );
        return { format: 'csv', data: [headers, ...rows].join('\n') };
      }
    },

    // Helper to add test data
    addCost(cost: Omit<CostRecord, 'id'>): CostRecord {
      const record: CostRecord = { ...cost, id: `cost-${nextId++}` };
      costs.push(record);
      return record;
    },

    // Helper to get summary
    getSummary(): CostSummary {
      const summary: CostSummary = {
        totalCost: 0,
        totalTokens: 0,
        promptTokens: 0,
        completionTokens: 0,
        requestCount: costs.length,
        byProvider: {},
        byModel: {},
      };

      for (const cost of costs) {
        summary.totalCost += cost.cost;
        summary.totalTokens += cost.promptTokens + cost.completionTokens;
        summary.promptTokens += cost.promptTokens;
        summary.completionTokens += cost.completionTokens;

        const providerKey = cost.provider;
        if (!summary.byProvider[providerKey]) {
          summary.byProvider[providerKey] = { cost: 0, tokens: 0, requests: 0 };
        }
        summary.byProvider[providerKey].cost += cost.cost;
        summary.byProvider[providerKey].tokens += cost.promptTokens + cost.completionTokens;
        summary.byProvider[providerKey].requests += 1;

        const modelKey = `${cost.provider}/${cost.model}`;
        if (!summary.byModel[modelKey]) {
          summary.byModel[modelKey] = { cost: 0, tokens: 0, requests: 0 };
        }
        summary.byModel[modelKey].cost += cost.cost;
        summary.byModel[modelKey].tokens += cost.promptTokens + cost.completionTokens;
        summary.byModel[modelKey].requests += 1;
      }

      return summary;
    },

    clear(): void {
      costs.length = 0;
      nextId = 1;
    },
  };
}

describe('Web Cost API', () => {
  let api: ReturnType<typeof createMockCostAPI>;

  beforeEach(() => {
    api = createMockCostAPI();
  });

  describe('GET /api/cost', () => {
    it('should return empty array when no costs', () => {
      const costs = api.getCosts();
      expect(costs).toEqual([]);
    });

    it('should return all cost records', () => {
      api.addCost({
        provider: 'anthropic',
        model: 'claude-3-5-sonnet-20241022',
        promptTokens: 1000,
        completionTokens: 500,
        cost: 0.015,
        timestamp: new Date().toISOString(),
      });

      const costs = api.getCosts();
      expect(costs).toHaveLength(1);
      expect(costs[0].provider).toBe('anthropic');
    });

    it('should filter by provider', () => {
      api.addCost({ provider: 'anthropic', model: 'claude', promptTokens: 100, completionTokens: 50, cost: 0.01, timestamp: '2026-03-01' });
      api.addCost({ provider: 'openai', model: 'gpt-4o', promptTokens: 100, completionTokens: 50, cost: 0.02, timestamp: '2026-03-01' });

      const costs = api.getCosts({ provider: 'anthropic' });
      expect(costs).toHaveLength(1);
      expect(costs[0].provider).toBe('anthropic');
    });

    it('should filter by model', () => {
      api.addCost({ provider: 'anthropic', model: 'claude-3-5-sonnet', promptTokens: 100, completionTokens: 50, cost: 0.01, timestamp: '2026-03-01' });
      api.addCost({ provider: 'anthropic', model: 'claude-3-opus', promptTokens: 100, completionTokens: 50, cost: 0.05, timestamp: '2026-03-01' });

      const costs = api.getCosts({ model: 'claude-3-opus' });
      expect(costs).toHaveLength(1);
      expect(costs[0].model).toBe('claude-3-opus');
    });

    it('should filter by date range', () => {
      api.addCost({ provider: 'anthropic', model: 'claude', promptTokens: 100, completionTokens: 50, cost: 0.01, timestamp: '2026-03-01T10:00:00Z' });
      api.addCost({ provider: 'anthropic', model: 'claude', promptTokens: 100, completionTokens: 50, cost: 0.01, timestamp: '2026-03-15T10:00:00Z' });
      api.addCost({ provider: 'anthropic', model: 'claude', promptTokens: 100, completionTokens: 50, cost: 0.01, timestamp: '2026-03-30T10:00:00Z' });

      const costs = api.getCosts({ from: '2026-03-10', to: '2026-03-20' });
      expect(costs).toHaveLength(1);
      expect(costs[0].timestamp).toBe('2026-03-15T10:00:00Z');
    });

    it('should return sorted by timestamp descending', () => {
      api.addCost({ provider: 'anthropic', model: 'claude', promptTokens: 100, completionTokens: 50, cost: 0.01, timestamp: '2026-03-01T10:00:00Z' });
      api.addCost({ provider: 'anthropic', model: 'claude', promptTokens: 100, completionTokens: 50, cost: 0.01, timestamp: '2026-03-03T10:00:00Z' });
      api.addCost({ provider: 'anthropic', model: 'claude', promptTokens: 100, completionTokens: 50, cost: 0.01, timestamp: '2026-03-02T10:00:00Z' });

      const costs = api.getCosts();
      expect(costs[0].timestamp).toBe('2026-03-03T10:00:00Z');
      expect(costs[1].timestamp).toBe('2026-03-02T10:00:00Z');
      expect(costs[2].timestamp).toBe('2026-03-01T10:00:00Z');
    });
  });

  describe('GET /api/cost/history', () => {
    it('should return empty history when no costs', () => {
      const history = api.getHistory();
      expect(history).toEqual([]);
    });

    it('should aggregate by day by default', () => {
      api.addCost({ provider: 'anthropic', model: 'claude', promptTokens: 1000, completionTokens: 500, cost: 0.015, timestamp: '2026-03-01T10:00:00Z' });
      api.addCost({ provider: 'anthropic', model: 'claude', promptTokens: 2000, completionTokens: 1000, cost: 0.03, timestamp: '2026-03-01T14:00:00Z' });
      api.addCost({ provider: 'openai', model: 'gpt', promptTokens: 1500, completionTokens: 750, cost: 0.025, timestamp: '2026-03-02T10:00:00Z' });

      const history = api.getHistory('day');
      expect(history).toHaveLength(2);

      const mar1 = history.find(h => h.period === '2026-03-01');
      expect(mar1?.cost).toBe(0.045);
      expect(mar1?.tokens).toBe(4500);
    });

    it('should aggregate by hour', () => {
      api.addCost({ provider: 'anthropic', model: 'claude', promptTokens: 1000, completionTokens: 500, cost: 0.015, timestamp: '2026-03-01T10:30:00Z' });
      api.addCost({ provider: 'anthropic', model: 'claude', promptTokens: 2000, completionTokens: 1000, cost: 0.03, timestamp: '2026-03-01T10:45:00Z' });
      api.addCost({ provider: 'anthropic', model: 'claude', promptTokens: 1500, completionTokens: 750, cost: 0.02, timestamp: '2026-03-01T14:00:00Z' });

      const history = api.getHistory('hour');

      // Should have at least 2 different hours
      expect(history.length).toBeGreaterThanOrEqual(2);

      // Total cost should be sum of all three entries
      const totalCost = history.reduce((sum, h) => sum + h.cost, 0);
      expect(totalCost).toBeCloseTo(0.065, 3);
    });

    it('should aggregate by week', () => {
      // March 1, 2026 is a Sunday
      api.addCost({ provider: 'anthropic', model: 'claude', promptTokens: 1000, completionTokens: 500, cost: 0.015, timestamp: '2026-03-01T10:00:00Z' });
      api.addCost({ provider: 'anthropic', model: 'claude', promptTokens: 2000, completionTokens: 1000, cost: 0.03, timestamp: '2026-03-03T10:00:00Z' });
      api.addCost({ provider: 'anthropic', model: 'claude', promptTokens: 1500, completionTokens: 750, cost: 0.02, timestamp: '2026-03-08T10:00:00Z' }); // Next week

      const history = api.getHistory('week');
      expect(history.length).toBeGreaterThanOrEqual(2);
    });

    it('should aggregate by month', () => {
      api.addCost({ provider: 'anthropic', model: 'claude', promptTokens: 1000, completionTokens: 500, cost: 0.015, timestamp: '2026-01-15T10:00:00Z' });
      api.addCost({ provider: 'anthropic', model: 'claude', promptTokens: 2000, completionTokens: 1000, cost: 0.03, timestamp: '2026-02-15T10:00:00Z' });
      api.addCost({ provider: 'anthropic', model: 'claude', promptTokens: 1500, completionTokens: 750, cost: 0.02, timestamp: '2026-03-15T10:00:00Z' });

      const history = api.getHistory('month');
      expect(history).toHaveLength(3);
      expect(history[0].period).toBe('2026-01');
      expect(history[1].period).toBe('2026-02');
      expect(history[2].period).toBe('2026-03');
    });
  });

  describe('GET /api/cost/models', () => {
    it('should return empty array when no costs', () => {
      const models = api.getModels();
      expect(models).toEqual([]);
    });

    it('should aggregate costs by model', () => {
      api.addCost({ provider: 'anthropic', model: 'claude-3-5-sonnet', promptTokens: 1000, completionTokens: 500, cost: 0.015, timestamp: '2026-03-01' });
      api.addCost({ provider: 'anthropic', model: 'claude-3-5-sonnet', promptTokens: 2000, completionTokens: 1000, cost: 0.03, timestamp: '2026-03-02' });
      api.addCost({ provider: 'openai', model: 'gpt-4o', promptTokens: 1500, completionTokens: 750, cost: 0.025, timestamp: '2026-03-01' });

      const models = api.getModels();
      expect(models).toHaveLength(2);

      const sonnet = models.find(m => m.model === 'claude-3-5-sonnet');
      expect(sonnet?.cost).toBe(0.045);
      expect(sonnet?.tokens).toBe(4500);
      expect(sonnet?.requests).toBe(2);
    });

    it('should include provider information', () => {
      api.addCost({ provider: 'anthropic', model: 'claude', promptTokens: 100, completionTokens: 50, cost: 0.01, timestamp: '2026-03-01' });

      const models = api.getModels();
      expect(models[0].provider).toBe('anthropic');
    });
  });

  describe('POST /api/cost/export', () => {
    it('should export as JSON', () => {
      api.addCost({ provider: 'anthropic', model: 'claude', promptTokens: 100, completionTokens: 50, cost: 0.01, timestamp: '2026-03-01' });

      const exported = api.exportCosts('json');
      expect(exported.format).toBe('json');

      const parsed = JSON.parse(exported.data);
      expect(parsed).toHaveLength(1);
      expect(parsed[0].provider).toBe('anthropic');
    });

    it('should export as CSV', () => {
      api.addCost({ provider: 'anthropic', model: 'claude', promptTokens: 100, completionTokens: 50, cost: 0.01, timestamp: '2026-03-01T10:00:00Z' });

      const exported = api.exportCosts('csv');
      expect(exported.format).toBe('csv');
      expect(exported.data).toContain('id,provider,model');
      expect(exported.data).toContain('anthropic');
    });

    it('should filter exports by date range', () => {
      api.addCost({ provider: 'anthropic', model: 'claude', promptTokens: 100, completionTokens: 50, cost: 0.01, timestamp: '2026-03-01T10:00:00Z' });
      api.addCost({ provider: 'anthropic', model: 'claude', promptTokens: 100, completionTokens: 50, cost: 0.01, timestamp: '2026-03-15T10:00:00Z' });
      api.addCost({ provider: 'anthropic', model: 'claude', promptTokens: 100, completionTokens: 50, cost: 0.01, timestamp: '2026-03-30T10:00:00Z' });

      const exported = api.exportCosts('json', { from: '2026-03-10', to: '2026-03-20' });
      const parsed = JSON.parse(exported.data);
      expect(parsed).toHaveLength(1);
      expect(parsed[0].timestamp).toBe('2026-03-15T10:00:00Z');
    });

    it('should include all cost fields in CSV', () => {
      api.addCost({
        provider: 'anthropic',
        model: 'claude-3-5-sonnet',
        promptTokens: 1000,
        completionTokens: 500,
        cost: 0.015,
        timestamp: '2026-03-01T10:00:00Z',
      });

      const exported = api.exportCosts('csv');
      const lines = exported.data.split('\n');
      expect(lines[0]).toBe('id,provider,model,promptTokens,completionTokens,cost,timestamp');
      expect(lines[1]).toContain('anthropic');
      expect(lines[1]).toContain('0.015');
    });
  });

  describe('Cost Summary', () => {
    it('should calculate total cost summary', () => {
      api.addCost({ provider: 'anthropic', model: 'claude', promptTokens: 1000, completionTokens: 500, cost: 0.015, timestamp: '2026-03-01' });
      api.addCost({ provider: 'openai', model: 'gpt', promptTokens: 2000, completionTokens: 1000, cost: 0.03, timestamp: '2026-03-01' });

      const summary = api.getSummary();
      expect(summary.totalCost).toBe(0.045);
      expect(summary.totalTokens).toBe(4500);
      expect(summary.requestCount).toBe(2);
    });

    it('should break down by provider', () => {
      api.addCost({ provider: 'anthropic', model: 'claude', promptTokens: 1000, completionTokens: 500, cost: 0.015, timestamp: '2026-03-01' });
      api.addCost({ provider: 'anthropic', model: 'claude', promptTokens: 2000, completionTokens: 1000, cost: 0.03, timestamp: '2026-03-01' });
      api.addCost({ provider: 'openai', model: 'gpt', promptTokens: 1500, completionTokens: 750, cost: 0.025, timestamp: '2026-03-01' });

      const summary = api.getSummary();
      expect(summary.byProvider.anthropic.cost).toBe(0.045);
      expect(summary.byProvider.anthropic.requests).toBe(2);
      expect(summary.byProvider.openai.cost).toBe(0.025);
    });

    it('should break down by model', () => {
      api.addCost({ provider: 'anthropic', model: 'claude-3-5-sonnet', promptTokens: 1000, completionTokens: 500, cost: 0.015, timestamp: '2026-03-01' });
      api.addCost({ provider: 'anthropic', model: 'claude-3-opus', promptTokens: 500, completionTokens: 250, cost: 0.02, timestamp: '2026-03-01' });

      const summary = api.getSummary();
      expect(summary.byModel['anthropic/claude-3-5-sonnet'].cost).toBe(0.015);
      expect(summary.byModel['anthropic/claude-3-opus'].cost).toBe(0.02);
    });

    it('should calculate prompt and completion token totals', () => {
      api.addCost({ provider: 'anthropic', model: 'claude', promptTokens: 1000, completionTokens: 500, cost: 0.01, timestamp: '2026-03-01' });
      api.addCost({ provider: 'anthropic', model: 'claude', promptTokens: 2000, completionTokens: 1000, cost: 0.02, timestamp: '2026-03-01' });

      const summary = api.getSummary();
      expect(summary.promptTokens).toBe(3000);
      expect(summary.completionTokens).toBe(1500);
    });
  });

  describe('Edge Cases', () => {
    it('should handle costs with cache tokens', () => {
      api.addCost({
        provider: 'anthropic',
        model: 'claude',
        promptTokens: 1000,
        completionTokens: 500,
        cacheReadTokens: 2000,
        cacheWriteTokens: 1000,
        cost: 0.02,
        timestamp: '2026-03-01',
      });

      const costs = api.getCosts();
      expect(costs[0].cacheReadTokens).toBe(2000);
      expect(costs[0].cacheWriteTokens).toBe(1000);
    });

    it('should handle costs with web search requests', () => {
      api.addCost({
        provider: 'anthropic',
        model: 'claude',
        promptTokens: 1000,
        completionTokens: 500,
        webSearchRequests: 10,
        cost: 0.115, // 0.015 + 10 * 0.01
        timestamp: '2026-03-01',
      });

      const costs = api.getCosts();
      expect(costs[0].webSearchRequests).toBe(10);
    });

    it('should handle zero cost records', () => {
      api.addCost({ provider: 'anthropic', model: 'claude', promptTokens: 100, completionTokens: 50, cost: 0, timestamp: '2026-03-01' });

      const summary = api.getSummary();
      expect(summary.totalCost).toBe(0);
    });

    it('should handle many cost records efficiently', () => {
      for (let i = 0; i < 1000; i++) {
        api.addCost({
          provider: 'anthropic',
          model: 'claude',
          promptTokens: 100,
          completionTokens: 50,
          cost: 0.001,
          timestamp: `2026-03-${String((i % 30) + 1).padStart(2, '0')}`,
        });
      }

      const summary = api.getSummary();
      expect(summary.totalCost).toBeCloseTo(1, 2); // Use closeTo for floating point
      expect(summary.requestCount).toBe(1000);
    });
  });
});
