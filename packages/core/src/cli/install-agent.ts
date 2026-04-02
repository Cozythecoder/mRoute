/**
 * Install Agent - Handles CLI tool installation via package managers
 * Supports npm, yarn, pnpm, brew, apt, and choco
 */

import { EventEmitter } from 'node:events';
import { spawn, type ChildProcess } from 'node:child_process';
import { exec } from 'node:child_process';
import { promisify } from 'node:util';
import { getInstallCommand, getCLITool, getVersionCommand, type PackageManager } from './registry.js';
import type { CLIProgressEvent } from './types.js';

const execAsync = promisify(exec);

// Default timeout: 5 minutes
const DEFAULT_TIMEOUT_MS = 5 * 60 * 1000;

export interface InstallAgentOptions {
  cli: string;
  packageManager: PackageManager;
  timeoutMs?: number;
  onProgress?: (event: CLIProgressEvent) => void;
}

export interface InstallAgentResult {
  success: boolean;
  cli: string;
  version?: string;
  path?: string;
  logs: string[];
  error?: string;
  durationMs: number;
}

export class InstallAgent extends EventEmitter {
  private options: InstallAgentOptions;
  private process: ChildProcess | null = null;
  private logs: string[] = [];
  private startTime: number = 0;
  private timeoutHandle: NodeJS.Timeout | null = null;

  constructor(options: InstallAgentOptions) {
    super();
    this.options = {
      timeoutMs: DEFAULT_TIMEOUT_MS,
      ...options,
    };
  }

  async execute(): Promise<InstallAgentResult> {
    this.startTime = Date.now();
    this.logs = [];

    const cliName = this.options.cli.toLowerCase();

    // Validate CLI exists in registry
    const tool = getCLITool(cliName);
    if (!tool) {
      const error = `Unknown CLI tool: ${cliName}`;
      this.log(error);
      this.emit('error', new Error(error));
      return this.createResult(false, error);
    }

    // Check if package manager is supported for this tool
    const installCommand = this.getInstallCommand();
    if (!installCommand) {
      const error = `Package manager '${this.options.packageManager}' is not supported for ${cliName}`;
      this.log(error);
      this.emit('error', new Error(error));
      return this.createResult(false, error);
    }

    // Report initial progress
    this.reportProgress('pending', 0, `Starting installation of ${cliName}...`);

    try {
      // Check if already installed
      this.reportProgress('pending', 5, 'Checking existing installation...');
      const existingCheck = await this.checkExistingInstallation();
      if (existingCheck.installed && existingCheck.version) {
        this.reportProgress('complete', 100, `${cliName} is already installed (version ${existingCheck.version})`);
        return this.createResult(true, undefined, existingCheck.version, existingCheck.path);
      }

      // Start installation
      this.reportProgress('downloading', 10, `Installing ${cliName} using ${this.options.packageManager}...`);

      // Spawn install process
      this.process = this.spawnInstall();

      // Set up timeout
      this.setupTimeout();

      // Wait for process to complete
      const exitCode = await this.waitForCompletion();

      // Clear timeout
      this.clearTimeout();

      if (exitCode !== 0) {
        const error = `Installation failed with exit code ${exitCode}`;
        this.reportProgress('error', 0, error);
        return this.createResult(false, error);
      }

      // Verify installation
      this.reportProgress('configuring', 90, 'Verifying installation...');
      const verification = await this.verifyInstallation();

      this.reportProgress('complete', 100, `Successfully installed ${cliName} v${verification.version}`);

      return this.createResult(true, undefined, verification.version, verification.path);
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      this.reportProgress('error', 0, `Installation error: ${errorMessage}`);
      return this.createResult(false, errorMessage);
    } finally {
      this.cleanup();
    }
  }

  private getInstallCommand(): string | undefined {
    return getInstallCommand(this.options.cli, this.options.packageManager);
  }

  private spawnInstall(): ChildProcess {
    const command = this.getInstallCommand();
    if (!command) {
      throw new Error(`No install command available for ${this.options.cli}`);
    }

    // Parse the command to extract executable and arguments
    const parts = this.parseCommand(command);
    const [executable, ...args] = parts;

    if (!executable) {
      throw new Error(`Failed to parse install command: ${command}`);
    }

    this.log(`Executing: ${command}`);
    this.emit('spawn', { command, executable, args });

    const child = spawn(executable, args, {
      stdio: ['pipe', 'pipe', 'pipe'],
      env: { ...process.env },
    });

    // Handle stdout - use type assertion for EventEmitter
    const stdout = child.stdout;
    const stderr = child.stderr;

    if (stdout) {
      stdout.on('data', (data: Buffer) => {
        this.handleOutput(data, 'stdout');
      });
    }

    // Handle stderr
    if (stderr) {
      stderr.on('data', (data: Buffer) => {
        this.handleOutput(data, 'stderr');
      });
    }

    // Handle errors
    child.on('error', (error: Error) => {
      this.handleError(error);
    });

    return child;
  }

