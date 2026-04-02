/**
 * Core types for provider-agnostic LLM routing
 * Based on ruflo architecture - direct provider connections with no OpenRouter dependency
 */

import { EventEmitter } from "node:events";

// ===== PROVIDER TYPES =====

export type LLMProvider =
  | "anthropic"
  | "openai"
  | "google"
  | "cohere"
  | "ollama"
  | "local"
  | "bedrock"
  | "vertex"
  | "custom"
  | string;

export type LLMModel =
  // Anthropic Models
  | "claude-3-5-sonnet-20241022"
  | "claude-3-5-sonnet-latest"
  | "claude-3-opus-20240229"
  | "claude-3-sonnet-20240229"
  | "claude-3-haiku-20240307"
  // OpenAI Models
  | "gpt-4o"
  | "gpt-4o-mini"
  | "gpt-4-turbo"
  | "gpt-4"
  | "gpt-3.5-turbo"
  | "o1-preview"
  | "o1-mini"
  | "o3-mini"
  // Google Models
  | "gemini-2.0-flash"
  | "gemini-1.5-pro"
  | "gemini-1.5-flash"
  // Ollama/Local Models
  | "llama3.2"
  | "llama3.1"
  | "mistral"
  | "mixtral"
  | "codellama"
  | "phi-4"
  | "deepseek-coder"
  | string;

export type ModelSelectionModality = "text" | "vision" | "audio";
export type FreeTierKind =
  | "ongoing_free"
  | "rate_limited_included"
  | "monthly_credit"
  | "time_limited_credit"
  | "none";

// ===== MESSAGE TYPES =====

export interface LLMMessage {
  role: "system" | "user" | "assistant" | "tool";
  content: string | LLMContentPart[];
  name?: string;
  toolCallId?: string;
  toolCalls?: LLMToolCall[];
}

export interface LLMContentPart {
  type: "text" | "image" | "audio";
  text?: string;
  imageUrl?: string;
  imageBase64?: string;
  audioUrl?: string;
}

export interface LLMToolCall {
  id: string;
  type: "function";
  function: {
    name: string;
    arguments: string;
  };
}

export interface LLMTool {
  type: "function";
  function: {
    name: string;
    description: string;
    parameters: {
      type: "object";
      properties: Record<string, unknown>;
      required?: string[];
    };
  };
}

// ===== REQUEST/RESPONSE =====

export interface LLMProviderConfig {
  provider: LLMProvider;
  apiKey?: string | undefined;
  apiUrl?: string | undefined;
  model?: LLMModel | undefined;

  // Generation parameters
  temperature?: number | undefined;
  maxTokens?: number | undefined;
  topP?: number | undefined;
  topK?: number | undefined;
  frequencyPenalty?: number | undefined;
  presencePenalty?: number | undefined;
  stopSequences?: string[] | undefined;

  // Provider-specific options
  providerOptions?: Record<string, unknown> | undefined;

  // Performance settings
  timeout?: number | undefined;
  retryAttempts?: number | undefined;
  retryDelay?: number | undefined;

  // Features
  enableStreaming?: boolean | undefined;
  enableCaching?: boolean | undefined;
  cacheTimeout?: number | undefined;

  // Cost optimization
  enableCostOptimization?: boolean;
  maxCostPerRequest?: number;
  fallbackModels?: LLMModel[];
}

export interface LLMRequest {
  messages: LLMMessage[];
  model?: LLMModel;
  temperature?: number;
  maxTokens?: number;
  topP?: number;
  topK?: number;
  frequencyPenalty?: number;
  presencePenalty?: number;
  stopSequences?: string[];
  stream?: boolean;

  // Tool calling
  tools?: LLMTool[];
  toolChoice?:
    | "auto"
    | "none"
    | "required"
    | { type: "function"; function: { name: string } };

  // Provider-specific options
  providerOptions?: Record<string, unknown>;

  // Cost constraints
  costConstraints?: {
    maxCost?: number;
    preferredModels?: LLMModel[];
  };

  // Request metadata
  requestId?: string;
  metadata?: Record<string, unknown>;
}

export interface LLMResponse {
  id: string;
  model: LLMModel;
  provider: LLMProvider;

  // Content
  content: string;
  toolCalls?: LLMToolCall[];

