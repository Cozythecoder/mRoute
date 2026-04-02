/**
 * Workflow Engine - Real Execution with Agent Spawning and Tool Calling
 *
 * Features:
 * - JSON/YAML workflow format support
 * - Sequential step execution
 * - Real agent spawning for agent steps
 * - Real tool calling for tool steps
 * - Condition evaluation
 * - Loop execution
 * - Status tracking (PENDING -> RUNNING -> COMPLETED/FAILED)
 * - Log capture and storage
 * - Real-time status updates via EventEmitter
 */

import { EventEmitter } from 'node:events';
import { randomUUID } from 'node:crypto';
import { spawn, type ChildProcess } from 'node:child_process';
import { mkdir, writeFile, readFile, rm, access, readdir } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { homedir } from 'node:os';
import { AgentManager, type SpawnAgentRequest } from '@mroute/core';

// =============================================================================
// Types
// =============================================================================

export type WorkflowStatus = 'pending' | 'running' | 'completed' | 'failed' | 'stopped';
export type StepType = 'agent' | 'tool' | 'condition' | 'loop' | 'parallel' | 'wait';
export type StepStatus = 'pending' | 'running' | 'completed' | 'failed' | 'skipped';
export type ErrorStrategy = 'stop' | 'continue' | 'retry';

export interface WorkflowVariable {
  name: string;
  type: 'string' | 'number' | 'boolean' | 'array' | 'object';
  default?: unknown;
  required?: boolean;
  description?: string;
}

export interface WorkflowStep {
  id: string;
  name: string;
  type: StepType;
  description?: string;
  condition?: string; // JavaScript expression for conditional execution
  enabled?: boolean; // Can be disabled
  maxRetries?: number;
  retryDelayMs?: number;
  timeoutMs?: number;

  // Agent step
  agent?: {
    type?: 'coder' | 'reviewer' | 'architect' | 'tester' | 'debugger' | 'custom';
    name?: string;
    prompt: string;
    provider?: string;
    model?: string;
    mode?: 'sync' | 'async';
    worktree?: boolean;
    timeoutMs?: number;
    env?: Record<string, string>;
  };

  // Tool step
  tool?: {
    name: string;
    input: Record<string, unknown>;
    timeoutMs?: number;
  };

  // Condition step
  conditionConfig?: {
    expression: string;
    trueStepId?: string;
    falseStepId?: string;
  };

  // Loop step
  loop?: {
    items: string; // Expression evaluating to array, or 'range:start,end'
    itemVar: string; // Variable name for current item
    steps: WorkflowStep[];
  };

  // Parallel step
  parallel?: {
    steps: WorkflowStep[];
    maxConcurrency?: number;
  };

  // Wait step
  wait?: {
    durationMs: number;
  };

  // Input/output mapping
  inputs?: Record<string, string>; // Map step inputs from workflow context
  outputs?: Record<string, string>; // Map step outputs to workflow context

  // Error handling
  onError?: ErrorStrategy;
  onErrorStepId?: string;
}

export interface WorkflowDefinition {
  id: string;
  name: string;
  description?: string;
  version: string;
  variables: WorkflowVariable[];
  steps: WorkflowStep[];
  triggers?: Array<{
    type: 'schedule' | 'webhook' | 'manual' | 'event';
    config?: Record<string, unknown>;
  }>;
}

export interface StepExecution {
  stepId: string;
  status: StepStatus;
  startedAt?: Date;
  completedAt?: Date;
  durationMs?: number;
  result?: unknown;
  error?: {
    message: string;
    code?: string;
    stack?: string;
  };
  retryCount: number;
  logs: StepLog[];
  agentId?: string; // If agent step
  processId?: number; // If spawned process
}

export interface StepLog {
  timestamp: Date;
  level: 'debug' | 'info' | 'warn' | 'error';
  message: string;
  source?: 'stdout' | 'stderr' | 'system' | 'agent' | 'result' | 'error';
  stepId?: string;
}

export interface WorkflowExecution {
  executionId: string;
  workflowId: string;
  workflowName: string;
  status: WorkflowStatus;
  createdAt: Date;
  startedAt?: Date;
  completedAt?: Date;
  variables: Record<string, unknown>;
  context: Record<string, unknown>; // Step outputs stored here
  steps: StepExecution[];
  currentStepIndex: number;
  progress: number; // 0-100
  error?: {
    message: string;
    stepId?: string;
    code?: string;
  };
  logs: StepLog[];
  metadata: {
    triggeredBy?: string;
    triggerType?: string;
    parentExecutionId?: string;
  };
}

