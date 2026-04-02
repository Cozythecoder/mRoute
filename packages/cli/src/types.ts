/**
 * mRoute CLI - Type Definitions
 * Comprehensive type system for the CLI
 */

// ============================================
// Core Command Types
// ============================================

export interface CommandContext {
  args: string[];
  flags: ParsedFlags;
  config?: CLIConfig;
  cwd: string;
  interactive: boolean;
}

export interface ParsedFlags {
  [key: string]: string | boolean | number | string[] | undefined;
  _: string[];
}

export interface Command {
  name: string;
  description: string;
  aliases?: string[];
  subcommands?: Command[];
  options?: CommandOption[];
  args?: CommandOption[];  // Added for positional arguments
  examples?: CommandExample[];
  action?: CommandAction;
  hidden?: boolean;
  category?: CommandCategory;
  usage?: string;
}

export type CommandCategory =
  | 'core'
  | 'agent'
  | 'memory'
  | 'hooks'
  | 'workflow'
  | 'config'
  | 'utility'
  | 'advanced';

export interface CommandOption {
  name: string;
  short?: string;
  description: string;
  type: 'string' | 'boolean' | 'number' | 'array';
  default?: unknown;
  required?: boolean;
  choices?: string[];
  validate?: (value: unknown) => boolean | string;
}

export interface CommandExample {
  command: string;
  description: string;
}

export type CommandAction = (ctx: CommandContext) => Promise<CommandResult | void>;

export interface CommandResult {
  success: boolean;
  message?: string;
  data?: unknown;
  exitCode?: number;
  error?: string | { code: string; message: string };
}

// ============================================
// Configuration Types
// ============================================

export interface CLIConfig {
  version: string;
  projectRoot: string;

  // API configuration
  apiUrl?: string;

  // Provider configuration
  providers: ProviderConfig[];

  // Agent configuration
  agents: AgentConfig;

  // Memory configuration
  memory: MemoryConfig;

  // Hooks configuration
  hooks: HooksConfig;

  // CLI preferences
  cli: CLIPreferences;
}

export interface ProviderConfig {
  name: string;
  apiKey?: string;
  baseUrl?: string;
  model?: string;
  priority: number;
  enabled: boolean;
}

export interface AgentConfig {
  defaultType: string;
  autoSpawn: boolean;
  maxConcurrent: number;
  timeout: number;
}

export interface MemoryConfig {
  backend: 'sqlite' | 'memory' | 'hybrid';
  persistPath: string;
  cacheSize: number;
  enableVectorSearch: boolean;
  vectorDimension: number;
}

export interface HooksConfig {
  enabled: boolean;
  autoExecute: boolean;
  hooks: HookDefinition[];
  intelligence: IntelligenceConfig;
}

export interface IntelligenceConfig {
  enabled: boolean;
  learningRate: number;
  patternRetention: number;
  autoOptimize: boolean;
}

export interface CLIPreferences {
  colorOutput: boolean;
  interactive: boolean;
  verbosity: 'quiet' | 'normal' | 'verbose' | 'debug';
  outputFormat: 'text' | 'json' | 'table';
  progressStyle: 'bar' | 'spinner' | 'dots' | 'none';
}

export interface HookDefinition {
  name: string;
  event: string;
  handler: string;
  priority: number;
  enabled: boolean;
}

// ============================================
// Wizard Types
// ============================================

export interface WizardStep {
  id: string;
  message: string;
  type: 'select' | 'multiselect' | 'input' | 'confirm' | 'number';
  options?: WizardOption[];
  default?: unknown;
  validate?: (value: unknown) => boolean | string;
  when?: (answers: Record<string, unknown>) => boolean;
}

export interface WizardOption {
  value: string;
  label: string;
  hint?: string;
  disabled?: boolean;
  selected?: boolean;
}

export interface WizardResult {
  [key: string]: unknown;
  provider: string;
  features: string[];
  enableHooks: boolean;
  enableIntelligence: boolean;
}

// ============================================
// Workflow Types
// ============================================

export interface Workflow {
  id: string;
  name: string;
  description: string;
  version: string;
  steps: WorkflowStep[];
  triggers?: WorkflowTrigger[];
  variables?: WorkflowVariable[];
}

export interface WorkflowStep {
  id: string;
  name: string;
  type: 'command' | 'prompt' | 'condition' | 'parallel' | 'sequence';
  command?: string;
  args?: string[];
  condition?: string;
  steps?: WorkflowStep[];
  onSuccess?: string;
  onFailure?: string;
}

export interface WorkflowTrigger {
  type: 'schedule' | 'event' | 'manual' | 'hook';
  config: Record<string, unknown>;
}

export interface WorkflowVariable {
  name: string;
  type: 'string' | 'number' | 'boolean' | 'array';
  default?: unknown;
  required?: boolean;
}

export interface WorkflowExecution {
  workflowId: string;
  executionId: string;
  status: 'pending' | 'running' | 'completed' | 'failed' | 'cancelled';
  startedAt: Date;
  completedAt?: Date;
  currentStep?: string;
  results: Record<string, unknown>;
  logs: WorkflowLogEntry[];
}

