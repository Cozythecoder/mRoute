/**
 * CLI Lifecycle Manager
 * Main orchestrator for managing up to 20 agents for CLI operations
 *
 * Provides:
 * - Priority-based operation queue
 * - Concurrent operation limiting (default 5, max 20)
 * - Event-driven progress notifications
 * - Integration with all agent types
 * - Graceful shutdown handling
 */

import { EventEmitter } from 'node:events';
import { randomUUID } from 'node:crypto';
import { CLIStateStore, createCLIStateStore } from './store.js';
import { NPMRegistryClient } from './npm-client.js';
import { getCLITool, getVersionCommand, CLI_REGISTRY, type PackageManager } from './registry.js';
import type {
  CLIStatus,
  InstallResult,
  UpdateInfo,
  UpdateResult,
  CLIHealthResult,
  HybridConfig,
  CLICheckResult,
  CLITool,
} from './types.js';

// ============================================
// Type Definitions
// ============================================

export interface CLILifecycleOptions {
  /** Maximum concurrent operations (default: 5, max: 20) */
  maxConcurrent?: number;
  /** Default timeout for operations in ms */
  defaultTimeoutMs?: number;
  /** Custom state store instance */
  store?: CLIStateStore;
  /** Custom NPM registry client */
  npmClient?: NPMRegistryClient;
}

export interface QueuedOperation {
  id: string;
  type: 'install' | 'update' | 'check' | 'health' | 'config';
  cli: string;
  priority: number;
  execute: () => Promise<unknown>;
  resolve: (value: unknown) => void;
  reject: (error: Error) => void;
  timeoutMs?: number;
  addedAt: number;
}

export interface OperationResult {
  operationId: string;
  type: QueuedOperation['type'];
  cli: string;
  success: boolean;
  result?: unknown;
  error?: string;
  durationMs: number;
}

export interface BatchOperation {
  type: 'install' | 'update' | 'check' | 'health' | 'config';
  cli: string;
  options?: {
    packageManager?: PackageManager;
    priority?: number;
    timeoutMs?: number;
    [key: string]: unknown;
  };
}

export interface HybridConfigResult {
  success: boolean;
  cli: string;
  config?: HybridConfig;
  error?: string;
  path?: string;
}

export interface CLILifecycleEvents {
  'operation:queued': { operationId: string; type: string; cli: string; position: number };
  'operation:started': { operationId: string; type: string; cli: string };
  'operation:progress': { operationId: string; cli: string; progress: number; message: string };
  'operation:completed': OperationResult;
  'operation:failed': OperationResult;
  'queue:empty': void;
  'shutdown:started': void;
  'shutdown:completed': void;
  'health:warning': { cli: string; issues: string[] };
  'update:available': { cli: string; current: string; latest: string; severity: string };
}

// ============================================
// Constants
// ============================================

const DEFAULT_MAX_CONCURRENT = 5;
const ABSOLUTE_MAX_CONCURRENT = 20;
const DEFAULT_TIMEOUT_MS = 300000; // 5 minutes
const PRIORITY_WEIGHTS = {
  check: 3,    // Highest - quick checks
  health: 2,   // High - health checks
  config: 1,   // Normal - configuration
  install: 0,  // Lower - installations take longer
  update: 0,   // Lower - updates take longer
};

// ============================================
// Helper Functions
// ============================================

/**
 * Get priority weight for operation type
 */
function getPriorityWeight(type: QueuedOperation['type']): number {
  return PRIORITY_WEIGHTS[type] ?? 0;
}

/**
 * Sort operations by priority (higher first), then by added time (earlier first)
 */
function sortByPriority(a: QueuedOperation, b: QueuedOperation): number {
  const weightDiff = b.priority - a.priority;
  if (weightDiff !== 0) return weightDiff;
  return a.addedAt - b.addedAt;
}

/**
 * Execute command and capture output
 */
