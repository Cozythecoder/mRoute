/**
 * Analytics Manager for mRoute
 * Handles event tracking, stats aggregation, and storage
 */

import { randomUUID } from "node:crypto";
import { EventEmitter } from "node:events";
import type {
  AnalyticsConfig,
  AnalyticsEvent,
  AnalyticsEventType,
  AnalyticsEventCategory,
  SessionAnalytics,
  UsageAnalytics,
  UsageAnalyticsFilter,
  CostAnalytics,
  CostAnalyticsFilter,
  ModelAnalytics,
  ModelComparison,
  ToolAnalytics,
  ToolUsageSummary,
  ErrorAnalytics,
  PerformanceAnalytics,
  GrowthBookFeature,
  IAnalyticsManager,
  LLMProvider,
  LLMModel,
} from "./analytics-types.js";

// In-memory storage for events
interface EventStore {
  events: AnalyticsEvent[];
  sessions: Map<string, SessionAnalytics>;
}

export class AnalyticsManager extends EventEmitter implements IAnalyticsManager {
  private config: AnalyticsConfig | undefined;
  private initialized = false;
  private eventStore: EventStore;
  private currentSessionId: string | undefined;
  private flushTimer: NodeJS.Timeout | undefined;
  private batchQueue: AnalyticsEvent[] = [];

  constructor() {
    super();
    this.eventStore = {
      events: [],
      sessions: new Map(),
    };
  }

  async initialize(config: AnalyticsConfig): Promise<void> {
    this.config = config;
    this.initialized = true;

    // Set up flush interval
    if (config.flushIntervalMs > 0) {
      this.flushTimer = setInterval(() => {
        this.flush().catch(console.error);
      }, config.flushIntervalMs);
    }

    this.emit("initialized");
  }

  private generateId(): string {
    return randomUUID();
  }

  private createEvent(
    type: AnalyticsEventType,
    category: AnalyticsEventCategory,
    metadata: Record<string, unknown> = {},
    sessionId?: string
  ): AnalyticsEvent {
    const resolvedSessionId = sessionId || this.currentSessionId;
    return {
      id: this.generateId(),
      type,
      category,
      timestamp: new Date(),
      ...(resolvedSessionId ? { sessionId: resolvedSessionId } : {}),
      metadata,
      source: this.detectSource(),
    };
  }

  private detectSource(): "web" | "cli" | "api" | "mcp" {
    // Detect the source based on environment
    if (typeof window !== "undefined") return "web";
    if (process.env.MCP_SERVER) return "mcp";
    if (process.env.API_SERVER) return "api";
    return "cli";
  }

  private shouldSample(): boolean {
    if (!this.config) return true;
    return Math.random() < this.config.samplingRate;
  }

  private async storeEvent(event: AnalyticsEvent): Promise<void> {
    if (!this.shouldSample()) return;

    this.batchQueue.push(event);

    // Flush if batch size reached
    if (this.config && this.batchQueue.length >= this.config.batchSize) {
      await this.flush();
    }

    // Emit for real-time listeners
    this.emit("event", event);
  }

  async trackEvent(event: Omit<AnalyticsEvent, "id" | "timestamp">): Promise<string> {
    if (!this.initialized) {
      throw new Error("AnalyticsManager not initialized");
    }

    const fullEvent: AnalyticsEvent = {
      ...event,
      id: this.generateId(),
      timestamp: new Date(),
    };

    await this.storeEvent(fullEvent);
    return fullEvent.id;
  }

