/**
 * Real Agent Execution System - Types and Protocols
 *
 * Defines agent types, communication protocols, and lifecycle types
 * for the real agent execution system.
 */

import type { ChildProcess } from 'node:child_process';
import type { Readable, Writable } from 'node:stream';

// ============================================
// Agent Types
// ============================================

export type AgentType = 'local' | 'remote' | 'docker' | 'swarm';

export type AgentStatus =
  | 'spawning'      // Initial spawn requested
  | 'initializing'  // Process/container starting
  | 'ready'         // Agent initialized and ready
  | 'executing'     // Task is being executed
  | 'paused'        // Execution paused
  | 'completed'     // Task completed successfully
  | 'failed'        // Execution failed
  | 'killed'        // Manually terminated
  | 'crashed'       // Unexpected termination
  | 'restarting';   // Auto-restart in progress

export type AgentPriority = 'low' | 'normal' | 'high' | 'critical';

// ============================================
// Agent Configuration
// ============================================

export interface AgentConfig {
  /** Unique agent ID */
  id: string;
  /** Human-readable name */
  name: string;
  /** Agent type */
  type: AgentType;
  /** Agent role/template (coder, reviewer, etc.) */
  role: string;
  /** Agent priority */
  priority: AgentPriority;
  /** Working directory */
  cwd: string;
  /** Environment variables */
  env: Record<string, string>;
  /** Timeout in milliseconds */
  timeoutMs: number;
  /** Auto-restart on failure */
  autoRestart: boolean;
  /** Maximum restart attempts */
  maxRestarts: number;
  /** Resource limits */
  resources?: ResourceLimits;
  /** Docker-specific config */
  docker?: DockerConfig;
  /** Swarm-specific config */
  swarm?: SwarmConfig;
  /** Remote-specific config */
  remote?: RemoteConfig;
  /** Created timestamp */
  createdAt: Date;
  /** Parent agent ID (if spawned by another agent) */
  parentId?: string;
}

export interface ResourceLimits {
  /** Max CPU cores */
  cpu?: number;
  /** Max memory in MB */
  memoryMB?: number;
  /** Max disk in MB */
  diskMB?: number;
  /** Max file descriptors */
  fileDescriptors?: number;
}

export interface DockerConfig {
  /** Docker image */
  image: string;
  /** Container name (auto-generated if not provided) */
  containerName?: string;
  /** Port mappings */
  ports?: Record<string, string>;
  /** Volume mounts */
  volumes?: Array<{ host: string; container: string; mode?: 'ro' | 'rw' }>;
  /** Network mode */
  network?: string;
  /** Additional Docker run args */
  runArgs?: string[];
}

export interface SwarmConfig {
  /** Swarm ID */
  swarmId: string;
  /** Agent role in swarm (worker, coordinator, etc.) */
  swarmRole: 'coordinator' | 'worker' | 'specialist';
  /** Coordinator endpoint */
  coordinatorUrl?: string;
  /** Communication port */
  port?: number;
}

export interface RemoteConfig {
  /** Remote host */
  host: string;
  /** Remote port */
  port: number;
  /** Authentication token */
  authToken?: string;
  /** Use TLS */
  tls?: boolean;
  /** WebSocket URL for communication */
  websocketUrl?: string;
}

// ============================================
// Task Definition
// ============================================

export interface AgentTask {
  /** Task ID */
  id: string;
  /** Task type */
  type: string;
  /** Task description/prompt */
  description: string;
  /** Input data */
  input?: Record<string, unknown>;
  /** Expected outputs */
  expectedOutputs?: string[];
  /** Task deadline */
  deadline?: Date;
  /** Dependencies (task IDs that must complete first) */
  dependencies?: string[];
  /** Maximum execution time */
  timeoutMs?: number;
  /** Created timestamp */
  createdAt: Date;
}

export interface TaskResult {
  /** Task ID */
  taskId: string;
  /** Success status */
  success: boolean;
  /** Result data */
  data?: Record<string, unknown>;
  /** Output logs */
  output: string[];
  /** Error information */
  error?: TaskError;
  /** Execution time in ms */
  executionTimeMs: number;
  /** Timestamp */
  completedAt: Date;
}