  // Usage
  usage: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };

  // Cost tracking
  cost?: {
    promptCost: number;
    completionCost: number;
    totalCost: number;
    currency: string;
  };

  // Performance
  latency?: number;

  // Metadata
  finishReason?: "stop" | "length" | "tool_calls" | "content_filter";
  metadata?: Record<string, unknown>;
}

export interface LLMStreamEvent {
  type: "content" | "tool_call" | "error" | "done";
  delta?: {
    content?: string;
    toolCall?: Partial<LLMToolCall>;
  };
  error?: Error;
  usage?: LLMResponse["usage"];
  cost?: LLMResponse["cost"];
}

// ===== PROVIDER CAPABILITIES =====

export interface ProviderCapabilities {
  supportedModels: LLMModel[];
  maxContextLength: Record<string, number> & { [key: string]: number };
  maxOutputTokens: Record<string, number> & { [key: string]: number };

  // Feature support
  supportsStreaming: boolean;
  supportsToolCalling: boolean;
  supportsSystemMessages: boolean;
  supportsVision: boolean;
  supportsAudio: boolean;

  // Rate limits
  rateLimit?: {
    requestsPerMinute: number;
    tokensPerMinute: number;
    concurrentRequests: number;
  };

  // Pricing (per 1K tokens)
  pricing: Record<string, {
    promptCostPer1k: number;
    completionCostPer1k: number;
    currency: string;
  }> & { [key: string]: {
    promptCostPer1k: number;
    completionCostPer1k: number;
    currency: string;
  } | undefined };
}

// ===== ERROR TYPES =====

export class LLMProviderError extends Error {
  constructor(
    message: string,
    public code: string,
    public provider: LLMProvider,
    public statusCode?: number,
    public retryable: boolean = true,
    public details?: unknown
  ) {
    super(message);
    this.name = "LLMProviderError";
  }
}

export class RateLimitError extends LLMProviderError {
  constructor(
    message: string,
    provider: LLMProvider,
    public retryAfter?: number,
    details?: unknown
  ) {
    super(message, "RATE_LIMIT", provider, 429, true, details);
    this.name = "RateLimitError";
  }
}

export class AuthenticationError extends LLMProviderError {
  constructor(message: string, provider: LLMProvider, details?: unknown) {
    super(message, "AUTHENTICATION", provider, 401, false, details);
    this.name = "AuthenticationError";
  }
}

export class ModelNotFoundError extends LLMProviderError {
  constructor(model: string, provider: LLMProvider, details?: unknown) {
    super(`Model ${model} not found`, "MODEL_NOT_FOUND", provider, 404, false, details);
    this.name = "ModelNotFoundError";
  }
}

export class ProviderUnavailableError extends LLMProviderError {
  constructor(provider: LLMProvider, details?: unknown) {
    super(`Provider ${provider} is unavailable`, "PROVIDER_UNAVAILABLE", provider, 503, true, details);
    this.name = "ProviderUnavailableError";
  }
}

// ===== PROVIDER INTERFACE =====

export interface ModelInfo {
  model: LLMModel;
  name: string;
  description: string;
  contextLength: number;
  maxOutputTokens: number;
  supportedFeatures: string[];
  pricing?: {
    promptCostPer1k: number;
    completionCostPer1k: number;
    currency: string;
  };
  deprecated?: boolean;
  recommendedReplacement?: LLMModel;
}

export interface HealthCheckResult {
  healthy: boolean;
  latency?: number;
  error?: string;
  timestamp: Date;
  details?: Record<string, unknown>;
}

export interface ProviderStatus {
  available: boolean;
  currentLoad: number;
  queueLength: number;
  activeRequests: number;
  rateLimitRemaining?: number;
  rateLimitReset?: Date;
}

export interface CostEstimate {
  estimatedPromptTokens: number;
  estimatedCompletionTokens: number;
  estimatedTotalTokens: number;
  estimatedCost: {
    prompt: number;
    completion: number;
    total: number;
    currency: string;
  };
  confidence: number;
}

export interface UsageStats {
  period: { start: Date; end: Date };
  requests: number;
  tokens: { prompt: number; completion: number; total: number };
  cost: { prompt: number; completion: number; total: number; currency: string };
  errors: number;
  averageLatency: number;
  modelBreakdown: Record<string, { requests: number; tokens: number; cost: number }>;
}

export type UsagePeriod = "hour" | "day" | "week" | "month" | "all";

export interface ILLMProvider extends EventEmitter {
  readonly name: LLMProvider;
  readonly capabilities: ProviderCapabilities;
  config: LLMProviderConfig;