export interface WorkflowEngineEvents {
  'execution:created': (execution: WorkflowExecution) => void;
  'execution:started': (execution: WorkflowExecution) => void;
  'execution:completed': (execution: WorkflowExecution) => void;
  'execution:failed': (execution: WorkflowExecution, error: Error) => void;
  'execution:stopped': (execution: WorkflowExecution) => void;
  'step:started': (executionId: string, step: StepExecution) => void;
  'step:completed': (executionId: string, step: StepExecution) => void;
  'step:failed': (executionId: string, step: StepExecution, error: Error) => void;
  'step:log': (executionId: string, stepId: string, log: StepLog) => void;
  'progress': (executionId: string, progress: number) => void;
}

// =============================================================================
// Workflow Storage
// =============================================================================

export class WorkflowStorage {
  private baseDir: string;

  constructor(baseDir?: string) {
    this.baseDir = baseDir ?? join(homedir(), '.mroute');
  }

  private getWorkflowDir(): string {
    return join(this.baseDir, 'workflows');
  }

  private getExecutionDir(): string {
    return join(this.baseDir, 'executions');
  }

  private getLogsDir(): string {
    return join(this.baseDir, 'execution-logs');
  }

  async initialize(): Promise<void> {
    await mkdir(this.getWorkflowDir(), { recursive: true });
    await mkdir(this.getExecutionDir(), { recursive: true });
    await mkdir(this.getLogsDir(), { recursive: true });
  }

  // Workflow CRUD
  async saveWorkflow(workflow: WorkflowDefinition): Promise<void> {
    const path = join(this.getWorkflowDir(), `${workflow.id}.json`);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, JSON.stringify(workflow, null, 2), 'utf8');
  }

  async loadWorkflow(workflowId: string): Promise<WorkflowDefinition | null> {
    const path = join(this.getWorkflowDir(), `${workflowId}.json`);
    try {
      const content = await readFile(path, 'utf8');
      return JSON.parse(content);
    } catch {
      return null;
    }
  }

  async listWorkflows(): Promise<WorkflowDefinition[]> {
    const dir = this.getWorkflowDir();
    try {
      const files = await readdir(dir);
      const workflows: WorkflowDefinition[] = [];
      for (const file of files) {
        if (file.endsWith('.json')) {
          const content = await readFile(join(dir, file), 'utf8');
          try {
            workflows.push(JSON.parse(content));
          } catch {
            // Skip invalid
          }
        }
      }
      return workflows;
    } catch {
      return [];
    }
  }

  async deleteWorkflow(workflowId: string): Promise<boolean> {
    const path = join(this.getWorkflowDir(), `${workflowId}.json`);
    try {
      await rm(path);
      return true;
    } catch {
      return false;
    }
  }

  // Execution persistence
  async saveExecution(execution: WorkflowExecution): Promise<void> {
    const path = join(this.getExecutionDir(), `${execution.executionId}.json`);
    await writeFile(path, JSON.stringify(execution, null, 2), 'utf8');
  }

  async loadExecution(executionId: string): Promise<WorkflowExecution | null> {
    const path = join(this.getExecutionDir(), `${executionId}.json`);
    try {
      const content = await readFile(path, 'utf8');
      return JSON.parse(content, (key, value) => {
        // Restore Date objects
        if (key.endsWith('At') && typeof value === 'string') {
          return new Date(value);
        }
        return value;
      });
    } catch {
      return null;
    }
  }

  async listExecutions(workflowId?: string): Promise<WorkflowExecution[]> {
    const dir = this.getExecutionDir();
    try {
      const files = await readdir(dir);
      const executions: WorkflowExecution[] = [];
      for (const file of files) {
        if (file.endsWith('.json')) {
          const exec = await this.loadExecution(file.replace('.json', ''));
          if (exec && (!workflowId || exec.workflowId === workflowId)) {
            executions.push(exec);
          }
        }
      }
      return executions.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    } catch {
      return [];
    }
  }

  async deleteExecution(executionId: string): Promise<boolean> {
    const path = join(this.getExecutionDir(), `${executionId}.json`);
    try {
      await rm(path);
      return true;
    } catch {
      return false;
    }
  }

  // Log streaming storage
  async appendLog(executionId: string, log: StepLog): Promise<void> {
    const path = join(this.getLogsDir(), `${executionId}.jsonl`);
    const line = JSON.stringify(log) + '\n';
    await writeFile(path, line, { flag: 'a' });
  }

  async getLogs(executionId: string, since?: number): Promise<StepLog[]> {
    const path = join(this.getLogsDir(), `${executionId}.jsonl`);
    try {
      const content = await readFile(path, 'utf8');
      const lines = content.split('\n').filter(Boolean);
      const logs = lines.map(line => JSON.parse(line, (key, value) => {
        if (key === 'timestamp' && typeof value === 'string') {
          return new Date(value);
        }
        return value;
      }));
      return since ? logs.filter((_, i) => i >= since) : logs;
    } catch {
      return [];
    }
  }
}