  async trackSessionStart(metadata: Record<string, unknown> = {}): Promise<string> {
    const sessionId = this.generateId();
    this.currentSessionId = sessionId;

    const event = this.createEvent(
      "session_start",
      "session",
      metadata,
      sessionId
    );

    await this.storeEvent(event);

    // Initialize session analytics
    const sessionAnalytics: SessionAnalytics = {
      sessionId,
      startTime: new Date(),
      messageCount: 0,
      userMessageCount: 0,
      assistantMessageCount: 0,
      totalTokens: { prompt: 0, completion: 0, total: 0 },
      totalCost: 0,
      providerBreakdown: {},
      modelBreakdown: {},
      toolUsage: {},
      errors: [],
    };

    this.eventStore.sessions.set(sessionId, sessionAnalytics);
    this.emit("session:start", sessionAnalytics);

    return sessionId;
  }

  async trackSessionEnd(sessionId: string, metadata: Record<string, unknown> = {}): Promise<void> {
    const session = this.eventStore.sessions.get(sessionId);
    if (!session) return;

    const endTime = new Date();
    const durationMs = endTime.getTime() - session.startTime.getTime();

    const event = this.createEvent(
      "session_end",
      "session",
      {
        durationMs,
        messageCount: session.messageCount,
        totalTokens: session.totalTokens.total,
        totalCost: session.totalCost,
        endReason: metadata.endReason || "user",
        ...metadata,
      },
      sessionId
    );

    await this.storeEvent(event);

    session.endTime = endTime;
    session.durationMs = durationMs;
    session.endReason = metadata.endReason as "user" | "timeout" | "error" | "system";

    this.emit("session:end", session);

    if (this.currentSessionId === sessionId) {
      this.currentSessionId = undefined;
    }
  }

  async trackMessage(role: "user" | "assistant" | "system", metadata: Record<string, unknown>): Promise<void> {
    const sessionId = this.currentSessionId;
    if (!sessionId) return;

    const session = this.eventStore.sessions.get(sessionId);
    if (!session) return;

    const eventType = role === "user" ? "message_sent" : "message_received";
    const event = this.createEvent(
      eventType,
      "messaging",
      {
        role,
        ...metadata,
      },
      sessionId
    );

    await this.storeEvent(event);

    // Update session stats
    session.messageCount++;
    if (role === "user") session.userMessageCount++;
    if (role === "assistant") session.assistantMessageCount++;

    const tokenCount = (metadata.tokenCount as number) || 0;
    const cost = (metadata.cost as number) || 0;
    const provider = metadata.provider as string;
    const model = metadata.model as string;

    session.totalTokens.total += tokenCount;
    if (role === "user") session.totalTokens.prompt += tokenCount;
    if (role === "assistant") session.totalTokens.completion += tokenCount;
    session.totalCost += cost;

    if (provider) {
      if (!session.providerBreakdown[provider]) {
        session.providerBreakdown[provider] = { requests: 0, tokens: 0, cost: 0, errors: 0 };
      }
      session.providerBreakdown[provider].requests++;
      session.providerBreakdown[provider].tokens += tokenCount;
      session.providerBreakdown[provider].cost += cost;
    }

    if (model) {
      if (!session.modelBreakdown[model]) {
        session.modelBreakdown[model] = { requests: 0, tokens: 0, cost: 0 };
      }
      session.modelBreakdown[model].requests++;
      session.modelBreakdown[model].tokens += tokenCount;
      session.modelBreakdown[model].cost += cost;
    }
  }

  async trackToolCall(toolName: string, metadata: Record<string, unknown>): Promise<void> {
    const sessionId = this.currentSessionId;
    if (!sessionId) return;

    const session = this.eventStore.sessions.get(sessionId);
    if (!session) return;

    const event = this.createEvent(
      "tool_call",
      "tool",
      {
        toolName,
        ...metadata,
      },
      sessionId
    );

    await this.storeEvent(event);

    if (!session.toolUsage[toolName]) {
      session.toolUsage[toolName] = { calls: 0, successes: 0, failures: 0, averageDurationMs: 0 };
    }
    session.toolUsage[toolName].calls++;
  }

