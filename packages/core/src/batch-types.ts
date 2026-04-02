/**
 * Batch Job Types - Multi-phase batch operations with worktree isolation
 *
 * Batch jobs enable large-scale codebase operations through:
 * - Multi-phase execution: Research -> Plan -> Spawn Workers
 * - Worktree isolation: 5-30 isolated worktree agents
 * - Progress tracking: Per-unit progress with status tables
 * - E2E test discovery: Automatic test recipe detection
 */

// ===== BATCH JOB TYPES =====

export type BatchJobType =
  | "file_modifications"
  | "refactoring"
  | "documentation_updates"
  | "test_generation"
  | "code_review"
  | "dependency_updates"
  | "custom";

export type BatchJobStatus =
  | "pending"
  | "researching"
  | "planning"
  | "spawning"
  | "executing"
  | "collecting"
  | "completed"
  | "failed"
  | "cancelled"
  | "partial";

export type BatchPhase =
  | "research"
  | "plan"
  | "spawn"
  | "execute"
  | "collect";

export type BatchWorkerStatus =
  | "pending"
  | "spawning"
  | "running"
  | "completed"
  | "failed"
  | "cancelled";

export type BatchUnitStatus =
  | "pending"
  | "assigned"
  | "in_progress"
  | "completed"
  | "failed"
  | "skipped";

// ===== BATCH JOB CONFIGURATION =====

export interface BatchWorkerConfig {
  /** Number of workers to spawn (5-30) */
  count: number;
  /** Agent type for workers */
  agentType: "coder" | "reviewer" | "architect" | "tester" | "debugger" | "custom";
  /** Enable worktree isolation */
  worktreeIsolation: boolean;
  /** Base branch for worktrees */
  baseBranch?: string;
  /** Preserve worktrees after completion */
  preserveWorktrees: boolean;
  /** Timeout per worker in ms */
  timeoutMs: number;
  /** Token budget per worker */
  tokenBudget?: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
}

export interface BatchJobConfig {
  /** Job name */
  name: string;
  /** Job description */
  description?: string;
  /** Batch job type */
  type: BatchJobType;
  /** Target files/patterns (glob patterns supported) */
  targets: string[];
  /** Operation prompt template */
  promptTemplate: string;
  /** Worker configuration */
  workers: BatchWorkerConfig;
  /** E2E test discovery settings */
  testDiscovery?: {
    enabled: boolean;
    testPatterns?: string[];
    requireTests?: boolean;
  };
  /** PR configuration */
  prConfig?: {
    enabled: boolean;
    title?: string;
    description?: string;
    draft?: boolean;
  };
  /** Metadata */
  metadata?: Record<string, unknown>;
  /** Tags */
  tags?: string[];
}

export interface BatchJobCreateOptions {
  name: string;
  description?: string;
  type: BatchJobType;
  targets: string[];
  promptTemplate: string;
  workerCount?: number;
  agentType?: BatchWorkerConfig["agentType"];
  worktreeIsolation?: boolean;
  baseBranch?: string;
  preserveWorktrees?: boolean;
  timeoutMs?: number;
  tokenBudget?: BatchWorkerConfig["tokenBudget"];
  testDiscovery?: BatchJobConfig["testDiscovery"];
  prConfig?: BatchJobConfig["prConfig"];
  metadata?: Record<string, unknown>;
  tags?: string[];
}

// ===== BATCH JOB STATE =====

export interface BatchUnit {
  /** Unit ID */
  id: string;
  /** File path or target identifier */
  target: string;
  /** Current status */
  status: BatchUnitStatus;
  /** Assigned worker ID */
  workerId?: string;
  /** Worktree name (if isolated) */
  worktreeName?: string;
  /** Start time */
  startedAt?: Date;
  /** Completion time */
  completedAt?: Date;
  /** Result data */
  result?: {
    success: boolean;
    output?: string;
    error?: string;
    changes?: string[];
    testResults?: BatchTestResult;
  };
  /** Progress message */
  progressMessage?: string;
  /** Retry count */
  retryCount: number;
}

export interface BatchWorker {
  /** Worker ID */
  id: string;
  /** Agent ID (if spawned) */
  agentId?: string;
  /** Current status */
  status: BatchWorkerStatus;
  /** Assigned unit IDs */
  assignedUnits: string[];
  /** Completed unit IDs */
  completedUnits: string[];
  /** Failed unit IDs */
  failedUnits: string[];
  /** Worktree path (if isolated) */
  worktreePath?: string;
  /** PID (if local process) */
  pid?: number;
  /** Start time */
  startedAt?: Date;
  /** Completion time */
  completedAt?: Date;
  /** Token usage */
  tokenUsage?: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
  /** Error message */
  error?: string;
}