// =============================================================================
// Workflow Engine
// =============================================================================

export class WorkflowEngine extends EventEmitter {
  private storage: WorkflowStorage;
  private agentManager: AgentManager;
  private activeExecutions = new Map<string, {
    execution: WorkflowExecution;
    abortController: AbortController;
    childProcesses: Set<ChildProcess>;
  }>();
  private toolExecutor: any;
  private toolRegistry: any;

  constructor(storage?: WorkflowStorage) {
    super();
    this.storage = storage ?? new WorkflowStorage();
    this.agentManager = new AgentManager();
  }

  async initialize(): Promise<void> {
    await this.storage.initialize();

    // Import tool executor dynamically to avoid circular deps
    try {
      const core = await import('@mroute/core') as any;
      this.toolRegistry = core.toolRegistry;
      this.toolExecutor = core.createToolExecutor;
    } catch {
      console.warn('[WorkflowEngine] Tool executor not available');
    }
  }

  // ===========================================================================
  // Workflow Management
  // ===========================================================================

  async createWorkflow(definition: Omit<WorkflowDefinition, 'id'> & { id?: string }): Promise<WorkflowDefinition> {
    const workflow: WorkflowDefinition = {
      ...definition,
      id: definition.id ?? `wf-${Date.now()}-${randomUUID().slice(0, 8)}`,
    };
    await this.storage.saveWorkflow(workflow);
    return workflow;
  }

  async getWorkflow(workflowId: string): Promise<WorkflowDefinition | null> {
    return this.storage.loadWorkflow(workflowId);
  }

  async listWorkflows(): Promise<WorkflowDefinition[]> {
    return this.storage.listWorkflows();
  }

  async deleteWorkflow(workflowId: string): Promise<boolean> {
    return this.storage.deleteWorkflow(workflowId);
  }

  // ===========================================================================
  // Execution Management
  // ===========================================================================

  async startExecution(
    workflowId: string,
    variables: Record<string, unknown> = {},
    metadata: WorkflowExecution['metadata'] = {}
  ): Promise<WorkflowExecution> {
    const workflow = await this.storage.loadWorkflow(workflowId);
    if (!workflow) {
      throw new Error(`Workflow not found: ${workflowId}`);
    }

    // Merge with default variables
    const mergedVariables: Record<string, unknown> = {};
    for (const v of workflow.variables) {
      mergedVariables[v.name] = variables[v.name] ?? v.default;
      if (v.required && mergedVariables[v.name] === undefined) {
        throw new Error(`Required variable not provided: ${v.name}`);
      }
    }

    // Create execution
    const execution: WorkflowExecution = {
      executionId: `exec-${Date.now()}-${randomUUID().slice(0, 8)}`,
      workflowId,
      workflowName: workflow.name,
      status: 'pending',
      createdAt: new Date(),
      variables: mergedVariables,
      context: {},
      steps: workflow.steps.map(step => ({
        stepId: step.id,
        status: 'pending',
        retryCount: 0,
        logs: [],
      })),
      currentStepIndex: 0,
      progress: 0,
      logs: [],
      metadata,
    };

    await this.storage.saveExecution(execution);
    this.emit('execution:created', execution);

    // Start execution asynchronously
    this.executeWorkflow(execution, workflow).catch(error => {
      console.error('[WorkflowEngine] Execution failed:', error);
    });

    return execution;
  }

