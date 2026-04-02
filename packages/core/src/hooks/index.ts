/**
 * Hooks Automation System - Main Entry Point
 *
 * Central orchestration system for all hooks with support for:
 * - Pre-task and Post-task hooks
 * - Session management hooks
 * - Git integration hooks
 * - Memory coordination hooks
 * - Neural pattern training
 * - MCP integration hooks
 *
 * Provides a unified interface for hook registration, execution,
 * and lifecycle management with comprehensive automation capabilities.
 */

import type {
  HookType,
  HookRegistration,
  HookContext,
  HookPayload,
  HookResult,
  HooksAutomationConfig,
  HookMetrics,
  HookEvent,
  HookEventListener,
  SessionPayload,
  NeuralPayload,
  GitPayload,
  MemoryPayload,
  NotifyPayload,
  McpPayload,
  RoutePayload,
  PreTaskPayload,
  PostTaskPayload
} from './types.js';

import { PreTaskHookManager } from './pre-task.js';
import { PostTaskHookManager } from './post-task.js';
import { SessionHookManager } from './session.js';
import { GitHookManager } from './git.js';
import { MemoryHookManager } from './memory.js';
import { NeuralHookManager } from './neural.js';
import { McpHookManager } from './mcp.js';

export interface HooksAutomationOptions {
  config?: Partial<HooksAutomationConfig>;
  preTask?: Partial<ConstructorParameters<typeof PreTaskHookManager>[0]>;
  postTask?: Partial<ConstructorParameters<typeof PostTaskHookManager>[0]>;
  session?: Partial<ConstructorParameters<typeof SessionHookManager>[0]>;
  git?: Partial<ConstructorParameters<typeof GitHookManager>[0]>;
  memory?: Partial<ConstructorParameters<typeof MemoryHookManager>[0]>;
  neural?: Partial<ConstructorParameters<typeof NeuralHookManager>[0]>;
  mcp?: Partial<ConstructorParameters<typeof McpHookManager>[0]>;
}

/**
 * Main HooksAutomation class - Central orchestration system
 */
export class HooksAutomation {
  private config: HooksAutomationConfig;
  private preTaskManager: PreTaskHookManager;
  private postTaskManager: PostTaskHookManager;
  private sessionManager: SessionHookManager;
  private gitManager: GitHookManager;
  private memoryManager: MemoryHookManager;
  private neuralManager: NeuralHookManager;
  private mcpManager: McpHookManager;

  // Event system
  private eventListeners: Map<HookType, Set<HookEventListener>> = new Map();
  private globalListeners: Set<HookEventListener> = new Set();

  // Hook registry
  private customHooks: Map<string, HookRegistration> = new Map();

  // Metrics
  private metrics: HookMetrics = {
    totalExecutions: 0,
    successfulExecutions: 0,
    failedExecutions: 0,
    avgExecutionTime: 0,
    cacheHitRate: 0,
    hookTypeMetrics: {}
  };

  constructor(options: HooksAutomationOptions = {}) {
    // Initialize configuration
    this.config = {
      enabled: true,
      debug: false,
      timeout: 30000,
      maxConcurrentHooks: 10,
      defaultThrottleMs: 1000,
      defaultDebounceMs: 500,
      enableMetrics: true,
      enablePersistence: true,
      logLevel: 'info',
      hooks: {},
      ...options.config
    };

    // Initialize all hook managers
    this.preTaskManager = new PreTaskHookManager({
      enabled: true,
      ...options.preTask,
      ...this.config.hooks?.preTask
    });

    this.postTaskManager = new PostTaskHookManager({
      enabled: true,
      ...options.postTask,
      ...this.config.hooks?.postTask
    });

    this.sessionManager = new SessionHookManager({
      enabled: true,
      ...options.session,
      ...this.config.hooks?.session
    });

    this.gitManager = new GitHookManager({
      enabled: true,
      ...options.git,
      ...this.config.hooks?.git
    });

    this.memoryManager = new MemoryHookManager({
      enabled: true,
      ...options.memory,
      ...this.config.hooks?.memory
    });

    this.neuralManager = new NeuralHookManager({
      enabled: true,
      ...options.neural,
      ...this.config.hooks?.neural
    });

    this.mcpManager = new McpHookManager({
      enabled: true,
      ...options.mcp,
      ...this.config.hooks?.mcp
    });
  }

