/**
 * Post-Task Hooks - Task Completion and Analysis
 *
 * Handles performance analysis, decision storage, neural pattern training,
 * and report generation after task completion.
 */

import type {
  HookContext,
  HookResult,
  PostTaskPayload,
  PostTaskHookConfig,
  SideEffect,
  TaskRecord,
  NeuralPattern
} from './types.js';

export interface PostTaskAnalysis {
  duration: number;
  tokensUsed: number;
  filesModified: number;
  performanceScore: number;
  bottlenecks: string[];
  optimizations: string[];
  decisions: DecisionRecord[];
}

interface PostTaskMetadata {
  taskId: string;
  timestamp: number;
  performanceScore?: number;
  bottlenecks?: string[];
  decisionsStored?: number;
  patternsTrained?: number;
  reportPath?: string;
  [key: string]: unknown;
}

export interface DecisionRecord {
  timestamp: number;
  context: string;
  decision: string;
  reasoning: string;
  outcome?: 'success' | 'failure' | 'pending';
}

export class PostTaskHookManager {
  private config: PostTaskHookConfig;
  private taskHistory: Map<string, TaskRecord> = new Map();

  constructor(config: PostTaskHookConfig) {
    this.config = {
      analyzePerformance: true,
      storeDecisions: true,
      exportLearnings: true,
      generateReport: true,
      ...config
    };
  }

  /**
   * Execute post-task hook
   */
  async execute(payload: PostTaskPayload, context: HookContext): Promise<HookResult> {
    if (!this.config.enabled) {
      return { continue: true, reason: 'Post-task hooks disabled' };
    }

    const startTime = Date.now();
    const sideEffects: SideEffect[] = [];
    const metadata: PostTaskMetadata = {
      taskId: payload.taskId,
      timestamp: startTime
    };

    try {
      // 1. Analyze performance
      let analysis: PostTaskAnalysis | undefined;
      if (this.config.analyzePerformance || payload.analyzePerformance) {
        analysis = await this.analyzePerformance(payload, context);
        metadata.performanceScore = analysis.performanceScore;
        metadata.bottlenecks = analysis.bottlenecks;

        sideEffects.push({
          type: 'metric',
          action: 'record',
          data: {
            name: 'task_performance',
            value: analysis.performanceScore,
            tags: ['post-task', payload.taskId]
          }
        });
      }

      // 2. Store decisions
      let decisionsStored = 0;
      if (this.config.storeDecisions || payload.storeDecisions) {
        decisionsStored = await this.storeDecisions(payload, context, analysis);
        metadata.decisionsStored = decisionsStored;
      }

      // 3. Export learnings for neural training
      let patternsTrained = 0;
      if ((this.config.exportLearnings || payload.exportLearnings) && analysis) {
        patternsTrained = await this.exportLearnings(payload, context, analysis);
        metadata.patternsTrained = patternsTrained;

        if (patternsTrained > 0) {
          sideEffects.push({
            type: 'neural',
            action: 'train',
            data: { patterns: patternsTrained, taskId: payload.taskId }
          });
        }
      }

      // 4. Generate report
      let reportPath: string | undefined;
      if (this.config.generateReport || payload.generateReport) {
        reportPath = await this.generateReport(payload, context, analysis);
        metadata.reportPath = reportPath;
      }

      // 5. Update task history
      this.updateTaskHistory(payload, analysis);

      // 6. Store completion in memory
      sideEffects.push({
        type: 'memory',
        action: 'store',
        data: {
          key: `post-task/${payload.taskId}`,
          value: {
            taskId: payload.taskId,
            success: payload.success,
            duration: payload.duration,
            analysis,
            metadata,
            completedAt: Date.now()
          },
          namespace: context.memory.namespace,
          ttl: 604800000 // 7 days
        }
      });

      return {
        continue: true,
        reason: 'Post-task analysis complete',
        metadata: {
          ...metadata,
          duration: Date.now() - startTime,
          totalExecutionTime: (payload.duration || 0) - startTime
        },
        sideEffects
      };
    } catch (error) {
      return {
        continue: true,
        reason: 'Post-task hook failed but continuing',
        warnings: [error instanceof Error ? error.message : String(error)],
        metadata: { duration: Date.now() - startTime, error: true }
      };
    }
  }