  // Core methods
  initialize(): Promise<void>;
  complete(request: LLMRequest): Promise<LLMResponse>;
  streamComplete(request: LLMRequest): AsyncIterable<LLMStreamEvent>;

  // Model management
  listModels(): Promise<LLMModel[]>;
  getModelInfo(model: LLMModel): Promise<ModelInfo>;
  validateModel(model: LLMModel): boolean;

  // Health and status
  healthCheck(): Promise<HealthCheckResult>;
  getStatus(): ProviderStatus;

  // Cost management
  estimateCost(request: LLMRequest): Promise<CostEstimate>;
  getUsage(period?: UsagePeriod): Promise<UsageStats>;

  // Cleanup
  destroy(): void;
}

// ===== MANAGER TYPES =====

export type LoadBalancingStrategy =
  | "round-robin"
  | "least-loaded"
  | "latency-based"
  | "cost-based"
  | "priority"
  | "intelligent";

export interface ProviderManagerConfig {
  providers: LLMProviderConfig[];
  defaultProvider?: LLMProvider;
  loadBalancing?: {
    enabled: boolean;
    strategy: LoadBalancingStrategy;
  };
  fallback?: {
    enabled: boolean;
    maxAttempts: number;
  };
  cache?: {
    enabled: boolean;
    ttl: number;
    maxSize: number;
  };
  costOptimization?: {
    enabled: boolean;
    maxCostPerRequest?: number;
  };
}

// ===== TYPE GUARDS =====

export function isLLMResponse(obj: unknown): obj is LLMResponse {
  return (
    typeof obj === "object" &&
    obj !== null &&
    "id" in obj &&
    "content" in obj &&
    "provider" in obj
  );
}

export function isLLMStreamEvent(obj: unknown): obj is LLMStreamEvent {
  return (
    typeof obj === "object" &&
    obj !== null &&
    "type" in obj &&
    ["content", "tool_call", "error", "done"].includes((obj as LLMStreamEvent).type)
  );
}

export function isLLMProviderError(error: unknown): error is LLMProviderError {
  return error instanceof LLMProviderError;
}

export function isRateLimitError(error: unknown): error is RateLimitError {
  return error instanceof RateLimitError;
}

// ===== TASK MANAGEMENT TYPES =====

export type TaskType =
  | "local_bash"
  | "local_agent"
  | "remote_agent"
  | "in_process_teammate"
  | "local_workflow"
  | "monitor_mcp"
  | "dream";

export type TaskStatus = "pending" | "running" | "completed" | "failed" | "killed" | "cancelled";

export interface TaskProgress {
  current: number;
  total: number;
  message?: string;
  toolUses?: number;
  toolName?: string;
}

export interface TaskOutput {
  stdout: string;
  stderr: string;
  exitCode?: number;
}

export interface Task {
  id: string;
  type: TaskType;
  status: TaskStatus;
  name: string;
  description?: string;
  command?: string;
  args?: string[];
  cwd?: string;
  env?: Record<string, string>;
  createdAt: Date;
  startedAt?: Date;
  completedAt?: Date;
  progress: TaskProgress;
  output: TaskOutput;
  error?: string;
  metadata?: Record<string, unknown>;
  isBackground: boolean;
  stallThresholdMs: number;
  lastActivityAt: Date;
  parentTaskId?: string;
  childTaskIds: string[];
  tags: string[];
}

export interface TaskCreateOptions {
  type: TaskType;
  name: string;
  description?: string;
  command?: string;
  args?: string[];
  cwd?: string;
  env?: Record<string, string>;
  metadata?: Record<string, unknown>;
  isBackground?: boolean;
  stallThresholdMs?: number;
  parentTaskId?: string;
  tags?: string[];
}

export interface TaskFilter {
  status?: TaskStatus | TaskStatus[];
  type?: TaskType | TaskType[];
  isBackground?: boolean;
  tags?: string[];
  before?: Date;
  after?: Date;
}

export interface TaskStats {
  total: number;
  byStatus: Record<TaskStatus, number>;
  byType: Record<TaskType, number>;
  running: number;
  background: number;
  stalled: number;
}

export interface TaskEvent {
  taskId: string;
  type: "created" | "started" | "progress" | "output" | "completed" | "failed" | "killed" | "cancelled" | "stalled";
  timestamp: Date;
  data?: unknown;
}

