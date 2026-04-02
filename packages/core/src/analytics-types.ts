/**
 * Analytics types for mRoute
 * Session events, tool usage, cost tracking, error tracking, and performance metrics
 */

import type { LLMProvider, LLMModel } from "./types.js";

// Re-export types that are part of the public analytics API
export type { LLMProvider, LLMModel } from "./types.js";

// ===== ANALYTICS EVENT TYPES =====

export type AnalyticsEventType =
  | "session_start"
  | "session_end"
  | "message_sent"
  | "message_received"
  | "tool_call"
  | "tool_result"
  | "provider_request"
  | "provider_response"
  | "provider_error"
  | "fallback_triggered"
  | "error"
  | "feature_flag_evaluated"
  | "performance_metric";

export type AnalyticsEventCategory =
  | "session"
  | "messaging"
  | "tool"
  | "provider"
  | "error"
  | "feature"
  | "performance";

export interface AnalyticsEvent {
  id: string;
  type: AnalyticsEventType;
  category: AnalyticsEventCategory;
  timestamp: Date;
  sessionId?: string;
  userId?: string;
  metadata: Record<string, unknown>;
  source: "web" | "cli" | "api" | "mcp";
}

export interface SessionStartEvent extends AnalyticsEvent {
  type: "session_start";
  category: "session";
  metadata: {
    provider?: LLMProvider;
    model?: LLMModel;
    userAgent?: string;
    ipAddress?: string;
  };
}

export interface SessionEndEvent extends AnalyticsEvent {
  type: "session_end";
  category: "session";
  metadata: {
    durationMs: number;
    messageCount: number;
    totalTokens: number;
    totalCost: number;
    endReason: "user" | "timeout" | "error" | "system";
  };
}

export interface MessageEvent extends AnalyticsEvent {
  type: "message_sent" | "message_received";
  category: "messaging";
  metadata: {
    role: "user" | "assistant" | "system";
    provider: LLMProvider;
    model: LLMModel;
    tokenCount: number;
    cost?: number;
    latencyMs?: number;
    hasAttachments?: boolean;
    attachmentCount?: number;
  };
}

export interface ToolCallEvent extends AnalyticsEvent {
  type: "tool_call";
  category: "tool";
  metadata: {
    toolName: string;
    toolId: string;
    provider: LLMProvider;
    model: LLMModel;
    arguments?: Record<string, unknown>;
  };
}

export interface ToolResultEvent extends AnalyticsEvent {
  type: "tool_result";
  category: "tool";
  metadata: {
    toolName: string;
    toolId: string;
    success: boolean;
    durationMs: number;
    resultSize?: number;
    errorMessage?: string;
  };
}

export interface ProviderRequestEvent extends AnalyticsEvent {
  type: "provider_request";
  category: "provider";
  metadata: {
    provider: LLMProvider;
    model: LLMModel;
    operation: "complete" | "stream" | "health_check";
    estimatedTokens?: number;
  };
}

export interface ProviderResponseEvent extends AnalyticsEvent {
  type: "provider_response";
  category: "provider";
  metadata: {
    provider: LLMProvider;
    model: LLMModel;
    operation: "complete" | "stream" | "health_check";
    tokensUsed: number;
    cost: number;
    latencyMs: number;
    success: boolean;
  };
}

export interface ProviderErrorEvent extends AnalyticsEvent {
  type: "provider_error";
  category: "error";
  metadata: {
    provider: LLMProvider;
    model?: LLMModel;
    errorCode: string;
    errorMessage: string;
    retryable: boolean;
    retryAttempt?: number;
  };
}

export interface FallbackTriggeredEvent extends AnalyticsEvent {
  type: "fallback_triggered";
  category: "provider";
  metadata: {
    fromProvider: LLMProvider;
    toProvider: LLMProvider;
    fromModel?: LLMModel;
    toModel?: LLMModel;
    reason: "error" | "rate_limit" | "cost" | "unavailable";
  };
}

export interface ErrorEvent extends AnalyticsEvent {
  type: "error";
  category: "error";
  metadata: {
    errorType: string;
    errorMessage: string;
    errorStack?: string;
    component?: string;
    severity: "low" | "medium" | "high" | "critical";
  };
}

export interface FeatureFlagEvent extends AnalyticsEvent {
  type: "feature_flag_evaluated";
  category: "feature";
  metadata: {
    flagKey: string;
    flagValue: unknown;
    defaultValue: unknown;
    source: "local" | "remote" | "default";
  };
}

