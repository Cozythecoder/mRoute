/**
 * CLI State Store - Persistent storage for CLI management state
 * Uses SettingsManager for persistence with auto-save and debouncing
 */

import type { SettingsManager } from '../settings/manager.js';
import type { HybridConfig, UpdateInfo } from './types.js';

// Current state version for migrations
export const CLI_STATE_VERSION = 1;

// Debounce delay for auto-save (ms)
const SAVE_DEBOUNCE_MS = 1000;

/**
 * Installed CLI entry
 */
export interface InstalledCLIInfo {
  version: string;
  path: string;
  installedAt: string;
  lastChecked: string;
  packageManager: string;
}

/**
 * Update information for a CLI
 */
export interface CLIUpdateInfo {
  currentVersion: string;
  latestVersion: string;
  available: boolean;
  severity: 'major' | 'minor' | 'patch';
  notifiedAt?: string;
  dismissed?: boolean;
}

/**
 * Configuration entry for a CLI
 */
export interface CLIConfigurationEntry {
  hybridConfig?: HybridConfig;
  customEnv?: Record<string, string>;
  lastModified: string;
}

/**
 * CLI State structure - persisted under the 'cli' key in settings
 */
export interface StoredCLIState {
  version: number;
  installed: Record<string, InstalledCLIInfo>;
  updates: Record<string, CLIUpdateInfo>;
  configurations: Record<string, CLIConfigurationEntry>;
}

/**
 * Deep merge two objects - merges source into target
 */
function deepMerge<T>(target: T, source: Partial<T>): T {
  const result = { ...target };

  for (const key in source) {
    if (source[key] === undefined) continue;

    const sourceValue = source[key];
    const targetValue = result[key];

    if (
      typeof sourceValue === 'object' &&
      sourceValue !== null &&
      !Array.isArray(sourceValue) &&
      typeof targetValue === 'object' &&
      targetValue !== null &&
      !Array.isArray(targetValue)
    ) {
      (result as Record<string, unknown>)[key] = deepMerge(
        targetValue as Record<string, unknown>,
        sourceValue as Record<string, unknown>
      );
    } else {
      (result as Record<string, unknown>)[key] = sourceValue as unknown;
    }
  }

  return result;
}

/**
 * CLI State Store - Manages persistent state for CLI tools
 *
 * Uses SettingsManager for persistence, storing state under the 'cli' key
 * in the settings.json file. Supports auto-save with debouncing and
 * handles migrations when the state version changes.
 *
 * @example
 * ```ts
 * const store = new CLIStateStore(settingsManager);
 * await store.initialize();
 *
 * // Track an installed CLI
 * await store.setInstalledCLI('claude-code', {
 *   version: '1.2.3',
 *   path: '/usr/local/bin/claude-code',
 *   installedAt: new Date().toISOString(),
 *   lastChecked: new Date().toISOString(),
 *   packageManager: 'npm'
 * });
 *
 * // Get update info
 * const update = store.getUpdateInfo('claude-code');
 * if (update?.available) {
 *   console.log(`Update available: ${update.currentVersion} -> ${update.latestVersion}`);
 * }
 * ```
 */
export class CLIStateStore {
  private settingsManager: SettingsManager;
  private state: StoredCLIState;
  private initialized = false;
  private saveTimeout: NodeJS.Timeout | null = null;
  private autoSave = true;

  /**
   * Default state structure used for initialization and migration
   */
  private defaultState: StoredCLIState = {
    version: CLI_STATE_VERSION,
    installed: {},
    updates: {},
    configurations: {},
  };

  /**
   * Create a new CLI State Store
   *
   * @param settingsManager - SettingsManager instance for persistence
   * @param autoSave - Whether to auto-save on changes (default: true)
   */
  constructor(settingsManager: SettingsManager, autoSave = true) {
    this.settingsManager = settingsManager;
    this.autoSave = autoSave;
    this.state = { ...this.defaultState };
  }