  async trackToolResult(toolName: string, success: boolean, metadata: Record<string, unknown>): Promise<void> {
    const sessionId = this.currentSessionId;
    if (!sessionId) return;

    const session = this.eventStore.sessions.get(sessionId);
    if (!session) return;

    const event = this.createEvent(
      "tool_result",
      "tool",
      {
        toolName,
        success,
        ...metadata,
      },
      sessionId
    );

    await this.storeEvent(event);

    if (!session.toolUsage[toolName]) {
      session.toolUsage[toolName] = { calls: 0, successes: 0, failures: 0, averageDurationMs: 0 };
    }

    if (success) {
      session.toolUsage[toolName].successes++;
    } else {
      session.toolUsage[toolName].failures++;
    }

    const durationMs = metadata.durationMs as number;
    if (durationMs) {
      const tool = session.toolUsage[toolName];
      const totalDuration = tool.averageDurationMs * (tool.calls - 1) + durationMs;
      tool.averageDurationMs = totalDuration / tool.calls;
    }
  }

  async trackProviderRequest(provider: LLMProvider, model: LLMModel, operation: string, metadata: Record<string, unknown> = {}): Promise<void> {
    const event = this.createEvent(
      "provider_request",
      "provider",
      {
        provider,
        model,
        operation,
        ...metadata,
      }
    );

    await this.storeEvent(event);
  }

  async trackProviderResponse(provider: LLMProvider, model: LLMModel, success: boolean, metadata: Record<string, unknown>): Promise<void> {
    const event = this.createEvent(
      "provider_response",
      "provider",
      {
        provider,
        model,
        success,
        ...metadata,
      }
    );

    await this.storeEvent(event);
  }

  async trackError(error: Error, metadata: Record<string, unknown> = {}): Promise<void> {
    const sessionId = this.currentSessionId;
    const session = sessionId ? this.eventStore.sessions.get(sessionId) : undefined;

    const event = this.createEvent(
      "error",
      "error",
      {
        errorType: error.name,
        errorMessage: error.message,
        errorStack: error.stack,
        severity: metadata.severity || "medium",
        ...metadata,
      },
      sessionId
    );

    await this.storeEvent(event);

    if (session) {
      session.errors.push({
        timestamp: new Date(),
        type: error.name,
        message: error.message,
      });
    }

    this.emit("error", { error, event });
  }

  async trackPerformanceMetric(metricName: string, value: number, unit: string, context?: Record<string, unknown>): Promise<void> {
    const event = this.createEvent(
      "performance_metric",
      "performance",
      {
        metricName,
        metricValue: value,
        unit,
        context,
      }
    );

    await this.storeEvent(event);
  }

  // ===== QUERY METHODS =====

  async getSessionAnalytics(sessionId: string): Promise<SessionAnalytics | undefined> {
    return this.eventStore.sessions.get(sessionId);
  }