  /**
   * Execute a hook with the specified type and payload
   */
  async execute(type: HookType, payload: HookPayload): Promise<HookResult> {
    if (!this.config.enabled) {
      return { continue: true, reason: 'Hooks automation disabled' };
    }

    const startTime = Date.now();
    const context = this.createHookContext();
    const eventId = this.generateEventId();

    // Emit pre-execution event
    await this.emitEvent({
      id: eventId,
      type,
      timestamp: startTime,
      correlationId: context.correlationId,
      payload
    });

    let result: HookResult;

    try {
      // Route to appropriate manager
      switch (type) {
        case 'pre-task':
          result = await this.preTaskManager.execute(payload as Extract<HookPayload, { type: 'pre-task' }>, context);
          break;
        case 'post-task':
          result = await this.postTaskManager.execute(payload as Extract<HookPayload, { type: 'post-task' }>, context);
          break;
        case 'pre-edit':
          result = await this.executePreEdit(payload as Extract<HookPayload, { type: 'pre-edit' }>, context);
          break;
        case 'post-edit':
          result = await this.executePostEdit(payload as Extract<HookPayload, { type: 'post-edit' }>, context);
          break;
        case 'pre-command':
          result = await this.executePreCommand(payload as Extract<HookPayload, { type: 'pre-command' }>, context);
          break;
        case 'post-command':
          result = await this.executePostCommand(payload as Extract<HookPayload, { type: 'post-command' }>, context);
          break;
        case 'session-start':
        case 'session-end':
        case 'session-restore':
          result = await this.sessionManager.execute(payload as Extract<HookPayload, { type: 'session-start' | 'session-end' | 'session-restore' }>, context);
          break;
        case 'git-pre-commit':
        case 'git-post-commit':
        case 'git-pre-push':
        case 'git-post-merge':
          result = await this.gitManager.execute(payload as Extract<HookPayload, { type: 'git-pre-commit' | 'git-post-commit' | 'git-pre-push' | 'git-post-merge' }>, context);
          break;
        case 'memory-write':
        case 'memory-read':
        case 'memory-sync':
          result = await this.memoryManager.execute(payload as Extract<HookPayload, { type: 'memory-write' | 'memory-read' | 'memory-sync' }>, context);
          break;
        case 'neural-train':
        case 'neural-predict':
        case 'neural-adapt':
          result = await this.neuralManager.execute(payload as Extract<HookPayload, { type: 'neural-train' | 'neural-predict' | 'neural-adapt' }>, context);
          break;
        case 'mcp-initialized':
        case 'agent-spawned':
        case 'task-orchestrated':
          result = await this.mcpManager.execute(payload as Extract<HookPayload, { type: 'mcp-initialized' | 'agent-spawned' | 'task-orchestrated' }>, context);
          break;
        case 'notify':
          result = await this.executeNotify(payload as Extract<HookPayload, { type: 'notify' }>, context);
          break;
        case 'route':
          result = await this.executeRoute(payload as Extract<HookPayload, { type: 'route' }>, context);
          break;
        default:
          result = await this.executeCustomHook(type, payload, context);
      }

      // Update metrics
      this.updateMetrics(type, startTime, true);

    } catch (error) {
      result = {
        continue: false,
        reason: `Hook execution failed: ${error instanceof Error ? error.message : String(error)}`
      };

      this.updateMetrics(type, startTime, false);
    }

    // Emit post-execution event
    await this.emitEvent({
      id: eventId,
      type,
      timestamp: Date.now(),
      correlationId: context.correlationId,
      payload,
      result,
      duration: Date.now() - startTime
    });

    return result;
  }