  async stopExecution(executionId: string): Promise<boolean> {
    const active = this.activeExecutions.get(executionId);
    if (!active) {
      // Check if execution exists but isn't running
      const execution = await this.storage.loadExecution(executionId);
      if (!execution) return false;
      if (execution.status === 'running') {
        execution.status = 'stopped';
        execution.completedAt = new Date();
        await this.storage.saveExecution(execution);
        return true;
      }
      return false;
    }

    // Abort running execution
    active.abortController.abort();

    // Kill all child processes
    for (const proc of Array.from(active.childProcesses)) {
      try {
        proc.kill('SIGTERM');
        setTimeout(() => {
          if (!proc.killed) {
            proc.kill('SIGKILL');
          }
        }, 5000);
      } catch {
        // Ignore kill errors
      }
    }

    active.execution.status = 'stopped';
    active.execution.completedAt = new Date();
    await this.storage.saveExecution(active.execution);

    this.activeExecutions.delete(executionId);
    this.emit('execution:stopped', active.execution);

    return true;
  }

  async getExecution(executionId: string): Promise<WorkflowExecution | null> {
    // Check active first for latest state
    const active = this.activeExecutions.get(executionId);
    if (active) {
      return active.execution;
    }
    return this.storage.loadExecution(executionId);
  }

  async listExecutions(workflowId?: string): Promise<WorkflowExecution[]> {
    return this.storage.listExecutions(workflowId);
  }

  async getLogs(executionId: string, since?: number): Promise<StepLog[]> {
    return this.storage.getLogs(executionId, since);
  }

  // ===========================================================================
  // Core Execution Logic
  // ===========================================================================

  private async executeWorkflow(execution: WorkflowExecution, workflow: WorkflowDefinition): Promise<void> {
    const abortController = new AbortController();
    const childProcesses = new Set<ChildProcess>();

    this.activeExecutions.set(execution.executionId, {
      execution,
      abortController,
      childProcesses,
    });

    execution.status = 'running';
    execution.startedAt = new Date();
    await this.storage.saveExecution(execution);
    this.emit('execution:started', execution);

    try {
      for (let i = 0; i < workflow.steps.length; i++) {
        if (abortController.signal.aborted) {
          throw new Error('Execution aborted');
        }

        execution.currentStepIndex = i;
        const step = workflow.steps[i];
        const stepExecution = execution.steps[i];

        if (step.enabled === false) {
          stepExecution.status = 'skipped';
          continue;
        }

        // Check condition
        if (step.condition && !this.evaluateCondition(step.condition, execution.context, execution.variables)) {
          stepExecution.status = 'skipped';
          continue;
        }

        // Execute step with retry logic
        let success = false;
        let lastError: Error | null = null;
        const maxRetries = step.maxRetries ?? (step.onError === 'retry' ? 3 : 0);

        for (let attempt = 0; attempt <= maxRetries; attempt++) {
          if (attempt > 0) {
            stepExecution.retryCount = attempt;
            await this.delay(step.retryDelayMs ?? 1000);
            this.addLog(execution, stepExecution, 'info', `Retry attempt ${attempt}/${maxRetries}`);
          }

          try {
            await this.executeStep(step, stepExecution, execution, abortController.signal, childProcesses);
            success = true;
            break;
          } catch (error) {
            lastError = error as Error;
            this.addLog(execution, stepExecution, 'error', `Attempt ${attempt} failed: ${lastError.message}`);
          }
        }

        if (!success) {
          stepExecution.status = 'failed';
          stepExecution.error = {
            message: lastError!.message,
            code: 'STEP_FAILED',
            stack: lastError!.stack,
          };

          // Handle error strategy
          if (step.onError === 'stop' || !step.onError) {
            throw new Error(`Step ${step.id} failed: ${lastError!.message}`);
          } else if (step.onError === 'continue') {
            // Continue to next step
            continue;
          } else if (step.onErrorStepId) {
            // Jump to error handler step
            const errorStepIndex = workflow.steps.findIndex(s => s.id === step.onErrorStepId);
            if (errorStepIndex >= 0) {
              i = errorStepIndex - 1; // -1 because loop will increment
              continue;
            }
          }
        }

        // Update progress
        execution.progress = Math.round(((i + 1) / workflow.steps.length) * 100);
        this.emit('progress', execution.executionId, execution.progress);
        await this.storage.saveExecution(execution);
      }

      execution.status = 'completed';
      execution.completedAt = new Date();
      execution.progress = 100;

    } catch (error) {
      execution.status = 'failed';
      execution.error = {
        message: (error as Error).message,
        stepId: workflow.steps[execution.currentStepIndex]?.id,
        code: 'EXECUTION_FAILED',
      };
      this.emit('execution:failed', execution, error as Error);
    } finally {
      execution.completedAt = new Date();
      await this.storage.saveExecution(execution);
      this.activeExecutions.delete(execution.executionId);

      if (execution.status === 'completed') {
        this.emit('execution:completed', execution);
      }
    }
  }