  /**
   * Initialize the store by loading state from SettingsManager
   * Handles migrations if the state version has changed
   */
  async initialize(): Promise<void> {
    if (this.initialized) {
      return;
    }

    // Load raw CLI state from settings
    const rawState = this.settingsManager.getByKey('cli') as Partial<StoredCLIState> | undefined;

    if (rawState) {
      // Deep merge with defaults to ensure all fields exist
      this.state = deepMerge(this.defaultState, rawState);

      // Handle migrations if version changed
      if (this.state.version !== CLI_STATE_VERSION) {
        await this.migrate(this.state.version);
      }
    } else {
      // No existing state, use defaults
      this.state = { ...this.defaultState };
    }

    this.initialized = true;
  }

  /**
   * Migrate state from old version to current version
   * Currently handles version 1 (no migration needed yet)
   */
  private async migrate(fromVersion: number): Promise<void> {
    if (fromVersion < CLI_STATE_VERSION) {
      // Migration logic for future versions
      // For now, just update the version number
      this.state.version = CLI_STATE_VERSION;
      await this.save();
    }
  }

  /**
   * Save state to SettingsManager
   */
  async save(): Promise<void> {
    await this.settingsManager.set('cli', this.state);
  }

  /**
   * Debounced save - waits for SAVE_DEBOUNCE_MS before saving
   */
  private debouncedSave(): void {
    if (this.saveTimeout) {
      clearTimeout(this.saveTimeout);
    }

    this.saveTimeout = setTimeout(() => {
      this.save().catch((error) => {
        console.error('Failed to save CLI state:', error);
      });
    }, SAVE_DEBOUNCE_MS);
  }

  /**
   * Trigger save (immediate or debounced based on autoSave setting)
   */
  private triggerSave(): void {
    if (this.autoSave) {
      this.debouncedSave();
    }
  }

  // ===== INSTALLED CLI METHODS =====

  /**
   * Get installed CLI information by name
   *
   * @param name - CLI name (e.g., 'claude-code')
   * @returns InstalledCLIInfo or null if not found
   */
  getInstalledCLI(name: string): InstalledCLIInfo | null {
    this.ensureInitialized();
    return this.state.installed[name] ?? null;
  }

  /**
   * Set installed CLI information
   *
   * @param name - CLI name
   * @param info - Installation information
   */
  async setInstalledCLI(name: string, info: InstalledCLIInfo): Promise<void> {
    this.ensureInitialized();
    this.state.installed[name] = info;
    this.triggerSave();
  }

  /**
   * Remove an installed CLI entry
   *
   * @param name - CLI name to remove
   */
  async removeInstalledCLI(name: string): Promise<void> {
    this.ensureInitialized();
    delete this.state.installed[name];
    this.triggerSave();
  }

  /**
   * Get all installed CLIs
   *
   * @returns Record of all installed CLI information
   */
  getAllInstalled(): Record<string, InstalledCLIInfo> {
    this.ensureInitialized();
    return { ...this.state.installed };
  }

  /**
   * Check if a CLI is installed
   *
   * @param name - CLI name
   * @returns true if the CLI is installed
   */
  isInstalled(name: string): boolean {
    this.ensureInitialized();
    return name in this.state.installed;
  }

  /**
   * Update the last checked timestamp for a CLI
   *
   * @param name - CLI name
   * @param timestamp - ISO timestamp (defaults to now)
   */
  async updateLastChecked(name: string, timestamp = new Date().toISOString()): Promise<void> {
    this.ensureInitialized();
    if (this.state.installed[name]) {
      this.state.installed[name]!.lastChecked = timestamp;
      this.triggerSave();
    }
  }

  // ===== UPDATE METHODS =====

  /**
   * Get update information for a CLI
   *
   * @param name - CLI name
   * @returns CLIUpdateInfo or null if not found
   */
  getUpdateInfo(name: string): CLIUpdateInfo | null {
    this.ensureInitialized();
    return this.state.updates[name] ?? null;
  }

  /**
   * Set update information for a CLI
   *
   * @param name - CLI name
   * @param info - Update information
   */
  async setUpdateInfo(name: string, info: CLIUpdateInfo): Promise<void> {
    this.ensureInitialized();
    this.state.updates[name] = info;
    this.triggerSave();
  }

  /**
   * Mark an update as having been notified to the user
   *
   * @param name - CLI name
   * @param timestamp - ISO timestamp (defaults to now)
   */
  async markUpdateNotified(name: string, timestamp = new Date().toISOString()): Promise<void> {
    this.ensureInitialized();
    if (this.state.updates[name]) {
      this.state.updates[name]!.notifiedAt = timestamp;
      this.triggerSave();
    }
  }