  async getUsageAnalytics(filter: UsageAnalyticsFilter = {}): Promise<UsageAnalytics> {
    const sessions = Array.from(this.eventStore.sessions.values());

    // Filter sessions
    const filteredSessions = sessions.filter(session => {
      if (filter.startDate && session.startTime < filter.startDate) return false;
      if (filter.endDate && session.endTime && session.endTime > filter.endDate) return false;
      return true;
    });

    const totalTokens = filteredSessions.reduce((acc, s) => ({
      prompt: acc.prompt + s.totalTokens.prompt,
      completion: acc.completion + s.totalTokens.completion,
      total: acc.total + s.totalTokens.total,
    }), { prompt: 0, completion: 0, total: 0 });

    const providerUsage: Record<string, { sessions: number; requests: number; tokens: number; cost: number; errors: number }> = {};
    const modelUsage: Record<string, { requests: number; tokens: number; cost: number }> = {};

    for (const session of filteredSessions) {
      for (const [provider, stats] of Object.entries(session.providerBreakdown)) {
        if (!providerUsage[provider]) {
          providerUsage[provider] = { sessions: 0, requests: 0, tokens: 0, cost: 0, errors: 0 };
        }
        providerUsage[provider].sessions++;
        providerUsage[provider].requests += stats.requests;
        providerUsage[provider].tokens += stats.tokens;
        providerUsage[provider].cost += stats.cost;
        providerUsage[provider].errors += stats.errors;
      }

      for (const [model, stats] of Object.entries(session.modelBreakdown)) {
        if (!modelUsage[model]) {
          modelUsage[model] = { requests: 0, tokens: 0, cost: 0 };
        }
        modelUsage[model].requests += stats.requests;
        modelUsage[model].tokens += stats.tokens;
        modelUsage[model].cost += stats.cost;
      }
    }

    const totalDuration = filteredSessions.reduce((acc, s) => acc + (s.durationMs || 0), 0);

    return {
      period: {
        start: filter.startDate || new Date(0),
        end: filter.endDate || new Date(),
      },
      totalSessions: filteredSessions.length,
      totalMessages: filteredSessions.reduce((acc, s) => acc + s.messageCount, 0),
      totalTokens,
      totalCost: filteredSessions.reduce((acc, s) => acc + s.totalCost, 0),
      averageSessionDurationMs: filteredSessions.length > 0 ? totalDuration / filteredSessions.length : 0,
      averageMessagesPerSession: filteredSessions.length > 0
        ? filteredSessions.reduce((acc, s) => acc + s.messageCount, 0) / filteredSessions.length
        : 0,
      providerUsage,
      modelUsage,
      dailyBreakdown: this.calculateDailyBreakdown(filteredSessions),
    };
  }

  private calculateDailyBreakdown(sessions: SessionAnalytics[]): Array<{ date: string; sessions: number; messages: number; tokens: number; cost: number }> {
    const daily = new Map<string, { sessions: number; messages: number; tokens: number; cost: number }>();

    for (const session of sessions) {
      const date = session.startTime.toISOString().split("T")[0]!;
      const current = daily.get(date) || { sessions: 0, messages: 0, tokens: 0, cost: 0 };
      current.sessions++;
      current.messages += session.messageCount;
      current.tokens += session.totalTokens.total;
      current.cost += session.totalCost;
      daily.set(date, current);
    }

    return Array.from(daily.entries())
      .map(([date, stats]) => ({ date, ...stats }))
      .sort((a, b) => a.date.localeCompare(b.date));
  }

  async getCostAnalytics(filter: CostAnalyticsFilter = {}): Promise<CostAnalytics> {
    const usage = await this.getUsageAnalytics({
      startDate: filter.startDate,
      endDate: filter.endDate,
    });

    const totalCost = usage.totalCost;
    const currency = "USD";

    // Calculate by provider
    const byProvider: Record<string, { cost: number; percentage: number; trend: "up" | "down" | "stable"; changePercent: number }> = {};
    for (const [provider, stats] of Object.entries(usage.providerUsage)) {
      byProvider[provider] = {
        cost: stats.cost,
        percentage: totalCost > 0 ? (stats.cost / totalCost) * 100 : 0,
        trend: "stable",
        changePercent: 0,
      };
    }

    // Calculate by model
    const byModel: Record<string, { cost: number; percentage: number; requests: number; averageCostPerRequest: number }> = {};
    for (const [model, stats] of Object.entries(usage.modelUsage)) {
      byModel[model] = {
        cost: stats.cost,
        percentage: totalCost > 0 ? (stats.cost / totalCost) * 100 : 0,
        requests: stats.requests,
        averageCostPerRequest: stats.requests > 0 ? stats.cost / stats.requests : 0,
      };
    }

    // Daily breakdown
    const byDay = usage.dailyBreakdown.map(day => ({
      date: day.date,
      cost: day.cost,
    }));

    // Estimate monthly based on daily average
    const daysCount = byDay.length || 1;
    const dailyAverage = totalCost / daysCount;
    const estimatedMonthlyCost = dailyAverage * 30;

    return {
      period: usage.period,
      totalCost,
      currency,
      byProvider,
      byModel,
      byDay,
      estimatedMonthlyCost,
    };
  }

