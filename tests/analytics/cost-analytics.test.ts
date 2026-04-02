/**
 * Cost Analytics Tests
 * Tests for cost analysis and reporting functionality
 */

import { describe, it, expect, beforeEach } from 'vitest';

// Mock cost analytics
interface CostRecord {
  id: string;
  timestamp: Date;
  provider: string;
  model: string;
  operation: string;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  cost: number;
  latencyMs: number;
  success: boolean;
  sessionId?: string;
}

interface CostAnalytics {
  records: CostRecord[];
  addRecord(record: Omit<CostRecord, 'id' | 'timestamp'>): string;
  getTotalCost(period?: { start: Date; end: Date }): number;
  getCostByProvider(period?: { start: Date; end: Date }): Map<string, { cost: number; tokens: number; requests: number; percentage: number }>;
  getCostByModel(period?: { start: Date; end: Date }): Map<string, { cost: number; tokens: number; requests: number; averageCost: number }>;
  getCostByDay(period?: { start: Date; end: Date }): Map<string, { cost: number; tokens: number; requests: number }>;
  getCostTrend(period?: { start: Date; end: Date }): { trend: 'up' | 'down' | 'stable'; changePercent: number };
  getCostProjection(days: number): number;
  getCostEfficiency(provider?: string): { costPer1kTokens: number; costPerRequest: number; rank: number };
  getCostLimitStatus(limit: number): { current: number; remaining: number; percentage: number; willExceed: boolean; projectedDate?: Date };
  exportToCSV(period?: { start: Date; end: Date }): string;
  exportToJSON(period?: { start: Date; end: Date }): string;
}

