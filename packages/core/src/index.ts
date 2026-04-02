/**
 * mRoute Core - Provider-agnostic LLM routing
 * Fully rewritten to use direct provider connections (ruflo-style architecture)
 * No OpenRouter dependency
 */

export * from "./types.js";
export * from "./batch-types.js";
export * from "./base-provider.js";
export * from "./provider-manager.js";
export * from "./provider-router.js";
// Note: queen-coordinator types are exported via swarm/index.js to avoid duplicates
export * from "./task-manager.js";
export * from "./batch-manager.js";

// Context management
export * from "./context-manager.js";

// Agent system
export * from "./agent-types.js";
export { SpawnerAgentManager as AgentManager, AGENT_TEMPLATES } from "./agent-manager.js";
// Session system
export * from "./session-types.js";
export { SessionManager, createSessionManager } from "./session-manager.js";
export { FileSessionStorage, createFileSessionStorage } from "./session-storage.js";

// Command system
export * from "./command-system/index.js";

// Provider implementations
export * from "./providers/index.js";

// Swarm module - Multi-agent orchestration (from ruflo)
// Note: queen-coordinator types are exported via swarm/index.js to avoid duplicates
// Exporting specific items that exist in swarm/types.ts
export type {
  SwarmId,
  AgentId,
  TaskId,
  AgentState,
  AgentType,
  AgentStatus,
  AgentCapabilities,
  AgentMetrics,
  TaskDefinition,
  // TaskType - exported separately below to avoid conflict with TaskManager's TaskType
  TaskStatus,
  TaskPriority,
  TopologyType,
  TopologyConfig,
  TopologyState,
  TopologyNode,
  TopologyEdge,
  TopologyPartition,
  ConsensusAlgorithm,
  ConsensusConfig,
  ConsensusProposal,
  ConsensusVote,
  ConsensusResult,
  Message,
  MessageType,
  MessageBusConfig,
  MessageBusStats,
  CoordinatorConfig,
  CoordinatorState,
  CoordinatorMetrics,
  SwarmStatus,
  SwarmEvent,
  SwarmEventType,
  PerformanceReport,
  AgentPoolConfig,
  AgentPoolState,
  RaftConfig,
  RaftState,
  RaftNode,
  RaftLogEntry,
  ByzantineConfig,
  ByzantinePhase,
  ByzantineMessage,
  ByzantineNode,
  GossipConfig,
  GossipMessage,
  GossipNode,
  QueenCoordinatorConfig,
  TaskAnalysis,
  SubTask,
  MatchedPattern,
  ResourceRequirements,
  DelegationPlan,
  AgentAssignment,
  ParallelAssignment,
  ExecutionStrategy,
  AgentScore,
  HealthReport,
  DomainHealthStatus,
  AgentHealthEntry,
  Bottleneck,
  HealthAlert,
  HealthMetrics,
  Decision,
  DecisionType,
  ConsensusType,
  TaskResult,
  TaskMetrics,
  ISwarmCoordinator,
} from "./swarm/index.js";

// Export Swarm's TaskType with a prefix to avoid conflict with TaskManager's TaskType
export type { TaskType as SwarmTaskType } from "./swarm/index.js";

export {
  ConsensusEngine,
  createConsensusEngine,
  selectOptimalAlgorithm,
  RaftConsensus,
  ByzantineConsensus,
  GossipConsensus,
  QueenCoordinator,
  createQueenCoordinator,
  SwarmAgentManager,
  createSwarmAgentManager,
  SWARM_CONSTANTS,
  SWARM_VERSION,
  PERFORMANCE_TARGETS,
  TOPOLOGY_TYPES,
  CONSENSUS_ALGORITHMS,
  DEFAULT_SWARM_CONFIG,
} from "./swarm/index.js";

// MCP (Model Context Protocol) - Server and tool management
export * from "./mcp/index.js";

// SONA Learning - Self-optimizing neural architecture with 9 RL algorithms
export * as learning from "./learning/sona.js";

// Hooks automation system
export * from "./hooks/index.js";

// Memory system
export * from "./memory/index.js";

// Permission system
export * from "./permissions/index.js";

// Authentication system
export * from "./auth-types.js";
export { AuthManager, type AuthManagerConfig } from "./auth-manager.js";

// Notification system
export * from "./notifications/index.js";