  private async executeStep(
    step: WorkflowStep,
    stepExecution: StepExecution,
    execution: WorkflowExecution,
    signal: AbortSignal,
    childProcesses: Set<ChildProcess>
  ): Promise<void> {
    stepExecution.status = 'running';
    stepExecution.startedAt = new Date();
    this.emit('step:started', execution.executionId, stepExecution);
    this.addLog(execution, stepExecution, 'info', `Starting step: ${step.name}`);

    try {
      let result: unknown;

      switch (step.type) {
        case 'agent':
          result = await this.executeAgentStep(step, stepExecution, execution, signal, childProcesses);
          break;
        case 'tool':
          result = await this.executeToolStep(step, stepExecution, execution, signal);
          break;
        case 'condition':
          result = await this.executeConditionStep(step, stepExecution, execution);
          break;
        case 'loop':
          result = await this.executeLoopStep(step, stepExecution, execution, signal, childProcesses);
          break;
        case 'parallel':
          result = await this.executeParallelStep(step, stepExecution, execution, signal, childProcesses);
          break;
        case 'wait':
          result = await this.executeWaitStep(step, stepExecution, execution, signal);
          break;
        default:
          throw new Error(`Unknown step type: ${step.type}`);
      }

      // Map outputs to context
      if (step.outputs && result !== undefined) {
        for (const [key, varName] of Object.entries(step.outputs)) {
          const value = this.getNestedValue(result, key);
          if (value !== undefined) {
            execution.context[varName] = value;
          }
        }
      }

      stepExecution.result = result;
      stepExecution.status = 'completed';
      stepExecution.completedAt = new Date();
      stepExecution.durationMs = stepExecution.completedAt.getTime() - stepExecution.startedAt.getTime();

      this.addLog(execution, stepExecution, 'info', `Step completed: ${step.name}`);
      this.emit('step:completed', execution.executionId, stepExecution);

    } catch (error) {
      stepExecution.status = 'failed';
      stepExecution.error = {
        message: (error as Error).message,
        stack: (error as Error).stack,
      };
      this.addLog(execution, stepExecution, 'error', `Step failed: ${step.name} - ${(error as Error).message}`);
      this.emit('step:failed', execution.executionId, stepExecution, error as Error);
      throw error;
    }
  }

  // ===========================================================================
  // Step Type Implementations
  // ===========================================================================

