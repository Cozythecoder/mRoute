/**
 * AgentManager - Core agent spawning and lifecycle management
 */

import { EventEmitter } from 'node:events';
import { randomUUID } from 'node:crypto';
import { spawn, type ChildProcess } from 'node:child_process';
import { mkdir, writeFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import type {
  SpawnerAgent,
  SpawnerAgentConfig,
  SpawnerAgentError,
  SpawnerAgentManagerEvents,
  SpawnerAgentMode,
  SpawnerAgentOutput,
  SpawnerAgentStatus,
  SpawnerAgentType,
  SpawnerAgentTemplate,
  SendMessageRequest,
  SpawnAgentRequest,
  TokenBudget,
  TokenUsage,
  WorktreeConfig,
} from './agent-types.js';

export type { SpawnAgentRequest };

// SpawnerAgent templates with default configurations
const AGENT_TEMPLATES: Record<SpawnerAgentType, SpawnerAgentTemplate> = {
  coder: {
    type: 'coder',
    name: 'Coder',
    description: 'Writes and edits code based on requirements',
    defaultMode: 'async',
    defaultTokenBudget: { promptTokens: 8000, completionTokens: 4000, totalTokens: 12000 },
    systemPrompt: 'You are a skilled software developer. Write clean, maintainable code with proper documentation and tests.',
    capabilities: ['write-code', 'edit-files', 'run-tests', 'debug'],
  },
  reviewer: {
    type: 'reviewer',
    name: 'Code Reviewer',
    description: 'Reviews code for quality, security, and best practices',
    defaultMode: 'sync',
    defaultTokenBudget: { promptTokens: 16000, completionTokens: 2000, totalTokens: 18000 },
    systemPrompt: 'You are a meticulous code reviewer. Analyze code for bugs, security issues, performance, and adherence to best practices.',
    capabilities: ['review-code', 'check-security', 'suggest-improvements'],
  },
  architect: {
    type: 'architect',
    name: 'Architect',
    description: 'Designs system architecture and makes technical decisions',
    defaultMode: 'async',
    defaultTokenBudget: { promptTokens: 16000, completionTokens: 8000, totalTokens: 24000 },
    systemPrompt: 'You are a software architect. Design scalable, maintainable systems and make informed technical decisions.',
    capabilities: ['design-architecture', 'evaluate-tech', 'create-diagrams'],
  },
  tester: {
    type: 'tester',
    name: 'Tester',
    description: 'Creates and runs tests to verify functionality',
    defaultMode: 'async',
    defaultTokenBudget: { promptTokens: 8000, completionTokens: 4000, totalTokens: 12000 },
    systemPrompt: 'You are a QA engineer. Write comprehensive tests covering edge cases, integration scenarios, and user workflows.',
    capabilities: ['write-tests', 'run-tests', 'report-bugs'],
  },
  debugger: {
    type: 'debugger',
    name: 'Debugger',
    description: 'Investigates and fixes bugs',
    defaultMode: 'async',
    defaultTokenBudget: { promptTokens: 16000, completionTokens: 4000, totalTokens: 20000 },
    systemPrompt: 'You are a debugging expert. Systematically investigate issues, identify root causes, and implement fixes.',
    capabilities: ['debug', 'trace-execution', 'fix-bugs'],
  },
  custom: {
    type: 'custom',
    name: 'Custom Agent',
    description: 'User-defined agent with custom configuration',
    defaultMode: 'async',
    defaultTokenBudget: { promptTokens: 8000, completionTokens: 4000, totalTokens: 12000 },
    systemPrompt: 'You are an AI assistant helping with software development tasks.',
    capabilities: [],
  },
};

export class SpawnerAgentManager extends EventEmitter {
  private agents = new Map<string, SpawnerAgent>();
  private processes = new Map<string, ChildProcess>();
  private outputCounter = new Map<string, number>();
  private baseDir: string;

  constructor(baseDir?: string) {
    super();
    this.baseDir = baseDir ?? join(tmpdir(), 'mroute-agents');
  }

  // ============================================
  // SpawnerAgent Spawning
  // ============================================

  async spawn(request: SpawnAgentRequest): Promise<SpawnerAgent> {
    const template = AGENT_TEMPLATES[request.type ?? 'custom'];
    const id = randomUUID();
    const name = request.name ?? `${template.name}-${id.slice(0, 8)}`;

    // Merge token budgets
    const tokenBudget = this.mergeTokenBudget(template.defaultTokenBudget, request.tokenBudget);

    // Create worktree if enabled
    let worktree: WorktreeConfig | undefined = request.worktree;
    if (worktree?.enabled) {
      const worktreeName = worktree.name ?? `agent-${id.slice(0, 8)}`;
      worktree = { ...worktree, name: worktreeName };
      await this.createWorktree(worktree);
    }

    const cwd = worktree?.enabled && worktree.name
      ? join(this.baseDir, 'worktrees', worktree.name)
      : request.cwd;

    const config: SpawnerAgentConfig = {
      id,
      name,
      type: request.type ?? 'custom',
      mode: request.mode ?? template.defaultMode,
      prompt: request.prompt,
      parentId: request.parentId ?? undefined,
      worktree: worktree ?? undefined,
      remote: request.remote ?? undefined,
      tokenBudget: tokenBudget ?? undefined,
      env: request.env ?? undefined,
      cwd,
      provider: request.provider ?? undefined,
      model: request.model ?? undefined,
      timeoutMs: request.timeoutMs ?? 300000,
      createdAt: new Date(),
    };

    const agent: SpawnerAgent = {
      config,
      status: 'pending',
      pid: undefined,
      worktreePath: worktree?.enabled && worktree.name ? join(this.baseDir, 'worktrees', worktree.name) : undefined,
      output: [],
      messages: [],
      children: [],
      startedAt: undefined,
      completedAt: undefined,
      error: undefined,
      tokenUsage: {
        promptTokens: 0,
        completionTokens: 0,
        totalTokens: 0,
        exceeded: false,
      },
      subscribers: new Set(),
    };

    // Register with parent if applicable
    if (config.parentId) {
      const parent = this.agents.get(config.parentId);
      if (parent) {
        parent.children.push(id);
      }
    }

    this.agents.set(id, agent);
    this.outputCounter.set(id, 0);

    this.emit('agent:spawned', { agentId: id, config });

    // Start execution based on mode
    await this.startAgent(agent);

    return agent;
  }

  private async startAgent(agent: SpawnerAgent): Promise<void> {
    const { config } = agent;

    // Handle remote agents
    if (config.remote?.enabled && config.remote.triggerId) {
      await this.startRemoteAgent(agent);
      return;
    }

    switch (config.mode) {
      case 'sync':
        await this.startSyncAgent(agent);
        break;
      case 'async':
        await this.startAsyncAgent(agent);
        break;
      case 'background':
        await this.startBackgroundAgent(agent);
        break;
    }
  }

  private async startSyncAgent(agent: SpawnerAgent): Promise<void> {
    agent.status = 'running';
    this.emit('agent:started', { agentId: agent.config.id });

    try {
      // Create temporary script for the agent task
      const scriptPath = await this.createAgentScript(agent);

      // Execute synchronously
      const result = await this.executeAgentScript(agent, scriptPath);

      this.addOutput(agent, 'result', JSON.stringify(result));
      agent.status = 'completed';
      agent.completedAt = new Date();
      this.emit('agent:completed', { agentId: agent.config.id, result });
    } catch (error) {
      this.handleSpawnerAgentError(agent, error as Error);
    }
  }

  private async startAsyncAgent(agent: SpawnerAgent): Promise<void> {
    agent.status = 'running';

    try {
      const scriptPath = await this.createAgentScript(agent);
      const child = this.spawnAgentProcess(agent, scriptPath);

      agent.pid = child.pid;
      this.processes.set(agent.config.id, child);

      this.emit('agent:started', { agentId: agent.config.id, pid: child.pid });

      child.on('exit', (code) => {
        this.handleAgentExit(agent, code ?? 0);
      });

      child.on('error', (error) => {
        this.handleSpawnerAgentError(agent, error);
      });

    } catch (error) {
      this.handleSpawnerAgentError(agent, error as Error);
    }
  }

  private async startBackgroundAgent(agent: SpawnerAgent): Promise<void> {
    // Background agents run detached
    agent.status = 'running';

    try {
      const scriptPath = await this.createAgentScript(agent);
      const child = this.spawnAgentProcess(agent, scriptPath, { detached: true });

      agent.pid = child.pid;
      child.unref();

      // Store minimal info - we won't track closely
      this.processes.set(agent.config.id, child);

      this.emit('agent:started', { agentId: agent.config.id, pid: child.pid });

    } catch (error) {
      this.handleSpawnerAgentError(agent, error as Error);
    }
  }

  private async startRemoteAgent(agent: SpawnerAgent): Promise<void> {
    agent.status = 'running';

    // Remote agents are triggered via API
    // Actual implementation depends on remote trigger system
    this.emit('agent:started', { agentId: agent.config.id });

    // For now, simulate remote execution
    this.addOutput(agent, 'system', `Remote agent triggered: ${agent.config.remote?.triggerId}`);
  }

  // ============================================
  // Process Management
  // ============================================

  private spawnAgentProcess(
    agent: SpawnerAgent,
    scriptPath: string,
    options: { detached?: boolean } = {}
  ): ChildProcess {
    const env = {
      ...process.env,
      ...agent.config.env,
      AGENT_ID: agent.config.id,
      AGENT_NAME: agent.config.name,
      AGENT_TYPE: agent.config.type,
      AGENT_MODE: agent.config.mode,
      AGENT_CWD: agent.config.cwd ?? process.cwd(),
    };

    const child = spawn('node', [scriptPath], {
      env,
      cwd: agent.config.cwd ?? process.cwd(),
      detached: options.detached ?? false,
      stdio: ['pipe', 'pipe', 'pipe'],
    });

    // Capture stdout
    child.stdout?.on('data', (data: Buffer) => {
      const content = data.toString();
      this.addOutput(agent, 'stdout', content);
    });

    // Capture stderr
    child.stderr?.on('data', (data: Buffer) => {
      const content = data.toString();
      this.addOutput(agent, 'stderr', content);
    });

    return child;
  }

  private async executeAgentScript(agent: SpawnerAgent, scriptPath: string): Promise<unknown> {
    return new Promise((resolve, reject) => {
      const env = {
        ...process.env,
        ...agent.config.env,
        AGENT_ID: agent.config.id,
        AGENT_NAME: agent.config.name,
        AGENT_TYPE: agent.config.type,
        AGENT_MODE: agent.config.mode,
      };

      const child = spawn('node', [scriptPath], {
        env,
        cwd: agent.config.cwd ?? process.cwd(),
      });

      let stdout = '';
      let stderr = '';

      child.stdout?.on('data', (data: Buffer) => {
        stdout += data.toString();
        this.addOutput(agent, 'stdout', data.toString());
      });

      child.stderr?.on('data', (data: Buffer) => {
        stderr += data.toString();
        this.addOutput(agent, 'stderr', data.toString());
      });

      child.on('close', (code) => {
        if (code === 0) {
          try {
            resolve(JSON.parse(stdout));
          } catch {
            resolve({ stdout, stderr });
          }
        } else {
          reject(new Error(`Process exited with code ${code}: ${stderr}`));
        }
      });

      child.on('error', reject);

      // Timeout handling
      const timeout = setTimeout(() => {
        child.kill('SIGTERM');
        reject(new Error('Agent execution timed out'));
      }, agent.config.timeoutMs ?? 300000);

      child.on('close', () => {
        clearTimeout(timeout);
      });
    });
  }

  // ============================================
  // Script Generation
  // ============================================

  private async createAgentScript(agent: SpawnerAgent): Promise<string> {
    const template = AGENT_TEMPLATES[agent.config.type];

    const script = `
// Auto-generated agent script for ${agent.config.name}
const { MRoute } = require('mroute');

async function main() {
  const client = new MRoute();
  await client.initialize();

  const systemPrompt = ${JSON.stringify(template.systemPrompt)};
  const userPrompt = ${JSON.stringify(agent.config.prompt)};

  try {
    const response = await client.chat({
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt }
      ],
      provider: ${JSON.stringify(agent.config.provider ?? undefined)},
      model: ${JSON.stringify(agent.config.model ?? undefined)},
      maxTokens: ${agent.config.tokenBudget?.completionTokens ?? 4000}
    });

    console.log(JSON.stringify({
      success: true,
      content: response.content,
      usage: response.usage,
      model: response.model,
      provider: response.provider
    }));
  } catch (error) {
    console.error('Agent execution failed:', error);
    process.exit(1);
  }
}

main().catch(console.error);
`;

    const scriptDir = join(this.baseDir, 'scripts');
    await mkdir(scriptDir, { recursive: true });

    const scriptPath = join(scriptDir, `${agent.config.id}.js`);
    await writeFile(scriptPath, script, 'utf8');

    return scriptPath;
  }

  // ============================================
  // Worktree Management
  // ============================================

  private async createWorktree(config: WorktreeConfig): Promise<void> {
    const worktreeDir = join(this.baseDir, 'worktrees', config.name!);

    // Create worktree directory
    await mkdir(worktreeDir, { recursive: true });

    // Note: Actual git worktree creation would happen here
    // For now, we just create an isolated directory
    this.emit('agent:output', {
      agentId: 'system',
      output: {
        type: 'system',
        content: `Created worktree: ${worktreeDir}`,
        timestamp: new Date(),
        sequence: 0,
      },
    });
  }

  private async cleanupWorktree(config: WorktreeConfig): Promise<void> {
    if (config.preserve) return;

    const worktreeDir = join(this.baseDir, 'worktrees', config.name!);
    try {
      await rm(worktreeDir, { recursive: true, force: true });
    } catch {
      // Ignore cleanup errors
    }
  }

  // ============================================
  // SpawnerAgent Lifecycle
  // ============================================

  async kill(agentId: string, force = false, reason?: string): Promise<boolean> {
    const agent = this.agents.get(agentId);
    if (!agent) {
      return false;
    }

    const previousStatus = agent.status;
    agent.status = 'killed';

    // Kill process if running
    const process = this.processes.get(agentId);
    if (process) {
      if (force) {
        process.kill('SIGKILL');
      } else {
        process.kill('SIGTERM');
      }
      this.processes.delete(agentId);
    }

    // Cleanup worktree if not preserved
    if (agent.config.worktree?.enabled && !agent.config.worktree.preserve) {
      await this.cleanupWorktree(agent.config.worktree);
    }

    // Cleanup script file
    const scriptPath = join(this.baseDir, 'scripts', `${agentId}.js`);
    try {
      await rm(scriptPath, { force: true });
    } catch {
      // Ignore cleanup errors
    }

    this.emit('agent:killed', { agentId, reason });
    this.emit('agent:status', { agentId, status: 'killed', previousStatus });

    return true;
  }

  private handleAgentExit(agent: SpawnerAgent, code: number): void {
    this.processes.delete(agent.config.id);

    if (agent.status === 'killed') return;

    if (code === 0) {
      agent.status = 'completed';
      agent.completedAt = new Date();
      this.emit('agent:completed', { agentId: agent.config.id });
    } else {
      const error: SpawnerAgentError = {
        code: 'EXIT_ERROR',
        message: `Process exited with code ${code}`,
        stack: undefined,
        details: undefined,
      };
      agent.error = error;
      agent.status = 'failed';
      this.emit('agent:failed', { agentId: agent.config.id, error });
    }

    // Cleanup worktree if configured
    if (agent.config.worktree?.enabled) {
      this.cleanupWorktree(agent.config.worktree).catch(() => {});
    }
  }

  private handleSpawnerAgentError(agent: SpawnerAgent, error: Error): void {
    const agentError: SpawnerAgentError = {
      code: 'EXECUTION_ERROR',
      message: error.message,
      stack: error.stack ?? undefined,
      details: undefined,
    };

    agent.error = agentError;
    agent.status = 'failed';

    this.addOutput(agent, 'error', error.message);
    this.emit('agent:failed', { agentId: agent.config.id, error: agentError });
  }

  // ============================================
  // Message Handling
  // ============================================

  async sendMessage(agentId: string, request: SendMessageRequest): Promise<boolean> {
    const agent = this.agents.get(agentId);
    if (!agent) {
      return false;
    }

    const message = {
      direction: 'in' as const,
      content: request.content,
      timestamp: new Date(),
      type: request.type ?? 'text',
    };

    agent.messages.push(message);
    this.emit('agent:message', { agentId, message });

    // If agent has stdin, write to it
    const process = this.processes.get(agentId);
    if (process?.stdin?.writable) {
      process.stdin.write(request.content + '\n');
    }

    return true;
  }

  // ============================================
  // Output Streaming
  // ============================================

  private addOutput(agent: SpawnerAgent, type: SpawnerAgentOutput['type'], content: string): void {
    const counter = this.outputCounter.get(agent.config.id) ?? 0;
    this.outputCounter.set(agent.config.id, counter + 1);

    const output: SpawnerAgentOutput = {
      type,
      content,
      timestamp: new Date(),
      sequence: counter,
    };

    agent.output.push(output);

    // Notify subscribers
    for (const subscriber of agent.subscribers) {
      try {
        subscriber(output);
      } catch {
        // Ignore subscriber errors
      }
    }

    this.emit('agent:output', { agentId: agent.config.id, output });
  }

  subscribeToOutput(agentId: string, callback: (output: SpawnerAgentOutput) => void): (() => void) {
    const agent = this.agents.get(agentId);
    if (!agent) {
      return () => {};
    }

    agent.subscribers.add(callback);

    // Send existing output
    for (const output of agent.output) {
      callback(output);
    }

    return () => {
      agent.subscribers.delete(callback);
    };
  }

  // ============================================
  // Queries
  // ============================================

  getAgent(agentId: string): SpawnerAgent | undefined {
    return this.agents.get(agentId);
  }

  listAgents(): SpawnerAgent[] {
    return Array.from(this.agents.values());
  }

  getSpawnerAgentOutput(agentId: string, since?: number): SpawnerAgentOutput[] {
    const agent = this.agents.get(agentId);
    if (!agent) return [];

    if (since !== undefined) {
      return agent.output.filter(o => o.sequence > since);
    }

    return [...agent.output];
  }

  // Alias for CLI compatibility
  getAgentOutput(agentId: string, since?: number): SpawnerAgentOutput[] {
    return this.getSpawnerAgentOutput(agentId, since);
  }

  getSpawnerAgentMessages(agentId: string): SpawnerAgent['messages'] {
    const agent = this.agents.get(agentId);
    return agent?.messages ?? [];
  }

  // ============================================
  // Token Budget Management
  // ============================================

  updateTokenUsage(agentId: string, usage: Partial<TokenUsage>): boolean {
    const agent = this.agents.get(agentId);
    if (!agent) return false;

    agent.tokenUsage = {
      ...agent.tokenUsage,
      ...usage,
    };

    // Check budget
    const budget = agent.config.tokenBudget;
    if (budget) {
      const totalUsed = agent.tokenUsage.totalTokens;
      const totalLimit = budget.totalTokens;

      if (totalUsed >= totalLimit) {
        agent.tokenUsage.exceeded = true;
        this.emit('agent:budgetExceeded', { agentId, usage: agent.tokenUsage });

        // Auto-kill if budget exceeded
        this.kill(agentId, false, 'Token budget exceeded').catch(() => {});
      }
    }

    this.emit('agent:tokenUsage', { agentId, usage: agent.tokenUsage });
    return true;
  }

  // ============================================
  // Helpers
  // ============================================

  private mergeTokenBudget(defaultBudget: TokenBudget, customBudget: Partial<TokenBudget> | undefined): TokenBudget {
    if (!customBudget) return defaultBudget;

    return {
      promptTokens: customBudget.promptTokens ?? defaultBudget.promptTokens,
      completionTokens: customBudget.completionTokens ?? defaultBudget.completionTokens,
      totalTokens: customBudget.totalTokens ?? defaultBudget.totalTokens,
      used: customBudget.used ?? { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
    };
  }

  getTemplates(): SpawnerAgentTemplate[] {
    return Object.values(AGENT_TEMPLATES);
  }

  // ============================================
  // Cleanup
  // ============================================

  async dispose(): Promise<void> {
    // Kill all running agents
    const killPromises: Promise<void>[] = [];
    for (const [id, agent] of this.agents) {
      if (agent.status === 'running') {
        killPromises.push(
          this.kill(id, true, 'Manager shutting down').then(() => {})
        );
      }
    }

    await Promise.all(killPromises);
    this.agents.clear();
    this.processes.clear();
    this.outputCounter.clear();
    this.removeAllListeners();
  }
}

// Export templates for external use
export { AGENT_TEMPLATES };
