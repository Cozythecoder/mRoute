/**
 * Session Hooks - Session Management and State Persistence
 *
 * Handles session initialization, state persistence, restoration,
 * and cleanup with comprehensive metrics tracking.
 */

import type {
  HookContext,
  HookResult,
  SessionPayload,
  SessionHookConfig,
  SideEffect,
  SessionState,
  SessionMetrics,
  TaskRecord
} from './types.js';

export interface SessionContext {
  sessionId: string;
  startTime: number;
  tasks: TaskRecord[];
  decisions: Array<{
    timestamp: number;
    context: string;
    decision: string;
    reasoning: string;
  }>;
  filesOpen: string[];
  currentTask?: string;
}

interface SessionMetadata {
  sessionId: string;
  timestamp: number;
  restoredFrom?: string;
  [key: string]: unknown;
}

export class SessionHookManager {
  private config: SessionHookConfig;
  private activeSessions: Map<string, SessionContext> = new Map();
  private persistedStates: Map<string, SessionState> = new Map();

  constructor(config: SessionHookConfig) {
    this.config = {
      autoSave: true,
      autoRestore: true,
      exportMetrics: true,
      generateSummary: true,
      cleanupTemp: true,
      persistencePath: './.mroute/sessions',
      ...config
    };
  }

  /**
   * Execute session hook based on type
   */
  async execute(payload: SessionPayload, context: HookContext): Promise<HookResult> {
    if (!this.config.enabled) {
      return { continue: true, reason: 'Session hooks disabled' };
    }

    switch (payload.type) {
      case 'session-start':
        return this.handleSessionStart(payload, context);
      case 'session-end':
        return this.handleSessionEnd(payload, context);
      case 'session-restore':
        return this.handleSessionRestore(payload, context);
      default:
        return { continue: false, reason: `Unknown session hook type: ${payload.type}` };
    }
  }

  /**
   * Handle session start
   */
  private async handleSessionStart(
    payload: SessionPayload,
    context: HookContext
  ): Promise<HookResult> {
    const startTime = Date.now();
    const sideEffects: SideEffect[] = [];
    const metadata: SessionMetadata = {
      sessionId: payload.sessionId,
      timestamp: startTime
    };

    // Check if we should restore from previous session
    let previousContext: SessionContext | undefined;
    if (this.config.autoRestore && payload.previousSessionId) {
      previousContext = await this.restoreSessionContext(payload.previousSessionId);
      metadata.restoredFrom = payload.previousSessionId;
    }

    // Create new session context
    const sessionContext: SessionContext = {
      sessionId: payload.sessionId,
      startTime,
      tasks: previousContext?.tasks || [],
      decisions: previousContext?.decisions || [],
      filesOpen: previousContext?.filesOpen || [],
      currentTask: undefined
    };

    this.activeSessions.set(payload.sessionId, sessionContext);

    // Initialize agents if requested
    if (payload.initAgents) {
      sideEffects.push({
        type: 'mcp',
        action: 'agent_spawn',
        data: { sessionId: payload.sessionId, types: ['coordinator'] }
      });
    }

    // Store session initialization
    sideEffects.push({
      type: 'memory',
      action: 'store',
      data: {
        key: `session/${payload.sessionId}/start`,
        value: {
          sessionId: payload.sessionId,
          startTime,
          restoredFrom: payload.previousSessionId,
          metadata
        },
        namespace: context.memory.namespace,
        ttl: 86400000 // 24 hours
      }
    });

    return {
      continue: true,
      reason: 'Session started',
      metadata: {
        ...metadata,
        duration: Date.now() - startTime,
        restored: !!previousContext
      },
      sideEffects
    };
  }

