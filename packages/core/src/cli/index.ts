/**
 * CLI Management System
 * Installation, updates, and hybrid configuration for AI CLI tools
 */

// ====================
// TYPES
// ====================
export type {
  CLITool,
  CLICapabilities,
  InstallCommands,
  CLIStatus,
  InstallResult,
  UpdateInfo,
  UpdateResult,
  CLICheckResult,
  CLIHealthResult,
  CLIHealthCheckResult,
  HybridConfig,
  CLIState,
  CLIConfigEntry,
  InstallAgentRequest,
  UpdateCheckRequest,
  HybridConfigRequest,
  CLIProgressEvent,
} from './types.js';

// ====================
// REGISTRY
// ====================
export {
  CLI_REGISTRY,
  getCLITool,
  getAllCLITools,
  getInstallCommand,
  getRecommendedInstallCommand,
  supportsPlatform,
  getToolsByMode,
  getToolsByCapability,
  getToolsByPlatform,
  supportsHybrid,
  getConfigPath,
  getVersionCommand,
  getAuthCommand,
  getStartCommand,
  resolveConfigPath,
  getAvailableInstallMethods,
  isValidCLITool,
  getToolsSortedByPriority,
  exportRegistryForUI,
} from './registry.js';

// Export registry-specific types
export type {
  PackageManager,
  Platform,
  ConnectionMode,
  CLIToolCapabilities,
} from './registry.js';

// ====================
// STORE
// ====================
export {
  CLI_STATE_VERSION,
  CLIStateStore,
  createCLIStateStore,
  getCLIStateFromSettings,
} from './store.js';

export type {
  InstalledCLIInfo,
  CLIUpdateInfo,
  CLIConfigurationEntry,
  StoredCLIState,
} from './store.js';

// ====================
// NPM CLIENT
// ====================
export {
  NPMRegistryClient,
  createNpmRegistryClient,
  getNpmRegistryConfig,
  npmRegistryClient,
  normalizePackageName,
  parseSemver,
  getSeverity,
} from './npm-client.js';

export type {
  PackageVersionInfo,
  UpdateCheckResult,
  PackageInfo,
  NpmPackageInfo,
  SemverParts,
  NpmRegistryConfig,
} from './npm-client.js';

export {
  NPMRegistryError,
  PackageNotFoundError,
} from './npm-client.js';

// ====================
// AGENTS
// ====================

// Install Agent
export {
  InstallAgent,
  runInstallAgent,
  installCLI,
} from './install-agent.js';

export type {
  InstallAgentOptions,
  InstallAgentResult,
} from './install-agent.js';

// Update Checker Agent
export {
  UpdateCheckerAgent,
  runUpdateCheck,
  checkCLIUpdate,
  checkAllInstalledCLIs,
  getAvailableUpdates,
  compareVersions,
  isValidVersion,
} from './update-agent.js';

export type {
  UpdateCheckAgentOptions,
  UpdateCheckAgentResult,
} from './update-agent.js';

// Health Checker Agent
export {
  HealthCheckerAgent,
  runHealthCheck,
  checkCLIHealth,
  checkAllRegisteredCLIs,
  formatHealthResult,
  getHealthSummary,
} from './health-agent.js';

export type {
  HealthCheckAgentOptions,
  CLIHealthCheckResult as HealthCheckCLIHealthCheckResult,
  HealthCheckAgentResult,
} from './health-agent.js';

// Hybrid Config Agent
export {
  HybridConfigAgent,
  generateHybridConfig,
  generateClaudeConfig,
  generateCodexConfig,
  generateKimiConfig,
  generateMinimaxConfig,
  generateGeminiConfig,
  generateGenericConfig,
  supportsHybridConfig,
  getConfigGenerator,
  previewHybridConfig,
  getCLIConfigPath,
} from './config-agent.js';

export type {
  HybridConfigAgentOptions,
  HybridConfigResult,
} from './config-agent.js';

// ====================
// LIFECYCLE MANAGER
// ====================
export {
  CLILifecycleManager,
  getCLILifecycleManager,
  resetCLILifecycleManager,
} from './lifecycle-manager.js';

export type {
  CLILifecycleOptions,
  QueuedOperation,
  OperationResult,
  BatchOperation,
  HybridConfigResult as CLILifecycleHybridConfigResult,
} from './lifecycle-manager.js';

// ====================
// UTILITIES
// ====================
export {
  // Type guards from types.ts
  isCLITool,
  isCLIStatus,
  isInstallResult,
  isUpdateInfo,
  isCLIProgressEvent,
} from './types.js';
