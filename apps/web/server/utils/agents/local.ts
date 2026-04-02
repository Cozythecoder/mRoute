/**
 * Local Agent Runner - In-Process Agent Execution
 *
 * Spawns agents as child processes on the local machine.
 * Uses stdin/stdout for bidirectional communication protocol.
 */

import { spawn, type ChildProcess } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { writeFile, mkdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { EventEmitter } from 'node:events';
import type {
  AgentConfig,
  AgentMessage,
  AgentOutput,
  AgentRuntime,
  AgentStatus,
  AgentTask,
  AgentType,
  HealthStatus,
  ResourceUsage,
  TaskResult,
  TaskError,
  AgentRunner,
  AgentLogEntry,
} from './types';

export class LocalAgentRunner extends EventEmitter implements AgentRunner {
  readonly type: AgentType = 'local';

  private baseDir: string;
  private scriptCounter = 0;

  constructor(baseDir?: string) {
    super();
    this.baseDir = baseDir ?? join(tmpdir(), 'mroute-agents');
  }

  /**
   * Spawn a new local agent as a child process
   */
  async spawn(config: AgentConfig): Promise<AgentRuntime> {
    const scriptPath = await this.createAgentScript(config);

    // Prepare environment
    const env = {
      ...process.env,
      ...config.env,
      AGENT_ID: config.id,
      AGENT_NAME: config.name,
      AGENT_ROLE: config.role,
      AGENT_TYPE: config.type,
      NODE_OPTIONS: `--max-old-space-size=${config.resources?.memoryMB ?? 512}`,
    };

    // Spawn the process
    const child = spawn('node', [scriptPath], {
      env,
      cwd: config.cwd,
      detached: false,
      stdio: ['pipe', 'pipe', 'pipe'],
    });

    // Create runtime state
    const runtime: AgentRuntime = {
      config,
      status: 'spawning',
      process: {
        pid: child.pid,
        childProcess: child,
        stdin: child.stdin!,
        stdout: child.stdout!,
        stderr: child.stderr!,
        command: `node ${scriptPath}`,
      },
      resources: {
        cpuPercent: 0,
        memoryMB: 0,
        peakMemoryMB: 0,
        diskMB: 0,
        networkIO: { rx: 0, tx: 0 },
        lastUpdate: new Date(),
      },
      health: {
        healthy: true,
        lastCheck: new Date(),
        consecutiveFailures: 0,
      },
      logs: [],
      outputBuffer: [],
      messageHandlers: new Set(),
      progressHandlers: new Set(),
      restartCount: 0,
      spawnedAt: new Date(),
      completedTasks: [],
      pendingTasks: [],
      children: [],
    };

    // Set up stream handlers
    this.setupStreamHandlers(runtime, child);

    // Set up process lifecycle handlers
    this.setupLifecycleHandlers(runtime, child, scriptPath);

    // Start resource monitoring
    this.startResourceMonitoring(runtime);

    // Send init message
    await this.sendInitialization(runtime);

    return runtime;
  }

  /**
   * Send a message to the agent via stdin
   */
  async sendMessage(runtime: AgentRuntime, message: AgentMessage): Promise<boolean> {
    if (!runtime.process.stdin?.writable) {
      return false;
    }

    try {
      const json = JSON.stringify(message) + '\n';
      runtime.process.stdin.write(json);
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Assign a task to the agent
   */
  async assignTask(runtime: AgentRuntime, task: AgentTask): Promise<boolean> {
    if (runtime.status !== 'ready' && runtime.status !== 'completed') {
      // Queue the task if agent is busy
      runtime.pendingTasks.push(task);
      return true;
    }

    runtime.currentTask = task;
    runtime.status = 'executing';
    runtime.lastActivityAt = new Date();

    return this.sendMessage(runtime, {
      type: 'task_assign',
      payload: {
        task,
        timeoutMs: task.timeoutMs ?? runtime.config.timeoutMs,
      },
      timestamp: new Date(),
    });
  }

  /**
   * Kill the agent process
   */
  async kill(runtime: AgentRuntime, force = false): Promise<boolean> {
    const child = runtime.process.childProcess;
    if (!child) {
      return false;
    }

    try {
      if (force) {
        child.kill('SIGKILL');
      } else {
        // Try graceful shutdown first
        await this.sendMessage(runtime, {
          type: 'shutdown',
          payload: {},
          timestamp: new Date(),
        });

        // Wait for graceful shutdown
        await new Promise<void>((resolve) => {
          const timeout = setTimeout(() => {
            child.kill('SIGTERM');
            resolve();
          }, 5000);

          child.on('exit', () => {
            clearTimeout(timeout);
            resolve();
          });
        });
      }

      runtime.status = 'killed';
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Get current resource usage
   */
  async getResourceUsage(runtime: AgentRuntime): Promise<ResourceUsage> {
    if (!runtime.process.pid) {
      return runtime.resources;
    }

    try {
      // On macOS/Linux, use ps to get resource usage
      const usage = await this.getProcessResources(runtime.process.pid);
      runtime.resources = { ...runtime.resources, ...usage, lastUpdate: new Date() };
    } catch {
      // Keep existing values on error
    }

    return runtime.resources;
  }

  /**
   * Check agent health
   */
  async checkHealth(runtime: AgentRuntime): Promise<HealthStatus> {
    const child = runtime.process.childProcess;

    if (!child || child.killed || child.exitCode !== null) {
      runtime.health = {
        healthy: false,
        lastCheck: new Date(),
        consecutiveFailures: runtime.health.consecutiveFailures + 1,
        message: 'Process not running',
      };
      return runtime.health;
    }

    // Send heartbeat ping
    const pingSent = await this.sendMessage(runtime, {
      type: 'heartbeat',
      payload: { timestamp: new Date() },
      timestamp: new Date(),
    });

    if (!pingSent) {
      runtime.health.consecutiveFailures++;
    } else {
      runtime.health.consecutiveFailures = 0;
    }

    runtime.health = {
      healthy: pingSent && runtime.health.consecutiveFailures < 3,
      lastCheck: new Date(),
      consecutiveFailures: runtime.health.consecutiveFailures,
      message: pingSent ? 'Responsive' : 'Unresponsive',
    };

    return runtime.health;
  }

  // ============================================
  // Private Methods
  // ============================================

  private async createAgentScript(config: AgentConfig): Promise<string> {
    const scriptId = `${config.id}-${this.scriptCounter++}`;
    const scriptDir = join(this.baseDir, 'scripts');
    await mkdir(scriptDir, { recursive: true });

    const script = this.generateAgentScript(config);
    const scriptPath = join(scriptDir, `${scriptId}.js`);
    await writeFile(scriptPath, script, 'utf8');

    return scriptPath;
  }

  private generateAgentScript(config: AgentConfig): string {
    return `
#!/usr/bin/env node
/**
 * Auto-generated Local Agent Script
 * Agent: ${config.name} (${config.id})
 * Role: ${config.role}
 */

const readline = require('readline');
const { MRoute } = require('mroute');

// Agent state
const agentId = process.env.AGENT_ID || '${config.id}';
const agentName = process.env.AGENT_NAME || '${config.name}';
const agentRole = process.env.AGENT_ROLE || '${config.role}';

let currentTask = null;
let client = null;
let isShuttingDown = false;

// Set up stdin/stdout communication
const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
  terminal: false
});

// Send message to parent
function sendMessage(type, payload) {
  const message = {
    type,
    payload,
    timestamp: new Date().toISOString()
  };
  console.log(JSON.stringify(message));
}

// Log function
function log(level, message) {
  sendMessage('log', { level, message, source: 'agent' });
}

// Initialize agent
async function initialize() {
  try {
    client = new MRoute();
    await client.initialize();

    log('info', \`Agent \${agentName} (\${agentId}) initialized\`);
    sendMessage('init_complete', { agentId, role: agentRole });
  } catch (error) {
    log('error', \`Failed to initialize: \${error.message}\`);
    process.exit(1);
  }
}

// Handle task assignment
async function handleTask(task, timeoutMs) {
  currentTask = task;
  const startTime = Date.now();

  log('info', \`Starting task: \${task.id} - \${task.type}\`);
  sendMessage('task_accept', { taskId: task.id });

  try {
    // Report progress
    sendMessage('task_progress', {
      taskId: task.id,
      percent: 10,
      step: 'initialization',
      message: 'Task received, initializing'
    });

    // Execute the task using MRoute
    const response = await client.chat({
      messages: [
        { role: 'system', content: \`You are a \${agentRole} agent. \${task.description}\` },
        { role: 'user', content: JSON.stringify(task.input || {}) }
      ],
      maxTokens: 4096
    });

    // Report progress
    sendMessage('task_progress', {
      taskId: task.id,
      percent: 90,
      step: 'completion',
      message: 'Processing results'
    });

    const executionTime = Date.now() - startTime;

    // Send completion
    sendMessage('task_complete', {
      taskId: task.id,
      result: {
        taskId: task.id,
        success: true,
        data: { content: response.content, usage: response.usage },
        output: [response.content],
        executionTimeMs: executionTime,
        completedAt: new Date().toISOString()
      }
    });

    log('info', \`Task completed: \${task.id} in \${executionTime}ms\`);
  } catch (error) {
    const executionTime = Date.now() - startTime;

    sendMessage('task_failed', {
      taskId: task.id,
      error: {
        code: 'EXECUTION_ERROR',
        message: error.message,
        stack: error.stack
      }
    });

    log('error', \`Task failed: \${task.id} - \${error.message}\`);
  } finally {
    currentTask = null;
  }
}

// Handle messages from parent
rl.on('line', async (line) => {
  try {
    const message = JSON.parse(line);

    switch (message.type) {
      case 'task_assign':
        await handleTask(message.payload.task, message.payload.timeoutMs);
        break;

      case 'heartbeat':
        sendMessage('heartbeat_ack', { agentId, timestamp: new Date().toISOString() });
        break;

      case 'shutdown':
        log('info', 'Shutdown requested');
        sendMessage('shutdown_ack', { agentId });
        isShuttingDown = true;
        setTimeout(() => process.exit(0), 100);
        break;

      default:
        log('debug', \`Unknown message type: \${message.type}\`);
    }
  } catch (error) {
    log('error', \`Failed to process message: \${error.message}\`);
  }
});

// Handle signals
process.on('SIGTERM', () => {
  log('info', 'SIGTERM received, shutting down');
  isShuttingDown = true;
  process.exit(0);
});

process.on('SIGINT', () => {
  log('info', 'SIGINT received, shutting down');
  isShuttingDown = true;
  process.exit(0);
});

// Handle errors
process.on('uncaughtException', (error) => {
  log('error', \`Uncaught exception: \${error.message}\`);
  process.exit(1);
});

process.on('unhandledRejection', (reason) => {
  log('error', \`Unhandled rejection: \${reason}\`);
});

// Start
initialize();
`;
  }

  private setupStreamHandlers(runtime: AgentRuntime, child: ChildProcess): void {
    let buffer = '';

    // Handle stdout (JSON messages from agent)
    child.stdout?.on('data', (data: Buffer) => {
      buffer += data.toString();

      // Process complete lines
      const lines = buffer.split('\n');
      buffer = lines.pop() || ''; // Keep incomplete line in buffer

      for (const line of lines) {
        if (line.trim()) {
          this.processAgentMessage(runtime, line);
        }
      }

      // Also emit as output
      this.addOutput(runtime, 'stdout', data.toString());
    });

    // Handle stderr
    child.stderr?.on('data', (data: Buffer) => {
      const content = data.toString();
      this.addOutput(runtime, 'stderr', content);
      this.addLog(runtime, 'error', content, 'stderr');
    });
  }

  private processAgentMessage(runtime: AgentRuntime, line: string): void {
    try {
      const message: AgentMessage = JSON.parse(line);

      // Notify message handlers
      for (const handler of runtime.messageHandlers) {
        try {
          handler(message);
        } catch {
          // Ignore handler errors
        }
      }

      // Handle specific message types
      switch (message.type) {
        case 'init_complete':
          runtime.status = 'ready';
          runtime.startedAt = new Date();
          this.addLog(runtime, 'info', 'Agent initialized and ready', 'agent');
          this.emit('agent:ready', { agentId: runtime.config.id });
          break;

        case 'task_accept':
          this.addLog(runtime, 'info', `Task accepted: ${(message.payload as { taskId: string }).taskId}`, 'agent');
          break;

        case 'task_progress':
          const progress = message.payload as { taskId: string; percent: number; step: string; message: string };
          for (const handler of runtime.progressHandlers) {
            handler({
              taskId: progress.taskId,
              percent: progress.percent,
              step: progress.step,
              message: progress.message,
              timestamp: new Date(),
            });
          }
          this.addOutput(runtime, 'progress', JSON.stringify(progress));
          break;

        case 'task_complete':
          const result = (message.payload as { result: TaskResult }).result;
          runtime.completedTasks.push(result);
          runtime.currentTask = undefined;
          runtime.status = 'completed';
          this.addLog(runtime, 'info', `Task completed: ${result.taskId}`, 'agent');
          this.emit('task:completed', { agentId: runtime.config.id, result });
          break;

        case 'task_failed':
          const error = (message.payload as { taskId: string; error: TaskError }).error;
          runtime.currentTask = undefined;
          runtime.status = 'failed';
          this.addLog(runtime, 'error', `Task failed: ${error.message}`, 'agent');
          this.emit('task:failed', { agentId: runtime.config.id, error });
          break;

        case 'log':
          const logEntry = message.payload as { level: AgentLogEntry['level']; message: string };
          this.addLog(runtime, logEntry.level, logEntry.message, 'agent');
          break;

        case 'heartbeat_ack':
          runtime.health.lastCheck = new Date();
          break;
      }
    } catch {
      // Not a valid JSON message, treat as regular output
      this.addOutput(runtime, 'stdout', line);
    }
  }

  private setupLifecycleHandlers(runtime: AgentRuntime, child: ChildProcess, scriptPath: string): void {
    child.on('exit', (code) => {
      runtime.process.exitCode = code ?? 0;

      if (runtime.status === 'killed') {
        return; // Expected
      }

      if (code === 0) {
        runtime.status = 'completed';
        this.emit('agent:completed', { agentId: runtime.config.id });
      } else {
        runtime.status = 'crashed';
        this.emit('agent:crashed', { agentId: runtime.config.id, exitCode: code ?? undefined });

        // Auto-restart if configured
        if (runtime.config.autoRestart && runtime.restartCount < runtime.config.maxRestarts) {
          this.emit('agent:restarting', {
            agentId: runtime.config.id,
            attempt: runtime.restartCount + 1,
            maxAttempts: runtime.config.maxRestarts,
          });
        }
      }

      // Cleanup script file
      rm(scriptPath, { force: true }).catch(() => {});
    });

    child.on('error', (error) => {
      runtime.status = 'failed';
      this.addLog(runtime, 'error', `Process error: ${error.message}`, 'system');
      this.emit('agent:failed', { agentId: runtime.config.id, error });
    });
  }

  private startResourceMonitoring(runtime: AgentRuntime): void {
    const interval = setInterval(async () => {
      if (runtime.status === 'killed' || runtime.status === 'completed') {
        clearInterval(interval);
        return;
      }

      try {
        await this.getResourceUsage(runtime);
        this.emit('agent:resourceUsage', { agentId: runtime.config.id, usage: runtime.resources });
      } catch {
        // Ignore monitoring errors
      }
    }, 5000); // Every 5 seconds
  }

  private async getProcessResources(pid: number): Promise<Partial<ResourceUsage>> {
    return new Promise((resolve, reject) => {
      const { exec } = require('node:child_process');

      // Platform-specific command
      const cmd = process.platform === 'darwin'
        ? `ps -p ${pid} -o %cpu=,rss= | awk '{print $1","$2/1024}'`
        : `ps -p ${pid} -o %cpu=,rss= --no-headers | awk '{print $1","$2/1024}'`;

      exec(cmd, (error: Error | null, stdout: string) => {
        if (error) {
          reject(error);
          return;
        }

        const parts = stdout.trim().split(',');
        if (parts.length >= 2) {
          const cpuPercent = parseFloat(parts[0]!) || 0;
          const memoryMB = parseFloat(parts[1]!) || 0;

          resolve({
            cpuPercent,
            memoryMB,
          });
        } else {
          reject(new Error('Unexpected ps output format'));
        }
      });
    });
  }

  private async sendInitialization(runtime: AgentRuntime): Promise<void> {
    runtime.status = 'initializing';
    this.emit('agent:initializing', { agentId: runtime.config.id });

    // Wait a moment for the agent to start
    await new Promise(resolve => setTimeout(resolve, 500));

    // Send init message
    await this.sendMessage(runtime, {
      type: 'init',
      payload: {
        agentId: runtime.config.id,
        role: runtime.config.role,
        config: runtime.config,
      },
      timestamp: new Date(),
    });
  }

  private addOutput(runtime: AgentRuntime, type: AgentOutput['type'], content: string): void {
    const output: AgentOutput = {
      type,
      content,
      timestamp: new Date(),
      sequence: runtime.outputBuffer.length,
    };

    runtime.outputBuffer.push(output);
    this.emit('agent:output', { agentId: runtime.config.id, output });

    // Trim buffer if too large (keep last 1000 entries)
    if (runtime.outputBuffer.length > 1000) {
      runtime.outputBuffer = runtime.outputBuffer.slice(-1000);
    }
  }

  private addLog(runtime: AgentRuntime, level: AgentLogEntry['level'], message: string, source: AgentLogEntry['source']): void {
    const entry: AgentLogEntry = {
      level,
      message,
      source,
      timestamp: new Date(),
      sequence: runtime.logs.length,
    };

    runtime.logs.push(entry);

    // Trim logs if too large
    if (runtime.logs.length > 5000) {
      runtime.logs = runtime.logs.slice(-5000);
    }
  }
}