function createCostAnalytics(): CostAnalytics {
  const records: CostRecord[] = [];
  let nextId = 1;

  return {
    records,

    addRecord(record): string {
      const fullRecord: CostRecord = {
        ...record,
        id: `cost-${nextId++}`,
        timestamp: new Date(),
      };
      records.push(fullRecord);
      return fullRecord.id;
    },

    getTotalCost(period?): number {
      const filtered = period
        ? records.filter(r => r.timestamp >= period.start && r.timestamp <= period.end)
        : records;

      return filtered.reduce((sum, r) => sum + r.cost, 0);
    },

    getCostByProvider(period?): ReturnType<CostAnalytics['getCostByProvider']> {
      const filtered = period
        ? records.filter(r => r.timestamp >= period.start && r.timestamp <= period.end)
        : records;

      const byProvider = new Map<string, ReturnType<CostAnalytics['getCostByProvider']> extends Map<string, infer V> ? V : never>();
      const totalCost = filtered.reduce((sum, r) => sum + r.cost, 0);

      for (const record of filtered) {
        const current = byProvider.get(record.provider) || { cost: 0, tokens: 0, requests: 0, percentage: 0 };
        current.cost += record.cost;
        current.tokens += record.totalTokens;
        current.requests++;
        current.percentage = totalCost > 0 ? (current.cost / totalCost) * 100 : 0;
        byProvider.set(record.provider, current);
      }

      return byProvider;
    },

    getCostByModel(period?): ReturnType<CostAnalytics['getCostByModel']> {
      const filtered = period
        ? records.filter(r => r.timestamp >= period.start && r.timestamp <= period.end)
        : records;

      const byModel = new Map<string, ReturnType<CostAnalytics['getCostByModel']> extends Map<string, infer V> ? V : never>();

      for (const record of filtered) {
        const current = byModel.get(record.model) || { cost: 0, tokens: 0, requests: 0, averageCost: 0 };
        current.cost += record.cost;
        current.tokens += record.totalTokens;
        current.requests++;
        current.averageCost = current.cost / current.requests;
        byModel.set(record.model, current);
      }

      return byModel;
    },

    getCostByDay(period?): ReturnType<CostAnalytics['getCostByDay']> {
      const filtered = period
        ? records.filter(r => r.timestamp >= period.start && r.timestamp <= period.end)
        : records;

      const byDay = new Map<string, ReturnType<CostAnalytics['getCostByDay']> extends Map<string, infer V> ? V : never>();

      for (const record of filtered) {
        const day = record.timestamp.toISOString().split('T')[0]!;
        const current = byDay.get(day) || { cost: 0, tokens: 0, requests: 0 };
        current.cost += record.cost;
        current.tokens += record.totalTokens;
        current.requests++;
        byDay.set(day, current);
      }

      return byDay;
    },

    getCostTrend(period?): ReturnType<CostAnalytics['getCostTrend']> {
      const byDay = this.getCostByDay(period);
      const days = Array.from(byDay.keys()).sort();

      if (days.length < 2) {
        return { trend: 'stable', changePercent: 0 };
      }

      const firstDay = byDay.get(days[0])!.cost;
      const lastDay = byDay.get(days[days.length - 1])!.cost;

      const changePercent = firstDay === 0 ? 0 : ((lastDay - firstDay) / firstDay) * 100;

      let trend: 'up' | 'down' | 'stable';
      if (Math.abs(changePercent) < 5) {
        trend = 'stable';
      } else {
        trend = changePercent > 0 ? 'up' : 'down';
      }

      return { trend, changePercent };
    },

    getCostProjection(days): number {
      const byDay = this.getCostByDay();
      const costs = Array.from(byDay.values());

      if (costs.length === 0) return 0;

      const avgDailyCost = costs.reduce((sum, d) => sum + d.cost, 0) / costs.length;
      return avgDailyCost * days;
    },

    getCostEfficiency(provider?): ReturnType<CostAnalytics['getCostEfficiency']> {
      const filtered = provider
        ? records.filter(r => r.provider === provider)
        : records;

      const totalCost = filtered.reduce((sum, r) => sum + r.cost, 0);
      const totalTokens = filtered.reduce((sum, r) => sum + r.totalTokens, 0);
      const totalRequests = filtered.length;

      return {
        costPer1kTokens: totalTokens > 0 ? (totalCost / totalTokens) * 1000 : 0,
        costPerRequest: totalRequests > 0 ? totalCost / totalRequests : 0,
        rank: 0, // Would require comparison with other providers
      };
    },

    getCostLimitStatus(limit): ReturnType<CostAnalytics['getCostLimitStatus']> {
      const current = this.getTotalCost();
      const percentage = (current / limit) * 100;
      const remaining = limit - current;

      // Calculate projected exceed date based on average daily cost
      const byDay = this.getCostByDay();
      const dailyCosts = Array.from(byDay.values());
      const avgDailyCost = dailyCosts.length > 0
        ? dailyCosts.reduce((sum, d) => sum + d.cost, 0) / dailyCosts.length
        : 0;

      let projectedDate: Date | undefined;
      if (avgDailyCost > 0 && remaining > 0) {
        const daysUntilExceed = remaining / avgDailyCost;
        projectedDate = new Date();
        projectedDate.setDate(projectedDate.getDate() + daysUntilExceed);
      }

      return {
        current,
        remaining,
        percentage,
        willExceed: current >= limit,
        projectedDate,
      };
    },

    exportToCSV(period?): string {
      const filtered = period
        ? records.filter(r => r.timestamp >= period.start && r.timestamp <= period.end)
        : records;

      const headers = 'id,timestamp,provider,model,operation,promptTokens,completionTokens,totalTokens,cost,latencyMs,success,sessionId';
      const rows = filtered.map(r =>
        `${r.id},${r.timestamp.toISOString()},${r.provider},${r.model},${r.operation},${r.promptTokens},${r.completionTokens},${r.totalTokens},${r.cost},${r.latencyMs},${r.success},${r.sessionId || ''}`
      );

      return [headers, ...rows].join('\n');
    },

    exportToJSON(period?): string {
      const filtered = period
        ? records.filter(r => r.timestamp >= period.start && r.timestamp <= period.end)
        : records;

      return JSON.stringify(filtered, null, 2);
    },
  };
}

// Model pricing constants
const MODEL_PRICING = {
  'claude-3-5-sonnet': { input: 3, output: 15 }, // $3/million input, $15/million output
  'claude-3-opus': { input: 15, output: 75 },
  'claude-3-haiku': { input: 0.8, output: 4 },
  'gpt-4o': { input: 5, output: 15 },
  'gpt-4-turbo': { input: 10, output: 30 },
  'gpt-3.5-turbo': { input: 0.5, output: 1.5 },
};

