/**
 * Update Checker Agent for checking CLI updates via npm registry
 * Provides parallel update checking with progress callbacks and event emission
 */

import { EventEmitter } from "node:events";
import {
  NPMRegistryClient,
  UpdateCheckResult,
  getSeverity,
  parseSemver,
  type PackageInfo,
} from "./npm-client.js";
import { CLIStateStore, type InstalledCLIInfo } from "./store.js";
import { getCLITool, CLI_REGISTRY, type CLITool } from "./registry.js";
import { UpdateInfo, UpdateResult, type CLIProgressEvent } from "./types.js";

// ===== TYPE DEFINITIONS =====

/**
 * Internal options type with resolved defaults
 */
interface ResolvedUpdateCheckAgentOptions {
  /** CLI names to check for updates */
  clis: string[];
  /** NPM registry client */
  npmClient: NPMRegistryClient;
  /** CLI state store (null if not provided) */
  store: CLIStateStore | null;
  /** Progress callback - called for each CLI checked */
  onProgress: (checked: number, total: number, cli: string) => void;
  /** Timeout for individual CLI checks in milliseconds */
  checkTimeoutMs: number;
  /** Whether to check non-npm CLIs (e.g., brew-installed like ollama) */
  includeNonNpm: boolean;
}

/**
 * Options for the UpdateCheckerAgent
 */
export interface UpdateCheckAgentOptions {
  /** CLI names to check for updates */
  clis: string[];
  /** Optional custom NPM registry client */
  npmClient?: NPMRegistryClient;
  /** Optional custom CLI state store */
  store?: CLIStateStore;
  /** Progress callback - called for each CLI checked */
  onProgress?: (checked: number, total: number, cli: string) => void;
  /** Timeout for individual CLI checks in milliseconds */
  checkTimeoutMs?: number;
  /** Whether to check non-npm CLIs (e.g., brew-installed like ollama) */
  includeNonNpm?: boolean;
}

/**
 * Result from the UpdateCheckerAgent execution
 */
export interface UpdateCheckAgentResult {
  /** All update check results */
  results: UpdateInfo[];
  /** Total duration in milliseconds */
  durationMs: number;
  /** Number of CLIs successfully checked */
  checked: number;
  /** Number of CLIs that failed to check */
  failed: number;
  /** Number of CLIs with available updates */
  updatesAvailable: number;
  /** CLIs that were skipped (not installed or no npm package) */
  skipped: string[];
}

/**
 * Event types emitted by UpdateCheckerAgent
 */
export interface UpdateCheckerAgentEvents {
  /** Emitted when checking starts */
  "check:start": { clis: string[]; total: number };
  /** Emitted when a single CLI check starts */
  "cli:start": { cli: string };
  /** Emitted when a CLI check completes */
  "cli:complete": { cli: string; updateInfo: UpdateInfo };
  /** Emitted when a CLI check fails */
  "cli:error": { cli: string; error: Error };
  /** Emitted when a CLI is skipped */
  "cli:skip": { cli: string; reason: string };
  /** Emitted when checking completes */
  "check:complete": UpdateCheckAgentResult;
  /** Progress event for UI updates */
  progress: CLIProgressEvent;
}

// ===== AGENT IMPLEMENTATION =====

/**
 * Update Checker Agent - Checks for CLI updates via npm registry
 *
 * This agent queries the npm registry (or alternative package managers) to check
 * if installed CLIs have updates available. It supports parallel checking,
 * progress callbacks, and event emission for real-time UI updates.
 *
 * @example
 * ```ts
 * const agent = new UpdateCheckerAgent({
 *   clis: ['claude', 'codex'],
 *   onProgress: (checked, total, cli) => {
 *     console.log(`Checked ${cli} (${checked}/${total})`);
 *   }
 * });
 *
 * agent.on('cli:complete', ({ cli, updateInfo }) => {
 *   if (updateInfo.updateAvailable) {
 *     console.log(`${cli}: ${updateInfo.currentVersion} -> ${updateInfo.latestVersion}`);
 *   }
 * });
 *
 * const result = await agent.execute();
 * ```
 */
export class UpdateCheckerAgent extends EventEmitter {
  private options: ResolvedUpdateCheckAgentOptions;
  private npmClient: NPMRegistryClient;
  private store: CLIStateStore | null = null;
  private results: UpdateInfo[] = [];
  private startTime: number = 0;
  private failedCount: number = 0;
  private skipped: string[] = [];

