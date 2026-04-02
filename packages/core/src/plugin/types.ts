/**
 * Plugin system types for mRoute
 * Supports plugin lifecycle management, marketplace integration, and coworking
 */

import type { EventEmitter } from "node:events";

// ===== PLUGIN MANIFEST =====

/**
 * Plugin manifest - defines plugin metadata and capabilities
 */
export interface PluginManifest {
  /** Unique plugin identifier (reverse domain notation recommended) */
  id: string;
  /** Human-readable name */
  name: string;
  /** Plugin version (semver) */
  version: string;
  /** Brief description */
  description: string;
  /** Author information */
  author: PluginAuthor;
  /** Plugin homepage/repository URL */
  homepage?: string;
  /** License identifier (SPDX) */
  license?: string;
  /** Minimum mRoute version required */
  minMRouteVersion: string;
  /** Maximum mRoute version supported */
  maxMRouteVersion?: string;
  /** Plugin category */
  category: PluginCategory;
  /** Plugin tags for discovery */
  tags?: string[];
  /** Plugin icon (URL or data URI) */
  icon?: string;
  /** Screenshots for marketplace */
  screenshots?: string[];
  /** Plugin capabilities */
  capabilities: PluginCapabilities;
  /** Entry point for the plugin */
  main: string;
  /** Plugin commands */
  commands?: PluginCommandDefinition[];
  /** Plugin hooks */
  hooks?: PluginHookDefinition[];
  /** Plugin dependencies */
  dependencies?: PluginDependency[];
  /** Coworking configuration */
  coworking?: PluginCoworkingConfig;
  /** Default configuration schema */
  configSchema?: PluginConfigSchema;
  /** Default configuration values */
  defaultConfig?: Record<string, unknown>;
}

export interface PluginAuthor {
  name: string;
  email?: string;
  url?: string;
}

export type PluginCategory =
  | "provider"
  | "tool"
  | "command"
  | "integration"
  | "ui"
  | "theme"
  | "workflow"
  | "utility"
  | "other";

export interface PluginCapabilities {
  /** Plugin provides LLM providers */
  providesProviders?: boolean;
  /** Plugin provides tools */
  providesTools?: boolean;
  /** Plugin provides commands */
  providesCommands?: boolean;
  /** Plugin provides UI components */
  providesUI?: boolean;
  /** Plugin provides themes */
  providesThemes?: boolean;
  /** Plugin supports background operations */
  supportsBackground?: boolean;
  /** Plugin supports coworking */
  supportsCoworking?: boolean;
  /** Plugin requires network access */
  requiresNetwork?: boolean;
  /** Plugin requires file system access */
  requiresFileSystem?: boolean;
  /** Plugin requires shell access */
  requiresShell?: boolean;
}

export interface PluginCommandDefinition {
  /** Command name */
  name: string;
  /** Command description */
  description: string;
  /** Command usage */
  usage?: string;
  /** Command aliases */
  aliases?: string[];
  /** Command arguments */
  args?: PluginCommandArg[];
  /** Command options */
  options?: PluginCommandOption[];
  /** Whether command is available in CLI */
  cli?: boolean;
  /** Whether command is available in web UI */
  web?: boolean;
}

export interface PluginCommandArg {
  name: string;
  description: string;
  required?: boolean;
  type?: "string" | "number" | "boolean" | "array";
}

export interface PluginCommandOption {
  name: string;
  alias?: string;
  description: string;
  type?: "string" | "number" | "boolean" | "array";
  required?: boolean;
  default?: unknown;
}

export interface PluginHookDefinition {
  /** Hook name */
  name: string;
  /** Hook description */
  description: string;
  /** Events this hook listens to */
  events: string[];
}

export interface PluginDependency {
  /** Plugin ID or npm package name */
  id: string;
  /** Version range (semver) */
  version: string;
  /** Whether dependency is optional */
  optional?: boolean;
  /** Reason for dependency */
  reason?: string;
}

export interface PluginCoworkingConfig {
  /** Whether this plugin supports coworking mode */
  enabled: boolean;
  /** Shared state keys */
  sharedState?: string[];
  /** Conflict resolution strategy */
  conflictResolution?: "last-write-wins" | "merge" | "manual";
  /** Real-time sync enabled */
  realTimeSync?: boolean;
}

export interface PluginConfigSchema {
  type: "object";
  properties: Record<string, PluginConfigProperty>;
  required?: string[];
}