export interface TaskError {
  code: string;
  message: string;
  stack?: string;
  details?: Record<string, unknown>;
}

export interface TaskProgress {
  /** Task ID */
  taskId: string;
  /** Progress percentage (0-100) */
  percent: number;
  /** Current step */
  step: string;
  /** Status message */
  message: string;
  /** Timestamp */
  timestamp: Date;
  /** Intermediate results */
  partialResults?: Record<string, unknown>;
}

// ============================================
// Agent Runtime State
// ============================================

export interface AgentRuntime {
  /** Agent configuration */
  config: AgentConfig;
  /** Current status */
  status: AgentStatus;
  /** Current task (if any) */
  currentTask?: AgentTask;
  /** Completed tasks */
  completedTasks: TaskResult[];
  /** Pending tasks queue */
  pendingTasks: AgentTask[];
  /** Process information */
  process: ProcessInfo;
  /** Resource usage */
  resources: ResourceUsage;
  /** Health status */
  health: HealthStatus;
  /** Agent logs */
  logs: AgentLogEntry[];
  /** Output buffer for streaming */
  outputBuffer: AgentOutput[];
  /** Message handlers */
  messageHandlers: Set<(message: AgentMessage) => void>;
  /** Progress handlers */
  progressHandlers: Set<(progress: TaskProgress) => void>;
  /** Restart count */
  restartCount: number;
  /** Spawned timestamp */
  spawnedAt: Date;
  /** Started timestamp */
  startedAt?: Date;
  /** Last activity timestamp */
  lastActivityAt?: Date;
  /** Child agents spawned by this agent */
  children: string[];
}

export interface ProcessInfo {
  /** Process ID */
  pid?: number;
  /** Container ID (for Docker agents) */
  containerId?: string;
  /** Exit code (if process ended) */
  exitCode?: number;
  /** Command that was executed */
  command?: string;
  /** Process streams */
  stdin?: Writable;
  stdout?: Readable;
  stderr?: Readable;
  /** Child process reference (for local/remote) */
  childProcess?: ChildProcess;
  /** WebSocket connection (for remote) */
  websocket?: WebSocket;
}

export interface ResourceUsage {
  /** CPU usage percentage */
  cpuPercent: number;
  /** Memory usage in MB */
  memoryMB: number;
  /** Peak memory usage in MB */
  peakMemoryMB: number;
  /** Disk usage in MB */
  diskMB: number;
  /** Network I/O bytes */
  networkIO: { rx: number; tx: number };
  /** Timestamp of last update */
  lastUpdate: Date;
}

export interface HealthStatus {
  /** Is agent healthy */
  healthy: boolean;
  /** Last health check timestamp */
  lastCheck: Date;
  /** Consecutive failures */
  consecutiveFailures: number;
  /** Health check message */
  message?: string;
}

export interface AgentLogEntry {
  /** Log level */
  level: 'debug' | 'info' | 'warn' | 'error';
  /** Log message */
  message: string;
  /** Timestamp */
  timestamp: Date;
  /** Source (stdout, stderr, system) */
  source: 'stdout' | 'stderr' | 'system' | 'agent';
  /** Sequence number */
  sequence: number;
}

export interface AgentOutput {
  /** Output type */
  type: 'stdout' | 'stderr' | 'system' | 'result' | 'error' | 'progress';
  /** Content */
  content: string;
  /** Timestamp */
  timestamp: Date;
  /** Sequence number */
  sequence: number;
}

// ============================================
// Communication Protocol
// ============================================

export interface AgentMessage {
  /** Message type */
  type: MessageType;
  /** Message payload */
  payload: unknown;
  /** Timestamp */
  timestamp: Date;
  /** Correlation ID for request/response */
  correlationId?: string;
}

export type MessageType =
  | 'init'           // Initialize agent
  | 'init_complete'  // Agent initialized
  | 'task_assign'    // Assign task to agent
  | 'task_accept'    // Agent accepted task
  | 'task_reject'    // Agent rejected task
  | 'task_progress'  // Task progress update
  | 'task_complete'  // Task completed
  | 'task_failed'    // Task failed
  | 'heartbeat'      // Health check ping
  | 'heartbeat_ack'  // Health check response
  | 'shutdown'       // Request shutdown
  | 'shutdown_ack'   // Shutdown acknowledged
  | 'error'          // Error message
  | 'log'            // Log message
  | 'ping'           // Ping
  | 'pong';          // Pong