  /**
   * Dismiss an update notification
   *
   * @param name - CLI name
   */
  async dismissUpdate(name: string): Promise<void> {
    this.ensureInitialized();
    if (this.state.updates[name]) {
      this.state.updates[name]!.dismissed = true;
      this.triggerSave();
    }
  }

  /**
   * Remove update information for a CLI
   *
   * @param name - CLI name
   */
  async removeUpdateInfo(name: string): Promise<void> {
    this.ensureInitialized();
    delete this.state.updates[name];
    this.triggerSave();
  }

  // ===== HYBRID CONFIG METHODS =====

  /**
   * Get hybrid configuration for a CLI
   *
   * @param cli - CLI name
   * @returns HybridConfig or null if not configured
   */
  getHybridConfig(cli: string): HybridConfig | null {
    this.ensureInitialized();
    return this.state.configurations[cli]?.hybridConfig ?? null;
  }

  /**
   * Set hybrid configuration for a CLI
   *
   * @param cli - CLI name
   * @param config - Hybrid configuration
   */
  async setHybridConfig(cli: string, config: HybridConfig): Promise<void> {
    this.ensureInitialized();

    if (!this.state.configurations[cli]) {
      this.state.configurations[cli] = {
        lastModified: new Date().toISOString(),
      };
    }

    this.state.configurations[cli]!.hybridConfig = config;
    this.state.configurations[cli]!.lastModified = new Date().toISOString();

    this.triggerSave();
  }

  /**
   * Clear hybrid configuration for a CLI
   *
   * @param cli - CLI name
   */
  async clearHybridConfig(cli: string): Promise<void> {
    this.ensureInitialized();

    if (this.state.configurations[cli]) {
      delete this.state.configurations[cli]!.hybridConfig;
      this.state.configurations[cli]!.lastModified = new Date().toISOString();

      // Clean up empty configuration entries
      if (!this.state.configurations[cli]!.customEnv) {
        delete this.state.configurations[cli];
      }

      this.triggerSave();
    }
  }

  /**
   * Get custom environment variables for a CLI
   *
   * @param cli - CLI name
   * @returns Record of environment variables or null
   */
  getCustomEnv(cli: string): Record<string, string> | null {
    this.ensureInitialized();
    return this.state.configurations[cli]?.customEnv ?? null;
  }

  /**
   * Set custom environment variables for a CLI
   *
   * @param cli - CLI name
   * @param env - Record of environment variables
   */
  async setCustomEnv(cli: string, env: Record<string, string>): Promise<void> {
    this.ensureInitialized();

    if (!this.state.configurations[cli]) {
      this.state.configurations[cli] = {
        lastModified: new Date().toISOString(),
      };
    }

    this.state.configurations[cli]!.customEnv = env;
    this.state.configurations[cli]!.lastModified = new Date().toISOString();

    this.triggerSave();
  }

  /**
   * Clear custom environment variables for a CLI
   *
   * @param cli - CLI name
   */
  async clearCustomEnv(cli: string): Promise<void> {
    this.ensureInitialized();

    if (this.state.configurations[cli]) {
      delete this.state.configurations[cli]!.customEnv;
      this.state.configurations[cli]!.lastModified = new Date().toISOString();

      // Clean up empty configuration entries
      if (!this.state.configurations[cli]!.hybridConfig) {
        delete this.state.configurations[cli];
      }

      this.triggerSave();
    }
  }

  // ===== BULK OPERATIONS =====

  /**
   * Update multiple check results at once
   * Efficient for batch update checks
   *
   * @param results - Array of UpdateInfo from update checks
   */
  async updateCheckResults(results: UpdateInfo[]): Promise<void> {
    this.ensureInitialized();

    for (const result of results) {
      const currentVersion = this.state.installed[result.cli]?.version;

      this.state.updates[result.cli] = {
        currentVersion: result.currentVersion ?? currentVersion ?? 'unknown',
        latestVersion: result.latestVersion,
        available: result.updateAvailable,
        severity: result.severity,
      };

      // Update last checked timestamp for the installed CLI
      if (this.state.installed[result.cli]) {
        this.state.installed[result.cli]!.lastChecked = new Date().toISOString();
      }
    }

    this.triggerSave();
  }