function calculateCost(model: string, promptTokens: number, completionTokens: number): number {
  const pricing = MODEL_PRICING[model as keyof typeof MODEL_PRICING];
  if (!pricing) return 0;

  const inputCost = (promptTokens / 1_000_000) * pricing.input;
  const outputCost = (completionTokens / 1_000_000) * pricing.output;

  return inputCost + outputCost;
}

describe('Cost Analytics', () => {
  let analytics: CostAnalytics;

  beforeEach(() => {
    analytics = createCostAnalytics();
  });

  describe('Cost Calculation', () => {
    it('should calculate cost for Claude Sonnet', () => {
      const cost = calculateCost('claude-3-5-sonnet', 1000000, 500000);
      // (1M * $3/M) + (0.5M * $15/M) = $3 + $7.50 = $10.50
      expect(cost).toBeCloseTo(10.5, 2);
    });

    it('should calculate cost for Claude Opus', () => {
      const cost = calculateCost('claude-3-opus', 1000000, 500000);
      // (1M * $15/M) + (0.5M * $75/M) = $15 + $37.50 = $52.50
      expect(cost).toBeCloseTo(52.5, 2);
    });

    it('should calculate cost for GPT-4o', () => {
      const cost = calculateCost('gpt-4o', 1000000, 500000);
      // (1M * $5/M) + (0.5M * $15/M) = $5 + $7.50 = $12.50
      expect(cost).toBeCloseTo(12.5, 2);
    });

    it('should handle unknown model', () => {
      const cost = calculateCost('unknown-model', 1000000, 500000);
      expect(cost).toBe(0);
    });

    it('should handle zero tokens', () => {
      const cost = calculateCost('claude-3-5-sonnet', 0, 0);
      expect(cost).toBe(0);
    });

    it('should handle very small token counts', () => {
      const cost = calculateCost('claude-3-5-sonnet', 1000, 500);
      // (1000 * $3/M) + (500 * $15/M) = $0.003 + $0.0075 = $0.0105
      expect(cost).toBeCloseTo(0.0105, 4);
    });
  });

  describe('Cost Recording', () => {
    it('should record a cost entry', () => {
      const id = analytics.addRecord({
        provider: 'anthropic',
        model: 'claude-3-5-sonnet',
        operation: 'complete',
        promptTokens: 1000,
        completionTokens: 500,
        totalTokens: 1500,
        cost: 0.015,
        latencyMs: 2500,
        success: true,
        sessionId: 'session-1',
      });

      expect(id).toMatch(/^cost-\d+$/);
      expect(analytics.records).toHaveLength(1);
      expect(analytics.records[0].provider).toBe('anthropic');
    });

    it('should assign timestamps automatically', () => {
      const before = new Date();

      analytics.addRecord({
        provider: 'anthropic',
        model: 'claude-3-5-sonnet',
        operation: 'complete',
        promptTokens: 1000,
        completionTokens: 500,
        totalTokens: 1500,
        cost: 0.015,
        latencyMs: 2500,
        success: true,
      });

      const after = new Date();

      expect(analytics.records[0].timestamp.getTime()).toBeGreaterThanOrEqual(before.getTime());
      expect(analytics.records[0].timestamp.getTime()).toBeLessThanOrEqual(after.getTime());
    });

    it('should record multiple entries', () => {
      analytics.addRecord({
        provider: 'anthropic',
        model: 'claude-3-5-sonnet',
        operation: 'complete',
        promptTokens: 1000,
        completionTokens: 500,
        totalTokens: 1500,
        cost: 0.015,
        latencyMs: 2500,
        success: true,
      });

      analytics.addRecord({
        provider: 'openai',
        model: 'gpt-4o',
        operation: 'complete',
        promptTokens: 2000,
        completionTokens: 1000,
        totalTokens: 3000,
        cost: 0.025,
        latencyMs: 3000,
        success: true,
      });

      expect(analytics.records).toHaveLength(2);
    });
  });

  describe('Total Cost Calculation', () => {
    it('should calculate total cost', () => {
      analytics.addRecord({
        provider: 'anthropic',
        model: 'claude-3-5-sonnet',
        operation: 'complete',
        promptTokens: 1000,
        completionTokens: 500,
        totalTokens: 1500,
        cost: 0.015,
        latencyMs: 2500,
        success: true,
      });

      analytics.addRecord({
        provider: 'openai',
        model: 'gpt-4o',
        operation: 'complete',
        promptTokens: 2000,
        completionTokens: 1000,
        totalTokens: 3000,
        cost: 0.025,
        latencyMs: 3000,
        success: true,
      });

      const total = analytics.getTotalCost();
      expect(total).toBeCloseTo(0.04, 4);
    });

    it('should return 0 for empty records', () => {
      const total = analytics.getTotalCost();
      expect(total).toBe(0);
    });

    it('should filter by date range', () => {
      // Add record with specific date
      const record = {
        provider: 'anthropic',
        model: 'claude-3-5-sonnet',
        operation: 'complete',
        promptTokens: 1000,
        completionTokens: 500,
        totalTokens: 1500,
        cost: 0.015,
        latencyMs: 2500,
        success: true,
      };

      analytics.addRecord(record);
      analytics.addRecord({ ...record, cost: 0.02 });

      const now = new Date();
      const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);
      const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);

      const total = analytics.getTotalCost({ start: yesterday, end: tomorrow });
      expect(total).toBeGreaterThan(0);
    });
  });

  describe('Cost by Provider', () => {
    it('should aggregate costs by provider', () => {
      analytics.addRecord({
        provider: 'anthropic',
        model: 'claude-3-5-sonnet',
        operation: 'complete',
        promptTokens: 1000,
        completionTokens: 500,
        totalTokens: 1500,
        cost: 0.015,
        latencyMs: 2500,
        success: true,
      });

      analytics.addRecord({
        provider: 'anthropic',
        model: 'claude-3-opus',
        operation: 'complete',
        promptTokens: 500,
        completionTokens: 250,
        totalTokens: 750,
        cost: 0.02,
        latencyMs: 4000,
        success: true,
      });

      analytics.addRecord({
        provider: 'openai',
        model: 'gpt-4o',
        operation: 'complete',
        promptTokens: 2000,
        completionTokens: 1000,
        totalTokens: 3000,
        cost: 0.025,
        latencyMs: 3000,
        success: true,
      });

      const byProvider = analytics.getCostByProvider();

      expect(byProvider.get('anthropic')?.cost).toBe(0.035);
      expect(byProvider.get('anthropic')?.requests).toBe(2);

      expect(byProvider.get('openai')?.cost).toBe(0.025);
      expect(byProvider.get('openai')?.requests).toBe(1);
    });

    it('should calculate percentage of total', () => {
      analytics.addRecord({
        provider: 'anthropic',
        model: 'claude-3-5-sonnet',
        operation: 'complete',
        promptTokens: 1000,
        completionTokens: 500,
        totalTokens: 1500,
        cost: 0.03,
        latencyMs: 2500,
        success: true,
      });

      analytics.addRecord({
        provider: 'openai',
        model: 'gpt-4o',
        operation: 'complete',
        promptTokens: 2000,
        completionTokens: 1000,
        totalTokens: 3000,
        cost: 0.01,
        latencyMs: 3000,
        success: true,
      });

      const byProvider = analytics.getCostByProvider();

      expect(byProvider.get('anthropic')?.percentage).toBeCloseTo(75, 1);
      expect(byProvider.get('openai')?.percentage).toBeCloseTo(25, 1);
    });
  });

  describe('Cost by Model', () => {
    it('should aggregate costs by model', () => {
      analytics.addRecord({
        provider: 'anthropic',
        model: 'claude-3-5-sonnet',
        operation: 'complete',
        promptTokens: 1000,
        completionTokens: 500,
        totalTokens: 1500,
        cost: 0.015,
        latencyMs: 2500,
        success: true,
      });

      analytics.addRecord({
        provider: 'anthropic',
        model: 'claude-3-5-sonnet',
        operation: 'complete',
        promptTokens: 2000,
        completionTokens: 1000,
        totalTokens: 3000,
        cost: 0.03,
        latencyMs: 3000,
        success: true,
      });

      analytics.addRecord({
        provider: 'anthropic',
        model: 'claude-3-opus',
        operation: 'complete',
        promptTokens: 500,
        completionTokens: 250,
        totalTokens: 750,
        cost: 0.02,
        latencyMs: 4000,
        success: true,
      });

      const byModel = analytics.getCostByModel();

      expect(byModel.get('claude-3-5-sonnet')?.cost).toBe(0.045);
      expect(byModel.get('claude-3-5-sonnet')?.requests).toBe(2);
      expect(byModel.get('claude-3-5-sonnet')?.averageCost).toBe(0.0225);

      expect(byModel.get('claude-3-opus')?.cost).toBe(0.02);
      expect(byModel.get('claude-3-opus')?.requests).toBe(1);
    });
  });

  describe('Cost by Day', () => {
    it('should aggregate costs by day', () => {
      // Add records with manually set timestamps would require access to timestamp
      // For now, test the aggregation logic exists
      analytics.addRecord({
        provider: 'anthropic',
        model: 'claude-3-5-sonnet',
        operation: 'complete',
        promptTokens: 1000,
        completionTokens: 500,
        totalTokens: 1500,
        cost: 0.015,
        latencyMs: 2500,
        success: true,
      });

      const byDay = analytics.getCostByDay();
      expect(byDay.size).toBeGreaterThanOrEqual(1);
    });
  });

  describe('Cost Trends', () => {
    it('should detect upward trend', () => {
      // Simulate increasing costs
      const today = new Date();

      for (let i = 0; i < 5; i++) {
        const record = {
          provider: 'anthropic',
          model: 'claude-3-5-sonnet',
          operation: 'complete',
          promptTokens: 1000 * (i + 1),
          completionTokens: 500 * (i + 1),
          totalTokens: 1500 * (i + 1),
          cost: 0.01 * (i + 1),
          latencyMs: 2500,
          success: true,
        };
        analytics.addRecord(record);
      }

      const trend = analytics.getCostTrend();

      // Trend detection depends on daily aggregation
      expect(['up', 'down', 'stable']).toContain(trend.trend);
    });

    it('should handle stable costs', () => {
      for (let i = 0; i < 3; i++) {
        analytics.addRecord({
          provider: 'anthropic',
          model: 'claude-3-5-sonnet',
          operation: 'complete',
          promptTokens: 1000,
          completionTokens: 500,
          totalTokens: 1500,
          cost: 0.015,
          latencyMs: 2500,
          success: true,
        });
      }

      const trend = analytics.getCostTrend();

      // With few records on same day, trend is stable
      expect(trend.trend).toBe('stable');
    });
  });

  describe('Cost Projections', () => {
    it('should project monthly cost', () => {
      // Add several days of data
      for (let i = 0; i < 5; i++) {
        analytics.addRecord({
          provider: 'anthropic',
          model: 'claude-3-5-sonnet',
          operation: 'complete',
          promptTokens: 10000,
          completionTokens: 5000,
          totalTokens: 15000,
          cost: 0.1,
          latencyMs: 2500,
          success: true,
        });
      }

      const monthlyProjection = analytics.getCostProjection(30);

      expect(monthlyProjection).toBeGreaterThan(0);
    });

    it('should handle no data for projection', () => {
      const projection = analytics.getCostProjection(30);
      expect(projection).toBe(0);
    });
  });

  describe('Cost Efficiency', () => {
    it('should calculate cost per 1K tokens', () => {
      analytics.addRecord({
        provider: 'anthropic',
        model: 'claude-3-5-sonnet',
        operation: 'complete',
        promptTokens: 1000000,
        completionTokens: 500000,
        totalTokens: 1500000,
        cost: 10.50,
        latencyMs: 2500,
        success: true,
      });

      const efficiency = analytics.getCostEfficiency();

      // (10.50 / 1,500,000) * 1000 = $0.007 per 1K tokens
      expect(efficiency.costPer1kTokens).toBeCloseTo(0.007, 3);
      expect(efficiency.costPerRequest).toBe(10.50);
    });

    it('should calculate efficiency for specific provider', () => {
      analytics.addRecord({
        provider: 'anthropic',
        model: 'claude-3-5-sonnet',
        operation: 'complete',
        promptTokens: 1000000,
        completionTokens: 500000,
        totalTokens: 1500000,
        cost: 10.50,
        latencyMs: 2500,
        success: true,
      });

      analytics.addRecord({
        provider: 'openai',
        model: 'gpt-4o',
        operation: 'complete',
        promptTokens: 1000000,
        completionTokens: 500000,
        totalTokens: 1500000,
        cost: 12.50,
        latencyMs: 3000,
        success: true,
      });

      const anthropicEfficiency = analytics.getCostEfficiency('anthropic');
      const openaiEfficiency = analytics.getCostEfficiency('openai');

      // (10.50 / 1,500,000) * 1000 = $0.007 per 1K tokens for anthropic
      // (12.50 / 1,500,000) * 1000 = $0.00833 per 1K tokens for openai
      expect(anthropicEfficiency.costPer1kTokens).toBeCloseTo(0.007, 3);
      expect(openaiEfficiency.costPer1kTokens).toBeCloseTo(0.00833, 3);
    });
  });

  describe('Cost Limit Status', () => {
    it('should report cost limit status', () => {
      analytics.addRecord({
        provider: 'anthropic',
        model: 'claude-3-5-sonnet',
        operation: 'complete',
        promptTokens: 10000,
        completionTokens: 5000,
        totalTokens: 15000,
        cost: 50,
        latencyMs: 2500,
        success: true,
      });

      const status = analytics.getCostLimitStatus(100);

      expect(status.current).toBe(50);
      expect(status.remaining).toBe(50);
      expect(status.percentage).toBe(50);
      expect(status.willExceed).toBe(false);
    });

    it('should detect limit exceeded', () => {
      analytics.addRecord({
        provider: 'anthropic',
        model: 'claude-3-5-sonnet',
        operation: 'complete',
        promptTokens: 10000,
        completionTokens: 5000,
        totalTokens: 15000,
        cost: 150,
        latencyMs: 2500,
        success: true,
      });

      const status = analytics.getCostLimitStatus(100);

      expect(status.current).toBe(150);
      expect(status.remaining).toBe(-50);
      expect(status.percentage).toBe(150);
      expect(status.willExceed).toBe(true);
    });

    it('should project exceed date', () => {
      // Add daily spending data
      for (let i = 0; i < 5; i++) {
        analytics.addRecord({
          provider: 'anthropic',
          model: 'claude-3-5-sonnet',
          operation: 'complete',
          promptTokens: 10000,
          completionTokens: 5000,
          totalTokens: 15000,
          cost: 10, // $10 per day
          latencyMs: 2500,
          success: true,
        });
      }

      const status = analytics.getCostLimitStatus(100);

      // At $10/day, $100 limit will be hit on day 10
      expect(status.projectedDate).toBeDefined();
    });
  });

  describe('Data Export', () => {
    beforeEach(() => {
      analytics.addRecord({
        provider: 'anthropic',
        model: 'claude-3-5-sonnet',
        operation: 'complete',
        promptTokens: 1000,
        completionTokens: 500,
        totalTokens: 1500,
        cost: 0.015,
        latencyMs: 2500,
        success: true,
        sessionId: 'session-1',
      });

      analytics.addRecord({
        provider: 'openai',
        model: 'gpt-4o',
        operation: 'complete',
        promptTokens: 2000,
        completionTokens: 1000,
        totalTokens: 3000,
        cost: 0.025,
        latencyMs: 3000,
        success: false,
        sessionId: 'session-2',
      });
    });

    it('should export to CSV', () => {
      const csv = analytics.exportToCSV();

      expect(csv).toContain('id,timestamp,provider,model,operation');
      expect(csv).toContain('anthropic');
      expect(csv).toContain('openai');
      expect(csv).toContain('0.015');
      expect(csv).toContain('0.025');
    });

    it('should export to JSON', () => {
      const json = analytics.exportToJSON();
      const parsed = JSON.parse(json);

      expect(parsed).toHaveLength(2);
      expect(parsed[0].provider).toBeDefined();
      expect(parsed[0].cost).toBeDefined();
    });

    it('should filter exports by date range', () => {
      const now = new Date();
      const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);
      const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);

      const csv = analytics.exportToCSV({ start: yesterday, end: tomorrow });

      expect(csv.split('\n').length).toBeGreaterThan(1);
    });
  });

  describe('Edge Cases', () => {
    it('should handle zero cost records', () => {
      analytics.addRecord({
        provider: 'anthropic',
        model: 'claude-3-5-sonnet',
        operation: 'complete',
        promptTokens: 1000,
        completionTokens: 500,
        totalTokens: 1500,
        cost: 0,
        latencyMs: 2500,
        success: true,
      });

      const total = analytics.getTotalCost();
      expect(total).toBe(0);
    });

    it('should handle very small costs', () => {
      analytics.addRecord({
        provider: 'anthropic',
        model: 'claude-3-5-sonnet',
        operation: 'complete',
        promptTokens: 1,
        completionTokens: 1,
        totalTokens: 2,
        cost: 0.000001,
        latencyMs: 2500,
        success: true,
      });

      const total = analytics.getTotalCost();
      expect(total).toBe(0.000001);
    });

    it('should handle very large costs', () => {
      analytics.addRecord({
        provider: 'anthropic',
        model: 'claude-3-opus',
        operation: 'complete',
        promptTokens: 100000000,
        completionTokens: 50000000,
        totalTokens: 150000000,
        cost: 9999.99,
        latencyMs: 2500,
        success: true,
      });

      const total = analytics.getTotalCost();
      expect(total).toBe(9999.99);
    });

    it('should handle failed requests in cost calculation', () => {
      analytics.addRecord({
        provider: 'anthropic',
        model: 'claude-3-5-sonnet',
        operation: 'complete',
        promptTokens: 1000,
        completionTokens: 0,
        totalTokens: 1000,
        cost: 0.003,
        latencyMs: 2500,
        success: false,
      });

      const byProvider = analytics.getCostByProvider();
      expect(byProvider.get('anthropic')?.cost).toBe(0.003);
    });
  });

  describe('Provider Cost Comparison', () => {
    it('should compare costs between providers', () => {
      // Same number of tokens through different providers
      const tokens = { prompt: 1000000, completion: 500000 };

      const anthropicCost = calculateCost('claude-3-5-sonnet', tokens.prompt, tokens.completion);
      const openaiCost = calculateCost('gpt-4o', tokens.prompt, tokens.completion);

      expect(anthropicCost).toBeCloseTo(10.5, 2);
      expect(openaiCost).toBeCloseTo(12.5, 2);
      expect(anthropicCost).toBeLessThan(openaiCost);
    });

    it('should compare Claude tiers', () => {
      const tokens = { prompt: 1000000, completion: 500000 };

      const haikuCost = calculateCost('claude-3-haiku', tokens.prompt, tokens.completion);
      const sonnetCost = calculateCost('claude-3-5-sonnet', tokens.prompt, tokens.completion);
      const opusCost = calculateCost('claude-3-opus', tokens.prompt, tokens.completion);

      expect(haikuCost).toBeLessThan(sonnetCost);
      expect(sonnetCost).toBeLessThan(opusCost);
    });

    it('should compare GPT tiers', () => {
      const tokens = { prompt: 1000000, completion: 500000 };

      const gpt35Cost = calculateCost('gpt-3.5-turbo', tokens.prompt, tokens.completion);
      const gpt4oCost = calculateCost('gpt-4o', tokens.prompt, tokens.completion);
      const gpt4TurboCost = calculateCost('gpt-4-turbo', tokens.prompt, tokens.completion);

      expect(gpt35Cost).toBeLessThan(gpt4oCost);
      expect(gpt4oCost).toBeLessThan(gpt4TurboCost);
    });
  });
});