  /**
   * Register a custom hook
   */
  registerHook(registration: HookRegistration): void {
    this.customHooks.set(registration.id, registration);

    if (this.config.debug) {
      console.log(`[HooksAutomation] Registered hook: ${registration.id} (${registration.type})`);
    }
  }

  /**
   * Unregister a custom hook
   */
  unregisterHook(id: string): boolean {
    return this.customHooks.delete(id);
  }

  /**
   * Add event listener for specific hook type
   */
  on(type: HookType, listener: HookEventListener): () => void {
    if (!this.eventListeners.has(type)) {
      this.eventListeners.set(type, new Set());
    }
    const listeners = this.eventListeners.get(type);
    if (listeners) {
      listeners.add(listener);
    }

    // Return unsubscribe function
    return () => {
      this.eventListeners.get(type)?.delete(listener);
    };
  }

  /**
   * Add global event listener
   */
  onAny(listener: HookEventListener): () => void {
    this.globalListeners.add(listener);

    return () => {
      this.globalListeners.delete(listener);
    };
  }

  /**
   * Execute pre-task hook (convenience method)
   */
  async preTask(description: string, options: Partial<Extract<HookPayload, { type: 'pre-task' }>> = {}): Promise<HookResult> {
    return this.execute('pre-task', {
      type: 'pre-task',
      description,
      ...options
    } as HookPayload);
  }

  /**
   * Execute post-task hook (convenience method)
   */
  async postTask(taskId: string, success: boolean, options: Partial<Extract<HookPayload, { type: 'post-task' }>> = {}): Promise<HookResult> {
    return this.execute('post-task', {
      type: 'post-task',
      taskId,
      success,
      duration: options.duration || 0,
      ...options
    } as HookPayload);
  }

  /**
   * Execute session start hook (convenience method)
   */
  async sessionStart(sessionId: string, options: Partial<Omit<SessionPayload, 'type' | 'sessionId'>> = {}): Promise<HookResult> {
    return this.execute('session-start', {
      type: 'session-start',
      sessionId,
      ...options
    } as HookPayload);
  }

  /**
   * Execute session end hook (convenience method)
   */
  async sessionEnd(sessionId: string, options: Partial<Omit<SessionPayload, 'type' | 'sessionId'>> = {}): Promise<HookResult> {
    return this.execute('session-end', {
      type: 'session-end',
      sessionId,
      ...options
    } as HookPayload);
  }

  /**
   * Execute git pre-commit hook (convenience method)
   */
  async gitPreCommit(files: string[], options: Partial<Omit<GitPayload, 'type' | 'operation' | 'files'>> = {}): Promise<HookResult> {
    return this.execute('git-pre-commit', {
      type: 'git-pre-commit',
      operation: 'pre-commit',
      repository: (options as GitPayload).repository || '.',
      branch: (options as GitPayload).branch || 'main',
      files,
      ...options
    } as HookPayload);
  }

  /**
   * Store value in memory (convenience method)
   */
  async memoryStore(key: string, value: unknown, namespace?: string, options: Partial<Omit<MemoryPayload, 'type' | 'operation' | 'key' | 'value' | 'namespace'>> = {}): Promise<HookResult> {
    return this.execute('memory-write', {
      type: 'memory-write',
      operation: 'store',
      key,
      value,
      namespace: namespace || 'default',
      ...options
    } as HookPayload);
  }

  /**
   * Retrieve value from memory (convenience method)
   */
  async memoryRetrieve(key: string, namespace?: string): Promise<HookResult> {
    return this.execute('memory-read', {
      type: 'memory-read',
      operation: 'retrieve',
      key,
      namespace: namespace || 'default'
    } as HookPayload);
  }