  /**
   * Handle session end
   */
  private async handleSessionEnd(
    payload: SessionPayload,
    context: HookContext
  ): Promise<HookResult> {
    const startTime = Date.now();
    const sideEffects: SideEffect[] = [];
    const sessionContext = this.activeSessions.get(payload.sessionId);

    if (!sessionContext) {
      return {
        continue: true,
        reason: 'Session not found',
        warnings: [`No active session found for ID: ${payload.sessionId}`]
      };
    }

    // Calculate session duration and metrics
    const duration = Date.now() - sessionContext.startTime;
    const metrics = this.calculateMetrics(sessionContext);

    // Save state if configured
    let saved = false;
    if (this.config.autoSave || payload.saveState) {
      saved = await this.saveSessionState(payload.sessionId, sessionContext, metrics);
    }

    // Export metrics if configured
    let metricsExported = false;
    if (this.config.exportMetrics || payload.exportMetrics) {
      metricsExported = await this.exportMetrics(payload.sessionId, metrics);
      sideEffects.push({
        type: 'metric',
        action: 'export',
        data: { sessionId: payload.sessionId, metrics }
      });
    }

    // Generate summary if configured
    let summaryPath: string | undefined;
    if (this.config.generateSummary || payload.generateSummary) {
      summaryPath = await this.generateSummary(payload.sessionId, sessionContext, metrics);
    }

    // Cleanup temp files if configured
    let cleanedUp = false;
    if (this.config.cleanupTemp || payload.cleanupTemp) {
      cleanedUp = await this.cleanupTempFiles(payload.sessionId);
    }

    // Store session end
    sideEffects.push({
      type: 'memory',
      action: 'store',
      data: {
        key: `session/${payload.sessionId}/end`,
        value: {
          sessionId: payload.sessionId,
          duration,
          saved,
          metrics,
          summaryPath,
          cleanedUp,
          endedAt: Date.now()
        },
        namespace: context.memory.namespace,
        ttl: 604800000 // 7 days
      }
    });

    // Remove from active sessions
    this.activeSessions.delete(payload.sessionId);

    return {
      continue: true,
      reason: 'Session ended',
      metadata: {
        sessionId: payload.sessionId,
        duration,
        saved,
        metricsExported,
        summaryPath,
        cleanedUp,
        hookDuration: Date.now() - startTime
      },
      sideEffects
    };
  }

  /**
   * Handle session restore
   */
  private async handleSessionRestore(
    payload: SessionPayload,
    context: HookContext
  ): Promise<HookResult> {
    const startTime = Date.now();
    const sideEffects: SideEffect[] = [];

    // Restore session state
    const restoredState = await this.restoreSessionState(payload.sessionId);

    if (!restoredState) {
      return {
        continue: true,
        reason: 'No saved session found',
        warnings: [`Could not restore session: ${payload.sessionId}`]
      };
    }

    // Restore memory if configured
    let memoryRestored = false;
    if (this.config.autoRestore || payload.restoreMemory) {
      memoryRestored = await this.restoreMemory(payload.sessionId);
    }

    // Restore agents if configured
    let agentsRestored = 0;
    if (payload.restoreAgents) {
      agentsRestored = await this.restoreAgents(restoredState);
      sideEffects.push({
        type: 'mcp',
        action: 'agent_restore',
        data: { sessionId: payload.sessionId, count: agentsRestored }
      });
    }

    // Recreate session context
    const sessionContext: SessionContext = {
      sessionId: payload.sessionId,
      startTime: Date.now(),
      tasks: restoredState.tasks,
      decisions: [],
      filesOpen: [],
      currentTask: undefined
    };

    this.activeSessions.set(payload.sessionId, sessionContext);

    // Store restore event
    sideEffects.push({
      type: 'memory',
      action: 'store',
      data: {
        key: `session/${payload.sessionId}/restore`,
        value: {
          sessionId: payload.sessionId,
          restoredAt: Date.now(),
          memoryRestored,
          agentsRestored
        },
        namespace: context.memory.namespace,
        ttl: 86400000
      }
    });

    return {
      continue: true,
      reason: 'Session restored',
      metadata: {
        sessionId: payload.sessionId,
        duration: Date.now() - startTime,
        memoryRestored,
        agentsRestored,
        tasksRestored: restoredState.tasks.length
      },
      sideEffects
    };
  }

  /**
   * Calculate session metrics
   */
  private calculateMetrics(session: SessionContext): SessionMetrics {
    const tasksCompleted = session.tasks.filter(t => t.success).length;
    const tasksFailed = session.tasks.filter(t => t.success === false).length;

    const totalTaskDuration = session.tasks.reduce((sum, t) => {
      if (t.completedAt && t.startedAt) {
        return sum + (t.completedAt - t.startedAt);
      }
      return sum;
    }, 0);

    const avgTaskDuration = session.tasks.length > 0
      ? totalTaskDuration / session.tasks.length
      : 0;

    return {
      commandsRun: session.tasks.length,
      filesModified: session.tasks.reduce((sum, t) => sum + (t.filesModified?.length || 0), 0),
      tokensUsed: session.tasks.reduce((sum, t) => sum + (t.tokensUsed || 0), 0),
      tasksCompleted,
      tasksFailed,
      avgTaskDuration
    };
  }

  /**
   * Save session state
   */
  private async saveSessionState(
    sessionId: string,
    context: SessionContext,
    metrics: SessionMetrics
  ): Promise<boolean> {
    const state: SessionState = {
      sessionId,
      startedAt: context.startTime,
      tasks: context.tasks,
      decisions: context.decisions,
      metrics,
      context: {
        filesOpen: context.filesOpen,
        currentTask: context.currentTask
      }
    };

    this.persistedStates.set(sessionId, state);

    // In real implementation, would persist to disk/database
    console.log(`[SessionHook] Saved session state: ${sessionId}`);

    return true;
  }

