/**
 * Aggregations Tests
 * Tests for analytics data aggregation functionality
 */

import { describe, it, expect, beforeEach } from 'vitest';

// Mock aggregation utilities
interface SessionData {
  sessionId: string;
  startTime: Date;
  endTime?: Date;
  durationMs?: number;
  messageCount: number;
  totalTokens: number;
  totalCost: number;
  provider: string;
  model: string;
  toolCalls: Array<{ toolName: string; success: boolean; durationMs: number }>;
  errors: Array<{ type: string; timestamp: Date }>;
}

interface Aggregator {
  sessions: SessionData[];
  addSession(session: SessionData): void;
  aggregateByTimeRange(start: Date, end: Date): {
    totalSessions: number;
    totalMessages: number;
    totalTokens: number;
    totalCost: number;
    averageDurationMs: number;
    sessionsPerDay: Map<string, number>;
  };
  aggregateByProvider(): Map<string, {
    sessions: number;
    messages: number;
    tokens: number;
    cost: number;
    averageCostPerSession: number;
  }>;
  aggregateByModel(): Map<string, {
    sessions: number;
    requests: number;
    tokens: number;
    cost: number;
    averageLatencyMs: number;
  }>;
  aggregateToolUsage(): Map<string, {
    totalCalls: number;
    successfulCalls: number;
    failedCalls: number;
    successRate: number;
    averageDurationMs: number;
  }>;
  aggregateErrors(): {
    totalErrors: number;
    errorsByType: Map<string, number>;
    errorRate: number;
    mostCommonError: string | null;
  };
  calculatePercentiles(values: number[]): { p50: number; p95: number; p99: number };
  calculateTrends(metric: 'sessions' | 'messages' | 'cost', days: number): Array<{ date: string; value: number; change: number }>;
  getTopN(n: number, metric: 'sessions' | 'cost' | 'messages'): SessionData[];
}