  /**
   * Train neural patterns (convenience method)
   */
  async neuralTrain(patterns: NeuralPattern[], options: Partial<Omit<NeuralPayload, 'type' | 'operation' | 'patterns'>> = {}): Promise<HookResult> {
    return this.execute('neural-train', {
      type: 'neural-train',
      operation: 'train',
      modelId: (options as NeuralPayload).modelId || 'default',
      patterns,
      ...options
    } as HookPayload);
  }

  /**
   * Initialize MCP server (convenience method)
   */
  async mcpInitialize(serverName: string, tools: string[], options: Partial<Omit<McpPayload, 'type' | 'serverName' | 'tools'>> = {}): Promise<HookResult> {
    return this.execute('mcp-initialized', {
      type: 'mcp-initialized',
      serverName,
      tools,
      ...options
    } as HookPayload);
  }

  /**
   * Spawn agent (convenience method)
   */
  async spawnAgent(agentType: string, agentId?: string, options: Partial<Omit<McpPayload, 'type' | 'agentType' | 'agentId'>> = {}): Promise<HookResult> {
    return this.execute('agent-spawned', {
      type: 'agent-spawned',
      agentType,
      agentId: agentId || `agent-${Date.now()}`,
      ...options
    } as HookPayload);
  }

  /**
   * Send notification (convenience method)
   */
  async notify(message: string, level: 'info' | 'warning' | 'error' | 'success' = 'info', options: Partial<Omit<NotifyPayload, 'type' | 'message' | 'level'>> = {}): Promise<HookResult> {
    return this.execute('notify', {
      type: 'notify',
      message,
      level,
      ...options
    } as HookPayload);
  }

  /**
   * Get hook metrics
   */
  getMetrics(): HookMetrics {
    return { ...this.metrics };
  }

  /**
   * Get manager instances for direct access
   */
  get managers() {
    return {
      preTask: this.preTaskManager,
      postTask: this.postTaskManager,
      session: this.sessionManager,
      git: this.gitManager,
      memory: this.memoryManager,
      neural: this.neuralManager,
      mcp: this.mcpManager
    };
  }

  /**
   * Get current configuration
   */
  getConfig(): HooksAutomationConfig {
    return { ...this.config };
  }

  /**
   * Update configuration
   */
  updateConfig(config: Partial<HooksAutomationConfig>): void {
    this.config = { ...this.config, ...config };
  }

  /**
   * Create hook context
   */
  private createHookContext(): HookContext {
    return {
      sessionId: this.generateSessionId(),
      timestamp: Date.now(),
      correlationId: this.generateCorrelationId(),
      metadata: {},
      memory: {
        namespace: 'default',
        provider: 'memory',
        cache: new Map()
      },
      performance: {
        metrics: new Map(),
        bottlenecks: [],
        optimizations: []
      }
    };
  }

  /**
   * Execute custom hook
   */
  private async executeCustomHook(
    type: HookType,
    payload: HookPayload,
    context: HookContext
  ): Promise<HookResult> {
    const hooks = Array.from(this.customHooks.values())
      .filter(h => h.type === type)
      .sort((a, b) => b.priority - a.priority);

    for (const hook of hooks) {
      const result = await hook.handler(payload, context);
      if (!result.continue) {
        return result;
      }
    }

    return { continue: true, reason: 'No custom hooks registered' };
  }

  /**
   * Execute pre-edit hook
   */
  private async executePreEdit(
    payload: Extract<HookPayload, { type: 'pre-edit' }>,
    context: HookContext
  ): Promise<HookResult> {
    // Pre-edit uses pre-task analysis for file validation
    const analysis = await this.preTaskManager.execute({
      type: 'pre-task',
      description: `Edit file: ${payload.filePath}`,
      autoSpawnAgents: payload.autoAssignAgent
    }, context);

    return {
      continue: analysis.continue,
      reason: analysis.reason,
      metadata: {
        filePath: payload.filePath,
        analysis: analysis.metadata
      }
    };
  }

