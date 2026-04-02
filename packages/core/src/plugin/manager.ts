/**
 * Plugin Manager - Core plugin lifecycle management
 * Handles installation, uninstallation, enabling, disabling, and coworking
 */

import { EventEmitter } from "node:events";
import { join, resolve, dirname } from "node:path";
import { existsSync } from "node:fs";
import {
  mkdir,
  readFile,
  writeFile,
  readdir,
  stat,
  rm,
  cp,
  access,
} from "node:fs/promises";
import { spawn } from "node:child_process";
import type {
  PluginManifest,
  PluginInstance,
  PluginInstallation,
  PluginSource,
  PluginState,
  PluginInstallOptions,
  PluginUninstallOptions,
  PluginUpdateOptions,
  PluginInstallationProgress,
  PluginManagerOptions,
  MarketplacePlugin,
  MarketplaceSearchResult,
  MarketplaceFilters,
  PluginAPI,
  PluginRuntime,
  PluginEvents,
  PluginCommandHandler,
  PluginHookHandler,
} from "./types.js";

/** Valid manifest file names */
const MANIFEST_FILES = ["mroute-plugin.json", "plugin.json", "package.json"];

/** Default marketplace URL */
const DEFAULT_MARKETPLACE_URL = "https://marketplace.mroute.dev/api/v1";

export class PluginManager extends EventEmitter {
  private options: PluginManagerOptions;
  private plugins: Map<string, PluginInstance> = new Map();
  private installationProgress: Map<string, PluginInstallationProgress> = new Map();
  private coworkingState: Map<string, Record<string, unknown>> = new Map();
  private initialized = false;

  constructor(options: PluginManagerOptions) {
    super();
    this.options = {
      marketplaceUrl: DEFAULT_MARKETPLACE_URL,
      autoUpdateCheck: true,
      security: {
        requireSignatures: false,
        allowedSources: ["github", "git", "npm", "marketplace", "directory"],
        sandbox: false,
      },
      ...options,
    };
  }

  // ===== INITIALIZATION =====

  /**
   * Initialize the plugin manager
   * Loads all installed plugins from disk
   */
  async initialize(): Promise<void> {
    if (this.initialized) return;

    // Ensure plugins directory exists
    await mkdir(this.options.pluginsDir, { recursive: true });

    // Load installed plugins
    await this.loadInstalledPlugins();

    this.initialized = true;
    this.emit("initialized", {});
  }

  /**
   * Shutdown the plugin manager
   * Disables all enabled plugins and cleans up
   */
  async shutdown(): Promise<void> {
    // Disable all enabled plugins
    for (const [id, plugin] of this.plugins) {
      if (plugin.state === "enabled") {
        await this.disablePlugin(id);
      }
    }

    this.initialized = false;
    this.emit("shutdown", {});
  }

  // ===== PLUGIN LOADING =====

  /**
   * Load all installed plugins from disk
   */
  private async loadInstalledPlugins(): Promise<void> {
    try {
      const entries = await readdir(this.options.pluginsDir, { withFileTypes: true });

      for (const entry of entries) {
        if (!entry.isDirectory()) continue;

        const pluginPath = join(this.options.pluginsDir, entry.name);
        try {
          const plugin = await this.loadPluginFromDisk(pluginPath);
          if (plugin) {
            this.plugins.set(plugin.manifest.id, plugin);
          }
        } catch (error) {
          this.emit("plugin:error", {
            pluginId: entry.name,
            error: error instanceof Error ? error : new Error(String(error)),
          });
        }
      }
    } catch (error) {
      // Plugins directory might not exist yet
    }
  }