export interface PluginConfigProperty {
  type: "string" | "number" | "boolean" | "array" | "object";
  description?: string;
  default?: unknown;
  enum?: unknown[];
  items?: PluginConfigProperty;
  properties?: Record<string, PluginConfigProperty>;
}

// ===== PLUGIN INSTANCE =====

/**
 * Plugin instance - represents an installed plugin
 */
export interface PluginInstance {
  /** Plugin manifest */
  manifest: PluginManifest;
  /** Plugin installation info */
  installation: PluginInstallation;
  /** Plugin state */
  state: PluginState;
  /** Plugin runtime */
  runtime?: PluginRuntime;
}

export interface PluginInstallation {
  /** Installation path */
  path: string;
  /** Installation source */
  source: PluginSource;
  /** Installation timestamp */
  installedAt: Date;
  /** Last update timestamp */
  updatedAt?: Date;
  /** Installation size (bytes) */
  size?: number;
  /** Checksum of installed files */
  checksum?: string;
}

export type PluginSource =
  | { type: "github"; url: string; ref?: string }
  | { type: "git"; url: string; ref?: string }
  | { type: "npm"; package: string; version?: string }
  | { type: "url"; url: string }
  | { type: "directory"; path: string }
  | { type: "marketplace"; id: string; version: string };

export type PluginState =
  | "installed"
  | "enabled"
  | "disabled"
  | "error"
  | "updating"
  | "uninstalling";

export interface PluginRuntime {
  /** Plugin module exports */
  exports?: Record<string, unknown>;
  /** Plugin event emitter */
  events?: EventEmitter;
  /** Plugin cleanup function */
  cleanup?: () => Promise<void>;
  /** Active hooks */
  activeHooks?: Map<string, PluginHookHandler>;
  /** Registered commands */
  registeredCommands?: Map<string, PluginCommandHandler>;
}

export type PluginHookHandler = (context: PluginHookContext) => Promise<void> | void;
export type PluginCommandHandler = (context: PluginCommandContext) => Promise<unknown> | unknown;

export interface PluginHookContext {
  /** Event name */
  event: string;
  /** Event payload */
  payload: unknown;
  /** Plugin instance */
  plugin: PluginInstance;
  /** mRoute API */
  api: PluginAPI;
}

export interface PluginCommandContext {
  /** Command name */
  command: string;
  /** Command arguments */
  args: Record<string, unknown>;
  /** Command options */
  options: Record<string, unknown>;
  /** Plugin instance */
  plugin: PluginInstance;
  /** mRoute API */
  api: PluginAPI;
  /** Execution context (cli or web) */
  context: "cli" | "web";
}

// ===== PLUGIN API =====

/**
 * API provided to plugins for interacting with mRoute
 */
export interface PluginAPI {
  /** Get mRoute configuration */
  getConfig(): Record<string, unknown>;
  /** Set mRoute configuration */
  setConfig(config: Record<string, unknown>): Promise<void>;
  /** Log message */
  log(level: "debug" | "info" | "warn" | "error", message: string, meta?: Record<string, unknown>): void;
  /** Show notification */
  notify(message: string, options?: { type?: "info" | "success" | "warning" | "error"; duration?: number }): void;
  /** Register a command */
  registerCommand(name: string, handler: PluginCommandHandler): void;
  /** Unregister a command */
  unregisterCommand(name: string): void;
  /** Register a hook */
  registerHook(event: string, handler: PluginHookHandler): void;
  /** Unregister a hook */
  unregisterHook(event: string, handler: PluginHookHandler): void;
  /** Emit event */
  emit(event: string, payload: unknown): void;
  /** Get provider */
  getProvider(name: string): Promise<unknown>;
  /** Execute tool */
  executeTool(name: string, args: Record<string, unknown>): Promise<unknown>;
  /** Get coworking state */
  getCoworkingState(): Promise<Record<string, unknown>>;
  /** Set coworking state */
  setCoworkingState(state: Record<string, unknown>): Promise<void>;
}

// ===== MARKETPLACE =====

/**
 * Marketplace plugin listing
 */