export interface PerformanceMetricEvent extends AnalyticsEvent {
  type: "performance_metric";
  category: "performance";
  metadata: {
    metricName: string;
    metricValue: number;
    unit: string;
    context?: Record<string, unknown>;
  };
}

// ===== SESSION ANALYTICS =====

export interface SessionAnalytics {
  sessionId: string;
  startTime: Date;
  endTime?: Date;
  durationMs?: number;
  messageCount: number;
  userMessageCount: number;
  assistantMessageCount: number;
  totalTokens: {
    prompt: number;
    completion: number;
    total: number;
  };
  totalCost: number;
  providerBreakdown: Record<string, {
    requests: number;
    tokens: number;
    cost: number;
    errors: number;
  }>;
  modelBreakdown: Record<string, {
    requests: number;
    tokens: number;
    cost: number;
  }>;
  toolUsage: Record<string, {
    calls: number;
    successes: number;
    failures: number;
    averageDurationMs: number;
  }>;
  errors: Array<{
    timestamp: Date;
    type: string;
    message: string;
  }>;
  endReason?: "user" | "timeout" | "error" | "system";
}

// ===== USAGE ANALYTICS =====

export interface UsageAnalytics {
  period: {
    start: Date;
    end: Date;
  };
  totalSessions: number;
  totalMessages: number;
  totalTokens: {
    prompt: number;
    completion: number;
    total: number;
  };
  totalCost: number;
  averageSessionDurationMs: number;
  averageMessagesPerSession: number;
  providerUsage: Record<string, {
    sessions: number;
    requests: number;
    tokens: number;
    cost: number;
    errors: number;
  }>;
  modelUsage: Record<string, {
    requests: number;
    tokens: number;
    cost: number;
  }>;
  dailyBreakdown: Array<{
    date: string;
    sessions: number;
    messages: number;
    tokens: number;
    cost: number;
  }>;
}

export interface UsageAnalyticsFilter {
  startDate?: Date;
  endDate?: Date;
  provider?: LLMProvider;
  model?: LLMModel;
  source?: "web" | "cli" | "api" | "mcp";
}

// ===== COST ANALYTICS =====

export interface CostAnalytics {
  period: {
    start: Date;
    end: Date;
  };
  totalCost: number;
  currency: string;
  byProvider: Record<string, {
    cost: number;
    percentage: number;
    trend: "up" | "down" | "stable";
    changePercent: number;
  }>;
  byModel: Record<string, {
    cost: number;
    percentage: number;
    requests: number;
    averageCostPerRequest: number;
  }>;
  byDay: Array<{
    date: string;
    cost: number;
    projectedCost?: number;
  }>;
  estimatedMonthlyCost: number;
  costLimit?: number;
  costLimitWarning?: boolean;
}

export interface CostAnalyticsFilter {
  startDate?: Date;
  endDate?: Date;
  granularity?: "hour" | "day" | "week" | "month";
  groupBy?: "provider" | "model" | "session";
}

// ===== MODEL ANALYTICS =====

export interface ModelAnalytics {
  model: LLMModel;
  provider: LLMProvider;
  period: {
    start: Date;
    end: Date;
  };
  totalRequests: number;
  totalTokens: {
    prompt: number;
    completion: number;
    total: number;
  };
  totalCost: number;
  averageLatencyMs: number;
  errorRate: number;
  successRate: number;
  p50LatencyMs: number;
  p95LatencyMs: number;
  p99LatencyMs: number;
  qualityScore?: number;
  usageTrend: Array<{
    date: string;
    requests: number;
    tokens: number;
    cost: number;
  }>;
  comparisonToPreviousPeriod?: {
    requestsChange: number;
    costChange: number;
    latencyChange: number;
  };
}

export interface ModelComparison {
  models: Array<{
    model: LLMModel;
    provider: LLMProvider;
    requests: number;
    tokens: number;
    cost: number;
    averageLatencyMs: number;
    errorRate: number;
    costPer1kTokens: number;
  }>;
  period: {
    start: Date;
    end: Date;
  };
}

// ===== TOOL ANALYTICS =====

