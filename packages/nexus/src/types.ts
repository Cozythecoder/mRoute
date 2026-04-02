/**
 * Flow Nexus Types - Core type definitions for cloud-based AI swarm deployment
 */

import { z } from "zod";

// ============================================================================
// Authentication Types
// ============================================================================

export const UserRegistrationSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
  full_name: z.string().min(2),
  username: z.string().optional(),
});

export const UserLoginSchema = z.object({
  email: z.string().email(),
  password: z.string(),
});

export const UserProfileSchema = z.object({
  id: z.string(),
  email: z.string().email(),
  full_name: z.string(),
  username: z.string().optional(),
  bio: z.string().optional(),
  github_username: z.string().optional(),
  twitter_handle: z.string().optional(),
  tier: z.enum(["free", "pro", "enterprise"]),
  created_at: z.string().datetime(),
  updated_at: z.string().datetime(),
});

export type UserRegistration = z.infer<typeof UserRegistrationSchema>;
export type UserLogin = z.infer<typeof UserLoginSchema>;
export type UserProfile = z.infer<typeof UserProfileSchema>;

// ============================================================================
// Cloud/Swarm Types
// ============================================================================

export const SwarmTopologySchema = z.enum([
  "hierarchical",
  "mesh",
  "ring",
  "star",
  "hierarchical-mesh",
  "adaptive",
]);

export const SwarmStrategySchema = z.enum([
  "balanced",
  "specialized",
  "adaptive",
  "cost-optimized",
  "performance-optimized",
]);

export const SwarmStatusSchema = z.enum([
  "initializing",
  "active",
  "scaling",
  "paused",
  "destroying",
  "destroyed",
  "error",
]);

export const AgentTypeSchema = z.enum([
  "researcher",
  "coder",
  "analyst",
  "optimizer",
  "coordinator",
  "security-architect",
  "tester",
  "reviewer",
  "architect",
  "debugger",
  "deployer",
  "builder",
  "enricher",
  "loader",
  "validator",
  "data-extractor",
  "transformer",
  "test-runner",
  "security",
  "code-quality",
]);

export type SwarmTopology = z.infer<typeof SwarmTopologySchema>;
export type SwarmStrategy = z.infer<typeof SwarmStrategySchema>;
export type SwarmStatus = z.infer<typeof SwarmStatusSchema>;
export type AgentType = z.infer<typeof AgentTypeSchema>;

export interface SwarmConfig {
  topology: SwarmTopology;
  maxAgents: number;
  strategy: SwarmStrategy;
  metadata?: Record<string, unknown>;
  autoScaling?: {
    enabled: boolean;
    minAgents: number;
    maxAgents: number;
    targetCpuUtilization: number;
  };
}

export interface SwarmInstance {
  id: string;
  config: SwarmConfig;
  status: SwarmStatus;
  agents: AgentInstance[];
  createdAt: string;
  updatedAt: string;
  endpoint: string | undefined;
  metrics: SwarmMetrics;
}

export interface AgentInstance {
  id: string;
  type: AgentType;
  name: string;
  status: "idle" | "busy" | "offline" | "error";
  capabilities: string[];
  currentTask: string | undefined;
  metrics: AgentMetrics;
}

export interface SwarmMetrics {
  totalTasks: number;
  completedTasks: number;
  failedTasks: number;
  averageTaskDuration: number;
  cpuUtilization: number;
  memoryUtilization: number;
  networkLatency: number;
}

export interface AgentMetrics {
  tasksCompleted: number;
  tasksFailed: number;
  averageResponseTime: number;
  lastHeartbeat: string;
}

// ============================================================================
// E2B Sandbox Types
// ============================================================================

export const SandboxTemplateSchema = z.enum([
  "node",
  "python",
  "react",
  "nextjs",
  "vanilla",
  "base",
  "claude-code",
  "docker",
]);

export type SandboxTemplate = z.infer<typeof SandboxTemplateSchema>;

export interface SandboxConfig {
  template: SandboxTemplate;
  name: string;
  envVars: Record<string, string> | undefined;
  installPackages: string[] | undefined;
  startupScript: string | undefined;
  timeout: number | undefined;
  metadata: Record<string, unknown> | undefined;
  resources:
    | {
        cpu: number | undefined;
        memory: number | undefined;
        storage: number | undefined;
      }
    | undefined;
  anthropicKey: string | undefined;
}

export interface SandboxInstance {
  id: string;
  config: SandboxConfig;
  status: "creating" | "running" | "stopped" | "error" | "destroyed";
  url?: string;
  logsUrl?: string;
  createdAt: string;
  expiresAt?: string;
  resources: {
    cpu: number;
    memory: number;
    storage: number;
  };
}