  constructor(options: UpdateCheckAgentOptions) {
    super();

    // Apply defaults
    const npmClient = options.npmClient ?? new NPMRegistryClient();
    const store = options.store ?? null;
    const onProgress = options.onProgress ?? (() => {});
    const checkTimeoutMs = options.checkTimeoutMs ?? 30000;
    const includeNonNpm = options.includeNonNpm ?? true;

    this.options = {
      ...options,
      npmClient,
      store,
      onProgress,
      checkTimeoutMs,
      includeNonNpm,
    };

    this.npmClient = npmClient;
    this.store = store;
  }

  /**
   * Execute the update check for all configured CLIs
   * Runs checks in parallel for efficiency
   */
  async execute(): Promise<UpdateCheckAgentResult> {
    this.startTime = Date.now();
    this.results = [];
    this.failedCount = 0;
    this.skipped = [];

    // Initialize store if not provided
    if (!this.store) {
      const { createCLIStateStore } = await import("./store.js");
      this.store = await createCLIStateStore();
    }

    const total = this.options.clis.length;

    // Emit start event
    this.emit("check:start", { clis: this.options.clis, total });
    this.emit("progress", this.createProgressEvent("pending", 0, "Starting update check..."));

    // Check all CLIs in parallel
    const checkPromises = this.options.clis.map((cli, index) =>
      this.checkCLIWithTimeout(cli, index, total)
    );

    await Promise.all(checkPromises);

    // Calculate duration
    const durationMs = Date.now() - this.startTime;

    // Update store with results if available
    if (this.store) {
      await this.store.updateCheckResults(this.results);
    }

    const result: UpdateCheckAgentResult = {
      results: this.results,
      durationMs,
      checked: this.results.length,
      failed: this.failedCount,
      updatesAvailable: this.results.filter((r) => r.updateAvailable).length,
      skipped: this.skipped,
    };

    // Emit complete event
    this.emit("check:complete", result);
    this.emit("progress", this.createProgressEvent("complete", 100, "Update check complete"));

    return result;
  }

  /**
   * Check a single CLI with timeout handling
   */
  private async checkCLIWithTimeout(
    cli: string,
    index: number,
    total: number
  ): Promise<void> {
    const timeoutPromise = new Promise<never>((_, reject) => {
      setTimeout(() => {
        reject(new Error(`Timeout checking ${cli} after ${this.options.checkTimeoutMs}ms`));
      }, this.options.checkTimeoutMs);
    });

    try {
      const result = await Promise.race([this.checkCLI(cli, index, total), timeoutPromise]);

      if (result) {
        this.results.push(result);
        this.emit("cli:complete", { cli, updateInfo: result });
      }
    } catch (error) {
      this.failedCount++;
      const err = error instanceof Error ? error : new Error(String(error));
      this.emit("cli:error", { cli, error: err });
      this.emit("progress", this.createProgressEvent("error", Math.round(((index + 1) / total) * 100), `Failed to check ${cli}: ${err.message}`));
    }

    // Call progress callback
    this.options.onProgress!(index + 1, total, cli);

    // Emit progress event
    const progress = Math.round(((index + 1) / total) * 100);
    this.emit("progress", this.createProgressEvent("downloading", progress, `Checked ${cli}`));
  }

  /**
   * Check a single CLI for updates
   * Handles npm packages and non-npm packages (brew, etc.)
   */
  private async checkCLI(
    cli: string,
    index: number,
    total: number
  ): Promise<UpdateInfo | null> {
    // Emit start event for this CLI
    this.emit("cli:start", { cli });
    this.emit("progress", this.createProgressEvent("downloading", Math.round((index / total) * 100), `Checking ${cli}...`));

    // Get tool metadata from registry
    const tool = getCLITool(cli);
    if (!tool) {
      this.skipped.push(cli);
      this.emit("cli:skip", { cli, reason: "Not found in registry" });
      return null;
    }

    // Check if CLI is installed
    const installedInfo = this.store?.getInstalledCLI(cli);
    if (!installedInfo && !tool.npmPackage) {
      // Not installed and no npm package - can't check
      this.skipped.push(cli);
      this.emit("cli:skip", { cli, reason: "Not installed and no npm package configured" });
      return null;
    }

    // Handle npm packages
    if (tool.npmPackage) {
      return this.checkNpmCLI(cli, tool, installedInfo ?? null);
    }

    // Handle non-npm packages (brew, etc.)
    if (this.options.includeNonNpm) {
      return this.checkNonNpmCLI(cli, tool, installedInfo ?? null);
    }

    // Skipped - not an npm package
    this.skipped.push(cli);
    this.emit("cli:skip", { cli, reason: "Not an npm package and includeNonNpm is false" });
    return null;
  }

