/**
 * Docker Agent Runner - Container-Based Agent Execution
 *
 * Spawns agents as Docker containers for isolation and resource control.
 * Uses Docker API for container lifecycle management.
 */

import { spawn, exec } from 'node:child_process';
import { promisify } from 'node:util';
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
  DockerConfig,
  HealthStatus,
  ResourceUsage,
  TaskResult,
  TaskError,
  AgentRunner,
  AgentLogEntry,
} from './types';

const execAsync = promisify(exec);

interface DockerContainerInfo {
  Id: string;
  Names: string[];
  State: string;
  Status: string;
  Labels: Record<string, string>;
}

export class DockerAgentRunner extends EventEmitter implements AgentRunner {
  readonly type: AgentType = 'docker';

  private baseDir: string;
  private dockerAvailable: boolean | null = null;

  constructor(baseDir?: string) {
    super();
    this.baseDir = baseDir ?? join(tmpdir(), 'mroute-docker-agents');
  }

  /**
   * Check if Docker is available
   */
  async isDockerAvailable(): Promise<boolean> {
    if (this.dockerAvailable !== null) {
      return this.dockerAvailable;
    }

    try {
      await execAsync('docker version');
      this.dockerAvailable = true;
      return true;
    } catch {
      this.dockerAvailable = false;
      return false;
    }
  }