export interface CodeExecutionResult {
  stdout: string;
  stderr: string;
  exitCode: number;
  executionTime: number;
  memoryUsed: number;
}

// ============================================================================
// Workflow Types
// ============================================================================

export const WorkflowTriggerSchema = z.enum([
  "manual",
  "schedule",
  "github_push",
  "github_pr_merged",
  "github_pr_created",
  "webhook",
  "api",
]);

export type WorkflowTrigger = z.infer<typeof WorkflowTriggerSchema>;

export interface WorkflowStep {
  id: string;
  action: string;
  agent?: AgentType;
  dependsOn?: string[];
  parallel?: boolean;
  timeout?: number;
  retryPolicy?: {
    maxRetries: number;
    backoff: "fixed" | "exponential" | "linear";
    delay: number;
  };
  inputs?: Record<string, unknown>;
}

export interface WorkflowDefinition {
  id?: string;
  name: string;
  description?: string;
  steps: WorkflowStep[];
  triggers: WorkflowTrigger[];
  metadata?: {
    priority?: number;
    timeout?: number;
    autoRollback?: boolean;
    maxConcurrency?: number;
  };
}

export interface WorkflowExecution {
  id: string;
  workflowId: string;
  status: "pending" | "running" | "completed" | "failed" | "cancelled";
  steps: WorkflowStepExecution[];
  startedAt: string;
  completedAt?: string;
  inputData: Record<string, unknown>;
  outputData?: Record<string, unknown>;
  logs: WorkflowLogEntry[];
}

export interface WorkflowStepExecution {
  stepId: string;
  status: "pending" | "running" | "completed" | "failed" | "skipped";
  startedAt?: string;
  completedAt?: string;
  output?: Record<string, unknown>;
  error?: string;
  logs: string[];
}

export interface WorkflowLogEntry {
  timestamp: string;
  level: "info" | "warn" | "error" | "debug";
  message: string;
  stepId?: string;
  agentId?: string;
}

// ============================================================================
// Deployment Types
// ============================================================================

export const AppCategorySchema = z.enum([
  "web-api",
  "frontend",
  "full-stack",
  "cli-tools",
  "data-processing",
  "ml-models",
  "blockchain",
  "mobile",
]);

export type AppCategory = z.infer<typeof AppCategorySchema>;

export interface AppDefinition {
  id?: string;
  name: string;
  description: string;
  category: AppCategory;
  version: string;
  sourceCode: string;
  tags: string[];
  metadata: {
    author: string;
    license: string;
    repository?: string;
    homepage?: string;
    documentation?: string;
  };
  pricing?: {
    type: "free" | "paid" | "subscription";
    credits?: number;
  };
}

export interface DeploymentConfig {
  appId: string | undefined;
  templateName: string | undefined;
  deploymentName: string;
  variables: Record<string, string>;
  envVars: Record<string, string> | undefined;
  resources:
    | {
        replicas?: number;
        cpu?: number;
        memory?: number;
      }
    | undefined;
}

export interface DeploymentInstance {
  id: string;
  name: string;
  status: "pending" | "deploying" | "running" | "failed" | "stopped";
  url: string | undefined;
  healthCheckUrl: string | undefined;
  createdAt: string;
  updatedAt: string;
  resources: {
    replicas: number;
    cpu: number;
    memory: number;
  };
  metrics: DeploymentMetrics | undefined;
}

export interface DeploymentMetrics {
  requestsPerSecond: number;
  averageResponseTime: number;
  errorRate: number;
  uptime: number;
}

// ============================================================================
// Payment/Credit Types
// ============================================================================

export const SubscriptionTierSchema = z.enum([
  "free",
  "pro",
  "enterprise",
]);

export type SubscriptionTier = z.infer<typeof SubscriptionTierSchema>;

export interface CreditBalance {
  userId: string;
  credits: number;
  rUvTokens: number;
  lastUpdated: string;
}

export interface Transaction {
  id: string;
  userId: string;
  type: "credit" | "debit" | "purchase" | "refund" | "reward";
  amount: number;
  currency?: string;
  description: string;
  status: "pending" | "completed" | "failed";
  createdAt: string;
  metadata?: Record<string, unknown>;
}

export interface AutoRefillConfig {
  enabled: boolean;
  threshold: number;
  amount: number;
  paymentMethodId?: string;
}

export interface SubscriptionPlan {
  tier: SubscriptionTier;
  monthlyCredits: number;
  maxSandboxes: number;
  maxAgents: number;
  maxStorageGB: number;
  features: string[];
  price: number;
}

