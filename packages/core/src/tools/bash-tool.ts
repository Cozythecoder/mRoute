/**
 * mRoute Core - Bash Tool
 * Shell command execution with safety checks and sandboxing
 */

import { z } from 'zod';
import { BaseTool } from './base.js';
import type { ToolDefinition, ToolContext } from './types.js';
import { exec, execSync } from 'node:child_process';
import { promisify } from 'node:util';

const execAsync = promisify(exec);

// ============================================
// Bash Tool - Execute Shell Commands
// ============================================

const BashInputSchema = z.object({
  command: z.string().describe('Shell command to execute'),
  cwd: z.string().optional().describe('Working directory for the command (relative to workspace root)'),
  timeout: z.number().optional().default(60000).describe('Timeout in milliseconds (max 300000 = 5 minutes)'),
  env: z.record(z.string()).optional().describe('Environment variables to set'),
  captureOutput: z.boolean().optional().default(true).describe('Capture stdout/stderr output'),
  maxOutput: z.number().optional().default(100000).describe('Maximum output size in characters'),
});

export interface BashResult {
  stdout: string;
  stderr: string;
  exitCode: number;
  command: string;
  duration: number;
  truncated: boolean;
}

// Dangerous commands that require explicit confirmation
const DANGEROUS_PATTERNS = [
  { pattern: /rm\s+-rf\s+\//, message: 'Deleting root directory is not allowed' },
  { pattern: /rm\s+-rf\s+\/\s*/, message: 'Deleting root directory is not allowed' },
  { pattern: />\s*\/etc\/passwd/, message: 'Modifying system password file is not allowed' },
  { pattern: /mkfs\.*/, message: 'Formatting filesystems is not allowed' },
  { pattern: /dd\s+if=.*of=\/dev\//, message: 'Direct device writes are not allowed' },
  { pattern: /:\(\)\{\s*:\|:&\s*\}\;:/, message: 'Fork bombs are not allowed' },
  { pattern: /chmod\s+-R\s+777\s+\//, message: 'Changing permissions on root is not allowed' },
];

// Commands that require approval
const REQUIRES_APPROVAL_PATTERNS = [
  /rm\s+-rf/,  // Recursive delete
  /git\s+push/,  // Git push
  /git\s+force/,  // Force push
  /npm\s+publish/,  // NPM publish
  /docker\s+system\s+prune/,  // Docker prune
  /drop\s+database/i,  // SQL drop
  /delete\s+from/i,  // SQL delete
];

export class BashTool extends BaseTool {
  readonly definition: ToolDefinition = {
    name: 'BashTool',
    description: 'Execute a shell command with safety checks. Returns stdout, stderr, and exit code.',
    category: 'system',
    inputSchema: BashInputSchema,
    requiresApproval: true,
    dangerous: true,
    examples: [
      {
        name: 'List files',
        input: { command: 'ls -la' },
        description: 'List files in current directory',
      },
      {
        name: 'Run tests',
        input: { command: 'npm test', timeout: 120000 },
        description: 'Run npm tests with 2 minute timeout',
      },
      {
        name: 'Check git status',
        input: { command: 'git status' },
        description: 'Check git repository status',
      },
      {
        name: 'Find files',
        input: { command: 'find . -name "*.ts" -type f' },
        description: 'Find all TypeScript files',
      },
    ],
    aliases: ['bash', 'shell', 'exec', 'command'],
  };

  protected async doExecute(input: unknown, context: ToolContext): Promise<unknown> {
    const { command, cwd, timeout = 60000, env, captureOutput = true, maxOutput = 100000 } = input as z.infer<typeof BashInputSchema>;

    this.reportProgress(context, 'validating', `Validating command...`, 0);

    // Check permission
    if (!context.permissions.commandExecute) {
      throw new Error('Permission denied: command execution not allowed');
    }

    // Validate command against dangerous patterns
    for (const { pattern, message } of DANGEROUS_PATTERNS) {
      if (pattern.test(command)) {
        throw new Error(`Command blocked: ${message}`);
      }
    }

    // Check if command requires approval
    const requiresExplicitApproval = REQUIRES_APPROVAL_PATTERNS.some(pattern => pattern.test(command));
    if (requiresExplicitApproval && !context.permissions.dangerousCommands) {
      throw new Error('Command requires explicit approval due to potentially destructive nature');
    }

    // Resolve working directory
    let workingDir = context.workspaceRoot;
    if (cwd) {
      workingDir = await this.sanitizePath(context, cwd);
    }

    // Sanitize timeout (max 5 minutes)
    const safeTimeout = Math.min(timeout, 300000);

    this.reportProgress(context, 'executing', `Executing: ${command}`, 20);

    const startTime = Date.now();

    try {
      // Build environment
      const environment = {
        ...process.env,
        ...env,
        // Ensure PATH includes common locations
        PATH: `${process.env.PATH}:/usr/local/bin:/usr/bin:/bin`,
      };

      // Execute command
      const { stdout, stderr } = await execAsync(command, {
        cwd: workingDir,
        timeout: safeTimeout,
        env: environment,
        maxBuffer: 10 * 1024 * 1024, // 10MB buffer
      });

      const duration = Date.now() - startTime;

      this.reportProgress(context, 'complete', `Command completed in ${duration}ms`, 100, {
        type: 'command',
        duration,
        exitCode: 0,
      });

      // Truncate output if needed
      let truncatedStdout = stdout;
      let truncatedStderr = stderr;
      let truncated = false;

      if (stdout.length > maxOutput) {
        truncatedStdout = stdout.substring(0, maxOutput) + '\n[Output truncated...]';
        truncated = true;
      }

      if (stderr.length > maxOutput) {
        truncatedStderr = stderr.substring(0, maxOutput) + '\n[Output truncated...]';
        truncated = true;
      }

      if (!captureOutput) {
        return {
          type: 'command',
          command,
          exitCode: 0,
          duration,
          outputCaptured: false,
        };
      }

      return {
        type: 'command',
        command,
        stdout: truncatedStdout,
        stderr: truncatedStderr,
        exitCode: 0,
        duration,
        truncated,
      };
    } catch (error) {
      const duration = Date.now() - startTime;

      // Handle timeout
      if (error instanceof Error && error.message.includes('timeout')) {
        throw new Error(`Command timed out after ${safeTimeout}ms: ${command}`);
      }

      // Handle command failure (non-zero exit code)
      if (error && typeof error === 'object' && 'stdout' in error) {
        const execError = error as { stdout: string; stderr: string; code: number };

        this.reportProgress(context, 'complete', `Command exited with code ${execError.code}`, 100, {
          type: 'command',
          duration,
          exitCode: execError.code,
        });

        // Truncate output
        let truncatedStdout = execError.stdout || '';
        let truncatedStderr = execError.stderr || '';
        let truncated = false;

        if (truncatedStdout.length > maxOutput) {
          truncatedStdout = truncatedStdout.substring(0, maxOutput) + '\n[Output truncated...]';
          truncated = true;
        }

        if (truncatedStderr.length > maxOutput) {
          truncatedStderr = truncatedStderr.substring(0, maxOutput) + '\n[Output truncated...]';
          truncated = true;
        }

        if (!captureOutput) {
          return {
            type: 'command',
            command,
            exitCode: execError.code,
            duration,
            outputCaptured: false,
          };
        }

        return {
          type: 'command',
          command,
          stdout: truncatedStdout,
          stderr: truncatedStderr,
          exitCode: execError.code,
          duration,
          truncated,
          failed: true,
        };
      }

      // Handle other errors
      throw new Error(`Command execution failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
}

// ============================================
// Quick Bash Execution Helper
// ============================================

export async function executeBash(
  command: string,
  options?: {
    cwd?: string;
    timeout?: number;
    env?: Record<string, string>;
  }
): Promise<BashResult> {
  const tool = new BashTool();
  const result = await tool.execute(
    {
      command,
      cwd: options?.cwd,
      timeout: options?.timeout,
      env: options?.env,
    },
    {
      workspaceRoot: process.cwd(),
      permissions: {
        fileRead: true,
        fileWrite: true,
        fileEdit: true,
        webAccess: true,
        webSearch: true,
        commandExecute: true,
        dangerousCommands: true,
        spawnAgent: true,
        useSkill: true,
        manageTasks: true,
      },
      requestId: `quick-${Date.now()}`,
    }
  );

  if (!result.success) {
    throw new Error(result.error?.message || 'Command execution failed');
  }

  return result.result as BashResult;
}