  private parseCommand(command: string): string[] {
    // Simple command parsing - handles quoted arguments
    const parts: string[] = [];
    let current = '';
    let inQuotes = false;
    let quoteChar = '';

    for (let i = 0; i < command.length; i++) {
      const char = command[i];

      if (!inQuotes && (char === '"' || char === "'")) {
        inQuotes = true;
        quoteChar = char;
      } else if (inQuotes && char === quoteChar) {
        inQuotes = false;
        quoteChar = '';
      } else if (!inQuotes && char === ' ') {
        if (current) {
          parts.push(current);
          current = '';
        }
      } else {
        current += char;
      }
    }

    if (current) {
      parts.push(current);
    }

    return parts;
  }

  private handleOutput(data: Buffer, type: 'stdout' | 'stderr'): void {
    const content = data.toString();
    this.log(content, type);

    // Parse progress from output
    const progressInfo = this.parseProgress(content);
    if (progressInfo) {
      this.reportProgress(
        progressInfo.status,
        progressInfo.progress,
        progressInfo.message
      );
    }

    // Emit raw output event
    this.emit('output', { type, content });
  }

  private parseProgress(content: string): { status: CLIProgressEvent['status']; progress: number; message: string } | null {
    // npm/yarn/pnpm progress patterns
    const patterns = [
      // npm install progress
      { regex: /added (\d+) packages? in (.+)/i, status: 'installing' as const, message: 'Packages installed' },
      { regex: /(\d+)%/, status: 'downloading' as const, message: 'Downloading packages' },
      { regex: /fetching/i, status: 'downloading' as const, message: 'Fetching packages' },
      { regex: /extracting/i, status: 'installing' as const, message: 'Extracting packages' },
      { regex: /linking/i, status: 'installing' as const, message: 'Linking dependencies' },
      { regex: /building/i, status: 'installing' as const, message: 'Building packages' },
      // brew progress
      { regex: /downloading/i, status: 'downloading' as const, message: 'Downloading' },
      { regex: /installing/i, status: 'installing' as const, message: 'Installing' },
      { regex: /pour/i, status: 'installing' as const, message: 'Pouring bottle' },
    ];

    for (const pattern of patterns) {
      if (pattern.regex.test(content)) {
        // Try to extract percentage
        const percentMatch = content.match(/(\d+)%/);
        const progress = percentMatch?.[1] ? parseInt(percentMatch[1], 10) : this.estimateProgress(content);

        return {
          status: pattern.status,
          progress: Math.min(100, Math.max(0, progress)),
          message: pattern.message,
        };
      }
    }

    // Generic progress estimation based on log content length
    if (content.includes('error') || content.includes('ERR!')) {
      return { status: 'error', progress: 0, message: content.trim() };
    }

    return null;
  }

  private estimateProgress(content: string): number {
    // Estimate progress based on log phase
    const lowerContent = content.toLowerCase();
    if (lowerContent.includes('fetch')) return 20;
    if (lowerContent.includes('extract')) return 40;
    if (lowerContent.includes('link')) return 60;
    if (lowerContent.includes('build')) return 80;
    return 50; // Default mid-progress
  }

  private handleError(error: Error): void {
    this.log(`Spawn error: ${error.message}`, 'stderr');
    this.emit('error', error);
  }

  private waitForCompletion(): Promise<number> {
    return new Promise((resolve, reject) => {
      if (!this.process) {
        reject(new Error('No process spawned'));
        return;
      }

      this.process.on('exit', (code) => {
        resolve(code ?? 1);
      });

      this.process.on('error', (error) => {
        reject(error);
      });
    });
  }

  private async verifyInstallation(): Promise<{ version: string; path: string }> {
    const cliName = this.options.cli;

    // Get the CLI command from registry
    const tool = getCLITool(cliName);
    const cliCommand = tool?.cliCommand ?? cliName;

    // Find the executable path
    let execPath = '';
    try {
      const result = await execAsync(
        process.platform === 'win32' ? `where ${cliCommand}` : `which ${cliCommand}`
      );
      execPath = result.stdout.trim().split('\n')[0] ?? cliCommand;
    } catch {
      // which/where failed, try to use command directly
      execPath = cliCommand;
    }

    // Get version
    let version = 'unknown';
    const versionCommand = getVersionCommand(cliName) ?? `${cliCommand} --version`;

    try {
      const { stdout } = await execAsync(versionCommand, { timeout: 10000 });
      version = this.parseVersion(stdout);
    } catch {
      // Try alternative version commands
      const altCommands = [
        `${cliCommand} -v`,
        `${cliCommand} -V`,
        `${cliCommand} version`,
      ];

      for (const cmd of altCommands) {
        try {
          const { stdout } = await execAsync(cmd, { timeout: 10000 });
          version = this.parseVersion(stdout);
          break;
        } catch {
          // Continue to next alternative
        }
      }
    }

    return { version, path: execPath };
  }