  async getModelAnalytics(model: LLMModel, provider: LLMProvider, period?: { start: Date; end: Date }): Promise<ModelAnalytics> {
    const sessions = Array.from(this.eventStore.sessions.values());
    const filteredSessions = sessions.filter(s => {
      if (period) {
        if (s.startTime < period.start) return false;
        if (s.endTime && s.endTime > period.end) return false;
      }
      return true;
    });

    const modelStats = {
      totalRequests: 0,
      totalTokens: { prompt: 0, completion: 0, total: 0 },
      totalCost: 0,
      latencies: [] as number[],
      errors: 0,
      usageTrend: [] as Array<{ date: string; requests: number; tokens: number; cost: number }>,
    };

    const dailyStats = new Map<string, { requests: number; tokens: number; cost: number }>();

    for (const session of filteredSessions) {
      const breakdown = session.modelBreakdown[model];
      if (!breakdown) continue;

      modelStats.totalRequests += breakdown.requests;
      modelStats.totalTokens.total += breakdown.tokens;
      modelStats.totalCost += breakdown.cost;

      // Aggregate daily
      const date = session.startTime.toISOString().split("T")[0]!;
      const day = dailyStats.get(date) || { requests: 0, tokens: 0, cost: 0 };
      day.requests += breakdown.requests;
      day.tokens += breakdown.tokens;
      day.cost += breakdown.cost;
      dailyStats.set(date, day);

      // Count errors from provider breakdown
      const providerStats = session.providerBreakdown[provider];
      if (providerStats) {
        modelStats.errors += providerStats.errors;
      }
    }

    // Convert daily stats to trend
    modelStats.usageTrend = Array.from(dailyStats.entries())
      .map(([date, stats]) => ({ date, ...stats }))
      .sort((a, b) => a.date.localeCompare(b.date));

    // Calculate percentiles
    const sortedLatencies = [...modelStats.latencies].sort((a, b) => a - b);
    const p50 = sortedLatencies[Math.floor(sortedLatencies.length * 0.5)] || 0;
    const p95 = sortedLatencies[Math.floor(sortedLatencies.length * 0.95)] || 0;
    const p99 = sortedLatencies[Math.floor(sortedLatencies.length * 0.99)] || 0;
    const averageLatency = modelStats.latencies.length > 0
      ? modelStats.latencies.reduce((a, b) => a + b, 0) / modelStats.latencies.length
      : 0;

    return {
      model,
      provider,
      period: period || { start: new Date(0), end: new Date() },
      totalRequests: modelStats.totalRequests,
      totalTokens: modelStats.totalTokens,
      totalCost: modelStats.totalCost,
      averageLatencyMs: averageLatency,
      errorRate: modelStats.totalRequests > 0 ? (modelStats.errors / modelStats.totalRequests) : 0,
      successRate: modelStats.totalRequests > 0 ? ((modelStats.totalRequests - modelStats.errors) / modelStats.totalRequests) : 1,
      p50LatencyMs: p50,
      p95LatencyMs: p95,
      p99LatencyMs: p99,
      usageTrend: modelStats.usageTrend,
    };
  }

  async getModelComparison(models: Array<{ model: LLMModel; provider: LLMProvider }>, period?: { start: Date; end: Date }): Promise<ModelComparison> {
    const modelData = await Promise.all(
      models.map(async ({ model, provider }) => {
        const analytics = await this.getModelAnalytics(model, provider, period);
        return {
          model,
          provider,
          requests: analytics.totalRequests,
          tokens: analytics.totalTokens.total,
          cost: analytics.totalCost,
          averageLatencyMs: analytics.averageLatencyMs,
          errorRate: analytics.errorRate,
          costPer1kTokens: analytics.totalTokens.total > 0
            ? (analytics.totalCost / analytics.totalTokens.total) * 1000
            : 0,
        };
      })
    );

    return {
      models: modelData,
      period: period || { start: new Date(0), end: new Date() },
    };
  }

