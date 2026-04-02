/**
 * CLI Management System types for managing AI coding CLI tools
 * Part of the mRoute core - enables installation, updates, and hybrid API usage
 */

// ===== CORE CLI TYPES =====

/**
 * Represents a CLI tool that can be managed by the system
 */
export interface CLITool {
  name: string;
  displayName: string;
  description: string;
  npmPackage?: string;
  installCommands: InstallCommands;
  versionCommand: string;
  minVersion: string;
  capabilities: CLICapabilities;
  configPath?: string;
  website?: string;
}

/**
 * Capabilities supported by a CLI tool
 */
export interface CLICapabilities {
  streaming: boolean;
  toolCalling: boolean;
  vision: boolean;
  audio: boolean;
}

/**
 * Installation commands for different package managers
 */
export interface InstallCommands {
  npm: string;
  yarn: string;
  pnpm: string;
  brew?: string;
  apt?: string;
  choco?: string;
}

// ===== STATUS TYPES =====

/**
 * Current status of an installed CLI tool
 */
export interface CLIStatus {
  name: string;
  installed: boolean;
  version?: string;
  path?: string;
  latestVersion?: string;
  updateAvailable: boolean;
  healthy: boolean;
  lastChecked: string;
  installDate?: string;
}

// ===== OPERATION RESULT TYPES =====

/**
 * Result of a CLI installation operation
 */
export interface InstallResult {
  success: boolean;
  cli: string;
  version?: string;
  path?: string;
  error?: string;
  logs: string[];
}

/**
 * Information about available updates for a CLI
 */
export interface UpdateInfo {
  cli: string;
  currentVersion?: string;
  latestVersion: string;
  updateAvailable: boolean;
  severity: "major" | "minor" | "patch";
  releaseNotes?: string;
}

/**
 * Result of a CLI update operation
 */
export interface UpdateResult {
  success: boolean;
  cli: string;
  previousVersion?: string;
  newVersion?: string;
  error?: string;
}

/**
 * Result of checking if a CLI is installed
 */
export interface CLICheckResult {
  name: string;
  installed: boolean;
  version?: string;
  path?: string;
  error?: string;
}

/**
 * Result of a health check on a CLI installation
 */
export interface CLIHealthCheckResult {
  name: string;
  healthy: boolean;
  version?: string;
  issues: string[];
  recommendations: string[];
  timestamp: string;
}

/** @deprecated Use CLIHealthCheckResult instead */
export type CLIHealthResult = CLIHealthCheckResult;

// ===== HYBRID CONFIG TYPES =====

/**
 * Configuration for hybrid CLI + API usage
 * Allows CLI tools to route requests through mRoute's API
 */
export interface HybridConfig {
  cli: string;
  apiProvider: string;
  apiKey?: string;
  baseUrl?: string;
  model?: string;
  customHeaders?: Record<string, string>;
}

// ===== STORAGE TYPES =====

/**
 * State storage for CLI management
 */
export interface CLIState {
  clis: Record<string, CLIStatus>;
  lastUpdated: string;
  version: string;
}

/**
 * Individual CLI configuration entry in storage
 */
export interface CLIConfigEntry {
  name: string;
  enabled: boolean;
  autoUpdate: boolean;
  hybridMode: boolean;
  hybridConfig?: HybridConfig;
  customEnv?: Record<string, string>;
  lastUsed?: string;
}

// ===== AGENT REQUEST TYPES =====

/**
 * Request to install a CLI via an agent
 */
export interface InstallAgentRequest {
  cli: string;
  packageManager?: "npm" | "yarn" | "pnpm" | "brew" | "apt" | "choco";
  timeoutMs?: number;
}

/**
 * Request to check for updates for multiple CLIs
 */
export interface UpdateCheckRequest {
  clis: string[];
}

/**
 * Request to configure hybrid mode for a CLI
 */
export interface HybridConfigRequest {
  cli: string;
  config: HybridConfig;
}

// ===== EVENT TYPES =====

/**
 * Progress event during CLI operations
 */
export interface CLIProgressEvent {
  cli: string;
  status: "pending" | "downloading" | "installing" | "configuring" | "complete" | "error";
  progress: number; // 0-100
  message: string;
  timestamp: string;
}

// ===== TYPE GUARDS =====

/**
 * Type guard to check if an object is a CLITool
 */
export function isCLITool(obj: unknown): obj is CLITool {
  return (
    typeof obj === "object" &&
    obj !== null &&
    "name" in obj &&
    typeof (obj as CLITool).name === "string" &&
    "displayName" in obj &&
    typeof (obj as CLITool).displayName === "string" &&
    "installCommands" in obj &&
    typeof (obj as CLITool).installCommands === "object"
  );
}

/**
 * Type guard to check if an object is a CLIStatus
 */
export function isCLIStatus(obj: unknown): obj is CLIStatus {
  return (
    typeof obj === "object" &&
    obj !== null &&
    "name" in obj &&
    typeof (obj as CLIStatus).name === "string" &&
    "installed" in obj &&
    typeof (obj as CLIStatus).installed === "boolean" &&
    "updateAvailable" in obj &&
    typeof (obj as CLIStatus).updateAvailable === "boolean"
  );
}

/**
 * Type guard to check if an object is an InstallResult
 */
export function isInstallResult(obj: unknown): obj is InstallResult {
  return (
    typeof obj === "object" &&
    obj !== null &&
    "success" in obj &&
    typeof (obj as InstallResult).success === "boolean" &&
    "cli" in obj &&
    typeof (obj as InstallResult).cli === "string" &&
    "logs" in obj &&
    Array.isArray((obj as InstallResult).logs)
  );
}

/**
 * Type guard to check if an object is an UpdateInfo
 */
export function isUpdateInfo(obj: unknown): obj is UpdateInfo {
  return (
    typeof obj === "object" &&
    obj !== null &&
    "cli" in obj &&
    typeof (obj as UpdateInfo).cli === "string" &&
    "latestVersion" in obj &&
    typeof (obj as UpdateInfo).latestVersion === "string" &&
    "updateAvailable" in obj &&
    typeof (obj as UpdateInfo).updateAvailable === "boolean" &&
    "severity" in obj &&
    ["major", "minor", "patch"].includes((obj as UpdateInfo).severity)
  );
}

/**
 * Type guard to check if an object is a CLIProgressEvent
 */
export function isCLIProgressEvent(obj: unknown): obj is CLIProgressEvent {
  return (
    typeof obj === "object" &&
    obj !== null &&
    "cli" in obj &&
    typeof (obj as CLIProgressEvent).cli === "string" &&
    "status" in obj &&
    ["pending", "downloading", "installing", "configuring", "complete", "error"].includes(
      (obj as CLIProgressEvent).status
    ) &&
    "progress" in obj &&
    typeof (obj as CLIProgressEvent).progress === "number" &&
    "message" in obj &&
    typeof (obj as CLIProgressEvent).message === "string"
  );
}