  /**
   * Execute post-edit hook
   */
  private async executePostEdit(
    payload: Extract<HookPayload, { type: 'post-edit' }>,
    context: HookContext
  ): Promise<HookResult> {
    const sideEffects: NonNullable<HookResult['sideEffects']> = [];

    // Auto-format if enabled
    if (payload.autoFormat) {
      sideEffects.push({
        type: 'log',
        action: 'format',
        data: { file: payload.filePath }
      });
    }

    // Store in memory if key provided
    if (payload.memoryKey) {
      sideEffects.push({
        type: 'memory',
        action: 'store',
        data: {
          key: payload.memoryKey,
          value: {
            file: payload.filePath,
            changes: payload.changes,
            timestamp: Date.now()
          },
          namespace: context.memory.namespace
        }
      });
    }

    // Train patterns if enabled
    if (payload.trainPatterns) {
      sideEffects.push({
        type: 'neural',
        action: 'train',
        data: { source: 'edit', file: payload.filePath }
      });
    }

    return {
      continue: true,
      reason: 'Post-edit processing complete',
      sideEffects
    };
  }

  /**
   * Execute pre-command hook
   */
  private async executePreCommand(
    payload: Extract<HookPayload, { type: 'pre-command' }>,
    context: HookContext
  ): Promise<HookResult> {
    const issues: string[] = [];

    // Check safety if enabled
    if (payload.checkSafety) {
      const dangerousPatterns = [
        /rm\s+-rf\s+\/[^\s]/,
        />\s*\/[^\s]/,
        /dd\s+if=.*of=\/dev/,
        /mkfs\./,
        /:(){ :|:& };:/
      ];

      for (const pattern of dangerousPatterns) {
        if (pattern.test(payload.command)) {
          issues.push(`Potentially dangerous command detected: ${payload.command}`);
        }
      }
    }

    if (issues.length > 0 && payload.requireConfirmation) {
      return {
        continue: false,
        reason: 'Command requires confirmation',
        warnings: issues
      };
    }

    return {
      continue: true,
      reason: 'Pre-command checks passed',
      warnings: issues.length > 0 ? issues : undefined
    };
  }

  /**
   * Execute post-command hook
   */
  private async executePostCommand(
    payload: Extract<HookPayload, { type: 'post-command' }>,
    context: HookContext
  ): Promise<HookResult> {
    const sideEffects: NonNullable<HookResult['sideEffects']> = [];

    // Log output if enabled
    if (payload.logOutput && payload.output) {
      sideEffects.push({
        type: 'log',
        action: 'command_output',
        data: { command: payload.command, output: payload.output }
      });
    }

    // Update metrics if enabled
    if (payload.updateMetrics) {
      sideEffects.push({
        type: 'metric',
        action: 'record',
        data: {
          name: 'command_execution',
          value: payload.exitCode === 0 ? 1 : 0,
          tags: ['bash', payload.exitCode === 0 ? 'success' : 'failure']
        }
      });
    }

    // Store result if enabled
    if (payload.storeResult) {
      sideEffects.push({
        type: 'memory',
        action: 'store',
        data: {
          key: `command/${Date.now()}`,
          value: {
            command: payload.command,
            exitCode: payload.exitCode,
            output: payload.output
          },
          namespace: context.memory.namespace,
          ttl: 3600000
        }
      });
    }

    return {
      continue: true,
      reason: 'Post-command processing complete',
      sideEffects
    };
  }

  /**
   * Execute notify hook
   */
  private async executeNotify(
    payload: Extract<HookPayload, { type: 'notify' }>,
    context: HookContext
  ): Promise<HookResult> {
    // In real implementation, would send to notification system
    console.log(`[${payload.level.toUpperCase()}] ${payload.message}`);

    return {
      continue: true,
      reason: 'Notification sent',
      metadata: {
        level: payload.level,
        broadcast: payload.broadcast,
        swarmStatus: payload.swarmStatus
      }
    };
  }