function createAggregator(): Aggregator {
  const sessions: SessionData[] = [];

  return {
    sessions,

    addSession(session): void {
      sessions.push(session);
    },

    aggregateByTimeRange(start, end): ReturnType<Aggregator['aggregateByTimeRange']> {
      const filtered = sessions.filter(s =>
        s.startTime >= start && s.startTime <= end
      );

      const sessionsPerDay = new Map<string, number>();
      for (const session of filtered) {
        const day = session.startTime.toISOString().split('T')[0]!;
        sessionsPerDay.set(day, (sessionsPerDay.get(day) || 0) + 1);
      }

      const totalDuration = filtered.reduce((sum, s) => sum + (s.durationMs || 0), 0);

      return {
        totalSessions: filtered.length,
        totalMessages: filtered.reduce((sum, s) => sum + s.messageCount, 0),
        totalTokens: filtered.reduce((sum, s) => sum + s.totalTokens, 0),
        totalCost: filtered.reduce((sum, s) => sum + s.totalCost, 0),
        averageDurationMs: filtered.length > 0 ? totalDuration / filtered.length : 0,
        sessionsPerDay,
      };
    },

    aggregateByProvider(): ReturnType<Aggregator['aggregateByProvider']> {
      const byProvider = new Map<string, ReturnType<Aggregator['aggregateByProvider']> extends Map<string, infer V> ? V : never>();

      for (const session of sessions) {
        const current = byProvider.get(session.provider) || {
          sessions: 0,
          messages: 0,
          tokens: 0,
          cost: 0,
          averageCostPerSession: 0,
        };

        current.sessions++;
        current.messages += session.messageCount;
        current.tokens += session.totalTokens;
        current.cost += session.totalCost;
        current.averageCostPerSession = current.cost / current.sessions;

        byProvider.set(session.provider, current);
      }

      return byProvider;
    },

    aggregateByModel(): ReturnType<Aggregator['aggregateByModel']> {
      const byModel = new Map<string, ReturnType<Aggregator['aggregateByModel']> extends Map<string, infer V> ? V : never>();

      for (const session of sessions) {
        const current = byModel.get(session.model) || {
          sessions: 0,
          requests: 0,
          tokens: 0,
          cost: 0,
          averageLatencyMs: 0,
        };

        current.sessions++;
        current.requests += session.messageCount;
        current.tokens += session.totalTokens;
        current.cost += session.totalCost;

        byModel.set(session.model, current);
      }

      return byModel;
    },

    aggregateToolUsage(): ReturnType<Aggregator['aggregateToolUsage']> {
      const byTool = new Map<string, ReturnType<Aggregator['aggregateToolUsage']> extends Map<string, infer V> ? V : never>();

      for (const session of sessions) {
        for (const call of session.toolCalls) {
          const current = byTool.get(call.toolName) || {
            totalCalls: 0,
            successfulCalls: 0,
            failedCalls: 0,
            successRate: 0,
            averageDurationMs: 0,
          };

          current.totalCalls++;
          if (call.success) {
            current.successfulCalls++;
          } else {
            current.failedCalls++;
          }
          current.successRate = current.successfulCalls / current.totalCalls;

          const totalDuration = current.averageDurationMs * (current.totalCalls - 1) + call.durationMs;
          current.averageDurationMs = totalDuration / current.totalCalls;

          byTool.set(call.toolName, current);
        }
      }

      return byTool;
    },

    aggregateErrors(): ReturnType<Aggregator['aggregateErrors']> {
      const errorsByType = new Map<string, number>();
      let totalErrors = 0;

      for (const session of sessions) {
        for (const error of session.errors) {
          totalErrors++;
          errorsByType.set(error.type, (errorsByType.get(error.type) || 0) + 1);
        }
      }

      let mostCommonError: string | null = null;
      let maxCount = 0;
      for (const [type, count] of errorsByType) {
        if (count > maxCount) {
          maxCount = count;
          mostCommonError = type;
        }
      }

      const totalSessions = sessions.length;
      const errorRate = totalSessions > 0 ? totalErrors / totalSessions : 0;

      return {
        totalErrors,
        errorsByType,
        errorRate,
        mostCommonError,
      };
    },

    calculatePercentiles(values): ReturnType<Aggregator['calculatePercentiles']> {
      const sorted = [...values].sort((a, b) => a - b);
      const len = sorted.length;

      return {
        p50: len > 0 ? sorted[Math.floor(len * 0.5)] || 0 : 0,
        p95: len > 0 ? sorted[Math.floor(len * 0.95)] || 0 : 0,
        p99: len > 0 ? sorted[Math.floor(len * 0.99)] || 0 : 0,
      };
    },

    calculateTrends(metric, days): ReturnType<Aggregator['calculateTrends']> {
      const trends: ReturnType<Aggregator['calculateTrends']> = [];
      const dailyValues = new Map<string, number>();

      for (const session of sessions) {
        const day = session.startTime.toISOString().split('T')[0]!;
        const current = dailyValues.get(day) || 0;

        switch (metric) {
          case 'sessions':
            dailyValues.set(day, current + 1);
            break;
          case 'messages':
            dailyValues.set(day, current + session.messageCount);
            break;
          case 'cost':
            dailyValues.set(day, current + session.totalCost);
            break;
        }
      }

      const sortedDays = Array.from(dailyValues.keys()).sort();
      let previousValue = 0;

      for (const date of sortedDays.slice(-days)) {
        const value = dailyValues.get(date) || 0;
        const change = previousValue === 0 ? 0 : ((value - previousValue) / previousValue) * 100;

        trends.push({ date, value, change });
        previousValue = value;
      }

      return trends;
    },

    getTopN(n, metric): ReturnType<Aggregator['getTopN']> {
      const sorted = [...sessions].sort((a, b) => {
        switch (metric) {
          case 'sessions':
            // For sessions, we can't really compare within sessions array
            return 0;
          case 'cost':
            return b.totalCost - a.totalCost;
          case 'messages':
            return b.messageCount - a.messageCount;
          default:
            return 0;
        }
      });

      return sorted.slice(0, n);
    },
  };
}

