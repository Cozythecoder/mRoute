/**
 * Hooks Automation System - Type Definitions
 *
 * Comprehensive type system for the hooks automation infrastructure,
 * implementing pre/post task hooks, session management, git integration,
 * memory coordination, neural pattern training, and MCP integration.
 */

// ===== Core Hook Types =====

export type HookType =
  | 'pre-task'
  | 'post-task'
  | 'pre-edit'
  | 'post-edit'
  | 'pre-command'
  | 'post-command'
  | 'session-start'
  | 'session-end'
  | 'session-restore'
  | 'git-pre-commit'
  | 'git-post-commit'
  | 'git-pre-push'
  | 'git-post-merge'
  | 'memory-write'
  | 'memory-read'
  | 'memory-sync'
  | 'neural-train'
  | 'neural-predict'
  | 'neural-adapt'
  | 'mcp-initialized'
  | 'agent-spawned'
  | 'task-orchestrated'
  | 'notify'
  | 'route'
  | 'explain';

export type HookPriority = 'critical' | 'high' | 'normal' | 'low';

export interface HookContext {
  sessionId: string;
  timestamp: number;
  correlationId: string;
  metadata: Record<string, unknown>;
  memory: MemoryContext;
  performance: PerformanceContext;
}

export interface MemoryContext {
  namespace: string;
  provider: string;
  ttl?: number;
  cache: Map<string, unknown>;
}

export interface PerformanceContext {
  metrics: Map<string, PerformanceMetric>;
  bottlenecks: BottleneckInfo[];
  optimizations: OptimizationSuggestion[];
}

export interface PerformanceMetric {
  name: string;
  value: number;
  unit: string;
  timestamp: number;
  tags: string[];
}

export interface BottleneckInfo {
  component: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  impact: number; // 0-1
  suggestions: string[];
}

export interface OptimizationSuggestion {
  type: 'cache' | 'parallel' | 'batch' | 'algorithm' | 'resource';
  target: string;
  expectedImprovement: number;
  implementation: string;
  risk: 'low' | 'medium' | 'high';
}

// ===== Hook Registration =====

export interface HookRegistration {
  id: string;
  type: HookType;
  handler: HookHandler;
  priority: number;
  filter?: HookFilter;
  options?: HookOptions;
}

export type HookHandler = (
  payload: HookPayload,
  context: HookContext
) => Promise<HookResult>;

export interface HookFilter {
  patterns?: string[];
  operations?: string[];
  conditions?: Array<{
    field: string;
    operator: 'eq' | 'ne' | 'gt' | 'lt' | 'gte' | 'lte' | 'in' | 'nin' | 'regex' | 'contains';
    value: unknown;
  }>;
}

export interface HookOptions {
  async?: boolean;
  timeout?: number;
  retries?: number;
  continueOnError?: boolean;
  cache?: {
    enabled: boolean;
    ttl: number;
  };
}

// ===== Hook Payloads =====

export type HookPayload =
  | PreTaskPayload
  | PostTaskPayload
  | PreEditPayload
  | PostEditPayload
  | PreCommandPayload
  | PostCommandPayload
  | SessionPayload
  | GitPayload
  | MemoryPayload
  | NeuralPayload
  | McpPayload
  | NotifyPayload
  | RoutePayload;

// Task Hooks

export interface PreTaskPayload {
  type: 'pre-task';
  description: string;
  taskId?: string;
  autoSpawnAgents?: boolean;
  loadMemory?: boolean;
  optimizeTopology?: boolean;
  estimateComplexity?: boolean;
}

export interface PostTaskPayload {
  type: 'post-task';
  taskId: string;
  success: boolean;
  duration: number;
  tokensUsed?: number;
  filesModified?: string[];
  analyzePerformance?: boolean;
  storeDecisions?: boolean;
  exportLearnings?: boolean;
  generateReport?: boolean;
}

// Edit Hooks

export interface PreEditPayload {
  type: 'pre-edit';
  filePath: string;
  autoAssignAgent?: boolean;
  validateSyntax?: boolean;
  checkConflicts?: boolean;
  backupFile?: boolean;
}