async function executeCommand(
  command: string,
  timeoutMs: number = DEFAULT_TIMEOUT_MS
): Promise<{ success: boolean; output: string; error?: string }> {
  const { exec } = await import('node:child_process');
  const { promisify } = await import('node:util');
  const execAsync = promisify(exec);

  try {
    const { stdout, stderr } = await execAsync(command, { timeout: timeoutMs });
    return {
      success: true,
      output: stdout.trim(),
      error: stderr || undefined,
    };
  } catch (error) {
    return {
      success: false,
      output: '',
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

/**
 * Check if a CLI is installed by running its version command
 */
async function checkCLIInstalled(name: string): Promise<CLICheckResult> {
  const tool = getCLITool(name);
  if (!tool) {
    return {
      name,
      installed: false,
      error: `Unknown CLI tool: ${name}`,
    };
  }

  const versionCommand = getVersionCommand(name);
  if (!versionCommand) {
    return {
      name,
      installed: false,
      error: `No version command available for ${name}`,
    };
  }

  const result = await executeCommand(versionCommand, 10000);

  if (result.success) {
    // Parse version from output (typically first word/line)
    const version = result.output.split(/\s+/)[0]?.replace(/^v/, '') || result.output.trim();
    return {
      name,
      installed: true,
      version,
      path: undefined, // Could use `which` command to find path
    };
  }

  return {
    name,
    installed: false,
    error: result.error,
  };
}

// ============================================
// CLI Lifecycle Manager
// ============================================

export class CLILifecycleManager extends EventEmitter {
  private options: Required<CLILifecycleOptions>;
  private store: CLIStateStore;
  private npmClient: NPMRegistryClient;
  private queue: QueuedOperation[] = [];
  private running = new Map<string, { operation: QueuedOperation; abortController: AbortController }>();
  private maxConcurrent: number;
  private isShuttingDown = false;
  private operationCounter = 0;

  constructor(options: CLILifecycleOptions = {}) {
    super();

    // Validate and set max concurrent
    const requestedMax = options.maxConcurrent ?? DEFAULT_MAX_CONCURRENT;
    this.maxConcurrent = Math.min(Math.max(1, requestedMax), ABSOLUTE_MAX_CONCURRENT);

    this.options = {
      maxConcurrent: this.maxConcurrent,
      defaultTimeoutMs: options.defaultTimeoutMs ?? DEFAULT_TIMEOUT_MS,
      store: options.store!,
      npmClient: options.npmClient!,
    };

    // These will be initialized in initialize()
    this.store = options.store!;
    this.npmClient = options.npmClient ?? new NPMRegistryClient();
  }

  // ============================================
  // Initialization
  // ============================================

  /**
   * Initialize the lifecycle manager
   * Creates store and npm client if not provided
   */
  async initialize(): Promise<void> {
    if (!this.store) {
      this.store = await createCLIStateStore();
    }

    if (!this.options.store) {
      this.options.store = this.store;
    }

    if (!this.options.npmClient) {
      this.options.npmClient = this.npmClient;
    }

    this.emit('initialized', { maxConcurrent: this.maxConcurrent });
  }

  // ============================================
  // Core Operations
  // ============================================

  /**
   * Check all registered CLIs in parallel
   * Returns status for each CLI
   */
  async checkAll(): Promise<CLIStatus[]> {
    const clis = Object.keys(CLI_REGISTRY);
    const results = await Promise.all(
      clis.map(cli => this.checkCLI(cli))
    );
    return results;
  }

  /**
   * Check a specific CLI's installation status
   */
  async checkCLI(name: string): Promise<CLIStatus> {
    const tool = getCLITool(name);
    if (!tool) {
      throw new Error(`Unknown CLI tool: ${name}`);
    }

    // Check store first
    const stored = this.store.getInstalledCLI(name);

    // Run check operation through queue for consistency
    const result = await this.queueOperation({
      id: randomUUID(),
      type: 'check',
      cli: name,
      priority: PRIORITY_WEIGHTS.check,
      execute: async () => {
        const checkResult = await checkCLIInstalled(name);

        if (checkResult.installed && checkResult.version) {
          // Update store with current info
          await this.store.setInstalledCLI(name, {
            version: checkResult.version,
            path: checkResult.path || stored?.path || '',
            installedAt: stored?.installedAt || new Date().toISOString(),
            lastChecked: new Date().toISOString(),
            packageManager: stored?.packageManager || 'npm',
          });
        }

        // Check for updates if we have version info
        let latestVersion: string | undefined;
        let updateAvailable = false;

        if (checkResult.installed && checkResult.version && tool.npmPackage) {
          try {
            const updateCheck = await this.npmClient.checkUpdate(
              tool.npmPackage,
              checkResult.version
            );
            latestVersion = updateCheck.latestVersion;
            updateAvailable = updateCheck.updateAvailable;

            if (updateCheck.updateAvailable) {
              await this.store.setUpdateInfo(name, {
                currentVersion: checkResult.version,
                latestVersion: updateCheck.latestVersion,
                available: true,
                severity: updateCheck.severity,
              });

              this.emit('update:available', {
                cli: name,
                current: checkResult.version,
                latest: updateCheck.latestVersion,
                severity: updateCheck.severity,
              });
            }
          } catch {
            // Ignore update check errors
          }
        }

        return {
          name,
          installed: checkResult.installed,
          version: checkResult.version,
          path: checkResult.path || stored?.path,
          latestVersion,
          updateAvailable,
          healthy: checkResult.installed,
          lastChecked: new Date().toISOString(),
          installDate: stored?.installedAt,
        } as CLIStatus;
      },
      resolve: () => {},
      reject: () => {},
      addedAt: Date.now(),
    });

    return result as CLIStatus;
  }

  /**
   * Install a CLI tool
   */
  async install(name: string, packageManager?: PackageManager): Promise<InstallResult> {
    const tool = getCLITool(name);
    if (!tool) {
      return {
        success: false,
        cli: name,
        error: `Unknown CLI tool: ${name}`,
        logs: [],
      };
    }

    return this.queueOperation({
      id: randomUUID(),
      type: 'install',
      cli: name,
      priority: PRIORITY_WEIGHTS.install,
      execute: async () => {
        const logs: string[] = [];
        const startTime = Date.now();

        this.emit('operation:progress', {
          operationId: 'install-' + name,
          cli: name,
          progress: 10,
          message: `Starting installation of ${name}...`,
        });

        // Determine package manager
        const pm = packageManager || this.detectPackageManager();
        const installCommand = tool.installCommands[pm as keyof typeof tool.installCommands];

        if (!installCommand) {
          throw new Error(`No install command available for ${name} with package manager ${pm}`);
        }

        logs.push(`Using package manager: ${pm}`);
        logs.push(`Install command: ${installCommand}`);

        this.emit('operation:progress', {
          operationId: 'install-' + name,
          cli: name,
          progress: 30,
          message: `Executing install command...`,
        });

        // Execute installation
        const result = await executeCommand(installCommand, this.options.defaultTimeoutMs);

        logs.push(result.output);
        if (result.error) {
          logs.push(`Error: ${result.error}`);
        }

        if (!result.success) {
          throw new Error(`Installation failed: ${result.error}`);
        }

        this.emit('operation:progress', {
          operationId: 'install-' + name,
          cli: name,
          progress: 80,
          message: `Verifying installation...`,
        });

        // Verify installation
        const checkResult = await checkCLIInstalled(name);

        if (!checkResult.installed) {
          throw new Error('Installation verification failed');
        }

        // Store installation info
        await this.store.setInstalledCLI(name, {
          version: checkResult.version || 'unknown',
          path: checkResult.path || '',
          installedAt: new Date().toISOString(),
          lastChecked: new Date().toISOString(),
          packageManager: pm,
        });

        this.emit('operation:progress', {
          operationId: 'install-' + name,
          cli: name,
          progress: 100,
          message: `Installation complete`,
        });

        return {
          success: true,
          cli: name,
          version: checkResult.version,
          path: checkResult.path,
          logs,
        } as InstallResult;
      },
      resolve: () => {},
      reject: () => {},
      addedAt: Date.now(),
    }) as Promise<InstallResult>;
  }

  /**
   * Check for updates for specified CLIs or all installed CLIs
   */
  async checkUpdates(names?: string[]): Promise<UpdateInfo[]> {
    const clisToCheck = names || Object.keys(this.store.getAllInstalled());

    if (clisToCheck.length === 0) {
      return [];
    }

    return Promise.all(
      clisToCheck.map(cli => this.checkSingleUpdate(cli))
    );
  }

  /**
   * Check for updates for a single CLI
   */
  private async checkSingleUpdate(name: string): Promise<UpdateInfo> {
    const tool = getCLITool(name);
    const installed = this.store.getInstalledCLI(name);

    if (!tool || !installed) {
      return {
        cli: name,
        currentVersion: installed?.version,
        latestVersion: 'unknown',
        updateAvailable: false,
        severity: 'patch',
      };
    }

    if (!tool.npmPackage) {
      return {
        cli: name,
        currentVersion: installed.version,
        latestVersion: installed.version,
        updateAvailable: false,
        severity: 'patch',
      };
    }

    return this.queueOperation({
      id: randomUUID(),
      type: 'update',
      cli: name,
      priority: PRIORITY_WEIGHTS.update,
      execute: async () => {
        const updateCheck = await this.npmClient.checkUpdate(
          tool.npmPackage!,
          installed.version
        );

        const result: UpdateInfo = {
          cli: name,
          currentVersion: installed.version,
          latestVersion: updateCheck.latestVersion,
          updateAvailable: updateCheck.updateAvailable,
          severity: updateCheck.severity,
        };

        if (updateCheck.updateAvailable) {
          await this.store.setUpdateInfo(name, {
            currentVersion: installed.version,
            latestVersion: updateCheck.latestVersion,
            available: true,
            severity: updateCheck.severity,
          });

          this.emit('update:available', {
            cli: name,
            current: installed.version,
            latest: updateCheck.latestVersion,
            severity: updateCheck.severity,
          });
        }

        return result;
      },
      resolve: () => {},
      reject: () => {},
      addedAt: Date.now(),
    }) as Promise<UpdateInfo>;
  }

  /**
   * Update a CLI to the latest version
   */
  async update(name: string): Promise<UpdateResult> {
    const tool = getCLITool(name);
    if (!tool) {
      return {
        success: false,
        cli: name,
        error: `Unknown CLI tool: ${name}`,
      };
    }

    const installed = this.store.getInstalledCLI(name);
    if (!installed) {
      return {
        success: false,
        cli: name,
        error: `${name} is not installed`,
      };
    }

    return this.queueOperation({
      id: randomUUID(),
      type: 'update',
      cli: name,
      priority: PRIORITY_WEIGHTS.update,
      execute: async () => {
        const pm = installed.packageManager as PackageManager;
        const installCommand = tool.installCommands[pm as keyof typeof tool.installCommands];

        if (!installCommand) {
          throw new Error(`No update command available for ${name}`);
        }

        const previousVersion = installed.version;

        // For npm-based packages, we can use `npm install -g <package>@latest`
        const updateCommand = installCommand.replace(name, `${tool.npmPackage}@latest`);

        const result = await executeCommand(updateCommand, this.options.defaultTimeoutMs);

        if (!result.success) {
          throw new Error(`Update failed: ${result.error}`);
        }

        // Verify the update
        const checkResult = await checkCLIInstalled(name);

        if (checkResult.installed && checkResult.version) {
          await this.store.setInstalledCLI(name, {
            ...installed,
            version: checkResult.version,
            lastChecked: new Date().toISOString(),
          });

          // Clear update info since we're now up to date
          await this.store.removeUpdateInfo(name);

          return {
            success: true,
            cli: name,
            previousVersion,
            newVersion: checkResult.version,
          } as UpdateResult;
        }

        throw new Error('Update verification failed');
      },
      resolve: () => {},
      reject: () => {},
      addedAt: Date.now(),
    }) as Promise<UpdateResult>;
  }

  /**
   * Run health checks on specified CLIs or all installed CLIs
   */
  async healthCheck(names?: string[]): Promise<CLIHealthResult[]> {
    const clisToCheck = names || Object.keys(this.store.getAllInstalled());

    if (clisToCheck.length === 0) {
      return [];
    }

    return Promise.all(
      clisToCheck.map(cli => this.checkSingleHealth(cli))
    );
  }

  /**
   * Health check for a single CLI
   */
  private async checkSingleHealth(name: string): Promise<CLIHealthResult> {
    const tool = getCLITool(name);
    const installed = this.store.getInstalledCLI(name);

    return this.queueOperation({
      id: randomUUID(),
      type: 'health',
      cli: name,
      priority: PRIORITY_WEIGHTS.health,
      execute: async () => {
        const issues: string[] = [];
        const recommendations: string[] = [];

        // Check if installed
        if (!installed) {
          issues.push(`${name} is not installed`);
          recommendations.push(`Install ${name} using: mroute cli install ${name}`);
          return {
            name,
            healthy: false,
            issues,
            recommendations,
            timestamp: new Date().toISOString(),
          } as CLIHealthResult;
        }

        // Check version command works
        const versionResult = await executeCommand(tool?.versionCommand || `${name} --version`, 10000);
        if (!versionResult.success) {
          issues.push(`Version check failed: ${versionResult.error}`);
          recommendations.push(`Try reinstalling ${name}`);
        }

        // Check for updates
        const updateInfo = this.store.getUpdateInfo(name);
        if (updateInfo?.available) {
          issues.push(`Update available: ${updateInfo.currentVersion} -> ${updateInfo.latestVersion}`);
          recommendations.push(`Update ${name} using: mroute cli update ${name}`);
        }

        // Check min version requirement
        if (tool?.minVersion && versionResult.success) {
          const currentVersion = installed.version;
          const versionCheck = await this.npmClient.compareVersions(currentVersion, tool.minVersion);
          if (versionCheck < 0) {
            issues.push(`Version ${currentVersion} is below minimum required ${tool.minVersion}`);
            recommendations.push(`Update ${name} to meet minimum version requirements`);
          }
        }

        // Check environment variables
        if (tool?.envVar && !process.env[tool.envVar]) {
          issues.push(`Environment variable ${tool.envVar} not set`);
          recommendations.push(`Set ${tool.envVar} in your shell configuration`);
        }

        const healthy = issues.length === 0;

        if (!healthy) {
          this.emit('health:warning', { cli: name, issues });
        }

        return {
          name,
          healthy,
          version: installed.version,
          issues,
          recommendations,
          timestamp: new Date().toISOString(),
        } as CLIHealthResult;
      },
      resolve: () => {},
      reject: () => {},
      addedAt: Date.now(),
    }) as Promise<CLIHealthResult>;
  }

  /**
   * Generate hybrid configuration for a CLI
   */
  async generateHybridConfig(config: HybridConfig): Promise<HybridConfigResult> {
    const tool = getCLITool(config.cli);
    if (!tool) {
      return {
        success: false,
        cli: config.cli,
        error: `Unknown CLI tool: ${config.cli}`,
      };
    }

    return this.queueOperation({
      id: randomUUID(),
      type: 'config',
      cli: config.cli,
      priority: PRIORITY_WEIGHTS.config,
      execute: async () => {
        // Store the hybrid config
        await this.store.setHybridConfig(config.cli, config);

        // Get config path
        const configPath = tool.configPath
          ? tool.configPath.replace('~', process.env.HOME || process.env.USERPROFILE || '~')
          : undefined;

        return {
          success: true,
          cli: config.cli,
          config,
          path: configPath,
        } as HybridConfigResult;
      },
      resolve: () => {},
      reject: () => {},
      addedAt: Date.now(),
    }) as Promise<HybridConfigResult>;
  }

  // ============================================
  // Batch Operations (up to 20 agents)
  // ============================================

  /**
   * Orchestrate multiple operations with queue management
   * Supports up to 20 concurrent operations
   */
  async orchestrate(
    operations: BatchOperation[],
    parallel = true
  ): Promise<Record<string, unknown>> {
    if (operations.length === 0) {
      return {};
    }

    // Limit to max concurrent
    if (operations.length > this.maxConcurrent) {
      console.warn(`Requested ${operations.length} operations, limiting to ${this.maxConcurrent}`);
    }

    const results: Record<string, unknown> = {};

    if (parallel) {
      // Execute all operations concurrently (limited by queue)
      const promises = operations.map(async (op) => {
        const result = await this.executeBatchOperation(op);
        results[`${op.type}:${op.cli}`] = result;
        return result;
      });

      await Promise.all(promises);
    } else {
      // Execute sequentially
      for (const op of operations) {
        const result = await this.executeBatchOperation(op);
        results[`${op.type}:${op.cli}`] = result;
      }
    }

    return results;
  }

  /**
   * Execute a single batch operation
   */
  private async executeBatchOperation(op: BatchOperation): Promise<unknown> {
    const priority = op.options?.priority ?? getPriorityWeight(op.type);

    return this.queueOperation({
      id: randomUUID(),
      type: op.type,
      cli: op.cli,
      priority,
      timeoutMs: op.options?.timeoutMs,
      execute: async () => {
        switch (op.type) {
          case 'install':
            return this.install(op.cli, op.options?.packageManager);
          case 'update':
            return this.update(op.cli);
          case 'check':
            return this.checkCLI(op.cli);
          case 'health':
            return this.checkSingleHealth(op.cli);
          case 'config':
            if (op.options?.config) {
              return this.generateHybridConfig(op.options.config as HybridConfig);
            }
            throw new Error('Config operation requires options.config');
          default:
            throw new Error(`Unknown operation type: ${op.type}`);
        }
      },
      resolve: () => {},
      reject: () => {},
      addedAt: Date.now(),
    });
  }

  // ============================================
  // Queue Management
  // ============================================

  /**
   * Queue an operation for execution
   */
  private queueOperation<T>(operation: QueuedOperation): Promise<T> {
    return new Promise((resolve, reject) => {
      if (this.isShuttingDown) {
        reject(new Error('Lifecycle manager is shutting down'));
        return;
      }

      const op: QueuedOperation = {
        ...operation,
        resolve: resolve as (value: unknown) => void,
        reject,
      };

      this.queue.push(op);
      this.queue.sort(sortByPriority);

      this.operationCounter++;

      this.emit('operation:queued', {
        operationId: op.id,
        type: op.type,
        cli: op.cli,
        position: this.queue.indexOf(op),
      });

      // Try to process queue
      this.processQueue();
    });
  }

  /**
   * Process the operation queue
   */
  private processQueue(): void {
    while (this.canRun() && this.queue.length > 0) {
      const operation = this.queue.shift()!;
      this.startOperation(operation);
    }
  }

  /**
   * Check if we can start a new operation
   */
  private canRun(): boolean {
    return !this.isShuttingDown && this.running.size < this.maxConcurrent;
  }

  /**
   * Start executing an operation
   */
  private startOperation(operation: QueuedOperation): void {
    const abortController = new AbortController();
    this.running.set(operation.id, { operation, abortController });

    this.emit('operation:started', {
      operationId: operation.id,
      type: operation.type,
      cli: operation.cli,
    });

    const startTime = Date.now();
    const timeoutMs = operation.timeoutMs || this.options.defaultTimeoutMs;

    // Set up timeout
    const timeoutId = setTimeout(() => {
      abortController.abort();
      this.failOperation(operation.id, new Error(`Operation timed out after ${timeoutMs}ms`));
    }, timeoutMs);

    // Execute the operation
    Promise.resolve()
      .then(() => operation.execute())
      .then((result) => {
        clearTimeout(timeoutId);
        this.completeOperation(operation.id, result);
      })
      .catch((error) => {
        clearTimeout(timeoutId);
        this.failOperation(operation.id, error instanceof Error ? error : new Error(String(error)));
      });
  }

  /**
   * Complete an operation successfully
   */
  private completeOperation(id: string, result: unknown): void {
    const running = this.running.get(id);
    if (!running) return;

    const { operation } = running;
    const durationMs = Date.now() - operation.addedAt;

    this.running.delete(id);

    this.emit('operation:completed', {
      operationId: id,
      type: operation.type,
      cli: operation.cli,
      success: true,
      result,
      durationMs,
    });

    operation.resolve(result);

    // Process next in queue
    this.processQueue();

    // Check if queue is empty
    if (this.queue.length === 0 && this.running.size === 0) {
      this.emit('queue:empty');
    }
  }

  /**
   * Fail an operation
   */
  private failOperation(id: string, error: Error): void {
    const running = this.running.get(id);
    if (!running) return;

    const { operation } = running;
    const durationMs = Date.now() - operation.addedAt;

    this.running.delete(id);

    this.emit('operation:failed', {
      operationId: id,
      type: operation.type,
      cli: operation.cli,
      success: false,
      error: error.message,
      durationMs,
    });

    operation.reject(error);

    // Process next in queue
    this.processQueue();
  }

  // ============================================
  // Getters
  // ============================================

  /**
   * Get the current queue length
   */
  getQueueLength(): number {
    return this.queue.length;
  }

  /**
   * Get the number of currently running operations
   */
  getRunningCount(): number {
    return this.running.size;
  }

  /**
   * Get the IDs of currently running operations
   */
  getRunningOperations(): string[] {
    return Array.from(this.running.keys());
  }

  /**
   * Get queue status overview
   */
  getQueueStatus(): {
    queued: number;
    running: number;
    maxConcurrent: number;
    isShuttingDown: boolean;
  } {
    return {
      queued: this.queue.length,
      running: this.running.size,
      maxConcurrent: this.maxConcurrent,
      isShuttingDown: this.isShuttingDown,
    };
  }

  /**
   * Get store statistics
   */
  getStats(): ReturnType<CLIStateStore['getStats']> {
    return this.store.getStats();
  }

  // ============================================
  // Utility Methods
  // ============================================

  /**
   * Detect the preferred package manager
   */
  private detectPackageManager(): PackageManager {
    // Check for lockfiles to detect package manager
    const { existsSync } = require('node:fs');
    const { join } = require('node:path');
    const cwd = process.cwd();

    if (existsSync(join(cwd, 'pnpm-lock.yaml'))) return 'pnpm';
    if (existsSync(join(cwd, 'yarn.lock'))) return 'yarn';
    if (existsSync(join(cwd, 'package-lock.json'))) return 'npm';

    // Check for global package managers
    const execCommand = (cmd: string): boolean => {
      try {
        const { execSync } = require('node:child_process');
        execSync(`${cmd} --version`, { stdio: 'ignore' });
        return true;
      } catch {
        return false;
      }
    };

    if (execCommand('pnpm')) return 'pnpm';
    if (execCommand('yarn')) return 'yarn';

    return 'npm';
  }

  // ============================================
  // Cleanup
  // ============================================

  /**
   * Graceful shutdown - completes running operations, cancels queued
   */
  async shutdown(): Promise<void> {
    if (this.isShuttingDown) return;

    this.isShuttingDown = true;
    this.emit('shutdown:started');

    // Reject all queued operations
    for (const op of this.queue) {
      op.reject(new Error('Lifecycle manager is shutting down'));
    }
    this.queue = [];

    // Wait for running operations to complete (with timeout)
    if (this.running.size > 0) {
      const waitForRunning = new Promise<void>((resolve) => {
        const checkInterval = setInterval(() => {
          if (this.running.size === 0) {
            clearInterval(checkInterval);
            resolve();
          }
        }, 100);

        // Timeout after 30 seconds
        setTimeout(() => {
          clearInterval(checkInterval);
          resolve();
        }, 30000);
      });

      await waitForRunning;
    }

    // Force kill any remaining operations
    this.killAll();

    this.emit('shutdown:completed');
  }

  /**
   * Kill all running operations immediately
   */
  killAll(): void {
    for (const [id, { abortController }] of this.running) {
      abortController.abort();
      this.running.delete(id);
    }

    // Clear queue
    for (const op of this.queue) {
      op.reject(new Error('Operation cancelled'));
    }
    this.queue = [];
  }

  /**
   * Dispose of resources
   */
  async dispose(): Promise<void> {
    await this.shutdown();
    this.removeAllListeners();
  }
}

// ============================================
// Singleton Instance
// ============================================

let globalManager: CLILifecycleManager | null = null;

/**
 * Get or create the global CLI Lifecycle Manager instance
 */
export function getCLILifecycleManager(options?: CLILifecycleOptions): CLILifecycleManager {
  if (!globalManager) {
    globalManager = new CLILifecycleManager(options);
  }
  return globalManager;
}

/**
 * Reset the global CLI Lifecycle Manager instance
 * Useful for testing
 */
export function resetCLILifecycleManager(): void {
  if (globalManager) {
    globalManager.dispose().catch(() => {});
  }
  globalManager = null;
}