  /**
   * Check an npm-packaged CLI for updates
   */
  private async checkNpmCLI(
    cli: string,
    tool: CLITool,
    installedInfo: InstalledCLIInfo | null
  ): Promise<UpdateInfo | null> {
    if (!tool.npmPackage) {
      return null;
    }

    // Get current version from store or assume unknown
    const currentVersion = installedInfo?.version ?? "unknown";

    try {
      // Query npm registry
      const packageInfo: PackageInfo = await this.npmClient.getPackageInfo(tool.npmPackage);
      const latestVersion = packageInfo.latest;

      // Compare versions
      const updateAvailable = this.isUpdateAvailable(currentVersion, latestVersion);
      const severity = updateAvailable
        ? this.determineSeverity(currentVersion, latestVersion)
        : "patch";

      const updateInfo: UpdateInfo = {
        cli,
        currentVersion,
        latestVersion,
        updateAvailable,
        severity,
        releaseNotes: packageInfo.homepage
          ? `${packageInfo.homepage}/releases`
          : undefined,
      };

      return updateInfo;
    } catch (error) {
      // Handle npm registry errors gracefully
      if (error instanceof Error && error.message.includes("not found")) {
        // Package not found in registry - may be private or unpublished
        return {
          cli,
          currentVersion,
          latestVersion: currentVersion,
          updateAvailable: false,
          severity: "patch",
        };
      }

      throw error;
    }
  }

  /**
   * Check a non-npm CLI for updates (e.g., brew-installed tools)
   * Currently supports brew, with extensibility for other package managers
   */
  private async checkNonNpmCLI(
    cli: string,
    tool: CLITool,
    installedInfo: InstalledCLIInfo | null
  ): Promise<UpdateInfo | null> {
    // Check if installed via brew
    if (tool.installCommands.brew && installedInfo?.packageManager === "brew") {
      return this.checkBrewCLI(cli, tool, installedInfo);
    }

    // For other package managers, we'd add similar logic here
    // e.g., apt, choco, etc.

    // Skip if we can't determine how to check
    this.skipped.push(cli);
    this.emit("cli:skip", { cli, reason: "Non-npm package manager not supported for update check" });
    return null;
  }

  /**
   * Check a brew-installed CLI for updates
   * Runs 'brew outdated' to check for available updates
   */
  private async checkBrewCLI(
    cli: string,
    tool: CLITool,
    installedInfo: InstalledCLIInfo
  ): Promise<UpdateInfo | null> {
    const currentVersion = installedInfo.version;

    try {
      // Try to get latest version from brew
      // This is a simplified approach - in production, you might want to
      // cache brew results or use the brew API
      const { execSync } = await import("node:child_process");

      // Check if formula is outdated
      // Note: This runs 'brew outdated' which can be slow - consider caching
      const output = execSync("brew outdated --json", {
        encoding: "utf-8",
        timeout: 10000,
      });

      const outdated = JSON.parse(output) as Array<{ name: string; current_version: string; installed_versions: string[] }>;

      // Find this CLI in the outdated list
      // Note: The brew formula name may differ from the CLI name
      const outdatedPkg = outdated.find(
        (pkg) =>
          pkg.name === cli ||
          pkg.name === tool.cliCommand ||
          pkg.name.replace("-", "") === cli.replace("-", "")
      );

      if (outdatedPkg) {
        const latestVersion = outdatedPkg.current_version;
        const updateAvailable = true;
        const severity = this.determineSeverity(currentVersion, latestVersion);

        return {
          cli,
          currentVersion,
          latestVersion,
          updateAvailable,
          severity,
        };
      }

      // No update available
      return {
        cli,
        currentVersion,
        latestVersion: currentVersion,
        updateAvailable: false,
        severity: "patch",
      };
    } catch (error) {
      // Brew check failed - return unknown state
      return {
        cli,
        currentVersion,
        latestVersion: "unknown",
        updateAvailable: false,
        severity: "patch",
      };
    }
  }

  /**
   * Determine the severity of an update based on current and latest versions
   * - major: major version changed
   * - minor: minor version changed (but not major)
   * - patch: only patch version changed
   */
  private determineSeverity(current: string, latest: string): "major" | "minor" | "patch" {
    // Handle unknown versions
    if (current === "unknown" || latest === "unknown") {
      return "patch";
    }

    return getSeverity(current, latest);
  }