export interface PostEditPayload {
  type: 'post-edit';
  filePath: string;
  autoFormat?: boolean;
  memoryKey?: string;
  trainPatterns?: boolean;
  validateOutput?: boolean;
  changes?: {
    added: number;
    removed: number;
  };
}

// Command Hooks

export interface PreCommandPayload {
  type: 'pre-command';
  command: string;
  checkSafety?: boolean;
  estimateResources?: boolean;
  requireConfirmation?: boolean;
}

export interface PostCommandPayload {
  type: 'post-command';
  command: string;
  exitCode: number;
  output?: string;
  logOutput?: boolean;
  updateMetrics?: boolean;
  storeResult?: boolean;
}

// Session Hooks

export interface SessionPayload {
  type: 'session-start' | 'session-end' | 'session-restore';
  sessionId: string;
  loadContext?: boolean;
  initAgents?: boolean;
  saveState?: boolean;
  exportMetrics?: boolean;
  generateSummary?: boolean;
  cleanupTemp?: boolean;
  restoreMemory?: boolean;
  restoreAgents?: boolean;
  previousSessionId?: string;
}

// Git Hooks

export type GitOperation = 'pre-commit' | 'post-commit' | 'pre-push' | 'post-merge' | 'pre-rebase';

export interface GitPayload {
  type: 'git-pre-commit' | 'git-post-commit' | 'git-pre-push' | 'git-post-merge';
  operation: GitOperation;
  repository: string;
  branch: string;
  commitHash?: string;
  commitMessage?: string;
  files?: string[];
  validateQuality?: boolean;
  runTests?: boolean;
  checkSecurity?: boolean;
}

// Memory Hooks

export interface MemoryPayload {
  type: 'memory-write' | 'memory-read' | 'memory-sync';
  operation: 'store' | 'retrieve' | 'sync' | 'persist' | 'expire';
  namespace: string;
  key?: string;
  value?: unknown;
  ttl?: number;
  provider?: string;
  crossProvider?: boolean;
  syncTargets?: string[];
}

// Neural Hooks

export interface NeuralPayload {
  type: 'neural-train' | 'neural-predict' | 'neural-adapt';
  operation: 'train' | 'predict' | 'adapt' | 'analyze';
  modelId: string;
  patterns?: NeuralPattern[];
  trainingData?: TrainingData;
  prediction?: Prediction;
  accuracy?: number;
  adaptations?: Adaptation[];
}

export interface NeuralPattern {
  id: string;
  type: 'success' | 'failure' | 'optimization' | 'behavior';
  confidence: number;
  occurrences: number;
  context: Record<string, unknown>;
}

export interface TrainingData {
  inputs: unknown[];
  outputs: unknown[];
  labels?: string[];
  weights?: number[];
  batchSize: number;
  epochs: number;
}

export interface Prediction {
  input: unknown;
  output: unknown;
  confidence: number;
  alternatives: Array<{
    output: unknown;
    confidence: number;
  }>;
}

export interface Adaptation {
  type: 'parameter' | 'architecture' | 'strategy';
  target: string;
  oldValue: unknown;
  newValue: unknown;
  reason: string;
  impact: number;
}

// MCP Hooks

export interface McpPayload {
  type: 'mcp-initialized' | 'agent-spawned' | 'task-orchestrated';
  swarmId?: string;
  agentId?: string;
  agentType?: string;
  taskId?: string;
  serverName?: string;
  tools?: string[];
}

// Notification Hooks

export interface NotifyPayload {
  type: 'notify';
  message: string;
  level: 'info' | 'warning' | 'error' | 'success';
  swarmStatus?: boolean;
  broadcast?: boolean;
  metadata?: Record<string, unknown>;
}

// Routing Hooks

export interface RoutePayload {
  type: 'route';
  task: string;
  agentTypes: string[];
  complexity: 'low' | 'medium' | 'high' | 'critical';
  estimatedMinutes?: number;
  recommendedTopology?: 'hierarchical' | 'mesh' | 'adaptive';
}

// ===== Hook Results =====

export interface HookResult {
  continue: boolean;
  reason?: string;
  warnings?: string[];
  modified?: boolean;
  payload?: unknown;
  metadata?: Record<string, unknown>;
  sideEffects?: SideEffect[];
}

