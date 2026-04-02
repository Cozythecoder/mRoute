/**
 * GitHub Automation Module - Type Definitions
 *
 * Comprehensive type definitions for GitHub workflow automation
 * with AI swarm coordination.
 */

// ============================================================================
// Core Types
// ============================================================================

export interface GitHubConfig {
  token: string;
  owner: string;
  repo: string;
  apiUrl?: string;
  enterpriseUrl?: string;
  webhookSecret?: string;
  appId?: string;
  privateKey?: string;
}

export interface Repository {
  owner: string;
  name: string;
  fullName: string;
  defaultBranch: string;
  private: boolean;
  url: string;
  cloneUrl: string;
}

export interface WorkflowContext {
  repository: Repository;
  branch: string;
  commit: Commit;
  actor: string;
  event: string;
  runId: string;
  runNumber: number;
}

export interface Commit {
  sha: string;
  message: string;
  author: {
    name: string;
    email: string;
    date: string;
  };
  files: string[];
}

// ============================================================================
// Workflow Types
// ============================================================================

export interface Workflow {
  name: string;
  on: Trigger | Trigger[];
  env?: Record<string, string>;
  jobs: Record<string, Job>;
  concurrency?: ConcurrencyConfig;
  permissions?: Permissions;
  defaults?: Defaults;
}

export type Trigger =
  | 'push'
  | 'pull_request'
  | 'pull_request_target'
  | 'workflow_dispatch'
  | 'workflow_call'
  | 'schedule'
  | 'release'
  | 'issue_comment'
  | CustomTrigger;

// Schedule trigger is an array of cron objects
export interface ScheduleTrigger {
  cron: string;
}

// Custom trigger with special handling for schedule
export interface CustomTrigger {
  workflow_run?: TriggerConfig;
  workflow_dispatch?: TriggerConfig;
  schedule?: ScheduleTrigger[];
  [event: string]: TriggerConfig | TriggerConfig[] | ScheduleTrigger[] | undefined;
}

export interface TriggerConfig {
  branches?: string[];
  branchesIgnore?: string[];
  tags?: string[];
  tagsIgnore?: string[];
  paths?: string[];
  pathsIgnore?: string[];
  types?: string[];
  inputs?: Record<string, WorkflowInput>;
  secrets?: Record<string, WorkflowSecret>;
  // workflow_run specific properties
  workflows?: string[];
}

export interface WorkflowInput {
  description: string;
  required?: boolean;
  default?: string;
  type?: 'string' | 'boolean' | 'choice' | 'number';
  options?: string[];
}

export interface WorkflowSecret {
  description: string;
  required?: boolean;
}

export interface Job {
  name?: string;
  'runs-on': string | RunnerConfig;
  needs?: string | string[];
  if?: string;
  strategy?: Strategy;
  env?: Record<string, string>;
  environment?: string | EnvironmentConfig;
  defaults?: Defaults;
  outputs?: Record<string, string>;
  steps: Step[];
  services?: Record<string, Service>;
  container?: Container;
  timeoutMinutes?: number;
  continueOnError?: boolean;
}

export interface EnvironmentConfig {
  name: string;
  url?: string;
}

export interface RunnerConfig {
  group?: string;
  labels?: string | string[];
  [key: string]: string | string[] | undefined;
}

export interface Strategy {
  failFast?: boolean;
  'fail-fast'?: boolean;
  maxParallel?: number;
  matrix: Matrix | string;
}

export interface Matrix {
  include?: Record<string, unknown>[];
  exclude?: Record<string, unknown>[];
  [key: string]: unknown[] | Record<string, unknown>[] | undefined;
}

export interface Step {
  name?: string;
  id?: string;
  if?: string;
  uses?: string;
  run?: string;
  with?: Record<string, unknown>;
  env?: Record<string, string>;
  workingDirectory?: string;
  shell?: string;
  continueOnError?: boolean;
  timeoutMinutes?: number;
}