  private parseVersion(output: string): string {
    // Common version patterns: "1.2.3", "v1.2.3", "version 1.2.3", "cli 1.2.3"
    const patterns = [
      /v?(\d+\.\d+\.\d+(?:[-+.\w]+)?)/i,
      /version[:\s]+v?(\d+\.\d+\.\d+)/i,
    ];

    for (const pattern of patterns) {
      const match = output.match(pattern);
      if (match?.[1]) {
        return match[1];
      }
    }

    // Return first line as fallback
    const firstLine = output.trim().split('\n')[0];
    return firstLine ? firstLine.slice(0, 50) : 'unknown';
  }

  private async checkExistingInstallation(): Promise<{ installed: boolean; version?: string; path?: string }> {
    try {
      const result = await this.verifyInstallation();
      return { installed: true, version: result.version, path: result.path };
    } catch {
      return { installed: false };
    }
  }

  private setupTimeout(): void {
    const timeout = this.options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    this.timeoutHandle = setTimeout(() => {
      this.log(`Installation timed out after ${timeout}ms`, 'stderr');
      this.kill();
      this.emit('timeout', { timeout });
    }, timeout);
  }

  private clearTimeout(): void {
    if (this.timeoutHandle) {
      clearTimeout(this.timeoutHandle);
      this.timeoutHandle = null;
    }
  }

  private cleanup(): void {
    this.clearTimeout();
    this.process = null;
  }

  private log(message: string, type: 'stdout' | 'stderr' = 'stdout'): void {
    const timestamp = new Date().toISOString();
    const logEntry = `[${timestamp}] [${type}] ${message.trim()}`;
    this.logs.push(logEntry);
    this.emit('log', { type, message: message.trim(), timestamp });
  }

  private reportProgress(
    status: CLIProgressEvent['status'],
    progress: number,
    message: string
  ): void {
    const event: CLIProgressEvent = {
      cli: this.options.cli,
      status,
      progress: Math.min(100, Math.max(0, progress)),
      message,
      timestamp: new Date().toISOString(),
    };

    this.emit('progress', event);
    this.options.onProgress?.(event);
  }

  private createResult(
    success: boolean,
    error?: string,
    version?: string,
    path?: string
  ): InstallAgentResult {
    const durationMs = Date.now() - this.startTime;

    return {
      success,
      cli: this.options.cli,
      version,
      path,
      logs: [...this.logs],
      error,
      durationMs,
    };
  }

  kill(): void {
    if (this.process) {
      this.log('Installation terminated by user', 'stderr');

      // Try graceful termination first
      if (process.platform === 'win32') {
        this.process.kill('SIGTERM');
      } else {
        // Send SIGTERM to process group
        try {
          process.kill(-this.process.pid!, 'SIGTERM');
        } catch {
          this.process.kill('SIGTERM');
        }
      }

      // Force kill after 5 seconds if still running
      setTimeout(() => {
        if (this.process && !this.process.killed) {
          this.process.kill('SIGKILL');
        }
      }, 5000);

      this.emit('killed');
    }
  }

  // Get current logs (for external monitoring)
  getLogs(): string[] {
    return [...this.logs];
  }

  // Check if installation is in progress
  isRunning(): boolean {
    return this.process !== null && !this.process.killed;
  }
}

// Factory function for simple usage
export async function runInstallAgent(
  options: InstallAgentOptions
): Promise<InstallAgentResult> {
  const agent = new InstallAgent(options);
  return agent.execute();
}

// Convenience function to install with recommended package manager
export async function installCLI(
  cli: string,
  preferredPackageManager?: PackageManager,
  onProgress?: (event: CLIProgressEvent) => void
): Promise<InstallAgentResult> {
  const tool = getCLITool(cli);
  if (!tool) {
    return {
      success: false,
      cli,
      error: `Unknown CLI tool: ${cli}`,
      logs: [],
      durationMs: 0,
    };
  }

  // Determine best package manager
  let packageManager: PackageManager = 'npm'; // default

  if (preferredPackageManager) {
    // Check if preferred is supported
    const commands = tool.installCommands;
    if (commands[preferredPackageManager]) {
      packageManager = preferredPackageManager;
    } else {
      // Fall back to available options
      const available = Object.keys(commands).filter(
        (k): k is PackageManager => ['npm', 'yarn', 'pnpm', 'brew', 'apt', 'choco'].includes(k)
      );
      packageManager = available[0] ?? 'npm';
    }
  } else {
    // Auto-detect best package manager
    const commands = tool.installCommands;
    const platform = process.platform;

    if (platform === 'darwin' && commands.brew) {
      packageManager = 'brew';
    } else if (platform === 'linux' && commands.apt) {
      packageManager = 'apt';
    } else if (platform === 'win32' && commands.choco) {
      packageManager = 'choco';
    } else if (commands.pnpm) {
      packageManager = 'pnpm';
    } else if (commands.yarn) {
      packageManager = 'yarn';
    } else if (commands.npm) {
      packageManager = 'npm';
    }
  }

  return runInstallAgent({
    cli,
    packageManager,
    onProgress,
  });
}