  async getToolAnalytics(toolName?: string, period?: { start: Date; end: Date }): Promise<ToolAnalytics[]> {
    const sessions = Array.from(this.eventStore.sessions.values());
    const filteredSessions = sessions.filter(s => {
      if (period) {
        if (s.startTime < period.start) return false;
        if (s.endTime && s.endTime > period.end) return false;
      }
      return true;
    });

    const toolStats = new Map<string, {
      totalCalls: number;
      successfulCalls: number;
      failedCalls: number;
      durations: number[];
      callingModels: Map<string, number>;
      errors: Map<string, number>;
      hourlyDistribution: number[];
    }>();

    for (const session of filteredSessions) {
      for (const [name, usage] of Object.entries(session.toolUsage)) {
        if (toolName && name !== toolName) continue;

        const stats = toolStats.get(name) || {
          totalCalls: 0,
          successfulCalls: 0,
          failedCalls: 0,
          durations: [] as number[],
          callingModels: new Map(),
          errors: new Map(),
          hourlyDistribution: new Array(24).fill(0),
        };

        stats.totalCalls += usage.calls;
        stats.successfulCalls += usage.successes;
        stats.failedCalls += usage.failures;
        stats.durations.push(usage.averageDurationMs);
        stats.hourlyDistribution[session.startTime.getHours()] += usage.calls;

        toolStats.set(name, stats);
      }
    }

    return Array.from(toolStats.entries()).map(([name, stats]) => {
      const sortedDurations = [...stats.durations].sort((a, b) => a - b);
      const p95Index = Math.floor(sortedDurations.length * 0.95);
      const p95Duration = sortedDurations[p95Index] || 0;
      const totalDuration = stats.durations.reduce((a, b) => a + b, 0);

      return {
        toolName: name,
        totalCalls: stats.totalCalls,
        successfulCalls: stats.successfulCalls,
        failedCalls: stats.failedCalls,
        successRate: stats.totalCalls > 0 ? stats.successfulCalls / stats.totalCalls : 0,
        averageDurationMs: stats.totalCalls > 0 ? totalDuration / stats.durations.length : 0,
        p95DurationMs: p95Duration,
        totalDurationMs: totalDuration,
        callingModels: Array.from(stats.callingModels.entries()).map(([model, count]) => ({ model, callCount: count })),
        errorBreakdown: Object.fromEntries(stats.errors.entries()),
        hourlyDistribution: stats.hourlyDistribution.map((calls, hour) => ({ hour, calls })),
      };
    });
  }

  async getToolUsageSummary(period?: { start: Date; end: Date }): Promise<ToolUsageSummary> {
    const analytics = await this.getToolAnalytics(undefined, period);

    const totalCalls = analytics.reduce((sum, t) => sum + t.totalCalls, 0);
    const sortedByUsage = [...analytics].sort((a, b) => b.totalCalls - a.totalCalls);

    const mostUsedTools = sortedByUsage.slice(0, 5).map(t => ({
      toolName: t.toolName,
      callCount: t.totalCalls,
      percentage: totalCalls > 0 ? (t.totalCalls / totalCalls) * 100 : 0,
    }));

    const avgSuccessRate = analytics.length > 0
      ? analytics.reduce((sum, t) => sum + t.successRate, 0) / analytics.length
      : 0;

    return {
      totalToolCalls: totalCalls,
      uniqueToolsUsed: analytics.length,
      mostUsedTools,
      averageSuccessRate: avgSuccessRate,
      toolsTrendingUp: [],
      toolsTrendingDown: [],
    };
  }