export interface Service {
  image: string;
  env?: Record<string, string>;
  ports?: string[];
  volumes?: string[];
  options?: string;
}

export interface Container {
  image: string;
  env?: Record<string, string>;
  ports?: string[];
  volumes?: string[];
  options?: string;
}

export interface ConcurrencyConfig {
  group: string;
  cancelInProgress?: boolean;
}

export interface Permissions {
  actions?: PermissionLevel;
  checks?: PermissionLevel;
  contents?: PermissionLevel;
  deployments?: PermissionLevel;
  idToken?: PermissionLevel;
  issues?: PermissionLevel;
  discussions?: PermissionLevel;
  packages?: PermissionLevel;
  pages?: PermissionLevel;
  pullRequests?: PermissionLevel;
  repositoryProjects?: PermissionLevel;
  securityEvents?: PermissionLevel;
  statuses?: PermissionLevel;
}

export type PermissionLevel = 'read' | 'write' | 'none';

export interface Defaults {
  run?: {
    shell?: string;
    'working-directory'?: string;
  };
}

// ============================================================================
// Swarm Coordination Types
// ============================================================================

export interface SwarmCoordinationConfig {
  topology: 'hierarchical' | 'mesh' | 'hierarchical-mesh' | 'adaptive';
  maxAgents: number;
  strategy: 'specialized' | 'balanced' | 'aggressive';
  consensus?: 'raft' | 'byzantine' | 'gossip' | 'crdt';
  taskTimeoutMs?: number;
  checkpointIntervalMs?: number;
  enableAutoLearning?: boolean;
}

export interface AgentTask {
  id: string;
  type: AgentType;
  name: string;
  description: string;
  priority: 'low' | 'normal' | 'high' | 'critical';
  dependencies?: string[];
  inputs?: Record<string, unknown>;
  expectedOutputs?: string[];
  timeoutMinutes?: number;
}

export type AgentType =
  | 'coordinator'
  | 'linter'
  | 'tester'
  | 'security'
  | 'docs'
  | 'builder'
  | 'deployer'
  | 'reviewer'
  | 'analyzer'
  | 'optimizer'
  | 'release-manager';

export interface SwarmWorkflow extends Workflow {
  swarmConfig: SwarmCoordinationConfig;
  agentTasks: AgentTask[];
  coordinationStrategy: 'parallel' | 'sequential' | 'dependency-graph';
}

// ============================================================================
// Versioning Types
// ============================================================================

export interface VersionConfig {
  scheme: 'semver' | 'calver' | 'hash';
  initialVersion: string;
  bumpStrategy: 'manual' | 'conventional-commits' | 'auto-detect';
  tagPrefix?: string;
  prereleaseIdentifier?: string;
  changelogFormat: 'keepachangelog' | 'conventional' | 'custom';
}

export interface VersionBump {
  type: 'major' | 'minor' | 'patch' | 'prerelease';
  from: string;
  to: string;
  reason: string;
  commits: ConventionalCommit[];
}

export interface ConventionalCommit {
  sha: string;
  type: string;
  scope?: string;
  subject: string;
  body?: string;
  breaking: boolean;
  author?: string;
}

export interface ReleaseNotes {
  version: string;
  date: string;
  categories: {
    breaking: string[];
    features: string[];
    fixes: string[];
    docs: string[];
    perf: string[];
    refactor: string[];
    tests: string[];
    chore: string[];
  };
  contributors: string[];
  compareUrl?: string;
}

// ============================================================================
// Testing Pipeline Types
// ============================================================================

export interface TestPipelineConfig {
  frameworks: TestFramework[];
  parallelization: 'none' | 'file' | 'suite' | 'test';
  coverage: CoverageConfig;
  performance: PerformanceTestConfig;
  security: SecurityTestConfig;
  visual?: VisualTestConfig;
  e2e?: E2ETestConfig;
}

export type TestFramework =
  | 'jest'
  | 'vitest'
  | 'mocha'
  | 'cypress'
  | 'playwright'
  | 'pytest'
  | 'go-test'
  | 'cargo-test';