export interface ToolAnalytics {
  toolName: string;
  totalCalls: number;
  successfulCalls: number;
  failedCalls: number;
  successRate: number;
  averageDurationMs: number;
  p95DurationMs: number;
  totalDurationMs: number;
  callingModels: Array<{
    model: LLMModel;
    callCount: number;
  }>;
  errorBreakdown: Record<string, number>;
  hourlyDistribution: Array<{
    hour: number;
    calls: number;
  }>;
}

export interface ToolUsageSummary {
  totalToolCalls: number;
  uniqueToolsUsed: number;
  mostUsedTools: Array<{
    toolName: string;
    callCount: number;
    percentage: number;
  }>;
  averageSuccessRate: number;
  toolsTrendingUp: string[];
  toolsTrendingDown: string[];
}

// ===== ERROR ANALYTICS =====

export interface ErrorAnalytics {
  period: {
    start: Date;
    end: Date;
  };
  totalErrors: number;
  errorsByType: Record<string, {
    count: number;
    percentage: number;
    trend: "up" | "down" | "stable";
  }>;
  errorsByProvider: Record<string, number>;
  errorsByComponent: Record<string, number>;
  recentErrors: Array<{
    id: string;
    timestamp: Date;
    type: string;
    message: string;
    severity: string;
    sessionId?: string;
  }>;
  errorRate: number;
  mttr?: number; // Mean time to resolution
}

// ===== PERFORMANCE ANALYTICS =====

export interface PerformanceAnalytics {
  period: {
    start: Date;
    end: Date;
  };
  latencyMetrics: {
    p50: number;
    p95: number;
    p99: number;
    average: number;
    min: number;
    max: number;
  };
  throughputMetrics: {
    requestsPerSecond: number;
    tokensPerSecond: number;
    peakRps: number;
  };
  providerLatency: Record<string, {
    p50: number;
    p95: number;
    p99: number;
  }>;
  modelLatency: Record<string, {
    p50: number;
    p95: number;
    p99: number;
  }>;
  trends: Array<{
    date: string;
    averageLatency: number;
    p95Latency: number;
    requests: number;
  }>;
}

// ===== INTEGRATION TYPES =====

// Datadog integration types
export interface DatadogConfig {
  enabled: boolean;
  apiKey?: string;
  appKey?: string;
  site?: string; // e.g., "datadoghq.com"
  service?: string;
  env?: string;
  tags?: Record<string, string>;
  metricsPrefix?: string;
}

export interface DatadogMetric {
  metric: string;
  points: Array<[number, number]>; // [timestamp, value]
  type: "gauge" | "count" | "rate" | "histogram";
  host?: string;
  tags?: string[];
}

export interface DatadogEvent {
  title: string;
  text: string;
  dateHappened?: number;
  priority?: "normal" | "low";
  tags?: string[];
  alertType?: "info" | "success" | "warning" | "error";
  aggregationKey?: string;
  sourceTypeName?: string;
}

// 1P Event Logger types
export interface OnePEventLoggerConfig {
  enabled: boolean;
  endpoint?: string;
  apiKey?: string;
  batchSize?: number;
  flushIntervalMs?: number;
  samplingRate?: number;
}

export interface OnePEvent {
  eventName: string;
  eventData: Record<string, unknown>;
  timestamp: number;
  userId?: string;
  sessionId?: string;
  source: string;
  version: string;
}

// GrowthBook feature flag types
export interface GrowthBookConfig {
  enabled: boolean;
  apiHost?: string;
  clientKey?: string;
  decryptionKey?: string;
  trackingCallback?: (experiment: GrowthBookExperiment, result: GrowthBookResult) => void;
  enableDevMode?: boolean;
  subscribeToChanges?: boolean;
}

export interface GrowthBookExperiment {
  key: string;
  variations: unknown[];
  weights?: number[];
  coverage?: number;
  condition?: Record<string, unknown>;
  namespace?: [string, number, number];
  force?: number;
  hashAttribute?: string;
  hashVersion?: number;
  meta?: Array<{
    key?: string;
    name?: string;
    payload?: unknown;
  }>;
  filters?: unknown[];
  seed?: string;
  name?: string;
  phase?: string;
}

export interface GrowthBookResult {
  featureId: string;
  experiment: GrowthBookExperiment;
  variationId: number;
  inExperiment: boolean;
  hashUsed?: boolean;
  hashAttribute: string;
  hashValue: string;
}