export interface SideEffect {
  type: 'memory' | 'neural' | 'metric' | 'notification' | 'log' | 'git' | 'mcp';
  action: string;
  data: unknown;
}

// ===== Automation Configuration =====

export interface HooksAutomationConfig {
  enabled: boolean;
  debug?: boolean;
  timeout?: number;
  maxConcurrentHooks?: number;
  defaultThrottleMs?: number;
  defaultDebounceMs?: number;
  enableMetrics?: boolean;
  enablePersistence?: boolean;
  logLevel?: 'debug' | 'info' | 'warn' | 'error';
  hooks: {
    preTask?: PreTaskHookConfig;
    postTask?: PostTaskHookConfig;
    session?: SessionHookConfig;
    git?: GitHookConfig;
    memory?: MemoryHookConfig;
    neural?: NeuralHookConfig;
    mcp?: McpHookConfig;
  };
}

export interface PreTaskHookConfig {
  enabled: boolean;
  autoSpawnAgents?: boolean;
  loadMemory?: boolean;
  optimizeTopology?: boolean;
  estimateComplexity?: boolean;
  minComplexityForSwarm?: number;
}

export interface PostTaskHookConfig {
  enabled: boolean;
  analyzePerformance?: boolean;
  storeDecisions?: boolean;
  exportLearnings?: boolean;
  generateReport?: boolean;
}

export interface SessionHookConfig {
  enabled: boolean;
  autoSave?: boolean;
  autoRestore?: boolean;
  exportMetrics?: boolean;
  generateSummary?: boolean;
  cleanupTemp?: boolean;
  persistencePath?: string;
}

export interface GitHookConfig {
  enabled: boolean;
  validateQuality?: boolean;
  runTests?: boolean;
  checkSecurity?: boolean;
  autoFormat?: boolean;
  protectedBranches?: string[];
  requiredStatusChecks?: string[];
}

export interface MemoryHookConfig {
  enabled: boolean;
  defaultNamespace?: string;
  defaultProvider?: string;
  autoSync?: boolean;
  crossProviderSync?: boolean;
  ttl?: number;
}

export interface NeuralHookConfig {
  enabled: boolean;
  modelId?: string;
  autoTrain?: boolean;
  trainingMode?: 'online' | 'batch' | 'hybrid';
  minConfidenceThreshold?: number;
  maxPatterns?: number;
}

export interface McpHookConfig {
  enabled: boolean;
  autoInitialize?: boolean;
  defaultServers?: string[];
  toolTimeout?: number;
  retryAttempts?: number;
}

// ===== Metrics & Monitoring =====

export interface HookMetrics {
  totalExecutions: number;
  successfulExecutions: number;
  failedExecutions: number;
  avgExecutionTime: number;
  cacheHitRate: number;
  hookTypeMetrics: Partial<Record<HookType, HookTypeMetric>>;
}

export interface HookTypeMetric {
  executions: number;
  avgDuration: number;
  errorRate: number;
  lastExecuted: number;
}

// ===== Event System =====

export interface HookEvent {
  id: string;
  type: HookType;
  timestamp: number;
  correlationId: string;
  payload: HookPayload;
  result?: HookResult;
  duration?: number;
  error?: Error;
}

export type HookEventListener = (event: HookEvent) => void | Promise<void>;

// ===== Session State =====

export interface SessionState {
  sessionId: string;
  startedAt: number;
  endedAt?: number;
  tasks: TaskRecord[];
  decisions: DecisionRecord[];
  metrics: SessionMetrics;
  context: Record<string, unknown>;
}

export interface TaskRecord {
  taskId: string;
  description: string;
  startedAt: number;
  completedAt?: number;
  success?: boolean;
  filesModified: string[];
  tokensUsed: number;
}

export interface DecisionRecord {
  timestamp: number;
  context: string;
  decision: string;
  reasoning: string;
  outcome?: 'success' | 'failure' | 'pending';
}

export interface SessionMetrics {
  commandsRun: number;
  filesModified: number;
  tokensUsed: number;
  tasksCompleted: number;
  tasksFailed: number;
  avgTaskDuration: number;
}