export interface CoverageConfig {
  enabled: boolean;
  threshold: number;
  paths: string[];
  exclude: string[];
  reporters: ('text' | 'html' | 'lcov' | 'cobertura' | 'json')[];
  failOnThreshold: boolean;
}

export interface PerformanceTestConfig {
  enabled: boolean;
  baselineBranch: string;
  thresholdPercent: number;
  scenarios: PerformanceScenario[];
}

export interface PerformanceScenario {
  name: string;
  url?: string;
  command?: string;
  thresholds: {
    loadTime?: number;
    tti?: number;
    ttfb?: number;
    fcp?: number;
    lcp?: number;
  };
}

export interface SecurityTestConfig {
  enabled: boolean;
  scanners: SecurityScanner[];
  failOn: 'critical' | 'high' | 'medium' | 'low' | 'never';
  ignoreFiles: string[];
}

export type SecurityScanner =
  | 'snyk'
  | 'trivy'
  | 'sonarqube'
  | 'codeql'
  | 'semgrep'
  | 'bandit'
  | 'njsscan';

export interface VisualTestConfig {
  enabled: boolean;
  tool: 'chromatic' | 'percy' | 'storybook';
  baselineBranch: string;
  threshold: number;
}

export interface E2ETestConfig {
  enabled: boolean;
  tool: 'cypress' | 'playwright' | 'selenium' | 'puppeteer';
  environments: string[];
  parallel: number;
}

// ============================================================================
// Multi-Repo Coordination Types
// ============================================================================

export interface MultiRepoConfig {
  repositories: RepositoryConfig[];
  coordination: 'independent' | 'sequential' | 'parallel' | 'dependency-graph';
  syncStrategy: SyncStrategy;
  sharedWorkflows: string[];
}

export interface RepositoryConfig extends Repository {
  path: string;
  dependencies: string[];
  triggers: string[];
  versionStrategy: 'independent' | 'fixed' | 'linked';
}

export type SyncStrategy =
  | 'branch-sync'
  | 'pr-based'
  | 'tag-sync'
  | 'release-sync'
  | 'manual';

export interface CrossRepoWorkflow extends Workflow {
  repositories: string[];
  syncPoints: SyncPoint[];
}

export interface SyncPoint {
  name: string;
  repositories: string[];
  condition: 'success' | 'failure' | 'always';
  action: 'continue' | 'wait' | 'rollback';
}

export interface RepoMatrix {
  repository: string;
  branch: string;
  commit: string;
  status: 'pending' | 'running' | 'success' | 'failure' | 'skipped';
  workflowUrl?: string;
}

// ============================================================================
// Release Orchestration Types
// ============================================================================

export interface ReleaseConfig {
  strategy: 'continuous' | 'scheduled' | 'manual' | 'semantic';
  environments: Environment[];
  rollbackStrategy: RollbackStrategy;
  notifications: NotificationConfig;
  approvals?: ApprovalConfig;
}

export interface Environment {
  name: string;
  url?: string;
  requiresApproval: boolean;
  approvers?: string[];
  deploymentStrategy: 'all-at-once' | 'rolling' | 'blue-green' | 'canary';
  autoPromote: boolean;
  healthChecks?: HealthCheck[];
}

export interface HealthCheck {
  type: 'http' | 'tcp' | 'command' | 'custom';
  endpoint?: string;
  command?: string;
  interval: number;
  timeout: number;
  retries: number;
  expectedStatus?: number;
}

export type RollbackStrategy =
  | 'immediate'
  | 'gradual'
  | 'manual'
  | 'automatic-on-failure';

export interface NotificationConfig {
  channels: NotificationChannel[];
  onSuccess: boolean;
  onFailure: boolean;
  onRollback: boolean;
}