export interface MarketplacePlugin {
  /** Plugin ID */
  id: string;
  /** Plugin name */
  name: string;
  /** Author information */
  author: PluginAuthor;
  /** Plugin description */
  description: string;
  /** Current version */
  version: string;
  /** All available versions */
  versions: string[];
  /** Download count */
  downloads: number;
  /** Rating (0-5) */
  rating?: number;
  /** Number of ratings */
  ratingCount?: number;
  /** Plugin category */
  category: PluginCategory;
  /** Plugin tags */
  tags: string[];
  /** Plugin icon */
  icon?: string;
  /** Homepage URL */
  homepage?: string;
  /** License */
  license?: string;
  /** Minimum mRoute version */
  minMRouteVersion: string;
  /** Installation source */
  source: PluginSource;
  /** Published date */
  publishedAt: Date;
  /** Last updated date */
  updatedAt: Date;
}

export interface MarketplaceSearchResult {
  /** Total results */
  total: number;
  /** Results page */
  plugins: MarketplacePlugin[];
  /** Current page */
  page: number;
  /** Page size */
  pageSize: number;
  /** Query used */
  query?: string;
  /** Filters applied */
  filters?: MarketplaceFilters;
}

export interface MarketplaceFilters {
  /** Filter by category */
  category?: PluginCategory;
  /** Filter by tag */
  tag?: string;
  /** Minimum rating */
  minRating?: number;
  /** Author name */
  author?: string;
  /** Compatible with mRoute version */
  compatibleWith?: string;
  /** Sort order */
  sort?: "relevance" | "downloads" | "rating" | "updated" | "name";
}

// ===== INSTALLATION OPTIONS =====

export interface PluginInstallOptions {
  /** Source to install from */
  source: PluginSource;
  /** Force reinstall if already exists */
  force?: boolean;
  /** Don't enable after install */
  skipEnable?: boolean;
  /** Install dependencies automatically */
  installDependencies?: boolean;
  /** Version to install (for marketplace/npm) */
  version?: string;
  /** Coworking session ID (for shared install) */
  coworkingSessionId?: string;
}

export interface PluginUninstallOptions {
  /** Remove all configuration */
  removeConfig?: boolean;
  /** Keep data even if plugin requests removal */
  keepData?: boolean;
}

export interface PluginUpdateOptions {
  /** Version to update to (defaults to latest) */
  version?: string;
  /** Create backup before update */
  backup?: boolean;
  /** Update dependencies as well */
  updateDependencies?: boolean;
}

// ===== INSTALLATION PROGRESS =====

export interface PluginInstallationProgress {
  /** Plugin ID being installed */
  pluginId: string;
  /** Installation phase */
  phase: PluginInstallationPhase;
  /** Progress percentage (0-100) */
  progress: number;
  /** Current operation message */
  message: string;
  /** Whether installation can be cancelled */
  cancellable: boolean;
  /** Error if phase is 'error' */
  error?: string;
}

export type PluginInstallationPhase =
  | "downloading"
  | "extracting"
  | "validating"
  | "installing-dependencies"
  | "initializing"
  | "complete"
  | "error"
  | "cancelled";

// ===== PLUGIN MANAGER OPTIONS =====

export interface PluginManagerOptions {
  /** Plugins directory path */
  pluginsDir: string;
  /** Marketplace URL */
  marketplaceUrl?: string;
  /** Custom marketplace sources */
  marketplaceSources?: string[];
  /** Enable auto-update checks */
  autoUpdateCheck?: boolean;
  /** Coworking configuration */
  coworking?: {
    enabled: boolean;
    sessionId?: string;
    syncInterval?: number;
  };
  /** Security options */
  security?: {
    /** Require signed plugins */
    requireSignatures?: boolean;
    /** Allowed plugin sources */
    allowedSources?: Array<"github" | "git" | "npm" | "url" | "directory" | "marketplace">;
    /** Sandbox plugins */
    sandbox?: boolean;
  };
}

// ===== EVENTS =====

export interface PluginEvents {
  /** Plugin installed */
  "plugin:installed": { plugin: PluginInstance };
  /** Plugin uninstalled */
  "plugin:uninstalled": { pluginId: string };
  /** Plugin enabled */
  "plugin:enabled": { plugin: PluginInstance };
  /** Plugin disabled */
  "plugin:disabled": { pluginId: string };
  /** Plugin updated */
  "plugin:updated": { plugin: PluginInstance; oldVersion: string };
  /** Plugin error */
  "plugin:error": { pluginId: string; error: Error };
  /** Installation progress */
  "plugin:progress": PluginInstallationProgress;
  /** Coworking state changed */
  "plugin:coworking:state": { pluginId: string; state: Record<string, unknown> };
}