  private async executeAgentStep(
    step: WorkflowStep,
    stepExecution: StepExecution,
    execution: WorkflowExecution,
    signal: AbortSignal,
    childProcesses: Set<ChildProcess>
  ): Promise<unknown> {
    if (!step.agent) {
      throw new Error('Agent step missing agent configuration');
    }

    // Resolve template variables in prompt
    const resolvedPrompt = this.resolveTemplate(step.agent.prompt, execution.context, execution.variables);

    this.addLog(execution, stepExecution, 'info', `Spawning agent: ${step.agent.type || 'custom'}`);

    const spawnRequest: SpawnAgentRequest = {
      name: step.agent.name ?? `${step.name}-agent`,
      type: step.agent.type ?? 'custom',
      mode: step.agent.mode ?? 'sync',
      prompt: resolvedPrompt,
      provider: step.agent.provider,
      model: step.agent.model,
      worktree: step.agent.worktree ? { enabled: true } : undefined,
      env: step.agent.env,
      timeoutMs: step.agent.timeoutMs ?? step.timeoutMs,
      cwd: process.cwd(),
      parentId: undefined,
      remote: undefined,
      tokenBudget: undefined,
    };

    // If async mode, we need to track the agent
    if (step.agent.mode === 'async') {
      const agent = await this.agentManager.spawn(spawnRequest);
      stepExecution.agentId = agent.config.id;

      // Subscribe to agent output
      this.agentManager.subscribeToOutput(agent.config.id, (output) => {
        const level = output.type === 'stderr' || output.type === 'error' ? 'error' : 'info';
        this.addLog(execution, stepExecution, level, output.content, output.type);
      });

      // Wait for agent completion
      return new Promise((resolve, reject) => {
        const checkInterval = setInterval(() => {
          const agentData = this.agentManager.getAgent(agent.config.id);
          if (!agentData) {
            clearInterval(checkInterval);
            reject(new Error('Agent not found'));
            return;
          }

          if (agentData.status === 'completed') {
            clearInterval(checkInterval);
            resolve({
              success: true,
              agentId: agent.config.id,
              output: agentData.output,
              tokenUsage: agentData.tokenUsage,
            });
          } else if (agentData.status === 'failed' || agentData.status === 'killed') {
            clearInterval(checkInterval);
            reject(new Error(agentData.error?.message || 'Agent failed'));
          }
        }, 500);

        signal.addEventListener('abort', () => {
          clearInterval(checkInterval);
          this.agentManager.kill(agent.config.id, true, 'Workflow stopped');
          reject(new Error('Execution aborted'));
        });

        // Timeout
        const timeoutMs = step.agent?.timeoutMs ?? step.timeoutMs ?? 300000;
        setTimeout(() => {
          clearInterval(checkInterval);
          this.agentManager.kill(agent.config.id, true, 'Timeout');
          reject(new Error(`Agent timed out after ${timeoutMs}ms`));
        }, timeoutMs);
      });
    } else {
      // Sync mode - spawn and wait
      const agent = await this.agentManager.spawn(spawnRequest);
      stepExecution.agentId = agent.config.id;

      // Wait for completion by polling
      return new Promise((resolve, reject) => {
        const checkInterval = setInterval(() => {
          const agentData = this.agentManager.getAgent(agent.config.id!);
          if (!agentData) {
            clearInterval(checkInterval);
            reject(new Error('Agent not found'));
            return;
          }

          // Stream output
          const outputs = this.agentManager.getAgentOutput(agent.config.id!);
          const newOutputs = outputs.slice(stepExecution.logs.length);
          for (const output of newOutputs) {
            const level = output.type === 'stderr' || output.type === 'error' ? 'error' : 'info';
            this.addLog(execution, stepExecution, level, output.content, output.type);
          }

          if (agentData.status === 'completed') {
            clearInterval(checkInterval);
            resolve({
              success: true,
              agentId: agent.config.id,
              output: agentData.output,
              result: agentData.output.find(o => o.type === 'result')?.content,
              tokenUsage: agentData.tokenUsage,
            });
          } else if (agentData.status === 'failed' || agentData.status === 'killed') {
            clearInterval(checkInterval);
            reject(new Error(agentData.error?.message || 'Agent execution failed'));
          }
        }, 500);

        signal.addEventListener('abort', () => {
          clearInterval(checkInterval);
          reject(new Error('Execution aborted'));
        });

        // Timeout
        const timeoutMs = step.agent?.timeoutMs ?? step.timeoutMs ?? 300000;
        setTimeout(() => {
          clearInterval(checkInterval);
          reject(new Error(`Agent timed out after ${timeoutMs}ms`));
        }, timeoutMs);
      });
    }
  }

  private async executeToolStep(
    step: WorkflowStep,
    stepExecution: StepExecution,
    execution: WorkflowExecution,
    signal: AbortSignal
  ): Promise<unknown> {
    if (!step.tool) {
      throw new Error('Tool step missing tool configuration');
    }

    if (!this.toolExecutor) {
      throw new Error('Tool executor not available');
    }

    const toolName = step.tool.name;
    const tool = this.toolRegistry?.get(toolName);
    if (!tool) {
      throw new Error(`Tool not found: ${toolName}`);
    }

    // Resolve template variables in input
    const resolvedInput: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(step.tool.input)) {
      if (typeof value === 'string') {
        resolvedInput[key] = this.resolveTemplate(value, execution.context, execution.variables);
      } else {
        resolvedInput[key] = value;
      }
    }