  /**
   * Sync state with current settings
   * Re-loads from SettingsManager to ensure consistency
   */
  async syncWithSettings(): Promise<void> {
    const rawState = this.settingsManager.getByKey('cli') as Partial<StoredCLIState> | undefined;

    if (rawState) {
      this.state = deepMerge(this.defaultState, rawState);
    } else {
      this.state = { ...this.defaultState };
    }
  }

  /**
   * Reset all CLI state to defaults
   * Clears all installed, updates, and configurations
   */
  async reset(): Promise<void> {
    this.ensureInitialized();
    this.state = { ...this.defaultState };
    await this.save();
  }

  // ===== STATE ACCESS =====

  /**
   * Get the full CLI state (for debugging/advanced use)
   *
   * @returns Complete CLI state object
   */
  getState(): StoredCLIState {
    this.ensureInitialized();
    return { ...this.state };
  }

  /**
   * Get the state version
   *
   * @returns Current state version number
   */
  getStateVersion(): number {
    return this.state.version;
  }

  // ===== UTILITY METHODS =====

  /**
   * Get CLIs with available updates (not dismissed)
   *
   * @returns Array of [name, updateInfo] tuples
   */
  getAvailableUpdates(): Array<[string, CLIUpdateInfo]> {
    this.ensureInitialized();

    return Object.entries(this.state.updates).filter(([, info]) => {
      return info.available && !info.dismissed;
    });
  }

  /**
   * Check if any updates are available
   *
   * @returns true if at least one non-dismissed update is available
   */
  hasAvailableUpdates(): boolean {
    return this.getAvailableUpdates().length > 0;
  }

  /**
   * Get summary statistics
   *
   * @returns Statistics about installed CLIs and updates
   */
  getStats(): {
    installedCount: number;
    updateCount: number;
    dismissedCount: number;
    hybridConfiguredCount: number;
  } {
    this.ensureInitialized();

    const installedCount = Object.keys(this.state.installed).length;
    const updateCount = this.getAvailableUpdates().length;
    const dismissedCount = Object.values(this.state.updates).filter(
      (u) => u.dismissed
    ).length;
    const hybridConfiguredCount = Object.values(this.state.configurations).filter(
      (c) => c.hybridConfig
    ).length;

    return {
      installedCount,
      updateCount,
      dismissedCount,
      hybridConfiguredCount,
    };
  }

  /**
   * Ensure the store has been initialized
   * @throws Error if not initialized
   */
  private ensureInitialized(): void {
    if (!this.initialized) {
      throw new Error(
        'CLIStateStore not initialized. Call initialize() before using the store.'
      );
    }
  }
}

// ===== UTILITY FUNCTIONS =====

/**
 * Create and initialize a CLIStateStore with the global SettingsManager
 *
 * @param autoSave - Whether to enable auto-save (default: true)
 * @returns Initialized CLIStateStore instance
 */
export async function createCLIStateStore(autoSave = true): Promise<CLIStateStore> {
  const { getSettingsManager } = await import('../settings/manager.js');
  const settingsManager = getSettingsManager();

  // Ensure settings are loaded
  await settingsManager.load();

  const store = new CLIStateStore(settingsManager, autoSave);
  await store.initialize();

  return store;
}

/**
 * Get the CLI state from a SettingsManager without creating a store
 * Useful for read-only access
 *
 * @param settingsManager - SettingsManager instance
 * @returns StoredCLIState or null if not found
 */
export function getCLIStateFromSettings(
  settingsManager: SettingsManager
): StoredCLIState | null {
  const rawState = settingsManager.getByKey('cli') as Partial<StoredCLIState> | undefined;

  if (!rawState) {
    return null;
  }

  // Apply defaults
  const defaultState: StoredCLIState = {
    version: CLI_STATE_VERSION,
    installed: {},
    updates: {},
    configurations: {},
  };

  return deepMerge(defaultState, rawState);
}

// Re-export types for convenience
export type { HybridConfig, UpdateInfo } from './types.js';