  async getErrorAnalytics(period?: { start: Date; end: Date }): Promise<ErrorAnalytics> {
    const events = this.eventStore.events.filter(e => {
      if (e.type !== "error" && e.type !== "provider_error") return false;
      if (period) {
        if (e.timestamp < period.start) return false;
        if (e.timestamp > period.end) return false;
      }
      return true;
    });

    const errorsByType: Record<string, { count: number; percentage: number; trend: "up" | "down" | "stable" }> = {};
    const errorsByProvider: Record<string, number> = {};
    const errorsByComponent: Record<string, number> = {};
    const recentErrors: Array<{ id: string; timestamp: Date; type: string; message: string; severity: string; sessionId?: string }> = [];

    for (const event of events) {
      const errorType = (event.metadata.errorType as string) || "unknown";
      const errorMessage = (event.metadata.errorMessage as string) || "unknown";
      const severity = (event.metadata.severity as string) || "medium";
      const provider = event.metadata.provider as string;
      const component = event.metadata.component as string;

      if (!errorsByType[errorType]) {
        errorsByType[errorType] = { count: 0, percentage: 0, trend: "stable" };
      }
      errorsByType[errorType].count++;

      if (provider) {
        errorsByProvider[provider] = (errorsByProvider[provider] || 0) + 1;
      }

      if (component) {
        errorsByComponent[component] = (errorsByComponent[component] || 0) + 1;
      }

      recentErrors.push({
        id: event.id,
        timestamp: event.timestamp,
        type: errorType,
        message: errorMessage,
        severity,
        sessionId: event.sessionId,
      });
    }

    const totalErrors = events.length;
    for (const type of Object.keys(errorsByType)) {
      const errorTypeStats = errorsByType[type];
      if (errorTypeStats) {
        errorTypeStats.percentage = totalErrors > 0 ? (errorTypeStats.count / totalErrors) * 100 : 0;
      }
    }

    // Calculate total requests for error rate
    const totalRequests = this.eventStore.events.filter(e =>
      e.type === "provider_request" || e.type === "message_sent"
    ).length;

    return {
      period: period || { start: new Date(0), end: new Date() },
      totalErrors,
      errorsByType,
      errorsByProvider,
      errorsByComponent,
      recentErrors: recentErrors.slice(0, 10),
      errorRate: totalRequests > 0 ? totalErrors / totalRequests : 0,
    };
  }

  async getPerformanceAnalytics(period?: { start: Date; end: Date }): Promise<PerformanceAnalytics> {
    const events = this.eventStore.events.filter(e => {
      if (e.type === "performance_metric") return true;
      if (e.type === "provider_response" && e.metadata.latencyMs) return true;
      return false;
    });

    const filteredEvents = period
      ? events.filter(e => e.timestamp >= period.start && e.timestamp <= period.end)
      : events;

    const latencies: number[] = [];
    const providerLatencies: Record<string, number[]> = {};
    const modelLatencies: Record<string, number[]> = {};

    for (const event of filteredEvents) {
      const latency = event.metadata.latencyMs as number;
      if (latency) {
        latencies.push(latency);

        const provider = event.metadata.provider as string;
        if (provider) {
          if (!providerLatencies[provider]) providerLatencies[provider] = [];
          providerLatencies[provider].push(latency);
        }

        const model = event.metadata.model as string;
        if (model) {
          if (!modelLatencies[model]) modelLatencies[model] = [];
          modelLatencies[model].push(latency);
        }
      }
    }

    const sorted = [...latencies].sort((a, b) => a - b);
    const p50 = sorted[Math.floor(sorted.length * 0.5)] || 0;
    const p95 = sorted[Math.floor(sorted.length * 0.95)] || 0;
    const p99 = sorted[Math.floor(sorted.length * 0.99)] || 0;
    const avg = sorted.length > 0 ? sorted.reduce((a, b) => a + b, 0) / sorted.length : 0;

    const calcPercentiles = (arr: number[]) => {
      const sorted = [...arr].sort((a, b) => a - b);
      return {
        p50: sorted[Math.floor(sorted.length * 0.5)] || 0,
        p95: sorted[Math.floor(sorted.length * 0.95)] || 0,
        p99: sorted[Math.floor(sorted.length * 0.99)] || 0,
      };
    };

    return {
      period: period || { start: new Date(0), end: new Date() },
      latencyMetrics: {
        p50,
        p95,
        p99,
        average: avg,
        min: sorted[0] || 0,
        max: sorted[sorted.length - 1] || 0,
      },
      throughputMetrics: {
        requestsPerSecond: 0, // Would need time-series calculation
        tokensPerSecond: 0,
        peakRps: 0,
      },
      providerLatency: Object.fromEntries(
        Object.entries(providerLatencies).map(([k, v]) => [k, calcPercentiles(v)])
      ),
      modelLatency: Object.fromEntries(
        Object.entries(modelLatencies).map(([k, v]) => [k, calcPercentiles(v)])
      ),
      trends: [], // Would need daily aggregation
    };
  }