  /**
   * Restore session state
   */
  private async restoreSessionState(sessionId: string): Promise<SessionState | undefined> {
    return this.persistedStates.get(sessionId);
  }

  /**
   * Restore session context (lightweight)
   */
  private async restoreSessionContext(sessionId: string): Promise<SessionContext | undefined> {
    const state = this.persistedStates.get(sessionId);
    if (!state) return undefined;

    return {
      sessionId: state.sessionId,
      startTime: state.startedAt,
      tasks: state.tasks,
      decisions: state.decisions,
      filesOpen: (state.context.filesOpen as string[]) || [],
      currentTask: state.context.currentTask as string | undefined
    };
  }

  /**
   * Export session metrics
   */
  private async exportMetrics(sessionId: string, metrics: SessionMetrics): Promise<boolean> {
    // In real implementation, would export to metrics system
    console.log(`[SessionHook] Exporting metrics for session: ${sessionId}`, metrics);
    return true;
  }

  /**
   * Generate session summary
   */
  private async generateSummary(
    sessionId: string,
    context: SessionContext,
    metrics: SessionMetrics
  ): Promise<string> {
    const duration = Date.now() - context.startTime;

    const summaryLines = [
      `# Session Summary: ${sessionId}`,
      '',
      `**Duration:** ${this.formatDuration(duration)}`,
      `**Completed:** ${new Date().toISOString()}`,
      '',
      '## Metrics',
      '',
      `- **Tasks Completed:** ${metrics.tasksCompleted}/${metrics.tasksCompleted + metrics.tasksFailed}`,
      `- **Commands Run:** ${metrics.commandsRun}`,
      `- **Files Modified:** ${metrics.filesModified}`,
      `- **Tokens Used:** ${metrics.tokensUsed.toLocaleString()}`,
      `- **Average Task Duration:** ${this.formatDuration(metrics.avgTaskDuration)}`,
      ''
    ];

    if (context.tasks.length > 0) {
      summaryLines.push(
        '## Tasks',
        '',
        ...context.tasks.map(t =>
          `- ${t.success ? '✅' : '❌'} ${t.description || t.taskId}`
        ),
        ''
      );
    }

    if (context.decisions.length > 0) {
      summaryLines.push(
        '## Key Decisions',
        '',
        ...context.decisions.map(d => `- **${d.context}:** ${d.decision}`),
        ''
      );
    }

    const summary = summaryLines.join('\n');
    const summaryPath = `/sessions/${sessionId}-summary.md`;

    // In real implementation, would write to file
    console.log(`[SessionHook] Generated summary at ${summaryPath}`);

    return summaryPath;
  }

  /**
   * Cleanup temporary files
   */
  private async cleanupTempFiles(sessionId: string): Promise<boolean> {
    // In real implementation, would clean up temp files
    console.log(`[SessionHook] Cleaning up temp files for session: ${sessionId}`);
    return true;
  }

  /**
   * Restore memory for session
   */
  private async restoreMemory(sessionId: string): Promise<boolean> {
    // In real implementation, would restore from memory provider
    console.log(`[SessionHook] Restoring memory for session: ${sessionId}`);
    return true;
  }

  /**
   * Restore agents for session
   */
  private async restoreAgents(state: SessionState): Promise<number> {
    // In real implementation, would respawn agents from state
    return 0;
  }

  /**
   * Register a task in the active session
   */
  registerTask(sessionId: string, task: TaskRecord): void {
    const session = this.activeSessions.get(sessionId);
    if (session) {
      session.tasks.push(task);
      session.currentTask = task.taskId;
    }
  }

  /**
   * Register a decision in the active session
   */
  registerDecision(
    sessionId: string,
    context: string,
    decision: string,
    reasoning: string
  ): void {
    const session = this.activeSessions.get(sessionId);
    if (session) {
      session.decisions.push({
        timestamp: Date.now(),
        context,
        decision,
        reasoning
      });
    }
  }

  /**
   * Get active session
   */
  getActiveSession(sessionId: string): SessionContext | undefined {
    return this.activeSessions.get(sessionId);
  }

  /**
   * List active sessions
   */
  listActiveSessions(): SessionContext[] {
    return Array.from(this.activeSessions.values());
  }

  /**
   * Format duration
   */
  private formatDuration(ms: number): string {
    if (ms < 60000) return `${Math.round(ms / 1000)}s`;
    if (ms < 3600000) return `${Math.round(ms / 60000)}m`;
    const hours = Math.floor(ms / 3600000);
    const minutes = Math.round((ms % 3600000) / 60000);
    return `${hours}h ${minutes}m`;
  }

  /**
   * Update configuration
   */
  updateConfig(config: Partial<SessionHookConfig>): void {
    this.config = { ...this.config, ...config };
  }

  /**
   * Get current configuration
   */
  getConfig(): SessionHookConfig {
    return { ...this.config };
  }
}
