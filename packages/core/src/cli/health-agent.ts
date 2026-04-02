/**
 * Health Check Agent for CLI installations
 * Verifies CLI tools are properly installed and functional
 */

import { exec, spawn } from 'child_process';
import { promisify } from 'util';
import { EventEmitter } from 'events';
import { CLIStateStore } from './store.js';
import { getVersionCommand, getCLITool, CLI_REGISTRY } from './registry.js';

const execAsync = promisify(exec);

// ============================================
// Type Definitions
// ============================================

export interface HealthCheckAgentOptions {
  clis: string[];
  timeoutMs?: number; // default 30 seconds per CLI
  deepCheck?: boolean; // Run functional test, not just --version
}

export interface CLIHealthCheckResult {
  cli: string;
  healthy: boolean;
  installed: boolean;
  version?: string;
  path?: string;
  error?: string;
  responseTimeMs: number;
  checks: {
    exists: boolean;
    versionWorks: boolean;
    functionalTest?: boolean;
  };
}

export interface HealthCheckAgentResult {
  results: CLIHealthCheckResult[];
  healthy: number;
  unhealthy: number;
  notInstalled: number;
  durationMs: number;
}

// ============================================
// Health Checker Agent
// ============================================

export class HealthCheckerAgent extends EventEmitter {
  private options: HealthCheckAgentOptions;
  private store?: CLIStateStore;

  constructor(options: HealthCheckAgentOptions, store?: CLIStateStore) {
    super();
    this.options = {
      timeoutMs: 30000,
      deepCheck: false,
      ...options,
    };
    this.store = store;
  }

  /**
   * Execute health checks for all configured CLIs in parallel
   */
  async execute(): Promise<HealthCheckAgentResult> {
    const startTime = Date.now();
    const { clis, timeoutMs, deepCheck } = this.options;

    this.emit('start', { clis, count: clis.length, deepCheck });

    // Run health checks in parallel for all CLIs
    const checkPromises = clis.map((cli) =>
      this.checkHealthWithTimeout(cli, timeoutMs!, deepCheck!)
    );

    const results = await Promise.all(checkPromises);

    // Calculate statistics
    const healthy = results.filter((r) => r.healthy).length;
    const notInstalled = results.filter((r) => !r.installed).length;
    const unhealthy = results.length - healthy - notInstalled;
    const durationMs = Date.now() - startTime;

    const result: HealthCheckAgentResult = {
      results,
      healthy,
      unhealthy,
      notInstalled,
      durationMs,
    };

    // Store results if store is available
    if (this.store) {
      await this.storeResults(results);
    }

    this.emit('complete', result);
    return result;
  }

  /**
   * Check health of a single CLI with timeout
   */
  private async checkHealthWithTimeout(
    cli: string,
    timeoutMs: number,
    deepCheck: boolean
  ): Promise<CLIHealthCheckResult> {
    return new Promise((resolve) => {
      const timeoutId = setTimeout(() => {
        resolve({
          cli,
          healthy: false,
          installed: false,
          error: `Health check timed out after ${timeoutMs}ms`,
          responseTimeMs: timeoutMs,
          checks: {
            exists: false,
            versionWorks: false,
            functionalTest: deepCheck ? false : undefined,
          },
        });
      }, timeoutMs);

      this.checkHealth(cli, deepCheck).then((result) => {
        clearTimeout(timeoutId);
        resolve(result);
      });
    });
  }

  /**
   * Check health of a single CLI
   */
  private async checkHealth(cli: string, deepCheck: boolean): Promise<CLIHealthCheckResult> {
    const startTime = Date.now();
    const result: CLIHealthCheckResult = {
      cli,
      healthy: false,
      installed: false,
      responseTimeMs: 0,
      checks: {
        exists: false,
        versionWorks: false,
        functionalTest: deepCheck ? false : undefined,
      },
    };

    this.emit('checking', { cli, deepCheck });

    try {
      // 1. Check if CLI exists
      const existsResult = await this.checkExists(cli);
      result.checks.exists = existsResult.exists;
      result.path = existsResult.path;

      if (!existsResult.exists) {
        result.installed = false;
        result.responseTimeMs = Date.now() - startTime;
        this.emit('notFound', { cli });
        return result;
      }

      result.installed = true;

      // 2. Check version
      const versionResult = await this.checkVersion(cli);
      result.checks.versionWorks = versionResult.works;
      result.version = versionResult.version;

      if (!versionResult.works) {
        result.error = versionResult.error || 'Version command failed';
        result.responseTimeMs = Date.now() - startTime;
        this.emit('versionFailed', { cli, error: result.error });
        return result;
      }

      // 3. Deep check: functional test
      if (deepCheck) {
        const functionalResult = await this.functionalTest(cli);
        result.checks.functionalTest = functionalResult;

        if (!functionalResult) {
          result.error = 'Functional test failed';
          result.healthy = false;
          result.responseTimeMs = Date.now() - startTime;
          this.emit('functionalFailed', { cli });
          return result;
        }
      }

      // All checks passed
      result.healthy = true;
      result.responseTimeMs = Date.now() - startTime;
      this.emit('healthy', { cli, version: result.version, path: result.path });
    } catch (error) {
      result.error = error instanceof Error ? error.message : String(error);
      result.responseTimeMs = Date.now() - startTime;
      this.emit('error', { cli, error: result.error });
    }

    return result;
  }