  // ===== FEATURE FLAGS =====

  getFeatureFlag<T>(key: string, defaultValue: T): T {
    // Basic implementation - could integrate with GrowthBook
    return defaultValue;
  }

  async evaluateFeatureFlag<T>(key: string, defaultValue: T, _attributes?: Record<string, unknown>): Promise<GrowthBookFeature> {
    // Basic implementation - would integrate with GrowthBook SDK
    return {
      key,
      value: defaultValue,
      defaultValue,
      source: "default",
    };
  }

  // ===== LIFECYCLE =====

  async flush(): Promise<void> {
    if (this.batchQueue.length === 0) return;

    // Move batch queue to event store
    this.eventStore.events.push(...this.batchQueue);

    // Apply retention
    if (this.config) {
      const cutoff = new Date();
      cutoff.setDate(cutoff.getDate() - this.config.retentionDays);
      this.eventStore.events = this.eventStore.events.filter(e => e.timestamp >= cutoff);
    }

    // Clear batch queue
    this.batchQueue = [];

    this.emit("flush");
  }

  // Alias for trackEvent (CLI compatibility)
  async logEvent(event: Omit<AnalyticsEvent, "id" | "timestamp">): Promise<string> {
    return this.trackEvent(event);
  }

  // Export analytics data (CLI compatibility)
  async exportAnalytics(options: { start: Date; end: Date; format?: "json" | "csv" }): Promise<string> {
    const { start, end, format = "json" } = options;

    // Get all relevant analytics
    const [usage, costs, tools, errors, perf] = await Promise.all([
      this.getUsageAnalytics({ startDate: start, endDate: end }),
      this.getCostAnalytics({ startDate: start, endDate: end }),
      this.getToolUsageSummary({ start, end }),
      this.getErrorAnalytics({ start, end }),
      this.getPerformanceAnalytics({ start, end }),
    ]);

    const data = {
      period: { start, end },
      usage,
      costs,
      tools,
      errors,
      performance: perf,
      exportedAt: new Date(),
    };

    if (format === "csv") {
      // Simple CSV format for usage data
      const rows = [
        "Date,Sessions,Messages,Tokens,Cost",
        ...usage.dailyBreakdown.map(d =>
          `${d.date},${d.sessions},${d.messages},${d.tokens},${d.cost}`
        ),
      ];
      return rows.join("\n");
    }

    return JSON.stringify(data, null, 2);
  }

  // Alias for destroy (CLI compatibility)
  async shutdown(): Promise<void> {
    return this.destroy();
  }

  async destroy(): Promise<void> {
    if (this.flushTimer) {
      clearInterval(this.flushTimer);
    }

    await this.flush();
    this.initialized = false;
    this.removeAllListeners();
  }
}

// Singleton instance
export const analyticsManager = new AnalyticsManager();