  /**
   * Execute route hook
   */
  private async executeRoute(
    payload: Extract<HookPayload, { type: 'route' }>,
    context: HookContext
  ): Promise<HookResult> {
    // Analyze and route to appropriate agents
    const recommendations = this.generateRoutingRecommendations(payload);

    return {
      continue: true,
      reason: 'Routing analysis complete',
      metadata: {
        task: payload.task,
        complexity: payload.complexity,
        recommendedAgents: payload.agentTypes,
        estimatedMinutes: payload.estimatedMinutes,
        recommendedTopology: payload.recommendedTopology
      }
    };
  }

  /**
   * Generate routing recommendations
   */
  private generateRoutingRecommendations(payload: Extract<HookPayload, { type: 'route' }>): unknown {
    return {
      agents: payload.agentTypes,
      topology: payload.recommendedTopology || 'hierarchical',
      priority: this.mapComplexityToPriority(payload.complexity)
    };
  }

  /**
   * Map complexity to priority
   */
  private mapComplexityToPriority(complexity: string): TaskOrchestration['priority'] {
    switch (complexity) {
      case 'critical': return 'critical';
      case 'high': return 'high';
      case 'medium': return 'medium';
      default: return 'low';
    }
  }

  /**
   * Emit hook event
   */
  private async emitEvent(event: HookEvent): Promise<void> {
    // Type-specific listeners
    const typeListeners = this.eventListeners.get(event.type);
    if (typeListeners) {
      for (const listener of Array.from(typeListeners)) {
        try {
          await listener(event);
        } catch (error) {
          console.error(`[HooksAutomation] Event listener error: ${error}`);
        }
      }
    }

    // Global listeners
    for (const listener of Array.from(this.globalListeners)) {
      try {
        await listener(event);
      } catch (error) {
        console.error(`[HooksAutomation] Global event listener error: ${error}`);
      }
    }
  }

  /**
   * Update metrics
   */
  private updateMetrics(type: HookType, startTime: number, success: boolean): void {
    if (!this.config.enableMetrics) return;

    this.metrics.totalExecutions++;
    if (success) {
      this.metrics.successfulExecutions++;
    } else {
      this.metrics.failedExecutions++;
    }

    // Update average execution time
    const duration = Date.now() - startTime;
    this.metrics.avgExecutionTime =
      (this.metrics.avgExecutionTime * (this.metrics.totalExecutions - 1) + duration) /
      this.metrics.totalExecutions;

    // Update hook type metrics
    if (!this.metrics.hookTypeMetrics[type]) {
      this.metrics.hookTypeMetrics[type] = {
        executions: 0,
        avgDuration: 0,
        errorRate: 0,
        lastExecuted: 0
      };
    }

    const typeMetrics = this.metrics.hookTypeMetrics[type];
    if (typeMetrics) {
      typeMetrics.executions++;
      typeMetrics.avgDuration =
        (typeMetrics.avgDuration * (typeMetrics.executions - 1) + duration) /
        typeMetrics.executions;
      typeMetrics.errorRate = success ? typeMetrics.errorRate : typeMetrics.errorRate + 1 / typeMetrics.executions;
      typeMetrics.lastExecuted = Date.now();
    }
  }

  /**
   * Generate unique event ID
   */
  private generateEventId(): string {
    return `evt-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  }

  /**
   * Generate session ID
   */
  private generateSessionId(): string {
    return `session-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  }

  /**
   * Generate correlation ID
   */
  private generateCorrelationId(): string {
    return `corr-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  }
}

import type { TaskOrchestration } from './mcp.js';
import type { NeuralPattern } from './types.js';

// Re-export all types and managers
export * from './types.js';
export { PreTaskHookManager } from './pre-task.js';
export { PostTaskHookManager } from './post-task.js';
export { SessionHookManager } from './session.js';
export { GitHookManager } from './git.js';
export { MemoryHookManager } from './memory.js';
export { NeuralHookManager } from './neural.js';
export { McpHookManager } from './mcp.js';

// Default export
export default HooksAutomation;
