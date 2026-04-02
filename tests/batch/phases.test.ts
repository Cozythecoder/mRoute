/**
 * Batch Phases Tests
 * Tests for research, planning, and execution phases with detailed scenario coverage
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { EventEmitter } from 'node:events';

// ============================================================================
// Types and Interfaces
// ============================================================================

interface PhaseContext {
  jobId: string;
  units: Array<{
    id: string;
    name: string;
    type: string;
    config: Record<string, unknown>;
    dependencies?: string[];
  }>;
  config: PhaseConfig;
  research?: ResearchOutput;
  plan?: PlanOutput;
  execution?: ExecutionOutput;
}

interface PhaseConfig {
  enableResearch: boolean;
  enablePlanning: boolean;
  researchDepth: 'surface' | 'standard' | 'deep';
  planningStrategy: 'naive' | 'dependency-aware' | 'optimize-for-parallelism';
  maxAgents: number;
  minAgents: number;
  targetUnitsPerAgent: number;
}

interface ResearchOutput {
  contextGathered: boolean;
  filesAnalyzed: string[];
  dependenciesIdentified: string[];
  patterns: Array<{
    name: string;
    description: string;
    applicableUnits: string[];
  }>;
  recommendations: string[];
  estimatedComplexity: 'low' | 'medium' | 'high';
  estimatedDuration: number; // seconds
}

interface PlanOutput {
  agentCount: number;
  batches: Array<{
    batchId: string;
    sequence: number;
    units: string[];
    dependencies: string[];
    estimatedDuration: number;
  }>;
  worktreeAssignments: Array<{
    agentIndex: number;
    unitIds: string[];
    worktreeId: string;
  }>;
  criticalPath: string[];
  parallelizationFactor: number;
}

interface ExecutionOutput {
  completedUnits: string[];
  failedUnits: string[];
  partialResults: Array<{
    unitId: string;
    success: boolean;
    prLink?: string;
    filesChanged: string[];
  }>;
  metrics: {
    totalDuration: number;
    averageUnitDuration: number;
    maxConcurrentAgents: number;
    tokensConsumed: number;
  };
}

interface PhaseExecutor {
  execute(context: PhaseContext): Promise<PhaseContext>;
}

// ============================================================================
// Mock Phase Implementations
// ============================================================================

class ResearchPhase implements PhaseExecutor {
  private eventEmitter: EventEmitter;

  constructor(eventEmitter: EventEmitter) {
    this.eventEmitter = eventEmitter;
  }

  async execute(context: PhaseContext): Promise<PhaseContext> {
    this.eventEmitter.emit('research:started', { jobId: context.jobId, unitCount: context.units.length });

    const filesAnalyzed: string[] = [];
    const dependenciesIdentified: string[] = [];
    const patterns: ResearchOutput['patterns'] = [];

    // Analyze each unit to gather context
    for (const unit of context.units) {
      const unitFiles = await this.analyzeUnit(unit);
      filesAnalyzed.push(...unitFiles);

      const unitDeps = await this.identifyDependencies(unit, unitFiles);
      dependenciesIdentified.push(...unitDeps);

      this.eventEmitter.emit('research:unit-analyzed', {
        jobId: context.jobId,
        unitId: unit.id,
        filesFound: unitFiles.length,
      });
    }

    // Identify common patterns
    const commonPattern = this.identifyPatterns(context.units);
    if (commonPattern) {
      patterns.push({
        name: commonPattern.name,
        description: commonPattern.description,
        applicableUnits: context.units.map(u => u.id),
      });
    }

    // Calculate complexity
    const complexity = this.estimateComplexity(context.units, filesAnalyzed, dependenciesIdentified);
    const duration = this.estimateDuration(complexity, context.units.length);

    const research: ResearchOutput = {
      contextGathered: true,
      filesAnalyzed: Array.from(new Set(filesAnalyzed)),
      dependenciesIdentified: Array.from(new Set(dependenciesIdentified)),
      patterns,
      recommendations: this.generateRecommendations(context.units, complexity),
      estimatedComplexity: complexity,
      estimatedDuration: duration,
    };

    this.eventEmitter.emit('research:completed', {
      jobId: context.jobId,
      filesAnalyzed: research.filesAnalyzed.length,
      complexity,
      duration,
    });

    return { ...context, research };
  }

  private async analyzeUnit(unit: PhaseContext['units'][0]): Promise<string[]> {
    // Simulate file analysis
    const baseFiles = [`src/${unit.name}.ts`, `tests/${unit.name}.test.ts`];

    if (unit.type === 'refactor') {
      return [...baseFiles, `docs/${unit.name}.md`];
    }
    if (unit.type === 'documentation') {
      return [`docs/${unit.name}.md`, `README.md`];
    }
    if (unit.type === 'test-generation') {
      return [`src/${unit.name}.ts`, `tests/${unit.name}.test.ts`, `package.json`];
    }

    return baseFiles;
  }

  private async identifyDependencies(unit: PhaseContext['units'][0], files: string[]): Promise<string[]> {
    // Simulate dependency analysis
    const deps: string[] = [];

    if (files.some(f => f.includes('package.json'))) {
      deps.push('npm', 'node_modules');
    }
    if (unit.config.dependencies) {
      deps.push(...(unit.config.dependencies as string[]));
    }

    return deps;
  }

  private identifyPatterns(units: PhaseContext['units']): { name: string; description: string } | null {
    const typeCount = new Map<string, number>();
    for (const unit of units) {
      typeCount.set(unit.type, (typeCount.get(unit.type) ?? 0) + 1);
    }

    const mostCommon = Array.from(typeCount.entries()).sort((a, b) => b[1] - a[1])[0];
    if (mostCommon && mostCommon[1] > 2) {
      return {
        name: `${mostCommon[0]}-batch-pattern`,
        description: `Common ${mostCommon[0]} pattern across ${mostCommon[1]} units`,
      };
    }

    return null;
  }

  private estimateComplexity(
    units: PhaseContext['units'],
    files: string[],
    deps: string[]
  ): 'low' | 'medium' | 'high' {
    const score = units.length + files.length + deps.length;
    if (score < 10) return 'low';
    if (score < 30) return 'medium';
    return 'high';
  }

  private estimateDuration(complexity: string, unitCount: number): number {
    const baseDuration = complexity === 'low' ? 30 : complexity === 'medium' ? 60 : 120;
    return baseDuration * Math.max(1, unitCount / 5);
  }

  private generateRecommendations(units: PhaseContext['units'], complexity: string): string[] {
    const recommendations: string[] = [];

    if (units.length > 20) {
      recommendations.push('Consider breaking into smaller batches');
    }
    if (complexity === 'high') {
      recommendations.push('Enable detailed logging for complex units');
    }
    if (units.some(u => u.dependencies?.length)) {
      recommendations.push('Ensure dependency order is respected');
    }

    return recommendations;
  }
}

class PlanningPhase implements PhaseExecutor {
  private eventEmitter: EventEmitter;

  constructor(eventEmitter: EventEmitter) {
    this.eventEmitter = eventEmitter;
  }

  async execute(context: PhaseContext): Promise<PhaseContext> {
    this.eventEmitter.emit('planning:started', { jobId: context.jobId });

    const unitCount = context.units.length;
    const maxAgents = context.config.maxAgents;
    const minAgents = context.config.minAgents;
    const targetPerAgent = context.config.targetUnitsPerAgent;

    // Calculate optimal agent count
    const calculatedAgents = Math.ceil(unitCount / targetPerAgent);
    const agentCount = Math.min(Math.max(calculatedAgents, minAgents), maxAgents);

    // Create batches based on strategy
    let batches: PlanOutput['batches'] = [];

    if (context.config.planningStrategy === 'dependency-aware') {
      batches = this.createDependencyAwareBatches(context.units, agentCount);
    } else if (context.config.planningStrategy === 'optimize-for-parallelism') {
      batches = this.createParallelBatches(context.units, agentCount);
    } else {
      batches = this.createNaiveBatches(context.units, agentCount);
    }

    // Assign worktrees
    const worktreeAssignments: PlanOutput['worktreeAssignments'] = [];
    for (let i = 0; i < agentCount; i++) {
      const batch = batches.find(b => b.sequence === i);
      if (batch) {
        worktreeAssignments.push({
          agentIndex: i,
          unitIds: batch.units,
          worktreeId: `wt-${context.jobId}-agent-${i}`,
        });
      }
    }

    // Calculate critical path
    const criticalPath = this.calculateCriticalPath(batches);

    const plan: PlanOutput = {
      agentCount,
      batches,
      worktreeAssignments,
      criticalPath,
      parallelizationFactor: unitCount / agentCount,
    };

    this.eventEmitter.emit('planning:completed', {
      jobId: context.jobId,
      agentCount,
      batchCount: batches.length,
      parallelizationFactor: plan.parallelizationFactor,
    });

    return { ...context, plan };
  }

  private createNaiveBatches(
    units: PhaseContext['units'],
    agentCount: number
  ): PlanOutput['batches'] {
    const batches: PlanOutput['batches'] = [];
    const unitsPerBatch = Math.ceil(units.length / agentCount);

    for (let i = 0; i < agentCount; i++) {
      const start = i * unitsPerBatch;
      const batchUnits = units.slice(start, start + unitsPerBatch);

      if (batchUnits.length > 0) {
        batches.push({
          batchId: `batch-${i}`,
          sequence: i,
          units: batchUnits.map(u => u.id),
          dependencies: [],
          estimatedDuration: batchUnits.length * 60,
        });
      }
    }

    return batches;
  }

  private createDependencyAwareBatches(
    units: PhaseContext['units'],
    agentCount: number
  ): PlanOutput['batches'] {
    const batches: PlanOutput['batches'] = [];

    // Group units by dependency level
    const dependencyLevels = new Map<number, typeof units>();

    for (const unit of units) {
      const level = unit.dependencies?.length ?? 0;
      const levelUnits = dependencyLevels.get(level) ?? [];
      levelUnits.push(unit);
      dependencyLevels.set(level, levelUnits);
    }

    // Create batches respecting dependency levels
    let sequence = 0;
    const processedUnits = new Set<string>();

    for (const [level, levelUnits] of Array.from(dependencyLevels.entries()).sort((a, b) => a[0] - b[0])) {
      const unitsPerBatch = Math.ceil(levelUnits.length / agentCount);

      for (let i = 0; i < levelUnits.length; i += unitsPerBatch) {
        const batchUnits = levelUnits.slice(i, i + unitsPerBatch);
        const dependencies = batchUnits
          .flatMap(u => u.dependencies ?? [])
          .filter(d => !processedUnits.has(d));

        batches.push({
          batchId: `batch-${sequence}`,
          sequence: sequence++,
          units: batchUnits.map(u => u.id),
          dependencies,
          estimatedDuration: batchUnits.length * 60 + (dependencies.length * 30),
        });

        for (const unit of batchUnits) {
          processedUnits.add(unit.id);
        }
      }
    }

    return batches;
  }

  private createParallelBatches(
    units: PhaseContext['units'],
    agentCount: number
  ): PlanOutput['batches'] {
    const batches: PlanOutput['batches'] = [];
    const independentUnits = units.filter(u => !u.dependencies?.length);
    const dependentUnits = units.filter(u => u.dependencies?.length);

    // First batch: all independent units distributed
    const unitsPerAgent = Math.ceil(independentUnits.length / agentCount);
    for (let i = 0; i < agentCount && i * unitsPerAgent < independentUnits.length; i++) {
      const batchUnits = independentUnits.slice(i * unitsPerAgent, (i + 1) * unitsPerAgent);
      batches.push({
        batchId: `batch-parallel-${i}`,
        sequence: i,
        units: batchUnits.map(u => u.id),
        dependencies: [],
        estimatedDuration: batchUnits.length * 45,
      });
    }

    // Second batch: dependent units in order
    if (dependentUnits.length > 0) {
      const maxSequence = Math.max(...batches.map(b => b.sequence), -1);
      batches.push({
        batchId: `batch-dependent`,
        sequence: maxSequence + 1,
        units: dependentUnits.map(u => u.id),
        dependencies: dependentUnits.flatMap(u => u.dependencies ?? []),
        estimatedDuration: dependentUnits.length * 90,
      });
    }

    return batches;
  }

  private calculateCriticalPath(batches: PlanOutput['batches']): string[] {
    if (batches.length === 0) return [];

    // Find the longest dependency chain
    const chain: string[] = [];
    const visited = new Set<string>();

    // Sort by sequence and dependencies
    const sorted = [...batches].sort((a, b) => {
      if (a.dependencies.includes(b.batchId)) return 1;
      if (b.dependencies.includes(a.batchId)) return -1;
      return a.sequence - b.sequence;
    });

    for (const batch of sorted) {
      if (!visited.has(batch.batchId)) {
        chain.push(batch.batchId);
        visited.add(batch.batchId);
        for (const dep of batch.dependencies) {
          if (!visited.has(dep)) {
            chain.push(dep);
            visited.add(dep);
          }
        }
      }
    }

    return chain;
  }
}

class ExecutionPhase implements PhaseExecutor {
  private eventEmitter: EventEmitter;

  constructor(eventEmitter: EventEmitter) {
    this.eventEmitter = eventEmitter;
  }

  async execute(context: PhaseContext): Promise<PhaseContext> {
    this.eventEmitter.emit('execution:started', {
      jobId: context.jobId,
      agentCount: context.plan?.agentCount ?? 1,
      unitCount: context.units.length,
    });

    const completedUnits: string[] = [];
    const failedUnits: string[] = [];
    const partialResults: ExecutionOutput['partialResults'] = [];
    const startTime = Date.now();
    let maxConcurrentAgents = 0;
    let totalTokens = 0;

    // Execute batches
    if (context.plan?.batches) {
      for (const batch of context.plan.batches) {
        const batchStartTime = Date.now();
        this.eventEmitter.emit('execution:batch-started', {
          jobId: context.jobId,
          batchId: batch.batchId,
          unitCount: batch.units.length,
        });

        // Track concurrent agents
        const activeAgents = new Set<string>();

        for (const unitId of batch.units) {
          const unit = context.units.find(u => u.id === unitId);
          if (!unit) continue;

          // Assign worktree
          const worktreeId = context.plan.worktreeAssignments.find(
            w => w.unitIds.includes(unitId)
          )?.worktreeId ?? `wt-${context.jobId}-default`;

          activeAgents.add(worktreeId);

          this.eventEmitter.emit('execution:unit-started', {
            jobId: context.jobId,
            unitId,
            batchId: batch.batchId,
            worktreeId,
          });

          try {
            // Simulate execution
            const result = await this.executeUnit(unit, worktreeId);

            if (result.success) {
              completedUnits.push(unitId);
            } else {
              failedUnits.push(unitId);
            }

            partialResults.push({
              unitId,
              success: result.success,
              prLink: result.prLink,
              filesChanged: result.filesChanged,
            });

            totalTokens += result.tokensUsed;

            this.eventEmitter.emit('execution:unit-completed', {
              jobId: context.jobId,
              unitId,
              success: result.success,
              duration: result.duration,
            });
          } catch (error) {
            failedUnits.push(unitId);
            this.eventEmitter.emit('execution:unit-failed', {
              jobId: context.jobId,
              unitId,
              error: error instanceof Error ? error.message : 'Unknown error',
            });
          }
        }

        maxConcurrentAgents = Math.max(maxConcurrentAgents, activeAgents.size);

        this.eventEmitter.emit('execution:batch-completed', {
          jobId: context.jobId,
          batchId: batch.batchId,
          completed: batch.units.filter(u => completedUnits.includes(u)).length,
          failed: batch.units.filter(u => failedUnits.includes(u)).length,
          duration: Date.now() - batchStartTime,
        });
      }
    }

    const totalDuration = Date.now() - startTime;
    const averageUnitDuration = totalDuration / context.units.length;

    const execution: ExecutionOutput = {
      completedUnits,
      failedUnits,
      partialResults,
      metrics: {
        totalDuration,
        averageUnitDuration,
        maxConcurrentAgents,
        tokensConsumed: totalTokens,
      },
    };

    this.eventEmitter.emit('execution:completed', {
      jobId: context.jobId,
      completed: completedUnits.length,
      failed: failedUnits.length,
      duration: totalDuration,
      tokensConsumed: totalTokens,
    });

    return { ...context, execution };
  }

  private async executeUnit(
    unit: PhaseContext['units'][0],
    worktreeId: string
  ): Promise<{ success: boolean; prLink?: string; filesChanged: string[]; tokensUsed: number; duration: number }> {
    const duration = Math.floor(Math.random() * 20000) + 5000;
    await new Promise(resolve => setTimeout(resolve, duration / 100)); // Fast simulation

    const success = Math.random() > 0.15; // 85% success rate
    const tokensUsed = Math.floor(Math.random() * 40000) + 10000;

    if (success) {
      return {
        success: true,
        prLink: `https://github.com/org/repo/pull/${Math.floor(Math.random() * 1000)}`,
        filesChanged: [`src/${unit.name}.ts`, `tests/${unit.name}.test.ts`],
        tokensUsed,
        duration,
      };
    }

    return {
      success: false,
      filesChanged: [],
      tokensUsed: tokensUsed / 2, // Partial tokens used before failure
      duration,
    };
  }
}

// ============================================================================
// Tests
// ============================================================================

describe('Batch Phases', () => {
  let eventEmitter: EventEmitter;
  let researchPhase: ResearchPhase;
  let planningPhase: PlanningPhase;
  let executionPhase: ExecutionPhase;

  beforeEach(() => {
    eventEmitter = new EventEmitter();
    researchPhase = new ResearchPhase(eventEmitter);
    planningPhase = new PlanningPhase(eventEmitter);
    executionPhase = new ExecutionPhase(eventEmitter);
  });

  afterEach(() => {
    eventEmitter.removeAllListeners();
  });

  describe('Research Phase', () => {
    it('should execute research phase and gather context', async () => {
      const context: PhaseContext = {
        jobId: 'test-job',
        units: [
          { id: 'unit-1', name: 'ComponentA', type: 'refactor', config: {} },
          { id: 'unit-2', name: 'ComponentB', type: 'refactor', config: {} },
        ],
        config: {
          enableResearch: true,
          enablePlanning: true,
          researchDepth: 'standard',
          planningStrategy: 'naive',
          maxAgents: 10,
          minAgents: 2,
          targetUnitsPerAgent: 3,
        },
      };

      const result = await researchPhase.execute(context);

      expect(result.research).toBeDefined();
      expect(result.research!.contextGathered).toBe(true);
      expect(result.research!.filesAnalyzed.length).toBeGreaterThan(0);
      expect(result.research!.estimatedComplexity).toBeDefined();
    });

    it('should emit research events', async () => {
      const spy = vi.fn();
      eventEmitter.on('research:started', spy);
      eventEmitter.on('research:completed', spy);

      const context: PhaseContext = {
        jobId: 'event-test',
        units: [{ id: 'u1', name: 'Test', type: 'edit', config: {} }],
        config: {
          enableResearch: true,
          enablePlanning: true,
          researchDepth: 'surface',
          planningStrategy: 'naive',
          maxAgents: 5,
          minAgents: 1,
          targetUnitsPerAgent: 3,
        },
      };

      await researchPhase.execute(context);

      expect(spy).toHaveBeenCalledTimes(2);
      expect(spy.mock.calls[0][0]).toHaveProperty('jobId', 'event-test');
    });

    it('should analyze unit files based on type', async () => {
      const context: PhaseContext = {
        jobId: 'file-analysis',
        units: [
          { id: 'refactor-unit', name: 'Service', type: 'refactor', config: {} },
          { id: 'doc-unit', name: 'Guide', type: 'documentation', config: {} },
          { id: 'test-unit', name: 'Utils', type: 'test-generation', config: {} },
        ],
        config: {
          enableResearch: true,
          enablePlanning: true,
          researchDepth: 'deep',
          planningStrategy: 'naive',
          maxAgents: 10,
          minAgents: 2,
          targetUnitsPerAgent: 3,
        },
      };

      const result = await researchPhase.execute(context);

      // Refactor units should have doc files
      expect(result.research!.filesAnalyzed.some(f => f.includes('docs/'))).toBe(true);
      // Test generation should include package.json
      expect(result.research!.filesAnalyzed.some(f => f.includes('package.json'))).toBe(true);
    });

    it('should identify dependencies', async () => {
      const context: PhaseContext = {
        jobId: 'deps-test',
        units: [
          { id: 'u1', name: 'Unit1', type: 'edit', config: { dependencies: ['lodash', 'react'] } },
          { id: 'u2', name: 'Unit2', type: 'edit', config: {} },
        ],
        config: {
          enableResearch: true,
          enablePlanning: true,
          researchDepth: 'standard',
          planningStrategy: 'naive',
          maxAgents: 5,
          minAgents: 1,
          targetUnitsPerAgent: 3,
        },
      };

      const result = await researchPhase.execute(context);

      expect(result.research!.dependenciesIdentified).toContain('lodash');
      expect(result.research!.dependenciesIdentified).toContain('react');
    });

    it('should estimate complexity correctly', async () => {
      const lowComplexityContext: PhaseContext = {
        jobId: 'low',
        units: [{ id: 'u1', name: 'Simple', type: 'edit', config: {} }],
        config: {
          enableResearch: true,
          enablePlanning: true,
          researchDepth: 'surface',
          planningStrategy: 'naive',
          maxAgents: 5,
          minAgents: 1,
          targetUnitsPerAgent: 3,
        },
      };

      const highComplexityContext: PhaseContext = {
        jobId: 'high',
        units: Array(50).fill(null).map((_, i) => ({
          id: `u${i}`,
          name: `Complex${i}`,
          type: 'refactor',
          config: { dependencies: ['dep1', 'dep2'] },
        })),
        config: {
          enableResearch: true,
          enablePlanning: true,
          researchDepth: 'deep',
          planningStrategy: 'dependency-aware',
          maxAgents: 30,
          minAgents: 10,
          targetUnitsPerAgent: 2,
        },
      };

      const lowResult = await researchPhase.execute(lowComplexityContext);
      const highResult = await researchPhase.execute(highComplexityContext);

      expect(lowResult.research!.estimatedComplexity).toBe('low');
      expect(highResult.research!.estimatedComplexity).toBe('high');
    });

    it('should identify common patterns', async () => {
      const context: PhaseContext = {
        jobId: 'pattern-test',
        units: Array(5).fill(null).map((_, i) => ({
          id: `u${i}`,
          name: `Refactor${i}`,
          type: 'refactor',
          config: {},
        })),
        config: {
          enableResearch: true,
          enablePlanning: true,
          researchDepth: 'standard',
          planningStrategy: 'naive',
          maxAgents: 10,
          minAgents: 2,
          targetUnitsPerAgent: 3,
        },
      };

      const result = await researchPhase.execute(context);

      expect(result.research!.patterns.length).toBeGreaterThan(0);
      expect(result.research!.patterns[0].applicableUnits.length).toBe(5);
    });

    it('should generate recommendations', async () => {
      const context: PhaseContext = {
        jobId: 'rec-test',
        units: Array(25).fill(null).map((_, i) => ({
          id: `u${i}`,
          name: `Unit${i}`,
          type: 'edit',
          config: { dependencies: i > 0 ? [`u${i - 1}`] : [] },
        })),
        config: {
          enableResearch: true,
          enablePlanning: true,
          researchDepth: 'deep',
          planningStrategy: 'dependency-aware',
          maxAgents: 30,
          minAgents: 5,
          targetUnitsPerAgent: 3,
        },
      };

      const result = await researchPhase.execute(context);

      expect(result.research!.recommendations.length).toBeGreaterThan(0);
      expect(result.research!.recommendations.some(r => r.includes('batches'))).toBe(true);
      expect(result.research!.recommendations.some(r => r.includes('dependency'))).toBe(true);
    });
  });

  describe('Planning Phase', () => {
    it('should calculate optimal agent count', async () => {
      const context: PhaseContext = {
        jobId: 'agent-calc',
        units: Array(30).fill(null).map((_, i) => ({
          id: `u${i}`,
          name: `Unit${i}`,
          type: 'edit',
          config: {},
        })),
        config: {
          enableResearch: true,
          enablePlanning: true,
          researchDepth: 'standard',
          planningStrategy: 'naive',
          maxAgents: 15,
          minAgents: 3,
          targetUnitsPerAgent: 5,
        },
        research: {
          contextGathered: true,
          filesAnalyzed: [],
          dependenciesIdentified: [],
          patterns: [],
          recommendations: [],
          estimatedComplexity: 'medium',
          estimatedDuration: 600,
        },
      };

      const result = await planningPhase.execute(context);

      expect(result.plan!.agentCount).toBe(10); // ceil(30/5) = 6, but between min 3 and max 15
    });

    it('should respect max agents limit', async () => {
      const context: PhaseContext = {
        jobId: 'max-limit',
        units: Array(100).fill(null).map((_, i) => ({
          id: `u${i}`,
          name: `Unit${i}`,
          type: 'edit',
          config: {},
        })),
        config: {
          enableResearch: true,
          enablePlanning: true,
          researchDepth: 'standard',
          planningStrategy: 'naive',
          maxAgents: 20,
          minAgents: 5,
          targetUnitsPerAgent: 1,
        },
        research: {
          contextGathered: true,
          filesAnalyzed: [],
          dependenciesIdentified: [],
          patterns: [],
          recommendations: [],
          estimatedComplexity: 'high',
          estimatedDuration: 1200,
        },
      };

      const result = await planningPhase.execute(context);

      expect(result.plan!.agentCount).toBeLessThanOrEqual(20);
    });

    it('should create naive batches', async () => {
      const context: PhaseContext = {
        jobId: 'naive-batches',
        units: Array(12).fill(null).map((_, i) => ({
          id: `u${i}`,
          name: `Unit${i}`,
          type: 'edit',
          config: {},
        })),
        config: {
          enableResearch: true,
          enablePlanning: true,
          researchDepth: 'standard',
          planningStrategy: 'naive',
          maxAgents: 10,
          minAgents: 2,
          targetUnitsPerAgent: 3,
        },
      };

      const result = await planningPhase.execute(context);

      expect(result.plan!.batches.length).toBeGreaterThan(0);
      // All units should be assigned
      const assignedUnits = result.plan!.batches.flatMap(b => b.units);
      expect(assignedUnits.length).toBe(12);
    });

    it('should create dependency-aware batches', async () => {
      const context: PhaseContext = {
        jobId: 'dep-batches',
        units: [
          { id: 'u1', name: 'Base', type: 'edit', config: {}, dependencies: [] },
          { id: 'u2', name: 'Dependent1', type: 'edit', config: {}, dependencies: ['u1'] },
          { id: 'u3', name: 'Dependent2', type: 'edit', config: {}, dependencies: ['u1'] },
          { id: 'u4', name: 'Independent', type: 'edit', config: {}, dependencies: [] },
        ],
        config: {
          enableResearch: true,
          enablePlanning: true,
          researchDepth: 'standard',
          planningStrategy: 'dependency-aware',
          maxAgents: 10,
          minAgents: 1,
          targetUnitsPerAgent: 2,
        },
      };

      const result = await planningPhase.execute(context);

      // Batches should respect dependency levels
      const batchWithDeps = result.plan!.batches.find(b => b.dependencies.length > 0);
      if (batchWithDeps) {
        // Dependencies should be processed first
        const depBatchIndex = result.plan!.batches.findIndex(b => b.batchId === batchWithDeps.batchId);
        for (const dep of batchWithDeps.dependencies) {
          const depBatchIndex = result.plan!.batches.findIndex(b => b.units.includes(dep));
          expect(depBatchIndex).toBeLessThan(result.plan!.batches.findIndex(b => b.batchId === batchWithDeps.batchId));
        }
      }
    });

    it('should create parallel-optimized batches', async () => {
      const context: PhaseContext = {
        jobId: 'parallel-batches',
        units: [
          { id: 'u1', name: 'A', type: 'edit', config: {}, dependencies: [] },
          { id: 'u2', name: 'B', type: 'edit', config: {}, dependencies: [] },
          { id: 'u3', name: 'C', type: 'edit', config: {}, dependencies: [] },
          { id: 'u4', name: 'D', type: 'edit', config: {}, dependencies: ['u1'] },
        ],
        config: {
          enableResearch: true,
          enablePlanning: true,
          researchDepth: 'standard',
          planningStrategy: 'optimize-for-parallelism',
          maxAgents: 5,
          minAgents: 1,
          targetUnitsPerAgent: 2,
        },
      };

      const result = await planningPhase.execute(context);

      // Independent units should be in parallel batches
      const independentUnits = ['u1', 'u2', 'u3'];
      const parallelBatches = result.plan!.batches.filter(b => b.sequence === 0);
      const parallelUnitIds = parallelBatches.flatMap(b => b.units);

      expect(parallelUnitIds.some(id => independentUnits.includes(id))).toBe(true);
    });

    it('should assign worktrees to agents', async () => {
      const context: PhaseContext = {
        jobId: 'worktree-assign',
        units: Array(9).fill(null).map((_, i) => ({
          id: `u${i}`,
          name: `Unit${i}`,
          type: 'edit',
          config: {},
        })),
        config: {
          enableResearch: true,
          enablePlanning: true,
          researchDepth: 'standard',
          planningStrategy: 'naive',
          maxAgents: 10,
          minAgents: 3,
          targetUnitsPerAgent: 3,
        },
      };

      const result = await planningPhase.execute(context);

      expect(result.plan!.worktreeAssignments.length).toBeGreaterThan(0);
      for (const assignment of result.plan!.worktreeAssignments) {
        expect(assignment.worktreeId).toContain('wt-');
        expect(assignment.unitIds.length).toBeGreaterThan(0);
      }
    });

    it('should calculate critical path', async () => {
      const context: PhaseContext = {
        jobId: 'critical-path',
        units: [
          { id: 'u1', name: 'A', type: 'edit', config: {}, dependencies: [] },
          { id: 'u2', name: 'B', type: 'edit', config: {}, dependencies: ['u1'] },
          { id: 'u3', name: 'C', type: 'edit', config: {}, dependencies: ['u2'] },
        ],
        config: {
          enableResearch: true,
          enablePlanning: true,
          researchDepth: 'standard',
          planningStrategy: 'dependency-aware',
          maxAgents: 5,
          minAgents: 1,
          targetUnitsPerAgent: 1,
        },
      };

      const result = await planningPhase.execute(context);

      expect(result.plan!.criticalPath.length).toBeGreaterThan(0);
    });

    it('should emit planning events', async () => {
      const spy = vi.fn();
      eventEmitter.on('planning:started', spy);
      eventEmitter.on('planning:completed', spy);

      const context: PhaseContext = {
        jobId: 'plan-event',
        units: [{ id: 'u1', name: 'Test', type: 'edit', config: {} }],
        config: {
          enableResearch: true,
          enablePlanning: true,
          researchDepth: 'standard',
          planningStrategy: 'naive',
          maxAgents: 5,
          minAgents: 1,
          targetUnitsPerAgent: 3,
        },
      };

      await planningPhase.execute(context);

      expect(spy).toHaveBeenCalledTimes(2);
      expect(spy.mock.calls[1][0]).toHaveProperty('agentCount');
    });
  });

  describe('Execution Phase', () => {
    it('should execute all batches', async () => {
      const context: PhaseContext = {
        jobId: 'exec-all',
        units: Array(6).fill(null).map((_, i) => ({
          id: `u${i}`,
          name: `Unit${i}`,
          type: 'edit',
          config: {},
        })),
        config: {
          enableResearch: true,
          enablePlanning: true,
          researchDepth: 'standard',
          planningStrategy: 'naive',
          maxAgents: 10,
          minAgents: 2,
          targetUnitsPerAgent: 3,
        },
        plan: {
          agentCount: 2,
          batches: [
            { batchId: 'b1', sequence: 0, units: ['u0', 'u1', 'u2'], dependencies: [], estimatedDuration: 180 },
            { batchId: 'b2', sequence: 1, units: ['u3', 'u4', 'u5'], dependencies: [], estimatedDuration: 180 },
          ],
          worktreeAssignments: [
            { agentIndex: 0, unitIds: ['u0', 'u1', 'u2'], worktreeId: 'wt-1' },
            { agentIndex: 1, unitIds: ['u3', 'u4', 'u5'], worktreeId: 'wt-2' },
          ],
          criticalPath: ['b1', 'b2'],
          parallelizationFactor: 3,
        },
      };

      const result = await executionPhase.execute(context);

      expect(result.execution).toBeDefined();
      expect(result.execution!.completedUnits.length + result.execution!.failedUnits.length).toBe(6);
    });

    it('should emit execution events', async () => {
      const spy = vi.fn();
      eventEmitter.on('execution:started', spy);
      eventEmitter.on('execution:completed', spy);
      eventEmitter.on('execution:batch-started', spy);
      eventEmitter.on('execution:batch-completed', spy);

      const context: PhaseContext = {
        jobId: 'exec-events',
        units: Array(4).fill(null).map((_, i) => ({
          id: `u${i}`,
          name: `Unit${i}`,
          type: 'edit',
          config: {},
        })),
        config: {
          enableResearch: true,
          enablePlanning: true,
          researchDepth: 'standard',
          planningStrategy: 'naive',
          maxAgents: 5,
          minAgents: 1,
          targetUnitsPerAgent: 2,
        },
        plan: {
          agentCount: 2,
          batches: [
            { batchId: 'b1', sequence: 0, units: ['u0', 'u1'], dependencies: [], estimatedDuration: 120 },
            { batchId: 'b2', sequence: 1, units: ['u2', 'u3'], dependencies: [], estimatedDuration: 120 },
          ],
          worktreeAssignments: [
            { agentIndex: 0, unitIds: ['u0', 'u1'], worktreeId: 'wt-1' },
            { agentIndex: 1, unitIds: ['u2', 'u3'], worktreeId: 'wt-2' },
          ],
          criticalPath: ['b1', 'b2'],
          parallelizationFactor: 2,
        },
      };

      await executionPhase.execute(context);

      expect(spy).toHaveBeenCalled();
      const startedCalls = spy.mock.calls.filter(c => c[0].jobId === 'exec-events');
      expect(startedCalls.length).toBeGreaterThan(0);
    });

    it('should track unit-level execution', async () => {
      const context: PhaseContext = {
        jobId: 'unit-track',
        units: [{ id: 'u1', name: 'Test', type: 'edit', config: {} }],
        config: {
          enableResearch: true,
          enablePlanning: true,
          researchDepth: 'standard',
          planningStrategy: 'naive',
          maxAgents: 5,
          minAgents: 1,
          targetUnitsPerAgent: 3,
        },
        plan: {
          agentCount: 1,
          batches: [{ batchId: 'b1', sequence: 0, units: ['u1'], dependencies: [], estimatedDuration: 60 }],
          worktreeAssignments: [{ agentIndex: 0, unitIds: ['u1'], worktreeId: 'wt-1' }],
          criticalPath: ['b1'],
          parallelizationFactor: 1,
        },
      };

      const result = await executionPhase.execute(context);

      expect(result.execution!.partialResults).toHaveLength(1);
      expect(result.execution!.partialResults[0]).toHaveProperty('unitId', 'u1');
      expect(result.execution!.partialResults[0]).toHaveProperty('success');
      expect(result.execution!.partialResults[0]).toHaveProperty('filesChanged');
    });

    it('should track execution metrics', async () => {
      const context: PhaseContext = {
        jobId: 'metrics-track',
        units: Array(5).fill(null).map((_, i) => ({
          id: `u${i}`,
          name: `Unit${i}`,
          type: 'edit',
          config: {},
        })),
        config: {
          enableResearch: true,
          enablePlanning: true,
          researchDepth: 'standard',
          planningStrategy: 'naive',
          maxAgents: 10,
          minAgents: 2,
          targetUnitsPerAgent: 3,
        },
        plan: {
          agentCount: 2,
          batches: [
            { batchId: 'b1', sequence: 0, units: ['u0', 'u1', 'u2'], dependencies: [], estimatedDuration: 180 },
            { batchId: 'b2', sequence: 1, units: ['u3', 'u4'], dependencies: [], estimatedDuration: 120 },
          ],
          worktreeAssignments: [
            { agentIndex: 0, unitIds: ['u0', 'u1', 'u2'], worktreeId: 'wt-1' },
            { agentIndex: 1, unitIds: ['u3', 'u4'], worktreeId: 'wt-2' },
          ],
          criticalPath: ['b1', 'b2'],
          parallelizationFactor: 2.5,
        },
      };

      const result = await executionPhase.execute(context);

      expect(result.execution!.metrics.totalDuration).toBeGreaterThan(0);
      expect(result.execution!.metrics.averageUnitDuration).toBeGreaterThan(0);
      expect(result.execution!.metrics.tokensConsumed).toBeGreaterThan(0);
      expect(result.execution!.metrics.maxConcurrentAgents).toBeGreaterThan(0);
    });

    it('should handle execution failures gracefully', async () => {
      const context: PhaseContext = {
        jobId: 'failure-test',
        units: Array(10).fill(null).map((_, i) => ({
          id: `u${i}`,
          name: `Unit${i}`,
          type: 'edit',
          config: {},
        })),
        config: {
          enableResearch: true,
          enablePlanning: true,
          researchDepth: 'standard',
          planningStrategy: 'naive',
          maxAgents: 10,
          minAgents: 2,
          targetUnitsPerAgent: 3,
        },
        plan: {
          agentCount: 3,
          batches: [
            { batchId: 'b1', sequence: 0, units: ['u0', 'u1', 'u2'], dependencies: [], estimatedDuration: 180 },
            { batchId: 'b2', sequence: 1, units: ['u3', 'u4', 'u5'], dependencies: [], estimatedDuration: 180 },
            { batchId: 'b3', sequence: 2, units: ['u6', 'u7', 'u8', 'u9'], dependencies: [], estimatedDuration: 240 },
          ],
          worktreeAssignments: [
            { agentIndex: 0, unitIds: ['u0', 'u1', 'u2'], worktreeId: 'wt-1' },
            { agentIndex: 1, unitIds: ['u3', 'u4', 'u5'], worktreeId: 'wt-2' },
            { agentIndex: 2, unitIds: ['u6', 'u7', 'u8', 'u9'], worktreeId: 'wt-3' },
          ],
          criticalPath: ['b1', 'b2', 'b3'],
          parallelizationFactor: 3.33,
        },
      };

      const result = await executionPhase.execute(context);

      // Should have both completed and potentially some failed
      expect(result.execution!.completedUnits.length + result.execution!.failedUnits.length).toBe(10);
    });
  });

  describe('Phase Integration', () => {
    it('should run full phase pipeline', async () => {
      const context: PhaseContext = {
        jobId: 'full-pipeline',
        units: Array(8).fill(null).map((_, i) => ({
          id: `u${i}`,
          name: `Unit${i}`,
          type: i % 2 === 0 ? 'refactor' : 'edit',
          config: i > 0 ? { dependencies: [`u${i - 1}`] } : {},
        })),
        config: {
          enableResearch: true,
          enablePlanning: true,
          researchDepth: 'standard',
          planningStrategy: 'dependency-aware',
          maxAgents: 10,
          minAgents: 2,
          targetUnitsPerAgent: 2,
        },
      };

      // Run all phases
      const withResearch = await researchPhase.execute(context);
      expect(withResearch.research).toBeDefined();
      expect(withResearch.research!.contextGathered).toBe(true);

      const withPlan = await planningPhase.execute(withResearch);
      expect(withPlan.plan).toBeDefined();
      expect(withPlan.plan!.agentCount).toBeGreaterThan(0);

      const withExecution = await executionPhase.execute(withPlan);
      expect(withExecution.execution).toBeDefined();
      expect(withExecution.execution!.metrics.totalDuration).toBeGreaterThan(0);
    });

    it('should propagate context through phases', async () => {
      const context: PhaseContext = {
        jobId: 'context-propagate',
        units: [{ id: 'u1', name: 'Test', type: 'edit', config: {} }],
        config: {
          enableResearch: true,
          enablePlanning: true,
          researchDepth: 'deep',
          planningStrategy: 'naive',
          maxAgents: 5,
          minAgents: 1,
          targetUnitsPerAgent: 3,
        },
      };

      const withResearch = await researchPhase.execute(context);
      expect(withResearch.research!.estimatedComplexity).toBe('low');

      const withPlan = await planningPhase.execute(withResearch);
      // Planning should have access to research data
      expect(withPlan.research).toBeDefined();

      const withExecution = await executionPhase.execute(withPlan);
      // Execution should have access to both research and plan
      expect(withExecution.research).toBeDefined();
      expect(withExecution.plan).toBeDefined();
    });
  });
});