  /**
   * Load a single plugin from disk
   */
  private async loadPluginFromDisk(pluginPath: string): Promise<PluginInstance | null> {
    // Find manifest file
    let manifest: PluginManifest | null = null;
    for (const manifestFile of MANIFEST_FILES) {
      const manifestPath = join(pluginPath, manifestFile);
      if (existsSync(manifestPath)) {
        try {
          const content = await readFile(manifestPath, "utf-8");
          const parsed = JSON.parse(content);

          // Handle both direct manifest and package.json format
          if (manifestFile === "package.json" && parsed.mroutePlugin) {
            manifest = parsed.mroutePlugin as PluginManifest;
          } else {
            manifest = parsed as PluginManifest;
          }
          break;
        } catch {
          continue;
        }
      }
    }

    if (!manifest) {
      throw new Error(`No valid manifest found in ${pluginPath}`);
    }

    // Load installation metadata
    let installation: PluginInstallation = {
      path: pluginPath,
      source: { type: "directory", path: pluginPath },
      installedAt: new Date(),
    };

    const metadataPath = join(pluginPath, ".mroute-plugin.json");
    if (existsSync(metadataPath)) {
      try {
        const content = await readFile(metadataPath, "utf-8");
        const metadata = JSON.parse(content);
        installation = {
          ...installation,
          ...metadata,
          installedAt: new Date(metadata.installedAt),
          updatedAt: metadata.updatedAt ? new Date(metadata.updatedAt) : undefined,
        };
      } catch {
        // Use default installation metadata
      }
    }

    // Determine plugin state
    const state = await this.determinePluginState(pluginPath);

    return {
      manifest,
      installation,
      state,
    };
  }

  /**
   * Determine the current state of a plugin
   */
  private async determinePluginState(pluginPath: string): Promise<PluginState> {
    const disabledMarker = join(pluginPath, ".disabled");
    const errorMarker = join(pluginPath, ".error");

    if (existsSync(errorMarker)) return "error";
    if (existsSync(disabledMarker)) return "disabled";

    return "installed";
  }

  // ===== PLUGIN INSTALLATION =====

  /**
   * Install a plugin from a source
   */
  async installPlugin(options: PluginInstallOptions): Promise<PluginInstance> {
    this.ensureInitialized();
    this.validateSource(options.source);

    const pluginId = this.getPluginIdFromSource(options.source);
    const installPath = join(this.options.pluginsDir, pluginId);

    // Check if already installed
    if (this.plugins.has(pluginId) && !options.force) {
      throw new Error(`Plugin ${pluginId} is already installed. Use --force to reinstall.`);
    }

    // Create installation progress tracker
    const progress: PluginInstallationProgress = {
      pluginId,
      phase: "downloading",
      progress: 0,
      message: "Starting installation...",
      cancellable: true,
    };
    this.installationProgress.set(pluginId, progress);

    try {
      // Download/install based on source type
      await this.downloadPlugin(options.source, installPath, progress);

      // Update progress
      progress.phase = "validating";
      progress.progress = 50;
      progress.message = "Validating plugin manifest...";
      this.emitProgress(progress);

      // Load and validate the plugin
      const plugin = await this.loadPluginFromDisk(installPath);
      if (!plugin) {
        throw new Error("Failed to load installed plugin");
      }

      // Validate manifest
      this.validateManifest(plugin.manifest);

      // Install dependencies if needed
      if (options.installDependencies !== false) {
        progress.phase = "installing-dependencies";
        progress.progress = 75;
        progress.message = "Installing dependencies...";
        this.emitProgress(progress);
        await this.installDependencies(installPath);
      }

      // Save installation metadata
      await this.savePluginMetadata(plugin);

      // Store plugin
      this.plugins.set(plugin.manifest.id, plugin);

      // Complete
      progress.phase = "complete";
      progress.progress = 100;
      progress.message = "Installation complete";
      this.emitProgress(progress);

      this.emit("plugin:installed", { plugin });

      // Enable if requested
      if (!options.skipEnable) {
        await this.enablePlugin(plugin.manifest.id);
      }

      return plugin;
    } catch (error) {
      progress.phase = "error";
      progress.error = error instanceof Error ? error.message : String(error);
      this.emitProgress(progress);

      // Clean up on error
      await this.cleanupFailedInstall(installPath);
      throw error;
    } finally {
      this.installationProgress.delete(pluginId);
    }
  }