// Tools system
// Note: tools/types exports PermissionRequest which conflicts with permissions/types.ts
// Using selective exports to avoid duplicate type errors
export {
  ITool,
  ToolDefinition,
  ToolCategory,
  ToolExample,
  ToolInput,
  ToolOutput,
  ToolError,
  ToolContext,
  PermissionSet,
  DEFAULT_PERMISSIONS,
  ToolProgress,
  ToolProgressCallback,
  ToolResult,
  ToolResultType,
  // PermissionRequest excluded - use from permissions/index.js
  PermissionResponse,
  DeferredTool,
  ToolSearchRequest,
  ToolSearchResponse,
  ToolStreamEvent,
  ToolStreamCallback,
  ToolApprovalRequest,
  ToolApprovalStatus,
  ToolRegistryEntry,
  ToolRegistryStats,
  BaseTool,
  ToolBuilder,
  createTool,
  ToolRegistry,
  toolRegistry,
  registerTools,
  getOrCreateTool,
  ToolExecutor,
  createToolExecutor,
  executeTool,
  FileReadTool,
  FileEditTool,
  FileWriteTool,
  GlobTool,
  GrepTool,
  WebSearchTool,
  WebFetchTool,
  BashTool,
  executeBash,
  AskUserQuestionTool,
  SkillTool,
  AgentTool,
  TaskCreateTool,
  TaskListTool,
  TaskUpdateTool,
  TaskStopTool,
  TodoWriteTool,
  NotebookEditTool,
  registerStandardTools,
  ensureToolsRegistered,
} from "./tools/index.js";
export type {
  GlobResult,
  GrepMatch,
  WebSearchResult,
  WebFetchResult,
  BashResult,
  AskUserQuestionResult,
  SkillResult,
  AgentResult,
  TaskCreateResult,
  TaskInfo,
  TaskListResult,
  TaskUpdateResult,
  TaskStopResult,
  TodoItem,
  TodoWriteResult,
  NotebookCell,
  Notebook,
  NotebookEditResult,
  ToolExecutorOptions,
} from "./tools/index.js";

// Resilience patterns - Circuit breakers and anti-drift
export * from "./resilience/circuit-breaker.js";

// SPARC methodology - Specification, Pseudocode, Architecture, Refinement, Completion
export * from "./sparc/index.js";

// Analytics system
export * from "./analytics-types.js";
export { AnalyticsManager, analyticsManager } from "./analytics-manager.js";

// Search system - unified file, content, transcript, and tool search
export * from "./search/index.js";

// Deep Research system - multi-step research with swarm coordination
export * from "./research/index.js";

// Bridge system - Remote Control from claude.ai
export * from "./bridge/index.js";

// LSP (Language Server Protocol) - Language server management
export * from "./lsp/index.js";

// Plugin system - Plugin lifecycle management and marketplace
export * from "./plugin/index.js";

// NLP (Natural Language Processing) - Intent parsing and entity extraction
export * from "./nlp/index.js";

// CLI utilities - NPM registry client and other CLI helpers
export * from "./cli/npm-client.js";

// CLI Management System - Namespaced export for all CLI functionality
// Access via: cli.CLILifecycleManager, cli.CLIStateStore, etc.
export * as cli from "./cli/index.js";

// Direct exports for commonly used CLI items (for web API convenience)
export {
  CLILifecycleManager,
  getCLILifecycleManager,
  resetCLILifecycleManager,
} from "./cli/lifecycle-manager.js";
export type {
  CLILifecycleOptions,
  QueuedOperation,
  OperationResult,
  BatchOperation,
} from "./cli/lifecycle-manager.js";

export {
  CLI_REGISTRY,
  getCLITool,
  getAllCLITools,
  supportsHybrid,
  isValidCLITool,
  getConfigPath,
} from "./cli/registry.js";
export type {
  PackageManager,
} from "./cli/registry.js";

export {
  CLIStateStore,
  createCLIStateStore,
} from "./cli/store.js";

export type {
  CLIStatus,
  HybridConfig,
  InstallResult,
  UpdateResult,
  UpdateInfo,
  CLIHealthResult,
} from "./cli/types.js";

export interface MRouteEnvConfig {
  ANTHROPIC_API_KEY?: string;
  OPENAI_API_KEY?: string;
  GOOGLE_API_KEY?: string;
  COHERE_API_KEY?: string;
  OLLAMA_BASE_URL?: string;
  LOCAL_BASE_URL?: string;
  // AWS Bedrock
  AWS_ACCESS_KEY_ID?: string;
  AWS_SECRET_ACCESS_KEY?: string;
  AWS_SESSION_TOKEN?: string;
  AWS_REGION?: string;
  AWS_DEFAULT_REGION?: string;
  // Google Vertex AI
  GOOGLE_CLOUD_PROJECT?: string;
  GOOGLE_CLOUD_LOCATION?: string;
  GOOGLE_APPLICATION_CREDENTIALS?: string;
  // Configuration
  MROUTE_DEFAULT_PROVIDER?: string;
  MROUTE_LOAD_BALANCING?: "round-robin" | "least-loaded" | "latency-based" | "cost-based" | "priority" | "intelligent";
  MROUTE_FALLBACK_ENABLED?: string;
  MROUTE_CACHE_ENABLED?: string;
}