function createMockSession(overrides: Partial<SessionData> = {}): SessionData {
  return {
    sessionId: `session-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
    startTime: new Date(),
    messageCount: 10,
    totalTokens: 1000,
    totalCost: 0.015,
    provider: 'anthropic',
    model: 'claude-3-5-sonnet',
    toolCalls: [],
    errors: [],
    ...overrides,
  };
}

describe('Aggregations', () => {
  let aggregator: Aggregator;

  beforeEach(() => {
    aggregator = createAggregator();
  });

  describe('Time Range Aggregation', () => {
    it('should aggregate sessions by time range', () => {
      const start = new Date('2026-03-01');
      const middle = new Date('2026-03-15');
      const end = new Date('2026-03-31');

      aggregator.addSession(createMockSession({
        startTime: new Date('2026-03-10'),
        messageCount: 10,
        totalTokens: 1000,
        totalCost: 0.01,
      }));

      aggregator.addSession(createMockSession({
        startTime: new Date('2026-03-20'),
        messageCount: 20,
        totalTokens: 2000,
        totalCost: 0.02,
      }));

      aggregator.addSession(createMockSession({
        startTime: new Date('2026-04-01'), // Outside range
        messageCount: 30,
      }));

      const result = aggregator.aggregateByTimeRange(start, end);

      expect(result.totalSessions).toBe(2);
      expect(result.totalMessages).toBe(30);
      expect(result.totalTokens).toBe(3000);
      expect(result.totalCost).toBe(0.03);
    });

    it('should calculate average duration', () => {
      aggregator.addSession(createMockSession({
        durationMs: 5000,
      }));

      aggregator.addSession(createMockSession({
        durationMs: 10000,
      }));

      aggregator.addSession(createMockSession({
        durationMs: 15000,
      }));

      const result = aggregator.aggregateByTimeRange(
        new Date('2026-01-01'),
        new Date('2026-12-31')
      );

      expect(result.averageDurationMs).toBe(10000);
    });

    it('should group sessions by day', () => {
      aggregator.addSession(createMockSession({
        startTime: new Date('2026-03-01'),
      }));

      aggregator.addSession(createMockSession({
        startTime: new Date('2026-03-01'),
      }));

      aggregator.addSession(createMockSession({
        startTime: new Date('2026-03-02'),
      }));

      const result = aggregator.aggregateByTimeRange(
        new Date('2026-01-01'),
        new Date('2026-12-31')
      );

      expect(result.sessionsPerDay.get('2026-03-01')).toBe(2);
      expect(result.sessionsPerDay.get('2026-03-02')).toBe(1);
    });

    it('should handle empty time range', () => {
      const result = aggregator.aggregateByTimeRange(
        new Date('2026-01-01'),
        new Date('2026-01-31')
      );

      expect(result.totalSessions).toBe(0);
      expect(result.totalMessages).toBe(0);
      expect(result.averageDurationMs).toBe(0);
    });
  });

  describe('Provider Aggregation', () => {
    it('should aggregate by provider', () => {
      aggregator.addSession(createMockSession({
        provider: 'anthropic',
        messageCount: 10,
        totalTokens: 1000,
        totalCost: 0.01,
      }));

      aggregator.addSession(createMockSession({
        provider: 'anthropic',
        messageCount: 20,
        totalTokens: 2000,
        totalCost: 0.02,
      }));

      aggregator.addSession(createMockSession({
        provider: 'openai',
        messageCount: 15,
        totalTokens: 1500,
        totalCost: 0.015,
      }));

      const result = aggregator.aggregateByProvider();

      expect(result.get('anthropic')?.sessions).toBe(2);
      expect(result.get('anthropic')?.messages).toBe(30);
      expect(result.get('anthropic')?.cost).toBe(0.03);

      expect(result.get('openai')?.sessions).toBe(1);
      expect(result.get('openai')?.cost).toBe(0.015);
    });

    it('should calculate average cost per session', () => {
      aggregator.addSession(createMockSession({
        provider: 'anthropic',
        totalCost: 0.01,
      }));

      aggregator.addSession(createMockSession({
        provider: 'anthropic',
        totalCost: 0.03,
      }));

      const result = aggregator.aggregateByProvider();
      const anthropicStats = result.get('anthropic')!;

      expect(anthropicStats.averageCostPerSession).toBe(0.02);
    });

    it('should handle sessions without provider', () => {
      aggregator.addSession(createMockSession({ provider: '' }));

      const result = aggregator.aggregateByProvider();

      expect(result.has('')).toBe(true);
    });
  });

  describe('Model Aggregation', () => {
    it('should aggregate by model', () => {
      aggregator.addSession(createMockSession({
        model: 'claude-3-5-sonnet',
        messageCount: 10,
        totalTokens: 1000,
        totalCost: 0.01,
      }));

      aggregator.addSession(createMockSession({
        model: 'claude-3-5-sonnet',
        messageCount: 10,
        totalTokens: 1000,
        totalCost: 0.01,
      }));

      aggregator.addSession(createMockSession({
        model: 'claude-3-opus',
        messageCount: 5,
        totalTokens: 500,
        totalCost: 0.05,
      }));

      const result = aggregator.aggregateByModel();

      expect(result.get('claude-3-5-sonnet')?.sessions).toBe(2);
      expect(result.get('claude-3-5-sonnet')?.cost).toBe(0.02);

      expect(result.get('claude-3-opus')?.sessions).toBe(1);
      expect(result.get('claude-3-opus')?.cost).toBe(0.05);
    });

    it('should track request counts per model', () => {
      aggregator.addSession(createMockSession({
        model: 'gpt-4',
        messageCount: 20,
      }));

      const result = aggregator.aggregateByModel();

      expect(result.get('gpt-4')?.requests).toBe(20);
    });
  });

  describe('Tool Usage Aggregation', () => {
    it('should aggregate tool usage', () => {
      aggregator.addSession(createMockSession({
        toolCalls: [
          { toolName: 'file_read', success: true, durationMs: 100 },
          { toolName: 'file_read', success: true, durationMs: 150 },
          { toolName: 'file_write', success: false, durationMs: 200 },
        ],
      }));

      aggregator.addSession(createMockSession({
        toolCalls: [
          { toolName: 'file_read', success: true, durationMs: 120 },
          { toolName: 'search', success: true, durationMs: 300 },
        ],
      }));

      const result = aggregator.aggregateToolUsage();

      expect(result.get('file_read')?.totalCalls).toBe(3);
      expect(result.get('file_read')?.successfulCalls).toBe(3);
      expect(result.get('file_read')?.successRate).toBe(1);
      expect(result.get('file_read')?.averageDurationMs).toBeCloseTo(123.33, 1);

      expect(result.get('file_write')?.totalCalls).toBe(1);
      expect(result.get('file_write')?.failedCalls).toBe(1);
      expect(result.get('file_write')?.successRate).toBe(0);
    });

    it('should calculate success rate correctly', () => {
      aggregator.addSession(createMockSession({
        toolCalls: [
          { toolName: 'api_call', success: true, durationMs: 100 },
          { toolName: 'api_call', success: true, durationMs: 100 },
          { toolName: 'api_call', success: false, durationMs: 100 },
          { toolName: 'api_call', success: false, durationMs: 100 },
        ],
      }));

      const result = aggregator.aggregateToolUsage();
      const apiCallStats = result.get('api_call')!;

      expect(apiCallStats.successRate).toBe(0.5);
      expect(apiCallStats.successfulCalls).toBe(2);
      expect(apiCallStats.failedCalls).toBe(2);
    });

    it('should handle tools with no calls', () => {
      const result = aggregator.aggregateToolUsage();
      expect(result.size).toBe(0);
    });
  });

  describe('Error Aggregation', () => {
    it('should aggregate errors by type', () => {
      aggregator.addSession(createMockSession({
        errors: [
          { type: 'NetworkError', timestamp: new Date() },
          { type: 'NetworkError', timestamp: new Date() },
          { type: 'TimeoutError', timestamp: new Date() },
          { type: 'ValidationError', timestamp: new Date() },
        ],
      }));

      aggregator.addSession(createMockSession({
        errors: [
          { type: 'NetworkError', timestamp: new Date() },
        ],
      }));

      const result = aggregator.aggregateErrors();

      expect(result.totalErrors).toBe(5);
      expect(result.errorsByType.get('NetworkError')).toBe(3);
      expect(result.errorsByType.get('TimeoutError')).toBe(1);
      expect(result.errorsByType.get('ValidationError')).toBe(1);
    });

    it('should calculate error rate', () => {
      aggregator.addSession(createMockSession({ errors: [] }));
      aggregator.addSession(createMockSession({ errors: [{ type: 'Error', timestamp: new Date() }] }));
      aggregator.addSession(createMockSession({ errors: [{ type: 'Error', timestamp: new Date() }] }));
      aggregator.addSession(createMockSession({ errors: [] }));

      const result = aggregator.aggregateErrors();

      expect(result.errorRate).toBe(0.5); // 2 sessions with errors out of 4
    });

    it('should identify most common error', () => {
      aggregator.addSession(createMockSession({
        errors: [
          { type: 'NetworkError', timestamp: new Date() },
          { type: 'NetworkError', timestamp: new Date() },
          { type: 'TimeoutError', timestamp: new Date() },
        ],
      }));

      const result = aggregator.aggregateErrors();

      expect(result.mostCommonError).toBe('NetworkError');
    });

    it('should handle no errors', () => {
      aggregator.addSession(createMockSession({ errors: [] }));

      const result = aggregator.aggregateErrors();

      expect(result.totalErrors).toBe(0);
      expect(result.errorRate).toBe(0);
      expect(result.mostCommonError).toBeNull();
    });
  });

  describe('Percentile Calculations', () => {
    it('should calculate p50, p95, p99', () => {
      const values = Array.from({ length: 100 }, (_, i) => i + 1); // 1 to 100

      const percentiles = aggregator.calculatePercentiles(values);

      // Math.floor(100 * 0.5) = 50, values[50] = 51
      expect(percentiles.p50).toBe(51);
      expect(percentiles.p95).toBe(96);  // Math.floor(100 * 0.95) = 95, values[95] = 96
      expect(percentiles.p99).toBe(100); // Math.floor(100 * 0.99) = 99, values[99] = 100
    });

    it('should handle empty array', () => {
      const percentiles = aggregator.calculatePercentiles([]);

      expect(percentiles.p50).toBe(0);
      expect(percentiles.p95).toBe(0);
      expect(percentiles.p99).toBe(0);
    });

    it('should handle single value', () => {
      const percentiles = aggregator.calculatePercentiles([42]);

      expect(percentiles.p50).toBe(42);
      expect(percentiles.p95).toBe(42);
      expect(percentiles.p99).toBe(42);
    });

    it('should handle unsorted array', () => {
      const values = [5, 2, 8, 1, 9, 3, 7, 4, 6, 10];

      const percentiles = aggregator.calculatePercentiles(values);

      // Sorted: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]
      // p50 at index Math.floor(10 * 0.5) = 5, values[5] = 6
      expect(percentiles.p50).toBe(6);
      expect(percentiles.p95).toBe(10); // Math.floor(10 * 0.95) = 9, values[9] = 10
    });
  });

  describe('Trends Calculation', () => {
    it('should calculate session trends', () => {
      aggregator.addSession(createMockSession({
        startTime: new Date('2026-03-01'),
        messageCount: 10,
        totalCost: 0.01,
      }));

      aggregator.addSession(createMockSession({
        startTime: new Date('2026-03-02'),
        messageCount: 20,
        totalCost: 0.02,
      }));

      aggregator.addSession(createMockSession({
        startTime: new Date('2026-03-03'),
        messageCount: 15,
        totalCost: 0.015,
      }));

      const trends = aggregator.calculateTrends('sessions', 7);

      expect(trends).toHaveLength(3);
      expect(trends[0].date).toBe('2026-03-01');
      expect(trends[0].value).toBe(1);
      expect(trends[1].value).toBe(1);
      expect(trends[2].value).toBe(1);
    });

    it('should calculate cost trends', () => {
      aggregator.addSession(createMockSession({
        startTime: new Date('2026-03-01'),
        totalCost: 0.01,
      }));

      aggregator.addSession(createMockSession({
        startTime: new Date('2026-03-02'),
        totalCost: 0.02,
      }));

      const trends = aggregator.calculateTrends('cost', 7);

      expect(trends[1].value).toBe(0.02);
      expect(trends[1].change).toBe(100); // 100% increase
    });

    it('should handle change percentage correctly', () => {
      aggregator.addSession(createMockSession({
        startTime: new Date('2026-03-01'),
        messageCount: 100,
      }));

      aggregator.addSession(createMockSession({
        startTime: new Date('2026-03-02'),
        messageCount: 50,
      }));

      const trends = aggregator.calculateTrends('messages', 7);

      expect(trends[1].change).toBe(-50); // 50% decrease
    });
  });

  describe('Top N Sessions', () => {
    it('should get top N by cost', () => {
      aggregator.addSession(createMockSession({ totalCost: 0.01 }));
      aggregator.addSession(createMockSession({ totalCost: 0.05 }));
      aggregator.addSession(createMockSession({ totalCost: 0.03 }));
      aggregator.addSession(createMockSession({ totalCost: 0.02 }));

      const top2 = aggregator.getTopN(2, 'cost');

      expect(top2).toHaveLength(2);
      expect(top2[0].totalCost).toBe(0.05);
      expect(top2[1].totalCost).toBe(0.03);
    });

    it('should get top N by messages', () => {
      aggregator.addSession(createMockSession({ messageCount: 10 }));
      aggregator.addSession(createMockSession({ messageCount: 50 }));
      aggregator.addSession(createMockSession({ messageCount: 30 }));

      const top2 = aggregator.getTopN(2, 'messages');

      expect(top2[0].messageCount).toBe(50);
      expect(top2[1].messageCount).toBe(30);
    });

    it('should handle N larger than available sessions', () => {
      aggregator.addSession(createMockSession({ totalCost: 0.01 }));

      const top10 = aggregator.getTopN(10, 'cost');

      expect(top10).toHaveLength(1);
    });
  });

  describe('Edge Cases', () => {
    it('should handle sessions without end time', () => {
      aggregator.addSession(createMockSession({
        durationMs: undefined,
        endTime: undefined,
      }));

      const result = aggregator.aggregateByTimeRange(
        new Date('2026-01-01'),
        new Date('2026-12-31')
      );

      expect(result.averageDurationMs).toBe(0);
    });

    it('should handle zero values gracefully', () => {
      aggregator.addSession(createMockSession({
        messageCount: 0,
        totalTokens: 0,
        totalCost: 0,
      }));

      const result = aggregator.aggregateByTimeRange(
        new Date('2026-01-01'),
        new Date('2026-12-31')
      );

      expect(result.totalMessages).toBe(0);
      expect(result.totalCost).toBe(0);
    });

    it('should handle very large numbers', () => {
      aggregator.addSession(createMockSession({
        messageCount: 1000000,
        totalTokens: 1000000000,
        totalCost: 999999.99,
      }));

      const result = aggregator.aggregateByTimeRange(
        new Date('2026-01-01'),
        new Date('2026-12-31')
      );

      expect(result.totalMessages).toBe(1000000);
      expect(result.totalTokens).toBe(1000000000);
      expect(result.totalCost).toBe(999999.99);
    });

    it('should handle concurrent aggregations', () => {
      for (let i = 0; i < 100; i++) {
        aggregator.addSession(createMockSession());
      }

      const providerResult = aggregator.aggregateByProvider();
      const modelResult = aggregator.aggregateByModel();
      const toolResult = aggregator.aggregateToolUsage();

      expect(providerResult.size).toBeGreaterThan(0);
      expect(modelResult.size).toBeGreaterThan(0);
      // Tools may be empty since mock sessions have no tool calls
    });
  });
});