  /**
   * Download/install a plugin based on source type
   */
  private async downloadPlugin(
    source: PluginSource,
    installPath: string,
    progress: PluginInstallationProgress
  ): Promise<void> {
    switch (source.type) {
      case "github":
        await this.downloadFromGitHub(source.url, source.ref, installPath, progress);
        break;
      case "git":
        await this.downloadFromGit(source.url, source.ref, installPath, progress);
        break;
      case "npm":
        await this.downloadFromNpm(source.package, source.version, installPath, progress);
        break;
      case "url":
        await this.downloadFromUrl(source.url, installPath, progress);
        break;
      case "directory":
        await this.copyFromDirectory(source.path, installPath, progress);
        break;
      case "marketplace":
        await this.downloadFromMarketplace(source.id, source.version, installPath, progress);
        break;
    }
  }

  private async downloadFromGitHub(
    url: string,
    ref: string | undefined,
    installPath: string,
    progress: PluginInstallationProgress
  ): Promise<void> {
    progress.message = `Downloading from GitHub: ${url}`;
    this.emitProgress(progress);

    // Convert GitHub URL to raw download URL
    const githubUrl = this.normalizeGitHubUrl(url, ref);
    await this.downloadFromUrl(githubUrl, installPath, progress);
  }

  private async downloadFromGit(
    url: string,
    ref: string | undefined,
    installPath: string,
    progress: PluginInstallationProgress
  ): Promise<void> {
    progress.message = `Cloning from git: ${url}`;
    this.emitProgress(progress);

    await mkdir(installPath, { recursive: true });

    const args = ["clone", "--depth", "1"];
    if (ref) {
      args.push("-b", ref);
    }
    args.push(url, installPath);

    await this.execCommand("git", args);
  }

  private async downloadFromNpm(
    packageName: string,
    version: string | undefined,
    installPath: string,
    progress: PluginInstallationProgress
  ): Promise<void> {
    const pkgSpec = version ? `${packageName}@${version}` : packageName;
    progress.message = `Downloading from npm: ${pkgSpec}`;
    this.emitProgress(progress);

    await mkdir(installPath, { recursive: true });

    // Use npm pack to download and extract
    const tempDir = join(installPath, ".temp");
    await mkdir(tempDir, { recursive: true });

    await this.execCommand("npm", ["pack", pkgSpec, "--pack-destination", tempDir], {
      cwd: tempDir,
    });

    // Extract the tarball
    const files = await readdir(tempDir);
    const tarball = files.find((f) => f.endsWith(".tgz"));
    if (tarball) {
      await this.execCommand("tar", ["-xzf", join(tempDir, tarball), "-C", installPath, "--strip-components=1"]);
    }

    await rm(tempDir, { recursive: true, force: true });
  }