export type NotificationChannel =
  | { type: 'slack'; webhook: string; channel?: string }
  | { type: 'discord'; webhook: string }
  | { type: 'email'; addresses: string[] }
  | { type: 'github'; createIssue: boolean }
  | { type: 'webhook'; url: string; headers?: Record<string, string> };

export interface ApprovalConfig {
  required: boolean;
  minApprovers: number;
  timeoutHours: number;
  autoRejectOnTimeout: boolean;
}

export interface ReleasePlan {
  version: string;
  environments: string[];
  artifacts: Artifact[];
  steps: ReleaseStep[];
  estimatedDuration: number;
  riskLevel: 'low' | 'medium' | 'high';
}

export interface Artifact {
  name: string;
  type: 'docker' | 'npm' | 'pypi' | 'maven' | 'github-release' | 's3';
  path: string;
  version: string;
  tags: string[];
}

export interface ReleaseStep {
  name: string;
  type: 'build' | 'test' | 'security-scan' | 'deploy' | 'approval' | 'notification';
  environment?: string;
  dependsOn?: string[];
  timeoutMinutes: number;
  rollbackOnFailure: boolean;
}

// ============================================================================
// Workflow Analysis Types
// ============================================================================

export interface WorkflowAnalysis {
  workflow: string;
  duration: number;
  success: boolean;
  jobs: JobAnalysis[];
  bottlenecks: Bottleneck[];
  recommendations: Recommendation[];
  cost: CostAnalysis;
}

export interface JobAnalysis {
  name: string;
  duration: number;
  success: boolean;
  steps: StepAnalysis[];
}

export interface StepAnalysis {
  name: string;
  duration: number;
  success: boolean;
  type: 'action' | 'run' | 'uses';
}

export interface Bottleneck {
  job: string;
  step?: string;
  duration: number;
  impact: 'low' | 'medium' | 'high';
  suggestion: string;
}

export interface Recommendation {
  type: 'parallelization' | 'caching' | 'runner-size' | 'dependency' | 'action';
  priority: 'low' | 'medium' | 'high';
  description: string;
  estimatedImprovement: string;
}

export interface CostAnalysis {
  totalMinutes: number;
  estimatedCost: number;
  currency: string;
  breakdown: Record<string, number>;
}

// ============================================================================
// Error Types
// ============================================================================

export class GitHubAutomationError extends Error {
  constructor(
    message: string,
    public code: string,
    public context?: Record<string, unknown>
  ) {
    super(message);
    this.name = 'GitHubAutomationError';
  }
}

export class WorkflowGenerationError extends GitHubAutomationError {
  constructor(message: string, context?: Record<string, unknown>) {
    super(message, 'WORKFLOW_GENERATION_ERROR', context);
  }
}

export class SwarmCoordinationError extends GitHubAutomationError {
  constructor(message: string, context?: Record<string, unknown>) {
    super(message, 'SWARM_COORDINATION_ERROR', context);
  }
}

export class VersioningError extends GitHubAutomationError {
  constructor(message: string, context?: Record<string, unknown>) {
    super(message, 'VERSIONING_ERROR', context);
  }
}

export class ReleaseOrchestrationError extends GitHubAutomationError {
  constructor(message: string, context?: Record<string, unknown>) {
    super(message, 'RELEASE_ORCHESTRATION_ERROR', context);
  }
}

// ============================================================================
// GitHub API Types
// ============================================================================

export interface Label {
  name: string;
  color?: string;
  description?: string;
}

export interface Milestone {
  number: number;
  title: string;
  description?: string;
  state: 'open' | 'closed' | 'all';
  dueOn?: Date;
  createdAt: Date;
  updatedAt: Date;
  closedAt?: Date;
  openIssues: number;
  closedIssues: number;
}

export interface Issue {
  number: number;
  title: string;
  body: string;
  state: 'open' | 'closed';
  labels: Label[];
  assignees: string[];
  milestone?: Milestone;
  createdAt: Date;
  updatedAt: Date;
  closedAt?: Date;
  url: string;
  author?: string;
  comments?: number;
}