export interface WorkflowLogEntry {
  timestamp: Date;
  level: 'info' | 'warn' | 'error' | 'debug';
  message: string;
  step?: string;
}

// ============================================
// Hook Intelligence Types
// ============================================

export interface HookIntelligenceStatus {
  enabled: boolean;
  learningEnabled: boolean;
  patternsLearned: number;
  patternsApplied: number;
  lastTrainingAt?: Date;
  optimizationScore: number;
  recommendations: HookRecommendation[];
  metrics: HookMetrics;
}

export interface HookRecommendation {
  type: 'optimize' | 'learn' | 'apply' | 'ignore';
  priority: 'low' | 'medium' | 'high' | 'critical';
  description: string;
  context: string;
  expectedImpact: string;
}

export interface HookMetrics {
  totalExecutions: number;
  successfulExecutions: number;
  failedExecutions: number;
  averageExecutionTime: number;
  cacheHitRate: number;
  patternMatchRate: number;
}

// ============================================
// Prompt Types
// ============================================

export interface SelectOption<T = string> {
  value: T;
  label: string;
  hint?: string;
  disabled?: boolean;
  selected?: boolean;
}

export interface ConfirmPromptOptions {
  message: string;
  default?: boolean;
}

export interface InputPromptOptions {
  message: string;
  default?: string;
  placeholder?: string;
  validate?: (value: string) => boolean | string;
  mask?: string | boolean;
}

// ============================================
// Output Types
// ============================================

export interface TableColumn {
  key: string;
  header: string;
  width?: number;
  align?: 'left' | 'center' | 'right';
  format?: (value: unknown) => string;
}

export interface TableOptions {
  columns: TableColumn[];
  data: Record<string, unknown>[];
  border?: boolean;
  header?: boolean;
}

// ============================================
// Error Types
// ============================================

export class CLIError extends Error {
  constructor(
    message: string,
    public code: string,
    public exitCode: number = 1,
    public details?: unknown
  ) {
    super(message);
    this.name = 'CLIError';
  }
}

export class ValidationError extends CLIError {
  constructor(message: string, details?: unknown) {
    super(message, 'VALIDATION_ERROR', 1, details);
    this.name = 'ValidationError';
  }
}

export class ConfigError extends CLIError {
  constructor(message: string, details?: unknown) {
    super(message, 'CONFIG_ERROR', 1, details);
    this.name = 'ConfigError';
  }
}

// ============================================
// MCP Types
// ============================================

export type MCPTransportType = "stdio" | "http" | "websocket" | "sse";

export interface MCPTransportConfig {
  type: MCPTransportType;
  command?: string;
  args?: string[];
  url?: string;
  headers?: Record<string, string>;
  env?: Record<string, string>;
  cwd?: string;
}

export interface MCPServerConfig {
  id: string;
  name: string;
  description?: string;
  transport: MCPTransportConfig;
  enabled: boolean;
  autoConnect?: boolean;
  auth?: {
    type: "oauth" | "apiKey" | "bearer" | "basic";
    clientId?: string;
    clientSecret?: string;
    redirectUri?: string;
    authorizationUrl?: string;
    tokenUrl?: string;
    scope?: string;
    apiKey?: string;
    username?: string;
    password?: string;
  };
  timeout?: number;
  maxRetries?: number;
}

// ============================================
// Skill Types
// ============================================

export type SkillSource = 'bundled' | 'project' | 'user' | 'mcp';

export type SkillCategory =
  | 'core'
  | 'code'
  | 'utility'
  | 'productivity'
  | 'debugging'
  | 'workflow'
  | 'advanced'
  | 'custom';

export type SkillExecutionMode = 'inline' | 'forked';

export interface SkillArgument {
  name: string;
  description: string;
  type: 'string' | 'number' | 'boolean' | 'array' | 'enum';
  required?: boolean;
  default?: unknown;
  choices?: string[];
  validate?: (value: unknown) => boolean | string;
}

export interface SkillCondition {
  type: 'path' | 'file' | 'env' | 'always';
  pattern?: string;
  value?: string;
}

export interface SkillDefinition {
  name: string;
  description: string;
  category: SkillCategory;
  source: SkillSource;
  version?: string;
  author?: string;
  arguments?: SkillArgument[];
  allowedTools?: string[];
  conditions?: SkillCondition[];
  executionMode: SkillExecutionMode;
  mcpServer?: string;
  filePath?: string;
  content?: string;
  isActive?: boolean;
}

export interface SkillExecutionContext {
  args: Record<string, unknown>;
  cwd: string;
  interactive: boolean;
  allowedTools: string[];
  onProgress?: (message: string) => void;
}

export interface SkillExecutionResult {
  success: boolean;
  output?: string;
  error?: string;
  data?: unknown;
  duration: number;
  toolsUsed?: string[];
}

export interface SkillRegistry {
  skills: Map<string, SkillDefinition>;
  categories: Map<SkillCategory, string[]>;
  add(skill: SkillDefinition): void;
  remove(name: string): void;
  get(name: string): SkillDefinition | undefined;
  list(category?: SkillCategory): SkillDefinition[];
  findActive(cwd: string): SkillDefinition[];
}