/**
 * Create ProviderManager from environment variables
 * Automatically detects available providers based on API keys
 */
export async function createProviderManagerFromEnv(
  env: MRouteEnvConfig = process.env as MRouteEnvConfig
) {
  const { ProviderManager } = await import("./provider-manager.js");

  const providers = [];

  if (env.ANTHROPIC_API_KEY) {
    providers.push({
      provider: "anthropic" as const,
      apiKey: env.ANTHROPIC_API_KEY,
      model: "claude-3-5-sonnet-20241022",
      enableStreaming: true,
      enableCaching: env.MROUTE_CACHE_ENABLED === "true",
    });
  }

  if (env.OPENAI_API_KEY) {
    providers.push({
      provider: "openai" as const,
      apiKey: env.OPENAI_API_KEY,
      model: "gpt-4o",
      enableStreaming: true,
      enableCaching: env.MROUTE_CACHE_ENABLED === "true",
    });
  }

  if (env.GOOGLE_API_KEY) {
    providers.push({
      provider: "google" as const,
      apiKey: env.GOOGLE_API_KEY,
      model: "gemini-2.0-flash",
      enableStreaming: true,
      enableCaching: env.MROUTE_CACHE_ENABLED === "true",
    });
  }

  if (env.COHERE_API_KEY) {
    providers.push({
      provider: "cohere" as const,
      apiKey: env.COHERE_API_KEY,
      model: "command-r",
      enableStreaming: true,
      enableCaching: env.MROUTE_CACHE_ENABLED === "true",
    });
  }

  if (env.OLLAMA_BASE_URL) {
    providers.push({
      provider: "ollama" as const,
      apiUrl: env.OLLAMA_BASE_URL,
      model: "llama3.2",
      enableStreaming: true,
      enableCaching: false,
    });
  }

  if (env.LOCAL_BASE_URL) {
    providers.push({
      provider: "local" as const,
      apiUrl: env.LOCAL_BASE_URL,
      model: "local-model",
      enableStreaming: true,
      enableCaching: false,
    });
  }

  if (env.AWS_ACCESS_KEY_ID && env.AWS_SECRET_ACCESS_KEY) {
    providers.push({
      provider: "bedrock" as const,
      model: "anthropic.claude-3-5-sonnet-20241022-v2:0",
      enableStreaming: true,
      enableCaching: env.MROUTE_CACHE_ENABLED === "true",
      providerOptions: {
        accessKeyId: env.AWS_ACCESS_KEY_ID,
        secretAccessKey: env.AWS_SECRET_ACCESS_KEY,
        sessionToken: env.AWS_SESSION_TOKEN,
        region: env.AWS_REGION || env.AWS_DEFAULT_REGION || "us-east-1",
      },
    });
  }

  if (env.GOOGLE_CLOUD_PROJECT && (env.GOOGLE_API_KEY || env.GOOGLE_APPLICATION_CREDENTIALS)) {
    providers.push({
      provider: "vertex" as const,
      apiKey: env.GOOGLE_API_KEY,
      model: "gemini-1.5-flash",
      enableStreaming: true,
      enableCaching: env.MROUTE_CACHE_ENABLED === "true",
      providerOptions: {
        projectId: env.GOOGLE_CLOUD_PROJECT,
        location: env.GOOGLE_CLOUD_LOCATION || "us-central1",
      },
    });
  }

  if (providers.length === 0) {
    throw new Error(
      "No API keys configured. Set ANTHROPIC_API_KEY, OPENAI_API_KEY, GOOGLE_API_KEY, COHERE_API_KEY, OLLAMA_BASE_URL, LOCAL_BASE_URL, AWS_ACCESS_KEY_ID+AWS_SECRET_ACCESS_KEY, or GOOGLE_CLOUD_PROJECT+GOOGLE_API_KEY"
    );
  }

  const manager = new ProviderManager({
    providers,
    defaultProvider: (env.MROUTE_DEFAULT_PROVIDER as any) || providers[0]!.provider,
    loadBalancing: {
      enabled: true,
      strategy: (env.MROUTE_LOAD_BALANCING as any) || "priority",
    },
    fallback: {
      enabled: env.MROUTE_FALLBACK_ENABLED !== "false",
      maxAttempts: 2,
    },
  });

  return manager;
}

/**
 * Create ProviderRouter from environment variables
 * Same as createProviderManagerFromEnv but returns ProviderRouter with advanced features
 * including cost-based routing, intelligent selection, and enhanced health checking
 */