export interface GrowthBookFeature {
  key: string;
  value: unknown;
  defaultValue: unknown;
  source: "experiment" | "force" | "rule" | "default";
  experiment?: GrowthBookExperiment;
  experimentResult?: GrowthBookResult;
  ruleId?: string;
}

// ===== ANALYTICS CONFIG =====

export interface AnalyticsConfig {
  enabled: boolean;
  retentionDays: number;
  samplingRate: number;
  batchSize: number;
  flushIntervalMs: number;
  storage: "memory" | "sqlite" | "file";
  storagePath?: string;
  privacy: {
    anonymizeIp: boolean;
    excludePII: boolean;
    gdprCompliance: boolean;
  };
  integrations: {
    datadog: DatadogConfig;
    onePEventLogger: OnePEventLoggerConfig;
    growthbook: GrowthBookConfig;
  };
}

// ===== ANALYTICS MANAGER INTERFACE =====

export interface IAnalyticsManager {
  initialize(config: AnalyticsConfig): Promise<void>;
  trackEvent(event: Omit<AnalyticsEvent, "id" | "timestamp">): Promise<string>;
  trackSessionStart(metadata?: Record<string, unknown>): Promise<string>;
  trackSessionEnd(sessionId: string, metadata?: Record<string, unknown>): Promise<void>;
  trackMessage(role: "user" | "assistant" | "system", metadata: Record<string, unknown>): Promise<void>;
  trackToolCall(toolName: string, metadata: Record<string, unknown>): Promise<void>;
  trackToolResult(toolName: string, success: boolean, metadata: Record<string, unknown>): Promise<void>;
  trackProviderRequest(provider: LLMProvider, model: LLMModel, operation: string, metadata?: Record<string, unknown>): Promise<void>;
  trackProviderResponse(provider: LLMProvider, model: LLMModel, success: boolean, metadata: Record<string, unknown>): Promise<void>;
  trackError(error: Error, metadata?: Record<string, unknown>): Promise<void>;
  trackPerformanceMetric(metricName: string, value: number, unit: string, context?: Record<string, unknown>): Promise<void>;

  // Query methods
  getSessionAnalytics(sessionId: string): Promise<SessionAnalytics | undefined>;
  getUsageAnalytics(filter?: UsageAnalyticsFilter): Promise<UsageAnalytics>;
  getCostAnalytics(filter?: CostAnalyticsFilter): Promise<CostAnalytics>;
  getModelAnalytics(model: LLMModel, provider: LLMProvider, period?: { start: Date; end: Date }): Promise<ModelAnalytics>;
  getModelComparison(models: Array<{ model: LLMModel; provider: LLMProvider }>, period?: { start: Date; end: Date }): Promise<ModelComparison>;
  getToolAnalytics(toolName?: string, period?: { start: Date; end: Date }): Promise<ToolAnalytics[]>;
  getToolUsageSummary(period?: { start: Date; end: Date }): Promise<ToolUsageSummary>;
  getErrorAnalytics(period?: { start: Date; end: Date }): Promise<ErrorAnalytics>;
  getPerformanceAnalytics(period?: { start: Date; end: Date }): Promise<PerformanceAnalytics>;

  // Feature flags
  getFeatureFlag<T>(key: string, defaultValue: T): T;
  evaluateFeatureFlag<T>(key: string, defaultValue: T, attributes?: Record<string, unknown>): Promise<GrowthBookFeature>;

  // Lifecycle
  flush(): Promise<void>;
  destroy(): Promise<void>;
}

// ===== TYPE GUARDS =====

export function isSessionStartEvent(event: AnalyticsEvent): event is SessionStartEvent {
  return event.type === "session_start";
}

export function isSessionEndEvent(event: AnalyticsEvent): event is SessionEndEvent {
  return event.type === "session_end";
}

export function isMessageEvent(event: AnalyticsEvent): event is MessageEvent {
  return event.type === "message_sent" || event.type === "message_received";
}

export function isToolCallEvent(event: AnalyticsEvent): event is ToolCallEvent {
  return event.type === "tool_call";
}

export function isToolResultEvent(event: AnalyticsEvent): event is ToolResultEvent {
  return event.type === "tool_result";
}

export function isErrorEvent(event: AnalyticsEvent): event is ErrorEvent {
  return event.type === "error";
}

export function isProviderErrorEvent(event: AnalyticsEvent): event is ProviderErrorEvent {
  return event.type === "provider_error";
}