  /**
   * Analyze task performance
   */
  private async analyzePerformance(
    payload: PostTaskPayload,
    context: HookContext
  ): Promise<PostTaskAnalysis> {
    const duration = payload.duration || 0;
    const tokensUsed = payload.tokensUsed || 0;
    const filesModifiedCount = (payload.filesModified?.length || 0);

    // Calculate performance score (0-1)
    let performanceScore = 0.5;

    // Factor in success
    if (payload.success) {
      performanceScore += 0.3;
    }

    // Factor in efficiency (tokens per minute)
    const tokensPerMinute = duration > 0 ? (tokensUsed / (duration / 60000)) : 0;
    if (tokensPerMinute > 0 && tokensPerMinute < 2000) {
      performanceScore += 0.1; // Efficient token usage
    }

    // Factor in productivity (files per minute)
    const filesPerMinute = duration > 0 ? (filesModifiedCount / (duration / 60000)) : 0;
    if (filesPerMinute > 0.5) {
      performanceScore += 0.1; // Good throughput
    }

    performanceScore = Math.min(1, Math.max(0, performanceScore));

    // Identify bottlenecks
    const bottlenecks: string[] = [];
    if (duration > 3600000) { // > 1 hour
      bottlenecks.push('Task duration exceeded 1 hour - consider breaking into smaller tasks');
    }
    if (tokensUsed > 50000) {
      bottlenecks.push('High token usage - consider optimizing prompts or caching');
    }
    if (filesModifiedCount === 0 && payload.success) {
      bottlenecks.push('No files modified - verify task completion');
    }

    // Suggest optimizations
    const optimizations: string[] = [];
    if (tokensPerMinute > 3000) {
      optimizations.push('Enable response caching to reduce token usage');
      optimizations.push('Consider using smaller models for simple tasks');
    }
    if (duration > 1800000 && filesModifiedCount < 5) {
      optimizations.push('Task may be too complex - consider parallelizing with agents');
    }

    // Extract decisions from context
    const decisions = this.extractDecisions(context);

    return {
      duration,
      tokensUsed,
      filesModified: filesModifiedCount,
      performanceScore: Math.round(performanceScore * 100) / 100,
      bottlenecks,
      optimizations,
      decisions
    };
  }

  /**
   * Extract decisions from context metadata
   */
  private extractDecisions(context: HookContext): DecisionRecord[] {
    const decisions: DecisionRecord[] = [];

    // Look for decisions in context metadata
    const decisionKeys = Object.keys(context.metadata).filter(k =>
      k.includes('decision') || k.includes('choice') || k.includes('selected')
    );

    for (const key of decisionKeys) {
      const value = context.metadata[key];
      decisions.push({
        timestamp: context.timestamp,
        context: key,
        decision: String(value),
        reasoning: context.metadata[`${key}_reason`] as string || 'No reasoning recorded'
      });
    }

    return decisions;
  }

  /**
   * Store decisions in memory
   */
  private async storeDecisions(
    payload: PostTaskPayload,
    context: HookContext,
    analysis?: PostTaskAnalysis
  ): Promise<number> {
    if (!analysis?.decisions.length) {
      return 0;
    }

    // Mark decisions with outcome
    const decisionsWithOutcome = analysis.decisions.map(d => ({
      ...d,
      outcome: payload.success ? 'success' as const : 'failure' as const
    }));

    // Store each decision
    for (const decision of decisionsWithOutcome) {
      // In real implementation, would store to memory
      console.log(`[PostTaskHook] Storing decision: ${decision.context} = ${decision.decision}`);
    }

    return decisionsWithOutcome.length;
  }