// ============================================================================
// Challenge Types
// ============================================================================

export const ChallengeDifficultySchema = z.enum([
  "beginner",
  "intermediate",
  "advanced",
  "expert",
  "master",
]);

export const ChallengeCategorySchema = z.enum([
  "algorithms",
  "data-structures",
  "system-design",
  "optimization",
  "security",
  "ml-basics",
  "distributed-systems",
  "databases",
]);

export type ChallengeDifficulty = z.infer<typeof ChallengeDifficultySchema>;
export type ChallengeCategory = z.infer<typeof ChallengeCategorySchema>;

export interface Challenge {
  id: string;
  title: string;
  description: string;
  difficulty: ChallengeDifficulty;
  category: ChallengeCategory;
  tags: string[];
  starterCode?: Record<string, string>;
  testCases: TestCase[];
  constraints?: string[];
  examples?: ChallengeExample[];
  rewardCredits: number;
  timeLimit?: number;
  memoryLimit?: number;
  createdAt: string;
}

export interface TestCase {
  id: string;
  input: unknown;
  expectedOutput: unknown;
  isHidden: boolean;
}

export interface ChallengeExample {
  input: string;
  output: string;
  explanation?: string;
}

export interface ChallengeSubmission {
  id: string;
  challengeId: string;
  userId: string;
  code: string;
  language: string;
  status: "pending" | "running" | "passed" | "failed";
  results: TestResult[];
  executionTime?: number;
  memoryUsage?: number;
  submittedAt: string;
  completedAt?: string;
}

export interface TestResult {
  testCaseId: string;
  passed: boolean;
  actualOutput?: unknown;
  error?: string;
  executionTime: number;
}

export interface LeaderboardEntry {
  rank: number;
  userId: string;
  username: string;
  score: number;
  challengesCompleted: number;
  totalExecutionTime: number;
  avatar?: string;
}

export interface Achievement {
  id: string;
  name: string;
  description: string;
  category: string;
  icon: string;
  rewardCredits: number;
  unlockedAt?: string;
  progress?: {
    current: number;
    target: number;
  };
}

// ============================================================================
// Event/Real-time Types
// ============================================================================

export interface RealtimeSubscription {
  id: string;
  table: string;
  event: "INSERT" | "UPDATE" | "DELETE" | "*";
  filter?: string;
  callback: (payload: RealtimePayload) => void;
}

export interface RealtimePayload {
  type: "INSERT" | "UPDATE" | "DELETE";
  table: string;
  record: Record<string, unknown>;
  oldRecord?: Record<string, unknown>;
  timestamp: string;
}

export interface ExecutionStream {
  id: string;
  type: "claude-flow-swarm" | "claude-code" | "claude-flow-hive-mind" | "github-integration";
  status: "active" | "completed" | "error";
  events: ExecutionEvent[];
}

export interface ExecutionEvent {
  timestamp: string;
  level: "info" | "warn" | "error" | "success";
  message: string;
  metadata?: Record<string, unknown>;
}

// ============================================================================
// Storage Types
// ============================================================================

export const StorageBucketSchema = z.enum([
  "public",
  "private",
  "shared",
  "temp",
]);

export type StorageBucket = z.infer<typeof StorageBucketSchema>;

export interface StorageFile {
  path: string;
  bucket: StorageBucket;
  size: number;
  contentType: string;
  createdAt: string;
  updatedAt: string;
  metadata?: Record<string, unknown>;
  url?: string;
}

// ============================================================================
// API Response Types
// ============================================================================

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: {
    code: string;
    message: string;
    details?: unknown;
  };
  meta?: {
    page?: number;
    limit?: number;
    total?: number;
    timestamp: string;
  };
}

export interface PaginatedResponse<T> extends ApiResponse<T[]> {
  meta: {
    page: number;
    limit: number;
    total: number;
    hasMore: boolean;
    timestamp: string;
  };
}

// ============================================================================
// Configuration Types
// ============================================================================

export interface FlowNexusConfig {
  apiKey?: string;
  baseUrl?: string;
  websocketUrl?: string;
  timeout?: number;
  retries?: number;
  environment?: "production" | "staging" | "development";
}

export interface SystemHealth {
  status: "healthy" | "degraded" | "unhealthy";
  services: {
    api: boolean;
    database: boolean;
    cache: boolean;
    queue: boolean;
    sandboxService: boolean;
  };
  metrics: {
    uptime: number;
    responseTime: number;
    activeSwarms: number;
    activeSandboxes: number;
  };
  version: string;
  timestamp: string;
}