export interface BatchTestResult {
  /** Test file path */
  testFile: string;
  /** Tests found */
  testsFound: number;
  /** Tests passed */
  testsPassed: number;
  /** Tests failed */
  testsFailed: number;
  /** Execution time in ms */
  executionTimeMs: number;
  /** Test output */
  output?: string;
  /** Success status */
  success: boolean;
}

export interface BatchPhaseState {
  /** Phase name */
  phase: BatchPhase;
  /** Current status */
  status: "pending" | "running" | "completed" | "failed";
  /** Start time */
  startedAt?: Date;
  /** Completion time */
  completedAt?: Date;
  /** Progress percentage */
  progress: number;
  /** Phase-specific data */
  data?: Record<string, unknown>;
}

export interface BatchJob {
  /** Job ID */
  id: string;
  /** Job configuration */
  config: BatchJobConfig;
  /** Current status */
  status: BatchJobStatus;
  /** Current phase */
  currentPhase?: BatchPhase;
  /** Phase states */
  phases: Record<BatchPhase, BatchPhaseState>;
  /** Target units */
  units: BatchUnit[];
  /** Workers */
  workers: BatchWorker[];
  /** Creation time */
  createdAt: Date;
  /** Start time */
  startedAt?: Date;
  /** Completion time */
  completedAt?: Date;
  /** Overall progress */
  progress: {
    current: number;
    total: number;
    percentage: number;
  };
  /** Research findings */
  researchFindings?: {
    filesAnalyzed: number;
    patternsFound: string[];
    recommendations: string[];
    estimatedComplexity: "low" | "medium" | "high";
  };
  /** Execution plan */
  executionPlan?: {
    unitsPerWorker: number;
    executionOrder: string[];
    dependencies: Record<string, string[]>;
  };
  /** Results summary */
  results?: {
    totalUnits: number;
    completedUnits: number;
    failedUnits: number;
    skippedUnits: number;
    testResults?: {
      total: number;
      passed: number;
      failed: number;
    };
    prUrl?: string;
  };
  /** Error message */
  error?: string;
  /** Cancellation flag */
  cancelled: boolean;
}

// ===== BATCH JOB RESULTS =====

export interface BatchJobResult {
  /** Job ID */
  jobId: string;
  /** Final status */
  status: BatchJobStatus;
  /** Units results */
  units: Array<{
    id: string;
    target: string;
    status: BatchUnitStatus;
    result?: BatchUnit["result"];
  }>;
  /** Summary */
  summary: {
    total: number;
    completed: number;
    failed: number;
    skipped: number;
    successRate: number;
  };
  /** PR information */
  pr?: {
    url: string;
    number: number;
    draft: boolean;
  };
  /** Test results */
  tests?: {
    total: number;
    passed: number;
    failed: number;
  };
  /** Duration in ms */
  durationMs: number;
  /** Created at */
  createdAt: Date;
  /** Completed at */
  completedAt?: Date;
}

// ===== BATCH JOB FILTERS =====

export interface BatchJobFilter {
  status?: BatchJobStatus | BatchJobStatus[];
  type?: BatchJobType | BatchJobType[];
  tags?: string[];
  before?: Date;
  after?: Date;
}

// ===== BATCH JOB EVENTS =====

export interface BatchJobEvent {
  jobId: string;
  type:
    | "created"
    | "phase_start"
    | "phase_complete"
    | "worker_spawned"
    | "worker_complete"
    | "unit_assigned"
    | "unit_complete"
    | "progress"
    | "completed"
    | "failed"
    | "cancelled";
  timestamp: Date;
  data?: unknown;
}

export type BatchJobEventListener = (event: BatchJobEvent, job: BatchJob) => void;

// ===== BATCH JOB STATS =====

export interface BatchJobStats {
  total: number;
  byStatus: Record<BatchJobStatus, number>;
  byType: Record<BatchJobType, number>;
  running: number;
  recentFailures: number;
}

// ===== TYPE GUARDS =====

export function isBatchJob(obj: unknown): obj is BatchJob {
  return (
    typeof obj === "object" &&
    obj !== null &&
    "id" in obj &&
    "config" in obj &&
    "status" in obj &&
    "units" in obj &&
    "workers" in obj
  );
}

export function isBatchJobType(type: string): type is BatchJobType {
  return [
    "file_modifications",
    "refactoring",
    "documentation_updates",
    "test_generation",
    "code_review",
    "dependency_updates",
    "custom",
  ].includes(type);
}

export function isBatchJobStatus(status: string): status is BatchJobStatus {
  return [
    "pending",
    "researching",
    "planning",
    "spawning",
    "executing",
    "collecting",
    "completed",
    "failed",
    "cancelled",
    "partial",
  ].includes(status);
}