  /**
   * Export learnings for neural pattern training
   */
  private async exportLearnings(
    payload: PostTaskPayload,
    context: HookContext,
    analysis: PostTaskAnalysis
  ): Promise<number> {
    const patterns: NeuralPattern[] = [];

    // Pattern 1: Task success/failure
    patterns.push({
      id: `pattern-task-success-${payload.taskId}`,
      type: payload.success ? 'success' : 'failure',
      confidence: analysis.performanceScore,
      occurrences: 1,
      context: {
        duration: analysis.duration,
        tokensUsed: analysis.tokensUsed,
        filesModified: analysis.filesModified,
        bottlenecks: analysis.bottlenecks
      }
    });

    // Pattern 2: Efficiency pattern
    if (analysis.performanceScore > 0.8) {
      patterns.push({
        id: `pattern-efficiency-${payload.taskId}`,
        type: 'optimization',
        confidence: analysis.performanceScore,
        occurrences: 1,
        context: {
          tokensPerMinute: analysis.tokensUsed / (analysis.duration / 60000),
          filesPerMinute: analysis.filesModified / (analysis.duration / 60000)
        }
      });
    }

    // Pattern 3: Decision patterns
    for (const decision of analysis.decisions) {
      patterns.push({
        id: `pattern-decision-${decision.context}`,
        type: decision.outcome === 'success' ? 'success' : 'failure',
        confidence: 0.7,
        occurrences: 1,
        context: {
          decision: decision.decision,
          reasoning: decision.reasoning
        }
      });
    }

    // In real implementation, would send to neural training system
    console.log(`[PostTaskHook] Exporting ${patterns.length} patterns for training`);

    return patterns.length;
  }

  /**
   * Generate task completion report
   */
  private async generateReport(
    payload: PostTaskPayload,
    context: HookContext,
    analysis?: PostTaskAnalysis
  ): Promise<string> {
    const reportLines = [
      `# Task Report: ${payload.taskId}`,
      '',
      `**Status:** ${payload.success ? '✅ Success' : '❌ Failed'}`,
      `**Duration:** ${this.formatDuration(payload.duration || 0)}`,
      `**Completed:** ${new Date().toISOString()}`,
      ''
    ];

    if (analysis) {
      reportLines.push(
        '## Performance Metrics',
        '',
        `- **Performance Score:** ${Math.round(analysis.performanceScore * 100)}%`,
        `- **Tokens Used:** ${analysis.tokensUsed.toLocaleString()}`,
        `- **Files Modified:** ${analysis.filesModified}`,
        ''
      );

      if (analysis.bottlenecks.length) {
        reportLines.push(
          '## Bottlenecks',
          '',
          ...analysis.bottlenecks.map(b => `- ${b}`),
          ''
        );
      }

      if (analysis.optimizations.length) {
        reportLines.push(
          '## Optimization Suggestions',
          '',
          ...analysis.optimizations.map(o => `- ${o}`),
          ''
        );
      }

      if (analysis.decisions.length) {
        reportLines.push(
          '## Key Decisions',
          '',
          ...analysis.decisions.map(d => `- **${d.context}:** ${d.decision} (${d.reasoning})`),
          ''
        );
      }
    }

    const report = reportLines.join('\n');
    const reportPath = `/reports/task-${payload.taskId}.md`;

    // In real implementation, would write to file
    console.log(`[PostTaskHook] Generated report at ${reportPath}`);

    return reportPath;
  }

  /**
   * Update task history
   */
  private updateTaskHistory(payload: PostTaskPayload, analysis?: PostTaskAnalysis): void {
    const record: TaskRecord = {
      taskId: payload.taskId,
      description: payload.taskId, // Would be populated from context
      startedAt: Date.now() - (payload.duration || 0),
      completedAt: Date.now(),
      success: payload.success,
      filesModified: payload.filesModified || [],
      tokensUsed: payload.tokensUsed || 0
    };

    this.taskHistory.set(payload.taskId, record);

    // Keep only last 100 tasks
    if (this.taskHistory.size > 100) {
      const oldestKey = this.taskHistory.keys().next().value!;
      this.taskHistory.delete(oldestKey);
    }
  }

  /**
   * Format duration in human-readable form
   */
  private formatDuration(ms: number): string {
    if (ms < 60000) {
      return `${Math.round(ms / 1000)}s`;
    }
    if (ms < 3600000) {
      return `${Math.round(ms / 60000)}m`;
    }
    const hours = Math.floor(ms / 3600000);
    const minutes = Math.round((ms % 3600000) / 60000);
    return `${hours}h ${minutes}m`;
  }

  /**
   * Get task history
   */
  getTaskHistory(): TaskRecord[] {
    return Array.from(this.taskHistory.values());
  }

  /**
   * Update configuration
   */
  updateConfig(config: Partial<PostTaskHookConfig>): void {
    this.config = { ...this.config, ...config };
  }

  /**
   * Get current configuration
   */
  getConfig(): PostTaskHookConfig {
    return { ...this.config };
  }
}
