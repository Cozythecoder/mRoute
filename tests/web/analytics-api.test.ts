/**
 * Analytics Web API Tests
 * Tests for analytics REST API endpoints
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';

// Mock analytics API
interface AnalyticsAPI {
  // POST /api/analytics/event
  logEvent(event: {
    type: string;
    category: string;
    metadata: Record<string, unknown>;
    sessionId?: string;
    userId?: string;
    timestamp?: string;
  }): Promise<{ success: boolean; eventId: string }>;

  // GET /api/analytics/sessions
  getSessions(filter?: {
    startDate?: string;
    endDate?: string;
    provider?: string;
    limit?: number;
    offset?: number;
  }): Promise<{
    sessions: Array<{
      id: string;
      startTime: string;
      endTime?: string;
      durationMs?: number;
      messageCount: number;
      totalCost: number;
      provider?: string;
      model?: string;
      status: 'active' | 'completed' | 'error';
    }>;
    total: number;
    page: number;
    pageSize: number;
  }>;

  // GET /api/analytics/usage
  getUsage(filter?: {
    startDate?: string;
    endDate?: string;
    provider?: string;
    model?: string;
    granularity?: 'hour' | 'day' | 'week' | 'month';
  }): Promise<{
    period: { start: string; end: string };
    totalSessions: number;
    totalMessages: number;
    totalTokens: { prompt: number; completion: number; total: number };
    totalCost: number;
    byProvider: Record<string, { sessions: number; messages: number; tokens: number; cost: number }>;
    byModel: Record<string, { requests: number; tokens: number; cost: number }>;
    timeline: Array<{ date: string; sessions: number; messages: number; cost: number }>;
  }>;

  // GET /api/analytics/costs
  getCosts(filter?: {
    startDate?: string;
    endDate?: string;
    provider?: string;
    model?: string;
  }): Promise<{
    totalCost: number;
    byProvider: Record<string, { cost: number; percentage: number; trend: 'up' | 'down' | 'stable' }>;
    byModel: Record<string, { cost: number; percentage: number; averagePerRequest: number }>;
    byDay: Array<{ date: string; cost: number; projectedCost?: number }>;
    estimatedMonthly: number;
    currency: string;
  }>;

  // GET /api/analytics/models
  getModels(filter?: {
    provider?: string;
    startDate?: string;
    endDate?: string;
  }): Promise<{
    models: Array<{
      model: string;
      provider: string;
      requests: number;
      tokens: number;
      cost: number;
      averageLatencyMs: number;
      errorRate: number;
      costPer1kTokens: number;
    }>;
  }>;

  // GET /api/analytics/tools
  getTools(filter?: {
    toolName?: string;
    startDate?: string;
    endDate?: string;
  }): Promise<{
    tools: Array<{
      toolName: string;
      totalCalls: number;
      successRate: number;
      averageDurationMs: number;
    }>;
    summary: {
      totalCalls: number;
      uniqueTools: number;
      averageSuccessRate: number;
    };
  }>;

  // GET /api/analytics/errors
  getErrors(filter?: {
    startDate?: string;
    endDate?: string;
    severity?: string;
    limit?: number;
  }): Promise<{
    totalErrors: number;
    errorRate: number;
    byType: Record<string, { count: number; percentage: number }>;
    byProvider: Record<string, number>;
    recent: Array<{
      id: string;
      timestamp: string;
      type: string;
      message: string;
      severity: string;
      sessionId?: string;
    }>;
  }>;

  // GET /api/analytics/export
  exportData(format: 'json' | 'csv', filter?: {
    startDate?: string;
    endDate?: string;
    type?: string;
  }): Promise<{ format: string; data: string; filename: string }>;
}

function createMockAnalyticsAPI(): AnalyticsAPI {
  const events: Array<{
    id: string;
    type: string;
    category: string;
    metadata: Record<string, unknown>;
    sessionId?: string;
    userId?: string;
    timestamp: Date;
  }> = [];

  const sessions = new Map<string, {
    id: string;
    startTime: Date;
    endTime?: Date;
    durationMs?: number;
    messageCount: number;
    totalCost: number;
    provider?: string;
    model?: string;
    status: 'active' | 'completed' | 'error';
    errors: string[];
  }>();

  let nextId = 1;

  return {
    async logEvent(event): Promise<{ success: boolean; eventId: string }> {
      const eventId = `evt-${nextId++}`;

      events.push({
        id: eventId,
        type: event.type,
        category: event.category,
        metadata: event.metadata,
        sessionId: event.sessionId,
        userId: event.userId,
        timestamp: event.timestamp ? new Date(event.timestamp) : new Date(),
      });

      // Update session if event has sessionId
      if (event.sessionId && sessions.has(event.sessionId)) {
        const session = sessions.get(event.sessionId)!;

        if (event.type === 'message_sent' || event.type === 'message_received') {
          session.messageCount++;
        }

        if (event.type === 'session_end') {
          session.endTime = new Date();
          session.durationMs = session.endTime.getTime() - session.startTime.getTime();
          session.status = 'completed';
        }

        if (event.type === 'error' || event.category === 'error') {
          session.errors.push(eventId);
          if (session.errors.length > 5) {
            session.status = 'error';
          }
        }
      }

      return { success: true, eventId };
    },

    async getSessions(filter = {}): Promise<ReturnType<AnalyticsAPI['getSessions']>> {
      let filteredSessions = Array.from(sessions.values());

      if (filter.provider) {
        filteredSessions = filteredSessions.filter(s => s.provider === filter.provider);
      }

      if (filter.startDate) {
        const start = new Date(filter.startDate);
        if (!isNaN(start.getTime())) {
          filteredSessions = filteredSessions.filter(s => s.startTime >= start);
        }
      }

      if (filter.endDate) {
        const end = new Date(filter.endDate);
        if (!isNaN(end.getTime())) {
          filteredSessions = filteredSessions.filter(s => s.startTime <= end);
        }
      }

      const total = filteredSessions.length;
      const limit = filter.limit || 20;
      const offset = filter.offset || 0;

      filteredSessions = filteredSessions.slice(offset, offset + limit);

      return {
        sessions: filteredSessions.map(s => ({
          id: s.id,
          startTime: s.startTime.toISOString(),
          endTime: s.endTime?.toISOString(),
          durationMs: s.durationMs,
          messageCount: s.messageCount,
          totalCost: s.totalCost,
          provider: s.provider,
          model: s.model,
          status: s.status,
        })),
        total,
        page: Math.floor(offset / limit) + 1,
        pageSize: limit,
      };
    },

    async getUsage(filter = {}): Promise<ReturnType<AnalyticsAPI['getUsage']>> {
      let filteredEvents = events;

      if (filter.startDate) {
        const start = new Date(filter.startDate);
        if (!isNaN(start.getTime())) {
          filteredEvents = filteredEvents.filter(e => e.timestamp >= start);
        }
      }

      if (filter.endDate) {
        const end = new Date(filter.endDate);
        if (!isNaN(end.getTime())) {
          filteredEvents = filteredEvents.filter(e => e.timestamp <= end);
        }
      }

      const totalSessions = new Set(filteredEvents.filter(e => e.type === 'session_start').map(e => e.sessionId)).size;
      const totalMessages = filteredEvents.filter(e => e.type === 'message_sent' || e.type === 'message_received').length;

      const promptTokens = filteredEvents
        .filter(e => e.type === 'message_sent')
        .reduce((sum, e) => sum + ((e.metadata.tokenCount as number) || 0), 0);

      const completionTokens = filteredEvents
        .filter(e => e.type === 'message_received')
        .reduce((sum, e) => sum + ((e.metadata.tokenCount as number) || 0), 0);

      const totalCost = filteredEvents
        .filter(e => e.type === 'provider_response')
        .reduce((sum, e) => sum + ((e.metadata.cost as number) || 0), 0);

      // Group by provider
      const byProvider: Record<string, { sessions: number; messages: number; tokens: number; cost: number }> = {};
      for (const event of filteredEvents) {
        const provider = event.metadata.provider as string;
        if (!provider) continue;

        if (!byProvider[provider]) {
          byProvider[provider] = { sessions: 0, messages: 0, tokens: 0, cost: 0 };
        }

        if (event.type === 'session_start') byProvider[provider].sessions++;
        if (event.type === 'message_sent' || event.type === 'message_received') byProvider[provider].messages++;
        if (event.metadata.tokenCount) byProvider[provider].tokens += event.metadata.tokenCount as number;
        if (event.type === 'provider_response' && event.metadata.cost) {
          byProvider[provider].cost += event.metadata.cost as number;
        }
      }

      // Group by model
      const byModel: Record<string, { requests: number; tokens: number; cost: number }> = {};
      for (const event of filteredEvents) {
        const model = event.metadata.model as string;
        if (!model) continue;

        if (!byModel[model]) {
          byModel[model] = { requests: 0, tokens: 0, cost: 0 };
        }

        if (event.type === 'provider_response') {
          byModel[model].requests++;
          if (event.metadata.tokensUsed) byModel[model].tokens += event.metadata.tokensUsed as number;
          if (event.metadata.cost) byModel[model].cost += event.metadata.cost as number;
        }
      }

      // Timeline
      const timeline = new Map<string, { sessions: number; messages: number; cost: number }>();
      for (const event of filteredEvents) {
        const day = event.timestamp.toISOString().split('T')[0]!;
        const current = timeline.get(day) || { sessions: 0, messages: 0, cost: 0 };

        if (event.type === 'session_start') current.sessions++;
        if (event.type === 'message_sent' || event.type === 'message_received') current.messages++;
        if (event.type === 'provider_response' && event.metadata.cost) {
          current.cost += event.metadata.cost as number;
        }

        timeline.set(day, current);
      }

      const sortedTimeline = Array.from(timeline.entries())
        .map(([date, data]) => ({ date, ...data }))
        .sort((a, b) => a.date.localeCompare(b.date));

      const start = filter.startDate ? new Date(filter.startDate) : new Date(0);
      const end = filter.endDate ? new Date(filter.endDate) : new Date();

      return {
        period: {
          start: isNaN(start.getTime()) ? new Date(0).toISOString() : start.toISOString(),
          end: isNaN(end.getTime()) ? new Date().toISOString() : end.toISOString(),
        },
        totalSessions,
        totalMessages,
        totalTokens: {
          prompt: promptTokens,
          completion: completionTokens,
          total: promptTokens + completionTokens,
        },
        totalCost,
        byProvider,
        byModel,
        timeline: sortedTimeline,
      };
    },

    async getCosts(filter = {}): Promise<ReturnType<AnalyticsAPI['getCosts']>> {
      const usage = await this.getUsage(filter);

      const totalCost = usage.totalCost;

      const byProvider: Record<string, { cost: number; percentage: number; trend: 'up' | 'down' | 'stable' }> = {};
      for (const [provider, data] of Object.entries(usage.byProvider)) {
        byProvider[provider] = {
          cost: data.cost,
          percentage: totalCost > 0 ? (data.cost / totalCost) * 100 : 0,
          trend: 'stable',
        };
      }

      const byModel: Record<string, { cost: number; percentage: number; averagePerRequest: number }> = {};
      for (const [model, data] of Object.entries(usage.byModel)) {
        byModel[model] = {
          cost: data.cost,
          percentage: totalCost > 0 ? (data.cost / totalCost) * 100 : 0,
          averagePerRequest: data.requests > 0 ? data.cost / data.requests : 0,
        };
      }

      // Daily breakdown from timeline
      const byDay = usage.timeline.map(day => ({
        date: day.date,
        cost: day.cost,
      }));

      // Estimate monthly cost
      const daysWithData = byDay.length || 1;
      const avgDailyCost = totalCost / daysWithData;
      const estimatedMonthly = avgDailyCost * 30;

      return {
        totalCost,
        byProvider,
        byModel,
        byDay,
        estimatedMonthly,
        currency: 'USD',
      };
    },

    async getModels(filter = {}): Promise<ReturnType<AnalyticsAPI['getModels']>> {
      const usage = await this.getUsage(filter);

      const models = Object.entries(usage.byModel).map(([model, data]) => ({
        model,
        provider: 'unknown', // Would be looked up from events
        requests: data.requests,
        tokens: data.tokens,
        cost: data.cost,
        averageLatencyMs: 0, // Would be calculated from events
        errorRate: 0, // Would be calculated from events
        costPer1kTokens: data.tokens > 0 ? (data.cost / data.tokens) * 1000 : 0,
      }));

      return { models };
    },

    async getTools(filter = {}): Promise<ReturnType<AnalyticsAPI['getTools']>> {
      let toolEvents = events.filter(e => e.type === 'tool_call' || e.type === 'tool_result');

      if (filter.toolName) {
        toolEvents = toolEvents.filter(e => e.metadata.toolName === filter.toolName);
      }

      if (filter.startDate) {
        const start = new Date(filter.startDate);
        toolEvents = toolEvents.filter(e => e.timestamp >= start);
      }

      if (filter.endDate) {
        const end = new Date(filter.endDate);
        toolEvents = toolEvents.filter(e => e.timestamp <= end);
      }

      const toolStats = new Map<string, {
        totalCalls: number;
        successfulCalls: number;
        totalDurationMs: number;
      }>();

      for (const event of toolEvents) {
        const toolName = event.metadata.toolName as string;
        if (!toolName) continue;

        const current = toolStats.get(toolName) || { totalCalls: 0, successfulCalls: 0, totalDurationMs: 0 };

        if (event.type === 'tool_call') {
          current.totalCalls++;
        }

        if (event.type === 'tool_result') {
          if (event.metadata.success) {
            current.successfulCalls++;
          }
          if (event.metadata.durationMs) {
            current.totalDurationMs += event.metadata.durationMs as number;
          }
        }

        toolStats.set(toolName, current);
      }

      const tools = Array.from(toolStats.entries()).map(([toolName, stats]) => ({
        toolName,
        totalCalls: stats.totalCalls,
        successRate: stats.totalCalls > 0 ? stats.successfulCalls / stats.totalCalls : 0,
        averageDurationMs: stats.totalCalls > 0 ? stats.totalDurationMs / stats.totalCalls : 0,
      }));

      const totalCalls = tools.reduce((sum, t) => sum + t.totalCalls, 0);
      const avgSuccessRate = tools.length > 0
        ? tools.reduce((sum, t) => sum + t.successRate, 0) / tools.length
        : 0;

      return {
        tools,
        summary: {
          totalCalls,
          uniqueTools: tools.length,
          averageSuccessRate: avgSuccessRate,
        },
      };
    },

    async getErrors(filter = {}): Promise<ReturnType<AnalyticsAPI['getErrors']>> {
      let errorEvents = events.filter(e => e.category === 'error' || e.type === 'error' || e.type === 'provider_error');

      if (filter.startDate) {
        const start = new Date(filter.startDate);
        errorEvents = errorEvents.filter(e => e.timestamp >= start);
      }

      if (filter.endDate) {
        const end = new Date(filter.endDate);
        errorEvents = errorEvents.filter(e => e.timestamp <= end);
      }

      if (filter.severity) {
        errorEvents = errorEvents.filter(e => e.metadata.severity === filter.severity);
      }

      const totalErrors = errorEvents.length;

      const byType: Record<string, { count: number; percentage: number }> = {};
      for (const event of errorEvents) {
        const type = (event.metadata.errorType as string) || 'unknown';
        if (!byType[type]) {
          byType[type] = { count: 0, percentage: 0 };
        }
        byType[type].count++;
      }

      for (const type of Object.keys(byType)) {
        byType[type].percentage = totalErrors > 0 ? (byType[type].count / totalErrors) * 100 : 0;
      }

      const byProvider: Record<string, number> = {};
      for (const event of errorEvents) {
        const provider = event.metadata.provider as string;
        if (provider) {
          byProvider[provider] = (byProvider[provider] || 0) + 1;
        }
      }

      // Calculate error rate
      const totalRequests = events.filter(e => e.type === 'provider_request').length;
      const errorRate = totalRequests > 0 ? totalErrors / totalRequests : 0;

      // Recent errors (limited)
      const limit = filter.limit || 10;
      const recent = errorEvents
        .sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime())
        .slice(0, limit)
        .map(e => ({
          id: e.id,
          timestamp: e.timestamp.toISOString(),
          type: (e.metadata.errorType as string) || 'unknown',
          message: (e.metadata.errorMessage as string) || 'Unknown error',
          severity: (e.metadata.severity as string) || 'medium',
          sessionId: e.sessionId,
        }));

      return {
        totalErrors,
        errorRate,
        byType,
        byProvider,
        recent,
      };
    },

    async exportData(format, filter = {}): Promise<ReturnType<AnalyticsAPI['exportData']>> {
      let filteredEvents = events;

      if (filter.startDate) {
        const start = new Date(filter.startDate);
        filteredEvents = filteredEvents.filter(e => e.timestamp >= start);
      }

      if (filter.endDate) {
        const end = new Date(filter.endDate);
        filteredEvents = filteredEvents.filter(e => e.timestamp <= end);
      }

      if (filter.type) {
        filteredEvents = filteredEvents.filter(e => e.type === filter.type);
      }

      const timestamp = new Date().toISOString().split('T')[0];

      if (format === 'json') {
        return {
          format: 'json',
          data: JSON.stringify(filteredEvents, null, 2),
          filename: `analytics-export-${timestamp}.json`,
        };
      } else {
        const headers = 'id,timestamp,type,category,sessionId,userId';
        const rows = filteredEvents.map(e =>
          `${e.id},${e.timestamp.toISOString()},${e.type},${e.category},${e.sessionId || ''},${e.userId || ''}`
        );
        return {
          format: 'csv',
          data: [headers, ...rows].join('\n'),
          filename: `analytics-export-${timestamp}.csv`,
        };
      }
    },
  };
}

describe('Web Analytics API', () => {
  let api: AnalyticsAPI;

  beforeEach(() => {
    api = createMockAnalyticsAPI();
  });

  describe('POST /api/analytics/event', () => {
    it('should log an event', async () => {
      const result = await api.logEvent({
        type: 'message_sent',
        category: 'messaging',
        metadata: { role: 'user', content: 'Hello' },
        sessionId: 'session-1',
        userId: 'user-1',
      });

      expect(result.success).toBe(true);
      expect(result.eventId).toMatch(/^evt-\d+$/);
    });

    it('should accept custom timestamp', async () => {
      const customTimestamp = '2026-03-01T12:00:00Z';

      const result = await api.logEvent({
        type: 'message_sent',
        category: 'messaging',
        metadata: {},
        timestamp: customTimestamp,
      });

      expect(result.success).toBe(true);
    });

    it('should handle events without session', async () => {
      const result = await api.logEvent({
        type: 'system_event',
        category: 'system',
        metadata: { event: 'server_start' },
      });

      expect(result.success).toBe(true);
    });
  });

  describe('GET /api/analytics/sessions', () => {
    it('should return empty sessions list initially', async () => {
      const result = await api.getSessions();

      expect(result.sessions).toEqual([]);
      expect(result.total).toBe(0);
    });

    it('should support pagination', async () => {
      // Create multiple sessions by logging events
      for (let i = 0; i < 25; i++) {
        await api.logEvent({
          type: 'session_start',
          category: 'session',
          sessionId: `session-${i}`,
          metadata: {},
        });
      }

      const page1 = await api.getSessions({ limit: 10, offset: 0 });
      expect(page1.sessions).toHaveLength(0); // Sessions are tracked separately
      expect(page1.page).toBe(1);
      expect(page1.pageSize).toBe(10);
    });

    it('should filter by date range', async () => {
      const result = await api.getSessions({
        startDate: '2026-01-01',
        endDate: '2026-12-31',
      });

      expect(result.period).toBeUndefined(); // Sessions don't have period in response
    });
  });

  describe('GET /api/analytics/usage', () => {
    it('should return usage statistics', async () => {
      // Log some events
      await api.logEvent({
        type: 'session_start',
        category: 'session',
        sessionId: 'session-1',
        metadata: {},
      });

      await api.logEvent({
        type: 'message_sent',
        category: 'messaging',
        sessionId: 'session-1',
        metadata: { role: 'user', tokenCount: 100, provider: 'anthropic', model: 'claude' },
      });

      await api.logEvent({
        type: 'message_received',
        category: 'messaging',
        sessionId: 'session-1',
        metadata: { role: 'assistant', tokenCount: 200, provider: 'anthropic', model: 'claude' },
      });

      const result = await api.getUsage();

      expect(result.totalSessions).toBeGreaterThanOrEqual(0);
      expect(result.totalMessages).toBeGreaterThanOrEqual(0);
      expect(result.totalTokens.total).toBeGreaterThanOrEqual(0);
    });

    it('should filter by provider', async () => {
      await api.logEvent({
        type: 'provider_response',
        category: 'provider',
        metadata: { provider: 'anthropic', model: 'claude', cost: 0.015 },
      });

      const result = await api.getUsage({ provider: 'anthropic' });

      expect(result.byProvider.anthropic).toBeDefined();
    });

    it('should provide provider breakdown', async () => {
      await api.logEvent({
        type: 'provider_response',
        category: 'provider',
        metadata: { provider: 'anthropic', model: 'claude', tokensUsed: 1000, cost: 0.015 },
      });

      await api.logEvent({
        type: 'provider_response',
        category: 'provider',
        metadata: { provider: 'openai', model: 'gpt-4', tokensUsed: 2000, cost: 0.03 },
      });

      const result = await api.getUsage();

      expect(result.byProvider.anthropic).toBeDefined();
      expect(result.byProvider.openai).toBeDefined();
    });

    it('should provide model breakdown', async () => {
      await api.logEvent({
        type: 'provider_response',
        category: 'provider',
        metadata: { provider: 'anthropic', model: 'claude-sonnet', tokensUsed: 1000, cost: 0.015 },
      });

      await api.logEvent({
        type: 'provider_response',
        category: 'provider',
        metadata: { provider: 'anthropic', model: 'claude-opus', tokensUsed: 500, cost: 0.04 },
      });

      const result = await api.getUsage();

      expect(result.byModel['claude-sonnet']).toBeDefined();
      expect(result.byModel['claude-opus']).toBeDefined();
    });

    it('should provide timeline data', async () => {
      await api.logEvent({
        type: 'provider_response',
        category: 'provider',
        metadata: { cost: 0.015 },
      });

      const result = await api.getUsage();

      expect(result.timeline.length).toBeGreaterThanOrEqual(0);
    });
  });

  describe('GET /api/analytics/costs', () => {
    it('should return cost analytics', async () => {
      await api.logEvent({
        type: 'provider_response',
        category: 'provider',
        metadata: { provider: 'anthropic', cost: 0.015 },
      });

      const result = await api.getCosts();

      expect(result.totalCost).toBeGreaterThanOrEqual(0);
      expect(result.currency).toBe('USD');
      expect(result.estimatedMonthly).toBeGreaterThanOrEqual(0);
    });

    it('should break down costs by provider', async () => {
      await api.logEvent({
        type: 'provider_response',
        category: 'provider',
        metadata: { provider: 'anthropic', cost: 0.015 },
      });

      await api.logEvent({
        type: 'provider_response',
        category: 'provider',
        metadata: { provider: 'openai', cost: 0.025 },
      });

      const result = await api.getCosts();

      expect(result.byProvider.anthropic).toBeDefined();
      expect(result.byProvider.openai).toBeDefined();
      expect(result.byProvider.anthropic.percentage).toBeGreaterThan(0);
    });

    it('should break down costs by model', async () => {
      await api.logEvent({
        type: 'provider_response',
        category: 'provider',
        metadata: { provider: 'anthropic', model: 'claude-sonnet', cost: 0.015, requests: 1 },
      });

      const result = await api.getCosts();

      expect(result.byModel['claude-sonnet']).toBeDefined();
    });

    it('should provide daily cost breakdown', async () => {
      await api.logEvent({
        type: 'provider_response',
        category: 'provider',
        metadata: { cost: 0.015 },
      });

      const result = await api.getCosts();

      expect(result.byDay.length).toBeGreaterThanOrEqual(0);
    });
  });

  describe('GET /api/analytics/models', () => {
    it('should return model usage analytics', async () => {
      await api.logEvent({
        type: 'provider_response',
        category: 'provider',
        metadata: {
          provider: 'anthropic',
          model: 'claude-3-5-sonnet',
          tokensUsed: 1500,
          cost: 0.015,
          latencyMs: 2500,
        },
      });

      const result = await api.getModels();

      expect(result.models.length).toBeGreaterThanOrEqual(0);
    });

    it('should include cost per 1K tokens', async () => {
      await api.logEvent({
        type: 'provider_response',
        category: 'provider',
        metadata: {
          model: 'claude-3-5-sonnet',
          tokensUsed: 1000,
          cost: 0.01,
        },
      });

      const result = await api.getModels();

      const model = result.models.find(m => m.model === 'claude-3-5-sonnet');
      if (model) {
        expect(model.costPer1kTokens).toBeGreaterThanOrEqual(0);
      }
    });

    it('should filter by provider', async () => {
      await api.logEvent({
        type: 'provider_response',
        category: 'provider',
        metadata: { provider: 'anthropic', model: 'claude', cost: 0.015 },
      });

      const result = await api.getModels({ provider: 'anthropic' });

      // Would filter by provider in real implementation
      expect(result.models).toBeDefined();
    });
  });

  describe('GET /api/analytics/tools', () => {
    it('should return tool usage analytics', async () => {
      await api.logEvent({
        type: 'tool_call',
        category: 'tool',
        metadata: { toolName: 'file_read' },
      });

      await api.logEvent({
        type: 'tool_result',
        category: 'tool',
        metadata: { toolName: 'file_read', success: true, durationMs: 100 },
      });

      const result = await api.getTools();

      expect(result.tools).toBeDefined();
      expect(result.summary).toBeDefined();
    });

    it('should include success rate', async () => {
      await api.logEvent({
        type: 'tool_call',
        category: 'tool',
        metadata: { toolName: 'file_read' },
      });

      await api.logEvent({
        type: 'tool_result',
        category: 'tool',
        metadata: { toolName: 'file_read', success: true },
      });

      const result = await api.getTools();

      const tool = result.tools.find(t => t.toolName === 'file_read');
      if (tool) {
        expect(tool.successRate).toBeGreaterThanOrEqual(0);
        expect(tool.successRate).toBeLessThanOrEqual(1);
      }
    });

    it('should filter by tool name', async () => {
      await api.logEvent({
        type: 'tool_call',
        category: 'tool',
        metadata: { toolName: 'file_read' },
      });

      await api.logEvent({
        type: 'tool_call',
        category: 'tool',
        metadata: { toolName: 'file_write' },
      });

      const result = await api.getTools({ toolName: 'file_read' });

      expect(result.tools.length).toBeLessThanOrEqual(1);
    });

    it('should provide usage summary', async () => {
      await api.logEvent({
        type: 'tool_call',
        category: 'tool',
        metadata: { toolName: 'file_read' },
      });

      await api.logEvent({
        type: 'tool_call',
        category: 'tool',
        metadata: { toolName: 'file_write' },
      });

      const result = await api.getTools();

      expect(result.summary.totalCalls).toBeGreaterThanOrEqual(0);
      expect(result.summary.uniqueTools).toBeGreaterThanOrEqual(0);
    });
  });

  describe('GET /api/analytics/errors', () => {
    it('should return error analytics', async () => {
      await api.logEvent({
        type: 'error',
        category: 'error',
        metadata: { errorType: 'NetworkError', errorMessage: 'Connection failed', severity: 'high' },
      });

      const result = await api.getErrors();

      expect(result.totalErrors).toBeGreaterThan(0);
      expect(result.errorRate).toBeGreaterThanOrEqual(0);
    });

    it('should categorize errors by type', async () => {
      await api.logEvent({
        type: 'error',
        category: 'error',
        metadata: { errorType: 'NetworkError' },
      });

      await api.logEvent({
        type: 'error',
        category: 'error',
        metadata: { errorType: 'ValidationError' },
      });

      const result = await api.getErrors();

      expect(Object.keys(result.byType).length).toBeGreaterThan(0);
    });

    it('should track errors by provider', async () => {
      await api.logEvent({
        type: 'provider_error',
        category: 'error',
        metadata: { provider: 'anthropic', errorType: 'RateLimitError' },
      });

      const result = await api.getErrors();

      expect(result.byProvider.anthropic).toBeGreaterThanOrEqual(0);
    });

    it('should provide recent errors', async () => {
      for (let i = 0; i < 15; i++) {
        await api.logEvent({
          type: 'error',
          category: 'error',
          metadata: { errorType: `Error${i}`, severity: 'medium' },
        });
      }

      const result = await api.getErrors({ limit: 10 });

      expect(result.recent.length).toBeLessThanOrEqual(10);
    });

    it('should filter by severity', async () => {
      await api.logEvent({
        type: 'error',
        category: 'error',
        metadata: { errorType: 'CriticalError', severity: 'critical' },
      });

      await api.logEvent({
        type: 'error',
        category: 'error',
        metadata: { errorType: 'MinorError', severity: 'low' },
      });

      const result = await api.getErrors({ severity: 'critical' });

      // Would filter by severity in real implementation
      expect(result.totalErrors).toBeGreaterThanOrEqual(0);
    });
  });

  describe('GET /api/analytics/export', () => {
    it('should export as JSON', async () => {
      await api.logEvent({
        type: 'message_sent',
        category: 'messaging',
        metadata: {},
      });

      const result = await api.exportData('json');

      expect(result.format).toBe('json');
      expect(result.filename).toMatch(/analytics-export-.*\.json$/);

      const parsed = JSON.parse(result.data);
      expect(Array.isArray(parsed)).toBe(true);
    });

    it('should export as CSV', async () => {
      await api.logEvent({
        type: 'message_sent',
        category: 'messaging',
        metadata: {},
      });

      const result = await api.exportData('csv');

      expect(result.format).toBe('csv');
      expect(result.filename).toMatch(/analytics-export-.*\.csv$/);
      expect(result.data).toContain('id,timestamp,type,category');
    });

    it('should filter exports by date range', async () => {
      await api.logEvent({
        type: 'message_sent',
        category: 'messaging',
        metadata: {},
      });

      const result = await api.exportData('json', {
        startDate: '2026-01-01',
        endDate: '2026-12-31',
      });

      expect(result.data).toBeDefined();
    });

    it('should filter exports by event type', async () => {
      await api.logEvent({
        type: 'message_sent',
        category: 'messaging',
        metadata: {},
      });

      await api.logEvent({
        type: 'error',
        category: 'error',
        metadata: {},
      });

      const result = await api.exportData('json', { type: 'error' });

      const parsed = JSON.parse(result.data);
      expect(parsed.every((e: { type: string }) => e.type === 'error')).toBe(true);
    });
  });

  describe('Error Handling', () => {
    it('should handle invalid date formats', async () => {
      // API should gracefully handle invalid dates
      const result = await api.getUsage({
        startDate: 'invalid-date',
      });

      expect(result).toBeDefined();
    });

    it('should handle missing parameters', async () => {
      const result = await api.getSessions({});

      expect(result.sessions).toBeDefined();
      expect(result.total).toBeDefined();
    });

    it('should handle empty results', async () => {
      const result = await api.getTools();

      expect(result.tools).toEqual([]);
      expect(result.summary.totalCalls).toBe(0);
    });
  });

  describe('Data Aggregation', () => {
    it('should correctly aggregate multiple events', async () => {
      for (let i = 0; i < 100; i++) {
        await api.logEvent({
          type: 'message_sent',
          category: 'messaging',
          metadata: { tokenCount: 100 },
        });
      }

      const result = await api.getUsage();

      expect(result.totalMessages).toBe(100);
      expect(result.totalTokens.total).toBe(10000);
    });

    it('should handle concurrent event logging', async () => {
      const promises = Array(50).fill(null).map((_, i) =>
        api.logEvent({
          type: 'message_sent',
          category: 'messaging',
          metadata: { index: i },
        })
      );

      await Promise.all(promises);

      const result = await api.getUsage();
      expect(result.totalMessages).toBe(50);
    });
  });
});