  /**
   * Spawn a new Docker agent as a container
   */
  async spawn(config: AgentConfig): Promise<AgentRuntime> {
    if (!(await this.isDockerAvailable())) {
      throw new Error('Docker is not available. Please install Docker and ensure it\'s running.');
    }

    const dockerConfig = config.docker;
    if (!dockerConfig) {
      throw new Error('Docker configuration is required for docker agent type');
    }

    const containerName = dockerConfig.containerName || `mroute-agent-${config.id.slice(0, 8)}`;

    // Create agent script and Dockerfile
    const agentDir = await this.prepareAgentDirectory(config);

    // Build the Docker image if needed
    const imageName = await this.ensureImage(dockerConfig.image, agentDir);

    // Create and start the container
    const containerId = await this.createContainer(config, imageName, containerName, agentDir);

    // Create runtime state
    const runtime: AgentRuntime = {
      config,
      status: 'spawning',
      process: {
        containerId,
        command: `docker container ${containerName}`,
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

    // Set up log streaming
    this.setupLogStreaming(runtime, containerId);

    // Start resource monitoring
    this.startResourceMonitoring(runtime, containerId);

    // Wait for container to be ready
    await this.waitForContainerReady(runtime, containerId);

    return runtime;
  }

  /**
   * Send a message to the agent via docker exec
   */
  async sendMessage(runtime: AgentRuntime, message: AgentMessage): Promise<boolean> {
    if (!runtime.process.containerId) {
      return false;
    }

    try {
      const json = JSON.stringify(message);
      const command = `echo '${json.replace(/'/g, "'\"'\"'")}' | docker exec -i ${runtime.process.containerId} node -e "process.stdin.pipe(require('fs').createWriteStream('/tmp/agent-input.pipe'))"`;

      await execAsync(command);
      return true;
    } catch {
      // Fallback: write to a shared file
      try {
        const messageFile = join(this.baseDir, 'messages', `${runtime.config.id}.json`);
        await mkdir(join(this.baseDir, 'messages'), { recursive: true });
        await writeFile(messageFile, JSON.stringify(message) + '\n', { flag: 'a' });
        return true;
      } catch {
        return false;
      }
    }
  }

  /**
   * Assign a task to the agent
   */
  async assignTask(runtime: AgentRuntime, task: AgentTask): Promise<boolean> {
    if (runtime.status !== 'ready' && runtime.status !== 'completed') {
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
   * Kill the Docker container
   */
  async kill(runtime: AgentRuntime, force = false): Promise<boolean> {
    if (!runtime.process.containerId) {
      return false;
    }

    try {
      const signal = force ? '-f' : '-t 10';
      await execAsync(`docker stop ${signal} ${runtime.process.containerId}`);
      await execAsync(`docker rm ${runtime.process.containerId}`);

      runtime.status = 'killed';
      this.addLog(runtime, 'info', 'Container stopped and removed', 'system');

      return true;
    } catch (error) {
      this.addLog(runtime, 'error', `Failed to kill container: ${(error as Error).message}`, 'system');
      return false;
    }
  }

  /**
   * Get container resource usage from Docker stats
   */
  async getResourceUsage(runtime: AgentRuntime): Promise<ResourceUsage> {
    if (!runtime.process.containerId) {
      return runtime.resources;
    }

    try {
      const { stdout } = await execAsync(
        `docker stats ${runtime.process.containerId} --no-stream --format "{{.CPUPerc}},{{.MemUsage}},{{.NetIO}}"`
      );

      const parts = stdout.trim().split(',');
      if (parts.length >= 2) {
        const cpuPercent = parseFloat(parts[0]!.replace('%', '')) || 0;
        const memMatch = parts[1]?.match(/([\d.]+)\s*(MiB|GiB|KiB)/);
        let memoryMB = 0;

        if (memMatch) {
          const value = parseFloat(memMatch[1]!);
          const unit = memMatch[2];
          if (unit === 'GiB') memoryMB = value * 1024;
          else if (unit === 'MiB') memoryMB = value;
          else if (unit === 'KiB') memoryMB = value / 1024;
        }

        // Parse network I/O
        let networkIO = { rx: 0, tx: 0 };
        if (parts[2]) {
          const netMatch = parts[2].match(/([\d.]+)\s*([KMGT]?i?B).*?([\d.]+)\s*([KMGT]?i?B)/);
          if (netMatch) {
            networkIO.rx = this.parseBytes(parseFloat(netMatch[1]!), netMatch[2]!);
            networkIO.tx = this.parseBytes(parseFloat(netMatch[3]!), netMatch[4]!);
          }
        }

        runtime.resources = {
          ...runtime.resources,
          cpuPercent,
          memoryMB,
          peakMemoryMB: Math.max(runtime.resources.peakMemoryMB, memoryMB),
          networkIO,
          lastUpdate: new Date(),
        };
      }
    } catch {
      // Keep existing values on error
    }

    return runtime.resources;
  }

  /**
   * Check container health
   */
  async checkHealth(runtime: AgentRuntime): Promise<HealthStatus> {
    if (!runtime.process.containerId) {
      return {
        healthy: false,
        lastCheck: new Date(),
        consecutiveFailures: runtime.health.consecutiveFailures + 1,
        message: 'No container ID',
      };
    }

    try {
      const { stdout } = await execAsync(
        `docker inspect ${runtime.process.containerId} --format "{{.State.Status}},{{.State.Running}},{{.State.Health.Status}}"`
      );

      const parts = stdout.trim().split(',');
      const status = parts[0];
      const running = parts[1] === 'true';
      const healthStatus = parts[2] || 'none';

      const healthy = running && (healthStatus === 'healthy' || healthStatus === 'none');

      runtime.health = {
        healthy,
        lastCheck: new Date(),
        consecutiveFailures: healthy ? 0 : runtime.health.consecutiveFailures + 1,
        message: `Status: ${status}, Health: ${healthStatus}`,
      };
    } catch {
      runtime.health.consecutiveFailures++;
      runtime.health = {
        healthy: false,
        lastCheck: new Date(),
        consecutiveFailures: runtime.health.consecutiveFailures,
        message: 'Failed to inspect container',
      };
    }

    return runtime.health;
  }

  /**
   * List all mRoute agent containers
   */
  async listAgentContainers(): Promise<Array<{ id: string; name: string; status: string; agentId: string }>> {
    if (!(await this.isDockerAvailable())) {
      return [];
    }

    try {
      const { stdout } = await execAsync(
        `docker ps -a --filter "label=mroute.agent=true" --format "{{.ID}},{{.Names}},{{.Status}},{{.Labels}}"`
      );

      return stdout.trim().split('\n').filter(Boolean).map(line => {
        const parts = line.split(',');
        const labels = parts[3] || '';
        const agentIdMatch = labels.match(/mroute.agentId=([^,]+)/);

        return {
          id: parts[0]!,
          name: parts[1]!,
          status: parts[2]!,
          agentId: agentIdMatch?.[1] || 'unknown',
        };
      });
    } catch {
      return [];
    }
  }

  // ============================================
  // Private Methods
  // ============================================

  private async prepareAgentDirectory(config: AgentConfig): Promise<string> {
    const agentDir = join(this.baseDir, 'agents', config.id);
    await mkdir(agentDir, { recursive: true });

    // Write agent script
    const scriptContent = this.generateAgentScript(config);
    await writeFile(join(agentDir, 'agent.ts'), scriptContent, 'utf8');

    // Write package.json
    const packageJson = {
      name: `mroute-agent-${config.id}`,
      version: '1.0.0',
      dependencies: {
        mroute: '^1.0.0',
      },
    };
    await writeFile(join(agentDir, 'package.json'), JSON.stringify(packageJson, null, 2), 'utf8');

    // Write Dockerfile
    const dockerfileContent = this.generateDockerfile(config);
    await writeFile(join(agentDir, 'Dockerfile'), dockerfileContent, 'utf8');

    return agentDir;
  }

  private async ensureImage(imageName: string, agentDir: string): Promise<string> {
    // Check if it's a custom image that needs building
    if (imageName.startsWith('local/')) {
      const customImageName = `mroute-agent:${imageName.replace('local/', '')}`;

      try {
        await execAsync(`docker build -t ${customImageName} ${agentDir}`);
        return customImageName;
      } catch (error) {
        throw new Error(`Failed to build Docker image: ${(error as Error).message}`);
      }
    }

    // Check if image exists locally
    try {
      await execAsync(`docker image inspect ${imageName}`);
      return imageName;
    } catch {
      // Pull the image
      try {
        await execAsync(`docker pull ${imageName}`);
        return imageName;
      } catch (error) {
        throw new Error(`Failed to pull Docker image ${imageName}: ${(error as Error).message}`);
      }
    }
  }

  private async createContainer(
    config: AgentConfig,
    imageName: string,
    containerName: string,
    agentDir: string
  ): Promise<string> {
    const dockerConfig = config.docker!;
    const memoryLimit = config.resources?.memoryMB || 512;
    const cpuLimit = config.resources?.cpu || 1;

    // Build docker run command
    const args: string[] = [
      'run', '-d',
      '--name', containerName,
      '--memory', `${memoryLimit}m`,
      '--cpus', cpuLimit.toString(),
      '--label', 'mroute.agent=true',
      '--label', `mroute.agentId=${config.id}`,
      '--label', `mroute.agentRole=${config.role}`,
      '-e', `AGENT_ID=${config.id}`,
      '-e', `AGENT_NAME=${config.name}`,
      '-e', `AGENT_ROLE=${config.role}`,
      '-e', `AGENT_TYPE=${config.type}`,
      '-v', `${agentDir}:/app/agent:ro`,
      '-w', '/app',
    ];

    // Add port mappings
    if (dockerConfig.ports) {
      for (const [host, container] of Object.entries(dockerConfig.ports)) {
        args.push('-p', `${host}:${container}`);
      }
    }

    // Add volume mounts
    if (dockerConfig.volumes) {
      for (const vol of dockerConfig.volumes) {
        const mode = vol.mode || 'rw';
        args.push('-v', `${vol.host}:${vol.container}:${mode}`);
      }
    }

    // Add network
    if (dockerConfig.network) {
      args.push('--network', dockerConfig.network);
    }

    // Add extra run args
    if (dockerConfig.runArgs) {
      args.push(...dockerConfig.runArgs);
    }

    args.push(imageName);

    // If using a custom entrypoint, override it
    if (imageName.startsWith('mroute-agent:')) {
      args.push('node', '/app/agent/agent.ts');
    }

    try {
      const { stdout } = await execAsync(`docker ${args.join(' ')}`);
      return stdout.trim();
    } catch (error) {
      throw new Error(`Failed to create container: ${(error as Error).message}`);
    }
  }

  private async waitForContainerReady(runtime: AgentRuntime, containerId: string): Promise<void> {
    const maxAttempts = 30;
    const delay = 1000;

    for (let i = 0; i < maxAttempts; i++) {
      try {
        const { stdout } = await execAsync(
          `docker inspect ${containerId} --format "{{.State.Status}},{{.State.Running}}"`
        );

        const [status, running] = stdout.trim().split(',');

        if (running === 'true' && status === 'running') {
          runtime.status = 'ready';
          runtime.startedAt = new Date();
          this.addLog(runtime, 'info', 'Container is ready', 'system');
          return;
        }
      } catch {
        // Container not ready yet
      }

      await new Promise(resolve => setTimeout(resolve, delay));
    }

    throw new Error('Container failed to become ready within timeout');
  }

  private setupLogStreaming(runtime: AgentRuntime, containerId: string): void {
    // Spawn docker logs process
    const logsProcess = spawn('docker', ['logs', '-f', containerId], {
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    runtime.process.stdout = logsProcess.stdout!;
    runtime.process.stderr = logsProcess.stderr!;

    let buffer = '';

    logsProcess.stdout?.on('data', (data: Buffer) => {
      buffer += data.toString();
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';

      for (const line of lines) {
        if (line.trim()) {
          this.processContainerOutput(runtime, line);
        }
      }

      this.addOutput(runtime, 'stdout', data.toString());
    });

    logsProcess.stderr?.on('data', (data: Buffer) => {
      const content = data.toString();
      this.addOutput(runtime, 'stderr', content);
      this.addLog(runtime, 'error', content, 'stderr');
    });

    logsProcess.on('exit', () => {
      // Container stopped
      if (runtime.status !== 'killed') {
        runtime.status = 'crashed';
        this.emit('agent:crashed', { agentId: runtime.config.id });
      }
    });
  }

  private processContainerOutput(runtime: AgentRuntime, line: string): void {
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
          this.addLog(runtime, 'info', 'Agent initialized in container', 'agent');
          this.emit('agent:ready', { agentId: runtime.config.id });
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
      }
    } catch {
      // Not a valid JSON message, treat as regular output
      this.addOutput(runtime, 'stdout', line);
    }
  }

  private startResourceMonitoring(runtime: AgentRuntime, containerId: string): void {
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

  private parseBytes(value: number, unit: string): number {
    const multipliers: Record<string, number> = {
      'B': 1,
      'kB': 1024,
      'KB': 1024,
      'KiB': 1024,
      'MB': 1024 * 1024,
      'MiB': 1024 * 1024,
      'GB': 1024 * 1024 * 1024,
      'GiB': 1024 * 1024 * 1024,
      'TB': 1024 * 1024 * 1024 * 1024,
      'TiB': 1024 * 1024 * 1024 * 1024,
    };

    return value * (multipliers[unit] || 1);
  }

  private generateAgentScript(config: AgentConfig): string {
    // Similar to local agent but adapted for container environment
    return `
#!/usr/bin/env node
/**
 * Auto-generated Docker Agent Script
 * Agent: ${config.name} (${config.id})
 */

const readline = require('readline');
const { MRoute } = require('mroute');

const agentId = process.env.AGENT_ID || '${config.id}';
const agentName = process.env.AGENT_NAME || '${config.name}';
const agentRole = process.env.AGENT_ROLE || '${config.role}';

let currentTask = null;
let client = null;

function sendMessage(type, payload) {
  const message = { type, payload, timestamp: new Date().toISOString() };
  console.log(JSON.stringify(message));
}

function log(level, message) {
  sendMessage('log', { level, message, source: 'agent' });
}

async function initialize() {
  try {
    client = new MRoute();
    await client.initialize();
    log('info', \`Docker agent \${agentName} initialized\`);
    sendMessage('init_complete', { agentId, role: agentRole });
  } catch (error) {
    log('error', \`Failed to initialize: \${error.message}\`);
    process.exit(1);
  }
}

async function handleTask(task, timeoutMs) {
  currentTask = task;
  const startTime = Date.now();

  log('info', \`Starting task: \${task.id}\`);
  sendMessage('task_accept', { taskId: task.id });

  try {
    sendMessage('task_progress', {
      taskId: task.id,
      percent: 10,
      step: 'initialization',
      message: 'Task received, initializing'
    });

    const response = await client.chat({
      messages: [
        { role: 'system', content: \`You are a \${agentRole} agent. \${task.description}\` },
        { role: 'user', content: JSON.stringify(task.input || {}) }
      ],
      maxTokens: 4096
    });

    sendMessage('task_progress', {
      taskId: task.id,
      percent: 90,
      step: 'completion',
      message: 'Processing results'
    });

    const executionTime = Date.now() - startTime;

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

    log('info', \`Task completed: \${task.id}\`);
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

    log('error', \`Task failed: \${error.message}\`);
  } finally {
    currentTask = null;
  }
}

// Set up message handling from file (since stdin might not be reliable in containers)
const watchFile = '/tmp/agent-input.json';
const fs = require('fs');

// Also try stdin
const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
  terminal: false
});

rl.on('line', async (line) => {
  try {
    const message = JSON.parse(line);
    handleMessage(message);
  } catch (error) {
    log('error', \`Failed to process message: \${error.message}\`);
  }
});

async function handleMessage(message) {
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
      process.exit(0);
      break;
    default:
      log('debug', \`Unknown message type: \${message.type}\`);
  }
}

// Watch for messages in file (fallback)
if (fs.existsSync(watchFile)) {
  fs.watchFile(watchFile, (curr, prev) => {
    if (curr.mtime !== prev.mtime) {
      try {
        const content = fs.readFileSync(watchFile, 'utf8').trim();
        if (content) {
          const lines = content.split('\\n').filter(Boolean);
          for (const line of lines) {
            handleMessage(JSON.parse(line));
          }
          fs.writeFileSync(watchFile, '');
        }
      } catch (error) {
        log('error', \`Failed to read message file: \${error.message}\`);
      }
    }
  });
}

process.on('SIGTERM', () => {
  log('info', 'SIGTERM received, shutting down');
  process.exit(0);
});

initialize();
`;
  }

  private generateDockerfile(config: AgentConfig): string {
    return `
FROM node:20-alpine

WORKDIR /app

# Install dependencies
RUN npm init -y && npm install mroute@latest

# Copy agent script
COPY agent.js /app/agent/
COPY package.json /app/

# Install any additional dependencies
RUN if [ -f package.json ]; then npm install; fi

# Set environment
ENV NODE_ENV=production
ENV AGENT_ID=${config.id}
ENV AGENT_NAME=${config.name}
ENV AGENT_ROLE=${config.role}

# Run agent
CMD ["node", "/app/agent/agent.js"]
`;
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

    if (runtime.logs.length > 5000) {
      runtime.logs = runtime.logs.slice(-5000);
    }
  }
}