    this.addLog(execution, stepExecution, 'info', `Executing tool: ${toolName}`);

    const executor = this.toolExecutor({
      workspaceRoot: process.cwd(),
      permissions: {
        fileRead: true,
        fileWrite: true,
        fileEdit: true,
        commandExecute: true,
        network: true,
      },
      onProgress: (toolName: string, progress: { stage: string; message: string }) => {
        this.addLog(execution, stepExecution, 'info', `[${toolName}] ${progress.stage}: ${progress.message}`);
      },
    });

    // Execute with timeout and abort support
    const timeoutMs = step.tool.timeoutMs ?? step.timeoutMs ?? 60000;

    return Promise.race([
      executor.execute(toolName, resolvedInput),
      new Promise<never>((_, reject) => {
        const timeout = setTimeout(() => {
          reject(new Error(`Tool execution timed out after ${timeoutMs}ms`));
        }, timeoutMs);

        signal.addEventListener('abort', () => {
          clearTimeout(timeout);
          reject(new Error('Execution aborted'));
        });
      }),
    ]);
  }

  private async executeConditionStep(
    step: WorkflowStep,
    stepExecution: StepExecution,
    execution: WorkflowExecution
  ): Promise<boolean> {
    if (!step.conditionConfig) {
      throw new Error('Condition step missing condition configuration');
    }

    const result = this.evaluateCondition(
      step.conditionConfig.expression,
      execution.context,
      execution.variables
    );

    this.addLog(execution, stepExecution, 'info', `Condition evaluated: ${result}`);

    return result;
  }

  private async executeLoopStep(
    step: WorkflowStep,
    stepExecution: StepExecution,
    execution: WorkflowExecution,
    signal: AbortSignal,
    childProcesses: Set<ChildProcess>
  ): Promise<unknown[]> {
    if (!step.loop) {
      throw new Error('Loop step missing loop configuration');
    }

    // Parse items
    let items: unknown[];
    if (step.loop.items.startsWith('range:')) {
      const [, rangeStr] = step.loop.items.split(':');
      const [start, end] = rangeStr.split(',').map(Number);
      items = Array.from({ length: end - start }, (_, i) => start + i);
    } else {
      const evaluated = this.evaluateExpression(step.loop.items, execution.context, execution.variables);
      items = Array.isArray(evaluated) ? evaluated : [evaluated];
    }

    this.addLog(execution, stepExecution, 'info', `Starting loop with ${items.length} items`);

    const results: unknown[] = [];
    for (let i = 0; i < items.length; i++) {
      if (signal.aborted) {
        throw new Error('Execution aborted');
      }

      const item = items[i];
      execution.context[step.loop.itemVar] = item;
      execution.context[`${step.loop.itemVar}Index`] = i;

      this.addLog(execution, stepExecution, 'info', `Loop iteration ${i + 1}/${items.length}`);

      for (const subStep of step.loop.steps) {
        const subStepExecution: StepExecution = {
          stepId: `${step.id}-${subStep.id}-${i}`,
          status: 'pending',
          retryCount: 0,
          logs: [],
        };
        stepExecution.logs.push(...subStepExecution.logs);

        await this.executeStep(subStep, subStepExecution, execution, signal, childProcesses);
        results.push(subStepExecution.result);
      }
    }

    return results;
  }

  private async executeParallelStep(
    step: WorkflowStep,
    stepExecution: StepExecution,
    execution: WorkflowExecution,
    signal: AbortSignal,
    childProcesses: Set<ChildProcess>
  ): Promise<unknown[]> {
    if (!step.parallel) {
      throw new Error('Parallel step missing parallel configuration');
    }

    const maxConcurrency = step.parallel.maxConcurrency ?? Infinity;
    const steps = step.parallel.steps;

    this.addLog(execution, stepExecution, 'info', `Starting parallel execution of ${steps.length} steps (concurrency: ${maxConcurrency})`);

    const results: unknown[] = new Array(steps.length);
    const executing: Promise<void>[] = [];

    for (let i = 0; i < steps.length; i++) {
      if (signal.aborted) {
        throw new Error('Execution aborted');
      }

      const promise = (async (index: number) => {
        const subStep = steps[index];
        const subStepExecution: StepExecution = {
          stepId: `${step.id}-${subStep.id}`,
          status: 'pending',
          retryCount: 0,
          logs: [],
        };

        try {
          await this.executeStep(subStep, subStepExecution, execution, signal, childProcesses);
          results[index] = subStepExecution.result;
        } catch (error) {
          results[index] = { error: (error as Error).message };
          throw error;
        }
      })(i);

      executing.push(promise);

      if (executing.length >= maxConcurrency) {
        await Promise.race(executing);
        executing.splice(executing.findIndex(p => p === promise), 1);
      }
    }

    await Promise.all(executing);

    return results;
  }

  private async executeWaitStep(
    step: WorkflowStep,
    stepExecution: StepExecution,
    execution: WorkflowExecution,
    signal: AbortSignal
  ): Promise<void> {
    if (!step.wait) {
      throw new Error('Wait step missing wait configuration');
    }

    const durationMs = step.wait.durationMs;
    this.addLog(execution, stepExecution, 'info', `Waiting for ${durationMs}ms`);

    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        resolve();
      }, durationMs);

      signal.addEventListener('abort', () => {
        clearTimeout(timeout);
        reject(new Error('Execution aborted'));
      });
    });
  }

  // ===========================================================================
  // Helpers
  // ===========================================================================

  private evaluateCondition(expression: string, context: Record<string, unknown>, variables: Record<string, unknown>): boolean {
    try {
      // Create a safe evaluation context
      const fn = new Function('context', 'vars', `
        with(context) {
          with(vars) {
            return !!(${expression});
          }
        }
      `);
      return fn(context, variables);
    } catch (error) {
      console.error('Condition evaluation error:', error);
      return false;
    }
  }

  private evaluateExpression(expression: string, context: Record<string, unknown>, variables: Record<string, unknown>): unknown {
    try {
      const fn = new Function('context', 'vars', `
        with(context) {
          with(vars) {
            return ${expression};
          }
        }
      `);
      return fn(context, variables);
    } catch (error) {
      console.error('Expression evaluation error:', error);
      return undefined;
    }
  }

  private resolveTemplate(template: string, context: Record<string, unknown>, variables: Record<string, unknown>): string {
    return template.replace(/\{\{\s*(.+?)\s*\}\}/g, (match, key) => {
      const value = this.getNestedValue(context, key) ?? this.getNestedValue(variables, key);
      return value !== undefined ? String(value) : match;
    });
  }

  private getNestedValue(obj: unknown, path: string): unknown {
    const keys = path.split('.');
    let value: unknown = obj;
    for (const key of keys) {
      if (value && typeof value === 'object' && !Array.isArray(value)) {
        value = (value as Record<string, unknown>)[key];
      } else {
        return undefined;
      }
    }
    return value;
  }

  private addLog(
    execution: WorkflowExecution,
    stepExecution: StepExecution,
    level: StepLog['level'],
    message: string,
    source: StepLog['source'] = 'system'
  ): void {
    const log: StepLog = {
      timestamp: new Date(),
      level,
      message,
      source,
    };

    stepExecution.logs.push(log);
    execution.logs.push({ ...log, stepId: stepExecution.stepId });

    // Persist log
    this.storage.appendLog(execution.executionId, { ...log, stepId: stepExecution.stepId }).catch(() => {});

    // Emit event
    this.emit('step:log', execution.executionId, stepExecution.stepId, log);
  }

  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  // ===========================================================================
  // Cleanup
  // ===========================================================================

  async dispose(): Promise<void> {
    // Stop all active executions
    const stopPromises = Array.from(this.activeExecutions.keys()).map(id => this.stopExecution(id));
    await Promise.all(stopPromises);

    // Dispose agent manager
    await this.agentManager.dispose();
  }
}

// =============================================================================
// Singleton Instance
// =============================================================================

let globalWorkflowEngine: WorkflowEngine | null = null;

export async function getWorkflowEngine(): Promise<WorkflowEngine> {
  if (!globalWorkflowEngine) {
    globalWorkflowEngine = new WorkflowEngine();
    await globalWorkflowEngine.initialize();
  }
  return globalWorkflowEngine;
}

export function resetWorkflowEngine(): void {
  globalWorkflowEngine = null;
}