export interface PullRequest {
  number: number;
  title: string;
  body: string;
  state: 'open' | 'closed' | 'merged';
  draft: boolean;
  url: string;
  reviewers: string[];
  labels: Label[];
  assignees: string[];
  head: {
    ref: string;
    sha: string;
    repo: Repository;
  };
  base: {
    ref: string;
    sha: string;
    repo: Repository;
  };
  author?: string;
  createdAt: Date;
  updatedAt: Date;
  closedAt?: Date;
  mergedAt?: Date;
  mergeCommitSha?: string;
  mergeable?: boolean;
  checks: PRCheck[];
  filesChanged?: number;
  additions?: number;
  deletions?: number;
}

export interface PRCheck {
  name: string;
  status: string;
  conclusion?: string;
  detailsUrl?: string;
  startedAt?: Date;
  completedAt?: Date;
}

export interface Release {
  id: number;
  tagName: string;
  name: string;
  body: string;
  draft: boolean;
  prerelease: boolean;
  createdAt: string;
  publishedAt?: string;
  url: string;
  assets: ReleaseAsset[];
}

export interface ReleaseAsset {
  id: number;
  name: string;
  size: number;
  downloadUrl: string;
  contentType: string;
}

export interface WorkflowRun {
  id: number;
  name: string;
  status: string;
  conclusion?: string;
  workflowId: number;
  runNumber: number;
  runAttempt: number;
  headBranch: string;
  headSha: string;
  event: string;
  createdAt: Date;
  updatedAt: Date;
  runStartedAt?: Date;
  jobsUrl: string;
  logsUrl: string;
  htmlUrl: string;
}

// ============================================================================
// Swarm Types
// ============================================================================

export interface SwarmConfig {
  topology: 'hierarchical' | 'mesh' | 'hierarchical-mesh' | 'adaptive';
  maxAgents: number;
  strategy: 'specialized' | 'balanced' | 'aggressive';
  consensus?: 'raft' | 'byzantine' | 'gossip' | 'crdt';
  enableAutoLearning?: boolean;
  defaultTopology?: 'hierarchical' | 'mesh' | 'hierarchical-mesh' | 'adaptive';
}

export interface SwarmAgent {
  id: string;
  type: string;
  name: string;
  status: 'idle' | 'busy' | 'error' | 'completed';
  currentTask?: string;
  completedTasks: string[];
}

export interface SwarmMetrics {
  id: string;
  topology: string;
  agentCount: number;
  activeAgents: number;
  completedTasks: number;
  failedTasks: number;
  averageTaskDuration: number;
  successRate: number;
  checkpointAt?: Date;
}

// ============================================================================
// Automation Types
// ============================================================================

export interface AutomationRule {
  id: string;
  name: string;
  condition: string;
  action: string;
  enabled: boolean;
  priority: 'low' | 'medium' | 'high';
  createdAt: string;
  updatedAt: string;
}

export interface WorkflowMetrics {
  workflowId: string;
  workflowName: string;
  totalRuns: number;
  successfulRuns: number;
  failedRuns: number;
  successRate: number;
  averageDuration: number;
  failurePatterns: string[];
  optimizationOpportunities: string[];
  costPerRun: number;
  lastRunAt?: Date;
}

// ============================================================================
// Code Review Types
// ============================================================================

export interface CodeReviewConfig {
  agents: string[];
  autoApprove: boolean;
  minReviewers: number;
  requireApproval: boolean;
  categories: ReviewCategory[];
  autoReview?: boolean;
  reviewAgents?: string[];
}

export interface ReviewCategory {
  name: string;
  patterns: string[];
  severity: 'info' | 'warning' | 'error' | 'critical';
  autoFix: boolean;
}

export interface ReviewComment {
  id?: string;
  path: string;
  line?: number;
  body: string;
  severity: 'info' | 'warning' | 'error' | 'critical';
  category?: string;
  suggestion?: string;
  resolved?: boolean;
  author?: string;
  createdAt?: Date;
}