  /**
   * Check if CLI exists using 'which' command
   */
  private async checkExists(cli: string): Promise<{ exists: boolean; path?: string }> {
    try {
      const platform = process.platform;
      const whichCmd = platform === 'win32' ? 'where' : 'which';
      const { stdout } = await execAsync(`${whichCmd} ${cli}`);
      const path = stdout.trim();
      return { exists: !!path, path: path || undefined };
    } catch {
      return { exists: false };
    }
  }

  /**
   * Check CLI version
   */
  private async checkVersion(
    cli: string
  ): Promise<{ works: boolean; version?: string; error?: string }> {
    try {
      // Get version command from registry if available
      const versionCmd = getVersionCommand(cli) || `${cli} --version`;
      const { stdout, stderr } = await execAsync(versionCmd, { timeout: 10000 });

      // Parse version output (handle both stdout and stderr)
      const output = stdout.trim() || stderr.trim();
      const version = this.parseVersion(output, cli);

      return { works: true, version };
    } catch (error) {
      return {
        works: false,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  }

  /**
   * Parse version string from CLI output
   * Different CLIs format versions differently
   */
  private parseVersion(output: string, cli: string): string | undefined {
    if (!output) return undefined;

    // Common version patterns
    const patterns = [
      // Semantic version: x.y.z or vx.y.z
      /v?(\d+\.\d+(?:\.\d+)?(?:-[\w.]+)?)/,
      // Version keyword: "version 1.2.3"
      /version\s+([\d.]+(?:-[\w.]+)?)/i,
      // CLI name followed by version: "claude 1.2.3"
      new RegExp(`${cli}\s+v?([\\d.]+(?:-[\\w.]+)?)`, 'i'),
      // Any number that looks like a version
      /(\d+\.\d+(?:\.\d+)?)/,
    ];

    for (const pattern of patterns) {
      const match = output.match(pattern);
      if (match?.[1]) {
        return match[1];
      }
    }

    // Fallback: return first line if no pattern matches
    const firstLine = output.split('\n')[0]?.trim();
    return firstLine || undefined;
  }

  /**
   * Run functional test for deep check
   * For CLIs with JSON-RPC mode, send ping
   * For others, check config file exists or run help command
   */
  private async functionalTest(cli: string): Promise<boolean> {
    const tool = getCLITool(cli);

    // Try JSON-RPC ping if CLI supports it
    if (tool?.supportsModes.includes('hybrid') || tool?.supportsModes.includes('api')) {
      try {
        const rpcResult = await this.tryJsonRpcPing(cli);
        if (rpcResult) return true;
      } catch {
        // JSON-RPC not available, fall through to other checks
      }
    }

    // Try config file check
    if (tool?.configPath) {
      try {
        const { resolveConfigPath } = await import('./registry.js');
        const configPath = resolveConfigPath(tool.configPath);
        const fs = await import('fs/promises');
        await fs.access(configPath);
        return true;
      } catch {
        // Config file doesn't exist, not necessarily an error
      }
    }

    // Fallback: try help command
    try {
      const helpCmd = `${cli} --help`;
      await execAsync(helpCmd, { timeout: 10000 });
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Try to ping CLI via JSON-RPC
   */
  private async tryJsonRpcPing(cli: string): Promise<boolean> {
    return new Promise((resolve) => {
      const child = spawn(cli, ['--json-rpc'], {
        stdio: ['pipe', 'pipe', 'pipe'],
      });

      let responded = false;
      const timeout = setTimeout(() => {
        if (!responded) {
          child.kill();
          resolve(false);
        }
      }, 5000);

      child.stdout.on('data', (data: Buffer) => {
        try {
          const response = JSON.parse(data.toString());
          if (response.id === 1) {
            responded = true;
            clearTimeout(timeout);
            child.kill();
            resolve(true);
          }
        } catch {
          // Not valid JSON-RPC response
        }
      });

      child.stderr.on('data', () => {
        // Ignore stderr for ping
      });

      child.on('error', () => {
        clearTimeout(timeout);
        resolve(false);
      });

      child.on('exit', (code) => {
        if (!responded) {
          clearTimeout(timeout);
          resolve(code === 0);
        }
      });

      // Send ping request
      try {
        child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'ping' }) + '\n');
        child.stdin.end();
      } catch {
        clearTimeout(timeout);
        resolve(false);
      }
    });
  }

  /**
   * Store health check results in CLIStateStore
   */
  private async storeResults(results: CLIHealthCheckResult[]): Promise<void> {
    if (!this.store) return;

    const timestamp = new Date().toISOString();

    for (const result of results) {
      // Update installed CLI info
      if (result.installed && result.version && result.path) {
        const existing = this.store.getInstalledCLI(result.cli);

        await this.store.setInstalledCLI(result.cli, {
          version: result.version,
          path: result.path,
          installedAt: existing?.installedAt || timestamp,
          lastChecked: timestamp,
          packageManager: existing?.packageManager || 'unknown',
        });
      }
    }
  }

  /**
   * Get current options
   */
  getOptions(): HealthCheckAgentOptions {
    return { ...this.options };
  }

  /**
   * Update options
   */
  setOptions(options: Partial<HealthCheckAgentOptions>): void {
    this.options = { ...this.options, ...options };
  }
}

// ============================================
// Factory Functions
// ============================================

/**
 * Run health check for multiple CLIs
 */
export async function runHealthCheck(
  options: HealthCheckAgentOptions
): Promise<HealthCheckAgentResult> {
  const store = await getStore();
  const agent = new HealthCheckerAgent(options, store);
  return agent.execute();
}

/**
 * Check health of a single CLI
 */
export async function checkCLIHealth(
  cli: string,
  deepCheck?: boolean
): Promise<CLIHealthCheckResult> {
  const store = await getStore();
  const agent = new HealthCheckerAgent({
    clis: [cli],
    deepCheck,
  }, store);

  const result = await agent.execute();
  return result.results[0]!;
}

/**
 * Check health for all registered CLIs
 */
export async function checkAllRegisteredCLIs(
  deepCheck?: boolean
): Promise<HealthCheckAgentResult> {
  const clis = Object.keys(CLI_REGISTRY);
  return runHealthCheck({ clis, deepCheck });
}

/**
 * Get store instance if available
 */
async function getStore(): Promise<CLIStateStore | undefined> {
  try {
    const { createCLIStateStore } = await import('./store.js');
    return await createCLIStateStore();
  } catch {
    return undefined;
  }
}

// ============================================
// Utility Functions
// ============================================

/**
 * Format health check result for display
 */
export function formatHealthResult(result: CLIHealthCheckResult): string {
  const status = result.healthy
    ? '✓ Healthy'
    : result.installed
      ? '✗ Unhealthy'
      : '✗ Not Installed';

  const parts = [`[${result.cli}] ${status}`];

  if (result.version) {
    parts.push(`  Version: ${result.version}`);
  }

  if (result.path) {
    parts.push(`  Path: ${result.path}`);
  }

  if (result.error) {
    parts.push(`  Error: ${result.error}`);
  }

  parts.push(`  Response Time: ${result.responseTimeMs}ms`);
  parts.push(`  Checks: exists=${result.checks.exists}, version=${result.checks.versionWorks}`);

  if (result.checks.functionalTest !== undefined) {
    parts.push(`  Functional Test: ${result.checks.functionalTest ? 'passed' : 'failed'}`);
  }

  return parts.join('\n');
}

/**
 * Get summary of health check results
 */
export function getHealthSummary(result: HealthCheckAgentResult): string {
  const { healthy, unhealthy, notInstalled, durationMs } = result;
  const total = result.results.length;

  return [
    `Health Check Summary (${total} CLIs checked in ${durationMs}ms):`,
    `  Healthy: ${healthy}`,
    `  Unhealthy: ${unhealthy}`,
    `  Not Installed: ${notInstalled}`,
  ].join('\n');
}
