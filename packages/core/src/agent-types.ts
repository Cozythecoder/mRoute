/**
 * Agent Types - Core type definitions for the Agent spawning system
 */

// ============================================
// Agent Status and Modes
// ============================================

export type SpawnerAgentStatus = 'pending' | 'running' | 'paused' | 'completed' | 'failed' | 'killed';

export type SpawnerAgentMode = 'sync' | 'async' | 'background';

export type SpawnerAgentType = 'coder' | 'reviewer' | 'architect' | 'tester' | 'debugger' | 'custom';

// ============================================
// Agent Configuration
// ============================================

export interface SpawnerAgentConfig {
  /** Unique identifier */
  id: string;
  /** Human-readable name */
  name: string;
  /** Agent type */
  type: SpawnerAgentType;
  /** Execution mode */
  mode: SpawnerAgentMode;
  /** Initial prompt/task for the agent */
  prompt: string;
  /** Parent agent ID (for teammate spawning) */
  parentId: string | undefined;
  /** Worktree isolation settings */
  worktree: WorktreeConfig | undefined;
  /** Remote agent configuration */
  remote: RemoteConfig | undefined;
  /** Token budget settings */
  tokenBudget: TokenBudget | undefined;
  /** Environment variables */
  env: Record<string, string> | undefined;
  /** Working directory */
  cwd: string | undefined;
  /** Provider preference */
  provider: string | undefined;
  /** Model preference */
  model: string | undefined;
  /** Maximum execution time in ms (default: 5 min) */
  timeoutMs: number | undefined;
  /** Created timestamp */
  createdAt: Date;
}

export interface WorktreeConfig {
  /** Enable worktree isolation */
  enabled: boolean;
  /** Worktree name (auto-generated if not provided) */
  name?: string;
  /** Base branch to create worktree from */
  baseBranch?: string;
  /** Whether to keep worktree after agent completes */
  preserve?: boolean;
}

export interface RemoteConfig {
  /** Enable remote execution */
  enabled: boolean;
  /** Remote trigger ID for remote agents */
  triggerId?: string;
  /** Remote URL if applicable */
  url?: string;
}

export interface TokenBudget {
  /** Maximum prompt tokens */
  promptTokens: number;
  /** Maximum completion tokens */
  completionTokens: number;
  /** Total token limit */
  totalTokens: number;
  /** Current usage */
  used?: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
}

// ============================================
// Agent Runtime State
// ============================================

export interface SpawnerAgent {
  /** Agent configuration */
  config: SpawnerAgentConfig;
  /** Current status */
  status: SpawnerAgentStatus;
  /** Process ID (if local process) */
  pid: number | undefined;
  /** Worktree path (if created) */
  worktreePath: string | undefined;
  /** Output buffer */
  output: SpawnerAgentOutput[];
  /** Message history */
  messages: SpawnerAgentMessage[];
  /** Child agents spawned by this agent */
  children: string[];
  /** Start time */
  startedAt: Date | undefined;
  /** Completion time */
  completedAt: Date | undefined;
  /** Error information */
  error: SpawnerAgentError | undefined;
  /** Current token usage */
  tokenUsage: TokenUsage;
  /** SSE subscribers for output streaming */
  subscribers: Set<(output: SpawnerAgentOutput) => void>;
}

export interface SpawnerAgentOutput {
  /** Output type */
  type: 'stdout' | 'stderr' | 'system' | 'result' | 'error';
  /** Content */
  content: string;
  /** Timestamp */
  timestamp: Date;
  /** Sequence number for ordering */
  sequence: number;
}

export interface SpawnerAgentMessage {
  /** Message direction */
  direction: 'in' | 'out';
  /** Message content */
  content: string;
  /** Timestamp */
  timestamp: Date;
  /** Message type */
  type: 'text' | 'command' | 'result' | 'status';
}

export interface SpawnerAgentError {
  /** Error code */
  code: string;
  /** Error message */
  message: string;
  /** Stack trace */
  stack: string | undefined;
  /** Additional details */
  details: Record<string, unknown> | undefined;
}

export interface TokenUsage {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  /** Whether budget exceeded */
  exceeded: boolean;
}

// ============================================
// Agent Manager Events
// ============================================

export interface SpawnerAgentManagerEvents {
  'agent:spawned': { agentId: string; config: SpawnerAgentConfig };
  'agent:started': { agentId: string; pid: number | undefined };
  'agent:output': { agentId: string; output: SpawnerAgentOutput };
  'agent:message': { agentId: string; message: SpawnerAgentMessage };
  'agent:status': { agentId: string; status: SpawnerAgentStatus; previousStatus: SpawnerAgentStatus };
  'agent:completed': { agentId: string; result: unknown | undefined };
  'agent:failed': { agentId: string; error: SpawnerAgentError };
  'agent:killed': { agentId: string; reason: string | undefined };
  'agent:tokenUsage': { agentId: string; usage: TokenUsage };
  'agent:budgetExceeded': { agentId: string; usage: TokenUsage };
}

// ============================================
// API Request/Response Types
// ============================================

export interface SpawnAgentRequest {
  name: string | undefined;
  type: SpawnerAgentType | undefined;
  mode: SpawnerAgentMode | undefined;
  prompt: string;
  parentId: string | undefined;
  worktree: WorktreeConfig | undefined;
  remote: RemoteConfig | undefined;
  tokenBudget: TokenBudget | undefined;
  env: Record<string, string> | undefined;
  cwd: string | undefined;
  provider: string | undefined;
  model: string | undefined;
  timeoutMs: number | undefined;
}

export interface SpawnAgentResponse {
  id: string;
  name: string;
  type: SpawnerAgentType;
  mode: SpawnerAgentMode;
  status: SpawnerAgentStatus;
  createdAt: string;
  worktreeName: string | undefined;
}

export interface SpawnerAgentListResponse {
  agents: Array<{
    id: string;
    name: string;
    type: SpawnerAgentType;
    mode: SpawnerAgentMode;
    status: SpawnerAgentStatus;
    createdAt: string;
    startedAt: string | undefined;
    completedAt: string | undefined;
    tokenUsage: TokenUsage;
    parentId: string | undefined;
    children: string[];
  }>;
  total: number;
  running: number;
}

export interface SpawnerAgentDetailResponse {
  id: string;
  config: SpawnerAgentConfig;
  status: SpawnerAgentStatus;
  pid: number | undefined;
  startedAt: string | undefined;
  completedAt: string | undefined;
  tokenUsage: TokenUsage;
  error: SpawnerAgentError | undefined;
  parentId: string | undefined;
  children: string[];
  messageCount: number;
  outputCount: number;
}

export interface SpawnerAgentOutputResponse {
  outputs: SpawnerAgentOutput[];
  total: number;
  hasMore: boolean;
}

export interface SendMessageRequest {
  content: string;
  type: 'text' | 'command' | undefined;
}

export interface SendMessageResponse {
  messageId: string;
  sentAt: string;
}

export interface KillAgentRequest {
  reason: string | undefined;
  force: boolean | undefined;
}

export interface KillAgentResponse {
  id: string;
  status: SpawnerAgentStatus;
  killedAt: string;
}

// ============================================
// Agent Templates
// ============================================

export interface SpawnerAgentTemplate {
  type: SpawnerAgentType;
  name: string;
  description: string;
  defaultMode: SpawnerAgentMode;
  defaultTokenBudget: TokenBudget;
  systemPrompt: string;
  capabilities: string[];
}