export async function createProviderRouterFromEnv(
  env: MRouteEnvConfig = process.env as MRouteEnvConfig
) {
  const { ProviderRouter } = await import("./provider-router.js");

  const providers = [];

  if (env.ANTHROPIC_API_KEY) {
    providers.push({
      provider: "anthropic" as const,
      apiKey: env.ANTHROPIC_API_KEY,
      model: "claude-3-5-sonnet-20241022",
      enableStreaming: true,
      enableCaching: env.MROUTE_CACHE_ENABLED === "true",
    });
  }

  if (env.OPENAI_API_KEY) {
    providers.push({
      provider: "openai" as const,
      apiKey: env.OPENAI_API_KEY,
      model: "gpt-4o",
      enableStreaming: true,
      enableCaching: env.MROUTE_CACHE_ENABLED === "true",
    });
  }

  if (env.GOOGLE_API_KEY) {
    providers.push({
      provider: "google" as const,
      apiKey: env.GOOGLE_API_KEY,
      model: "gemini-2.0-flash",
      enableStreaming: true,
      enableCaching: env.MROUTE_CACHE_ENABLED === "true",
    });
  }

  if (env.COHERE_API_KEY) {
    providers.push({
      provider: "cohere" as const,
      apiKey: env.COHERE_API_KEY,
      model: "command-r",
      enableStreaming: true,
      enableCaching: env.MROUTE_CACHE_ENABLED === "true",
    });
  }

  if (env.OLLAMA_BASE_URL) {
    providers.push({
      provider: "ollama" as const,
      apiUrl: env.OLLAMA_BASE_URL,
      model: "llama3.2",
      enableStreaming: true,
      enableCaching: false,
    });
  }

  if (env.LOCAL_BASE_URL) {
    providers.push({
      provider: "local" as const,
      apiUrl: env.LOCAL_BASE_URL,
      model: "local-model",
      enableStreaming: true,
      enableCaching: false,
    });
  }

  if (providers.length === 0) {
    throw new Error(
      "No API keys configured. Set ANTHROPIC_API_KEY, OPENAI_API_KEY, GOOGLE_API_KEY, COHERE_API_KEY, OLLAMA_BASE_URL, or LOCAL_BASE_URL"
    );
  }

  const router = new ProviderRouter({
    providers,
    defaultProvider: (env.MROUTE_DEFAULT_PROVIDER as any) || providers[0]!.provider,
    loadBalancing: {
      enabled: true,
      strategy: (env.MROUTE_LOAD_BALANCING as any) || "intelligent",
    },
    fallback: {
      enabled: env.MROUTE_FALLBACK_ENABLED !== "false",
      maxAttempts: 3,
    },
  });

  await router.initialize();
  return router;
}

// Migration system - Settings and model migrations
export * from "./migrations/index.js";

// Settings system - Centralized configuration management
// Note: settings/types re-exports NotificationSettings/PermissionSettings from
// notifications/permissions modules. We selectively export to avoid duplicates.
export {
  SettingsManager,
  getSettingsManager,
  setSettingsManager,
  loadSettings,
  saveSettings,
  getSettingsPath,
  getNestedValue,
  setNestedValue,
  validateSetting,
  validateSettings,
} from "./settings/manager.js";
export {
  SETTINGS_VERSION,
  DEFAULT_SETTINGS,
  SETTING_CATEGORIES,
  SETTINGS_SCHEMA,
  getSettingSchema,
  getSettingsByCategory,
} from "./settings/defaults.js";
export type {
  SettingCategory,
  SettingType,
  SettingSchema,
  Settings,
  SettingsChange,
  SettingsDiff,
  SettingsStorage,
  SettingsValidationError,
  SettingsValidationResult,
  SettingsSubscriber,
  GeneralSettings,
  ModelSettings,
  ProviderApiConfig,
  ProvidersSettings,
  PermissionSettings as SettingsPermissionConfig,
  NotificationSettings as SettingsNotificationConfig,
  MCPSettings,
  MCPServerSetting,
  SkillSettings,
  ShortcutBinding,
  ShortcutsSettings,
  SettingsApiResponse,
  SettingsSchemaResponse,
} from "./settings/types.js";

/** @deprecated Use LLMResponse instead */
export type OpenRouterChatResponse = import("./types.js").LLMResponse;

/** @deprecated Use ILLMProvider interface instead */
export type RawOpenRouterModel = Record<string, unknown>;

/** @deprecated Use ProviderManager instead of direct fetch */
export async function fetchModelsFromApi(): Promise<never> {
  throw new Error(
    "fetchModelsFromApi is deprecated. Use ProviderManager.listModels() instead"
  );
}