export type TaskEventListener = (event: TaskEvent, task: Task) => void;

// ===== CONTEXT MANAGEMENT TYPES =====

/**
 * Represents a single entry in the conversation context
 */
export interface ContextMessage {
  id: string;
  role: "system" | "user" | "assistant" | "tool";
  content: string | LLMContentPart[];
  timestamp: Date;
  tokenCount?: number;
  metadata?: {
    provider?: LLMProvider;
    model?: string;
    latency?: number;
    cost?: number;
    hasImages?: boolean;
    imageCount?: number;
    [key: string]: string | number | boolean | undefined;
  };
}

/**
 * Context window state for a conversation session
 */
export interface ContextWindow {
  id: string;
  messages: ContextMessage[];
  totalTokens: number;
  maxTokens: number;
  remainingTokens: number;
  usagePercent: number;
  createdAt: Date;
  updatedAt: Date;
  metadata?: {
    title?: string;
    description?: string;
    tags?: string[];
  };
}

/**
 * Token usage statistics for context tracking
 */
export interface ContextStats {
  totalMessages: number;
  totalTokens: number;
  userTokens: number;
  assistantTokens: number;
  systemTokens: number;
  imageTokens: number;
  byModel: Record<string, {
    messages: number;
    tokens: number;
  }>;
  byProvider: Record<string, {
    messages: number;
    tokens: number;
  }>;
  history: Array<{
    timestamp: Date;
    totalTokens: number;
    messageCount: number;
  }>;
}

/**
 * Compaction strategy types
 */
export type CompactStrategy = "snip" | "microcompact" | "reactive" | "summary";

/**
 * Compaction result
 */
export interface CompactResult {
  success: boolean;
  strategy: CompactStrategy;
  messagesBefore: number;
  messagesAfter: number;
  tokensBefore: number;
  tokensAfter: number;
  tokensSaved: number;
  removedImages?: number;
  summary?: string;
  replacedMessages?: Array<{
    originalIndex: number;
    replacement: string;
  }>;
  error?: string;
}

/**
 * Context summary for session overview
 */
export interface ContextSummary {
  sessionId: string;
  title?: string;
  messageCount: number;
  totalTokens: number;
  duration: number; // in seconds
  startTime: Date;
  endTime?: Date;
  topics?: string[];
  keyExchanges?: Array<{
    userMessage: string;
    assistantResponse: string;
    timestamp: Date;
  }>;
  cost?: {
    total: number;
    currency: string;
  };
}

/**
 * Snip operation result
 */
export interface SnipResult {
  success: boolean;
  removedMessages: number;
  removedTokens: number;
  removedImages: number;
  newStartIndex: number;
}

/**
 * Context manager interface for managing conversation context
 */
export interface IContextManager {
  getContext(): ContextWindow;
  getStats(): ContextStats;
  addMessage(message: Omit<ContextMessage, "id" | "timestamp">): ContextMessage;
  compact(strategy: CompactStrategy, options?: CompactOptions): Promise<CompactResult>;
  snip(count: number): SnipResult;
  generateSummary(): Promise<ContextSummary>;
  clear(): void;
  setMaxTokens(maxTokens: number): void;
}

/**
 * Options for compaction operations
 */
export interface CompactOptions {
  preserveRecent?: number; // Number of recent messages to preserve
  preserveSystem?: boolean; // Keep system messages
  generateSummary?: boolean; // Generate summary of removed content
  targetTokens?: number; // Target token count after compaction
  removeImages?: boolean; // Remove images from old messages
}

// ===== LEGACY COMPATIBILITY EXPORTS (for migration) =====

/** @deprecated Use LLMProvider instead */
export type ProviderId = LLMProvider;

/** @deprecated Use LLMResponse instead */
export type OpenRouterChatResponse = LLMResponse;

/** @deprecated Use ILLMProvider interface instead */
export type NormalizedModel = {
  id: string;
  routeId: string;
  provider: LLMProvider;
  name: string;
  description?: string;
  contextLength: number;
  inputModalities: string[];
  outputModalities: string[];
  supportedParameters: string[];
  pricing: {
    prompt: string;
    completion: string;
  };
  isFree: boolean;
  isRouterFallback: boolean;
  freeTierKind?: FreeTierKind;
  docs?: string;
  freeTierNotes?: string;
  executable?: boolean;
  source?: "direct" | "catalog";
  raw: unknown;
};