  /**
   * Check if an update is available by comparing versions
   */
  private isUpdateAvailable(current: string, latest: string): boolean {
    if (current === "unknown" || latest === "unknown") {
      return false;
    }

    try {
      const comparison = this.npmClient.compareVersions(current, latest);
      return comparison < 0;
    } catch {
      // If comparison fails, assume no update available
      return false;
    }
  }

  /**
   * Create a progress event for emission
   */
  private createProgressEvent(
    status: CLIProgressEvent["status"],
    progress: number,
    message: string
  ): CLIProgressEvent {
    return {
      cli: "update-checker",
      status,
      progress,
      message,
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * Get the current results (useful for incremental updates)
   */
  getCurrentResults(): UpdateInfo[] {
    return [...this.results];
  }

  /**
   * Get the number of CLIs checked so far
   */
  getCheckedCount(): number {
    return this.results.length + this.failedCount + this.skipped.length;
  }
}

// ===== FACTORY FUNCTIONS =====

/**
 * Run an update check for multiple CLIs
 * Factory function for simple update checking without managing the agent instance
 *
 * @example
 * ```ts
 * const result = await runUpdateCheck({
 *   clis: ['claude', 'codex', 'ollama'],
 *   onProgress: (checked, total, cli) => console.log(`${checked}/${total}: ${cli}`)
 * });
 *
 * for (const update of result.results) {
 *   if (update.updateAvailable) {
 *     console.log(`${update.cli}: ${update.currentVersion} -> ${update.latestVersion} (${update.severity})`);
 *   }
 * }
 * ```
 */
export async function runUpdateCheck(
  options: UpdateCheckAgentOptions
): Promise<UpdateCheckAgentResult> {
  const agent = new UpdateCheckerAgent(options);
  return agent.execute();
}

/**
 * Check for updates for a single CLI
 * Convenience function for checking a single CLI without creating an agent
 *
 * @example
 * ```ts
 * const update = await checkCLIUpdate('claude');
 * if (update?.updateAvailable) {
 *   console.log(`Update available: ${update.currentVersion} -> ${update.latestVersion}`);
 * }
 * ```
 */
export async function checkCLIUpdate(
  cli: string,
  npmClient?: NPMRegistryClient,
  store?: CLIStateStore
): Promise<UpdateInfo | null> {
  const result = await runUpdateCheck({
    clis: [cli],
    npmClient,
    store,
  });

  return result.results[0] ?? null;
}

/**
 * Check all installed CLIs for updates
 * Discovers installed CLIs from the store and checks them all
 *
 * @example
 * ```ts
 * const result = await checkAllInstalledCLIs();
 * console.log(`${result.updatesAvailable} updates available out of ${result.checked} checked`);
 * ```
 */
export async function checkAllInstalledCLIs(
  options?: Omit<UpdateCheckAgentOptions, "clis" | "store">
): Promise<UpdateCheckAgentResult> {
  const { createCLIStateStore } = await import("./store.js");
  const store = await createCLIStateStore();

  const installed = store.getAllInstalled();
  const clis = Object.keys(installed);

  if (clis.length === 0) {
    return {
      results: [],
      durationMs: 0,
      checked: 0,
      failed: 0,
      updatesAvailable: 0,
      skipped: [],
    };
  }

  return runUpdateCheck({
    ...options,
    clis,
    store,
  });
}

/**
 * Get available updates for installed CLIs
 * Returns only CLIs with updates available, filtering out up-to-date ones
 *
 * @example
 * ```ts
 * const updates = await getAvailableUpdates();
 * for (const update of updates) {
 *   console.log(`${update.cli}: ${update.currentVersion} -> ${update.latestVersion}`);
 * }
 * ```
 */
export async function getAvailableUpdates(
  options?: Omit<UpdateCheckAgentOptions, "clis" | "store">
): Promise<UpdateInfo[]> {
  const result = await checkAllInstalledCLIs(options);
  return result.results.filter((r) => r.updateAvailable);
}

// ===== UTILITY FUNCTIONS =====

/**
 * Compare two semantic versions
 * Returns negative if v1 < v2, 0 if equal, positive if v1 > v2
 */
export function compareVersions(v1: string, v2: string): number {
  const client = new NPMRegistryClient();
  return client.compareVersions(v1, v2);
}

/**
 * Check if a version string is valid semver
 */
export function isValidVersion(version: string): boolean {
  try {
    parseSemver(version);
    return true;
  } catch {
    return false;
  }
}

// Default export
export default UpdateCheckerAgent;