  private async downloadFromUrl(
    url: string,
    installPath: string,
    progress: PluginInstallationProgress
  ): Promise<void> {
    progress.message = `Downloading from URL: ${url}`;
    this.emitProgress(progress);

    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Failed to download: ${response.status} ${response.statusText}`);
    }

    const content = await response.text();

    // Check if it's a zip file
    if (url.endsWith(".zip") || content.includes("PK\x03\x04")) {
      // Handle zip extraction
      const buffer = Buffer.from(await response.arrayBuffer());
      await this.extractZip(buffer, installPath);
    } else {
      // Assume it's a single file or needs further processing
      await mkdir(installPath, { recursive: true });
      await writeFile(join(installPath, "plugin.js"), content);
    }
  }

  private async copyFromDirectory(
    sourcePath: string,
    installPath: string,
    progress: PluginInstallationProgress
  ): Promise<void> {
    progress.message = `Copying from directory: ${sourcePath}`;
    this.emitProgress(progress);

    if (!existsSync(sourcePath)) {
      throw new Error(`Source directory does not exist: ${sourcePath}`);
    }

    await mkdir(installPath, { recursive: true });
    await cp(sourcePath, installPath, { recursive: true });
  }

  private async downloadFromMarketplace(
    id: string,
    version: string | undefined,
    installPath: string,
    progress: PluginInstallationProgress
  ): Promise<void> {
    progress.message = `Downloading from marketplace: ${id}`;
    this.emitProgress(progress);

    const marketplaceUrl = this.options.marketplaceUrl || DEFAULT_MARKETPLACE_URL;
    const downloadUrl = `${marketplaceUrl}/plugins/${id}/download${version ? `?version=${version}` : ""}`;

    await this.downloadFromUrl(downloadUrl, installPath, progress);
  }

  private async extractZip(buffer: Buffer, installPath: string): Promise<void> {
    // For now, use system unzip command
    const tempFile = join(installPath, ".temp.zip");
    await mkdir(installPath, { recursive: true });
    await writeFile(tempFile, buffer);
    await this.execCommand("unzip", ["-q", tempFile, "-d", installPath]);
    await rm(tempFile);
  }

  private async installDependencies(pluginPath: string): Promise<void> {
    const packageJsonPath = join(pluginPath, "package.json");
    if (!existsSync(packageJsonPath)) return;

    try {
      const content = await readFile(packageJsonPath, "utf-8");
      const pkg = JSON.parse(content);

      if (pkg.dependencies && Object.keys(pkg.dependencies).length > 0) {
        await this.execCommand("npm", ["install", "--production"], { cwd: pluginPath });
      }
    } catch {
      // No dependencies to install or package.json is invalid
    }
  }

  private async savePluginMetadata(plugin: PluginInstance): Promise<void> {
    const metadataPath = join(plugin.installation.path, ".mroute-plugin.json");
    const metadata = {
      ...plugin.installation,
      installedAt: plugin.installation.installedAt.toISOString(),
      updatedAt: plugin.installation.updatedAt?.toISOString(),
    };
    await writeFile(metadataPath, JSON.stringify(metadata, null, 2));
  }

  private async cleanupFailedInstall(installPath: string): Promise<void> {
    try {
      if (existsSync(installPath)) {
        await rm(installPath, { recursive: true, force: true });
      }
    } catch {
      // Ignore cleanup errors
    }
  }

  // ===== PLUGIN UNINSTALLATION =====

  /**
   * Uninstall a plugin
   */
  async uninstallPlugin(pluginId: string, options: PluginUninstallOptions = {}): Promise<void> {
    this.ensureInitialized();

    const plugin = this.plugins.get(pluginId);
    if (!plugin) {
      throw new Error(`Plugin ${pluginId} is not installed`);
    }

    // Disable first if enabled
    if (plugin.state === "enabled") {
      await this.disablePlugin(pluginId);
    }

    // Run uninstall hook if available
    if (plugin.runtime?.exports?.onUninstall && typeof plugin.runtime.exports.onUninstall === 'function') {
      try {
        await plugin.runtime.exports.onUninstall(options);
      } catch (error) {
        this.emit("plugin:error", {
          pluginId,
          error: error instanceof Error ? error : new Error(String(error)),
        });
      }
    }

    // Remove from disk
    await rm(plugin.installation.path, { recursive: true, force: true });

    // Remove from memory
    this.plugins.delete(pluginId);

    this.emit("plugin:uninstalled", { pluginId });
  }

  // ===== PLUGIN ENABLE/DISABLE =====

  /**
   * Enable a plugin
   */
  async enablePlugin(pluginId: string): Promise<PluginInstance> {
    this.ensureInitialized();

    const plugin = this.plugins.get(pluginId);
    if (!plugin) {
      throw new Error(`Plugin ${pluginId} is not installed`);
    }

    if (plugin.state === "enabled") {
      return plugin;
    }

    // Remove disabled marker
    const disabledMarker = join(plugin.installation.path, ".disabled");
    if (existsSync(disabledMarker)) {
      await rm(disabledMarker);
    }

    // Load and initialize the plugin
    try {
      const runtime = await this.initializePluginRuntime(plugin);
      plugin.runtime = runtime;
      plugin.state = "enabled";

      this.emit("plugin:enabled", { plugin });
      return plugin;
    } catch (error) {
      plugin.state = "error";
      const errorMarker = join(plugin.installation.path, ".error");
      await writeFile(errorMarker, error instanceof Error ? error.message : String(error));
      throw error;
    }
  }

  /**
   * Disable a plugin
   */
  async disablePlugin(pluginId: string): Promise<void> {
    this.ensureInitialized();

    const plugin = this.plugins.get(pluginId);
    if (!plugin) {
      throw new Error(`Plugin ${pluginId} is not installed`);
    }

    if (plugin.state !== "enabled") {
      return;
    }

    // Run cleanup
    if (plugin.runtime?.cleanup) {
      try {
        await plugin.runtime.cleanup();
      } catch (error) {
        this.emit("plugin:error", {
          pluginId,
          error: error instanceof Error ? error : new Error(String(error)),
        });
      }
    }

    // Clear runtime
    plugin.runtime = undefined;
    plugin.state = "disabled";

    // Create disabled marker
    const disabledMarker = join(plugin.installation.path, ".disabled");
    await writeFile(disabledMarker, new Date().toISOString());

    this.emit("plugin:disabled", { pluginId });
  }

  // ===== PLUGIN UPDATE =====

  /**
   * Update a plugin
   */
  async updatePlugin(
    pluginId: string,
    options: PluginUpdateOptions = {}
  ): Promise<PluginInstance> {
    this.ensureInitialized();

    const plugin = this.plugins.get(pluginId);
    if (!plugin) {
      throw new Error(`Plugin ${pluginId} is not installed`);
    }

    const oldVersion = plugin.manifest.version;

    // Get update source from marketplace or original source
    let source: PluginSource;
    if (options.version) {
      source = {
        type: "marketplace",
        id: pluginId,
        version: options.version,
      };
    } else {
      // Use original installation source
      source = plugin.installation.source;
    }

    // Create backup if requested
    if (options.backup) {
      const backupPath = join(
        this.options.pluginsDir,
        ".backups",
        `${pluginId}-${Date.now()}`
      );
      await mkdir(dirname(backupPath), { recursive: true });
      await cp(plugin.installation.path, backupPath, { recursive: true });
    }

    // Disable during update
    const wasEnabled = plugin.state === "enabled";
    if (wasEnabled) {
      await this.disablePlugin(pluginId);
    }

    try {
      // Remove old version
      await rm(plugin.installation.path, { recursive: true, force: true });
      this.plugins.delete(pluginId);

      // Install new version
      const updatedPlugin = await this.installPlugin({
        source,
        force: true,
        skipEnable: true,
        installDependencies: options.updateDependencies,
      });

      // Re-enable if it was enabled
      if (wasEnabled) {
        await this.enablePlugin(pluginId);
      }

      this.emit("plugin:updated", { plugin: updatedPlugin, oldVersion });
      return updatedPlugin;
    } catch (error) {
      // Try to restore backup if available
      throw error;
    }
  }

  // ===== PLUGIN RUNTIME =====

  /**
   * Initialize a plugin's runtime
   */
  private async initializePluginRuntime(plugin: PluginInstance): Promise<PluginRuntime> {
    const mainPath = join(plugin.installation.path, plugin.manifest.main);

    if (!existsSync(mainPath)) {
      throw new Error(`Plugin main file not found: ${mainPath}`);
    }

    // Load the plugin module
    let exports: Record<string, unknown>;
    try {
      // Use dynamic import for ESM/CJS compatibility
      const module = await import(mainPath);
      exports = module.default || module;
    } catch (error) {
      throw new Error(`Failed to load plugin module: ${error instanceof Error ? error.message : String(error)}`);
    }

    // Create event emitter for the plugin
    const events = new EventEmitter();

    // Create API for the plugin
    const api = this.createPluginAPI(plugin);

    // Initialize if there's an init function
    if (typeof exports.initialize === "function") {
      await exports.initialize(api);
    }

    // Register commands
    const registeredCommands = new Map<string, PluginCommandHandler>();
    if (plugin.manifest.commands) {
      for (const cmd of plugin.manifest.commands) {
        const handler = exports[`command_${cmd.name}`] || exports[cmd.name];
        if (typeof handler === "function") {
          registeredCommands.set(cmd.name, handler.bind(exports));
        }
      }
    }

    // Register hooks
    const activeHooks = new Map<string, PluginHookHandler>();
    if (plugin.manifest.hooks) {
      for (const hook of plugin.manifest.hooks) {
        const handler = exports[`hook_${hook.name}`] || exports[hook.name];
        if (typeof handler === "function") {
          for (const event of hook.events) {
            const wrappedHandler: PluginHookHandler = (ctx) => handler(ctx);
            activeHooks.set(`${event}:${hook.name}`, wrappedHandler);
            this.on(event, wrappedHandler);
          }
        }
      }
    }

    // Create cleanup function
    const cleanup = async (): Promise<void> => {
      // Unregister hooks
      for (const [key, handler] of activeHooks) {
        const event = key.split(":")[0];
        if (event) {
          this.off(event, handler);
        }
      }

      // Call plugin cleanup if available
      if (typeof exports.cleanup === "function") {
        await exports.cleanup();
      }
    };

    return {
      exports,
      events,
      cleanup,
      activeHooks,
      registeredCommands,
    };
  }

  /**
   * Create API for a plugin
   */
  private createPluginAPI(plugin: PluginInstance): PluginAPI {
    return {
      getConfig: () => ({}), // TODO: Load from config
      setConfig: async () => {}, // TODO: Save to config
      log: (level, message, meta) => {
        console[level](`[${plugin.manifest.id}]`, message, meta || "");
      },
      notify: (message, options) => {
        this.emit("notify", { message, ...options });
      },
      registerCommand: (name, handler) => {
        // Store command registration
      },
      unregisterCommand: (name) => {
        // Remove command registration
      },
      registerHook: (event, handler) => {
        this.on(event, handler);
      },
      unregisterHook: (event, handler) => {
        this.off(event, handler);
      },
      emit: (event, payload) => {
        this.emit(event, payload);
      },
      getProvider: async (name) => {
        // Return provider instance
        return null;
      },
      executeTool: async (name, args) => {
        // Execute tool
        return null;
      },
      getCoworkingState: async () => {
        return this.coworkingState.get(plugin.manifest.id) || {};
      },
      setCoworkingState: async (state) => {
        this.coworkingState.set(plugin.manifest.id, state);
        this.emit("plugin:coworking:state", { pluginId: plugin.manifest.id, state });
      },
    };
  }

  // ===== MARKETPLACE =====

  /**
   * Search marketplace for plugins
   */
  async searchMarketplace(query: string, filters?: MarketplaceFilters): Promise<MarketplaceSearchResult> {
    const marketplaceUrl = this.options.marketplaceUrl || DEFAULT_MARKETPLACE_URL;
    const searchParams = new URLSearchParams();
    searchParams.set("q", query);
    if (filters?.category) searchParams.set("category", filters.category);
    if (filters?.tag) searchParams.set("tag", filters.tag);
    if (filters?.sort) searchParams.set("sort", filters.sort);

    const response = await fetch(`${marketplaceUrl}/search?${searchParams}`);
    if (!response.ok) {
      throw new Error(`Marketplace search failed: ${response.status}`);
    }

    return await response.json() as MarketplaceSearchResult;
  }

  /**
   * Get plugin details from marketplace
   */
  async getMarketplacePlugin(pluginId: string): Promise<MarketplacePlugin | null> {
    const marketplaceUrl = this.options.marketplaceUrl || DEFAULT_MARKETPLACE_URL;
    const response = await fetch(`${marketplaceUrl}/plugins/${pluginId}`);

    if (response.status === 404) {
      return null;
    }

    if (!response.ok) {
      throw new Error(`Failed to fetch plugin: ${response.status}`);
    }

    return await response.json() as MarketplacePlugin;
  }

  /**
   * List all plugins in marketplace
   */
  async listMarketplacePlugins(filters?: MarketplaceFilters): Promise<MarketplacePlugin[]> {
    const marketplaceUrl = this.options.marketplaceUrl || DEFAULT_MARKETPLACE_URL;
    const searchParams = new URLSearchParams();
    if (filters?.category) searchParams.set("category", filters.category);
    if (filters?.tag) searchParams.set("tag", filters.tag);
    if (filters?.sort) searchParams.set("sort", filters.sort);

    const response = await fetch(`${marketplaceUrl}/plugins?${searchParams}`);
    if (!response.ok) {
      throw new Error(`Failed to list plugins: ${response.status}`);
    }

    return await response.json() as MarketplacePlugin[];
  }

  // ===== QUERIES =====

  /**
   * Get all installed plugins
   */
  getPlugins(): PluginInstance[] {
    return Array.from(this.plugins.values());
  }

  /**
   * Get a specific plugin
   */
  getPlugin(pluginId: string): PluginInstance | undefined {
    return this.plugins.get(pluginId);
  }

  /**
   * Get plugin by name
   */
  getPluginByName(name: string): PluginInstance | undefined {
    for (const plugin of this.plugins.values()) {
      if (plugin.manifest.name === name) {
        return plugin;
      }
    }
    return undefined;
  }

  /**
   * Get enabled plugins
   */
  getEnabledPlugins(): PluginInstance[] {
    return Array.from(this.plugins.values()).filter((p) => p.state === "enabled");
  }

  /**
   * Get plugins by category
   */
  getPluginsByCategory(category: string): PluginInstance[] {
    return Array.from(this.plugins.values()).filter(
      (p) => p.manifest.category === category
    );
  }

  /**
   * Get plugins providing specific capability
   */
  getPluginsWithCapability(capability: keyof PluginInstance["manifest"]["capabilities"]): PluginInstance[] {
    return Array.from(this.plugins.values()).filter((p) => {
      const caps = p.manifest.capabilities;
      return caps[capability as keyof typeof caps] === true;
    });
  }

  /**
   * Get installation progress
   */
  getInstallationProgress(pluginId: string): PluginInstallationProgress | undefined {
    return this.installationProgress.get(pluginId);
  }

  /**
   * Check if plugin is installed
   */
  isInstalled(pluginId: string): boolean {
    return this.plugins.has(pluginId);
  }

  /**
   * Check if plugin is enabled
   */
  isEnabled(pluginId: string): boolean {
    const plugin = this.plugins.get(pluginId);
    return plugin?.state === "enabled";
  }

  // ===== COWORKING =====

  /**
   * Get coworking state for all plugins
   */
  getCoworkingStates(): Map<string, Record<string, unknown>> {
    return new Map(this.coworkingState);
  }

  /**
   * Sync coworking state across plugins
   */
  async syncCoworkingState(pluginId: string, state: Record<string, unknown>): Promise<void> {
    const plugin = this.plugins.get(pluginId);
    if (!plugin || !plugin.manifest.coworking?.enabled) {
      return;
    }

    // Update local state
    this.coworkingState.set(pluginId, { ...this.coworkingState.get(pluginId), ...state });

    // Emit sync event
    this.emit("plugin:coworking:state", { pluginId, state });
  }

  // ===== VALIDATION =====

  /**
   * Validate a plugin manifest
   */
  validateManifest(manifest: PluginManifest): void {
    if (!manifest.id) {
      throw new Error("Plugin manifest missing required field: id");
    }
    if (!manifest.name) {
      throw new Error("Plugin manifest missing required field: name");
    }
    if (!manifest.version) {
      throw new Error("Plugin manifest missing required field: version");
    }
    if (!manifest.main) {
      throw new Error("Plugin manifest missing required field: main");
    }
    if (!manifest.minMRouteVersion) {
      throw new Error("Plugin manifest missing required field: minMRouteVersion");
    }
    if (!manifest.author?.name) {
      throw new Error("Plugin manifest missing required field: author.name");
    }
    if (!manifest.category) {
      throw new Error("Plugin manifest missing required field: category");
    }

    // Validate version format (semver)
    if (!this.isValidSemver(manifest.version)) {
      throw new Error(`Invalid version format: ${manifest.version}`);
    }

    // Validate category
    const validCategories = [
      "provider",
      "tool",
      "command",
      "integration",
      "ui",
      "theme",
      "workflow",
      "utility",
      "other",
    ];
    if (!validCategories.includes(manifest.category)) {
      throw new Error(`Invalid category: ${manifest.category}`);
    }
  }

  /**
   * Validate a plugin source
   */
  private validateSource(source: PluginSource): void {
    const allowedSources = this.options.security?.allowedSources || [
      "github",
      "git",
      "npm",
      "marketplace",
      "directory",
    ];

    if (!allowedSources.includes(source.type)) {
      throw new Error(`Plugin source type "${source.type}" is not allowed`);
    }
  }

  // ===== HELPERS =====

  private ensureInitialized(): void {
    if (!this.initialized) {
      throw new Error("PluginManager not initialized. Call initialize() first.");
    }
  }

  private getPluginIdFromSource(source: PluginSource): string {
    switch (source.type) {
      case "github":
        return this.extractRepoName(source.url);
      case "git":
        return this.extractRepoName(source.url);
      case "npm":
        return source.package.replace("@", "").replace("/", "-");
      case "url":
        return `plugin-${Date.now()}`;
      case "directory":
        return source.path.split("/").pop() || `plugin-${Date.now()}`;
      case "marketplace":
        return source.id;
    }
  }

  private extractRepoName(url: string): string {
    // Extract repo name from git URL
    const match = url.match(/\/([^\/]+?)(?:\.git)?$/);
    return match?.[1] || `plugin-${Date.now()}`;
  }

  private normalizeGitHubUrl(url: string, ref?: string): string {
    // Convert github.com URL to raw download URL
    const normalized = url
      .replace("github.com", "raw.githubusercontent.com")
      .replace(/\/tree\//, "/")
      .replace(/\/blob\//, "/");

    if (ref) {
      return `${normalized}/refs/heads/${ref}/`;
    }

    return normalized;
  }

  private isValidSemver(version: string): boolean {
    // Simple semver validation
    return /^\d+\.\d+\.\d+/.test(version);
  }

  private emitProgress(progress: PluginInstallationProgress): void {
    this.emit("plugin:progress", progress);
  }

  private execCommand(
    command: string,
    args: string[],
    options: { cwd?: string } = {}
  ): Promise<void> {
    return new Promise((resolve, reject) => {
      const child = spawn(command, args, {
        cwd: options.cwd,
        stdio: "pipe",
        shell: false,
      });

      let stderr = "";

      child.stderr?.on("data", (data) => {
        stderr += data.toString();
      });

      child.on("close", (code) => {
        if (code === 0) {
          resolve();
        } else {
          reject(new Error(`Command failed with code ${code}: ${stderr}`));
        }
      });

      child.on("error", (error) => {
        reject(error);
      });
    });
  }
}

/**
 * Create a PluginManager with default options
 */
export async function createPluginManager(
  pluginsDir: string
): Promise<PluginManager> {
  const manager = new PluginManager({ pluginsDir });
  await manager.initialize();
  return manager;
}

// Re-export types
export * from "./types.js";