export interface InitMessage {
  agentId: string;
  role: string;
  config: AgentConfig;
}

export interface TaskAssignMessage {
  task: AgentTask;
  timeoutMs: number;
}

export interface TaskCompleteMessage {
  taskId: string;
  result: TaskResult;
}

export interface TaskFailedMessage {
  taskId: string;
  error: TaskError;
}

export interface HeartbeatMessage {
  agentId: string;
  status: AgentStatus;
  resources: ResourceUsage;
  timestamp: Date;
}

// ============================================
// Agent Runner Interface
// ============================================

export interface AgentRunner {
  /** Agent type this runner handles */
  readonly type: AgentType;

  /** Spawn a new agent */
  spawn(config: AgentConfig): Promise<AgentRuntime>;

  /** Send message to agent */
  sendMessage(runtime: AgentRuntime, message: AgentMessage): Promise<boolean>;

  /** Assign task to agent */
  assignTask(runtime: AgentRuntime, task: AgentTask): Promise<boolean>;

  /** Kill agent */
  kill(runtime: AgentRuntime, force?: boolean): Promise<boolean>;

  /** Get resource usage */
  getResourceUsage(runtime: AgentRuntime): Promise<ResourceUsage>;

  /** Check agent health */
  checkHealth(runtime: AgentRuntime): Promise<HealthStatus>;
}

// ============================================
// Manager Events
// ============================================

export interface AgentManagerEvents {
  'agent:spawned': { agentId: string; type: AgentType; config: AgentConfig };
  'agent:initializing': { agentId: string };
  'agent:ready': { agentId: string };
  'agent:executing': { agentId: string; taskId: string };
  'agent:progress': { agentId: string; progress: TaskProgress };
  'agent:completed': { agentId: string; taskId: string; result: TaskResult };
  'agent:failed': { agentId: string; taskId?: string; error: TaskError };
  'agent:killed': { agentId: string; reason?: string };
  'agent:crashed': { agentId: string; exitCode?: number };
  'agent:restarting': { agentId: string; attempt: number; maxAttempts: number };
  'agent:log': { agentId: string; entry: AgentLogEntry };
  'agent:output': { agentId: string; output: AgentOutput };
  'agent:resourceUsage': { agentId: string; usage: ResourceUsage };
  'agent:health': { agentId: string; health: HealthStatus };
  'task:assigned': { agentId: string; task: AgentTask };
  'task:progress': { agentId: string; progress: TaskProgress };
  'task:completed': { agentId: string; result: TaskResult };
  'task:failed': { agentId: string; error: TaskError };
}

// ============================================
// Spawn Request/Response
// ============================================

export interface SpawnRequest {
  name?: string;
  type: AgentType;
  role: string;
  prompt: string;
  priority?: AgentPriority;
  cwd?: string;
  env?: Record<string, string>;
  timeoutMs?: number;
  autoRestart?: boolean;
  maxRestarts?: number;
  resources?: ResourceLimits;
  docker?: DockerConfig;
  swarm?: SwarmConfig;
  remote?: RemoteConfig;
  parentId?: string;
}

export interface SpawnResponse {
  agentId: string;
  name: string;
  type: AgentType;
  role: string;
  status: AgentStatus;
  pid?: number;
  containerId?: string;
  createdAt: string;
}

export interface AgentListItem {
  id: string;
  name: string;
  type: AgentType;
  role: string;
  status: AgentStatus;
  pid?: number;
  containerId?: string;
  currentTaskId?: string;
  pendingTasks: number;
  completedTasks: number;
  resourceUsage: ResourceUsage;
  health: HealthStatus;
  spawnedAt: string;
  startedAt?: string;
  lastActivityAt?: string;
  parentId?: string;
  children: string[];
  restartCount: number;
}

export interface AgentDetail extends AgentListItem {
  config: AgentConfig;
  currentTask?: AgentTask;
  completedTaskResults: TaskResult[];
  pendingTaskList: AgentTask[];
  logs: AgentLogEntry[];
  process: ProcessInfo;
}
