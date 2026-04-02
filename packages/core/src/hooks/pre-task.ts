/**
 * Pre-Task Hooks - Task Preparation and Context Loading
 *
 * Handles automatic agent spawning, memory loading, topology optimization,
 * and complexity estimation before task execution.
 */

import type {
  HookContext,
  HookResult,
  PreTaskPayload,
  PreTaskHookConfig,
  SideEffect
} from './types.js';

export interface PreTaskAnalysis {
  complexity: 'low' | 'medium' | 'high' | 'critical';
  estimatedMinutes: number;
  recommendedAgents: string[];
  recommendedTopology: 'hierarchical' | 'mesh' | 'adaptive' | 'ring';
  memoryKeys: string[];
  dependencies: string[];
}

interface PreTaskMetadata {
  complexity?: string;
  estimatedMinutes?: number;
  recommendedTopology?: string;
  memoryKeys?: string[];
  [key: string]: unknown;
}

export class PreTaskHookManager {
  private config: PreTaskHookConfig;

  constructor(config: PreTaskHookConfig) {
    this.config = {
      autoSpawnAgents: true,
      loadMemory: true,
      optimizeTopology: true,
      estimateComplexity: true,
      minComplexityForSwarm: 3,
      ...config
    };
  }

  /**
   * Execute pre-task hook
   */
  async execute(payload: PreTaskPayload, context: HookContext): Promise<HookResult> {
    if (!this.config.enabled) {
      return { continue: true, reason: 'Pre-task hooks disabled' };
    }

    const startTime = Date.now();
    const sideEffects: SideEffect[] = [];
    const metadata: PreTaskMetadata = {};

    try {
      // 1. Analyze task complexity
      let analysis: PreTaskAnalysis | undefined;
      if (this.config.estimateComplexity || payload.estimateComplexity) {
        analysis = await this.analyzeTask(payload, context);
        metadata.complexity = analysis.complexity;
        metadata.estimatedMinutes = analysis.estimatedMinutes;
        metadata.recommendedTopology = analysis.recommendedTopology;
      }

      // 2. Load relevant memory
      let memoryLoaded = false;
      if (this.config.loadMemory || payload.loadMemory) {
        const memoryKeys = await this.loadRelevantMemory(payload, context, analysis);
        memoryLoaded = memoryKeys.length > 0;
        metadata.memoryKeys = memoryKeys;

        if (memoryLoaded) {
          sideEffects.push({
            type: 'memory',
            action: 'retrieve',
            data: { keys: memoryKeys, namespace: context.memory.namespace }
          });
        }
      }

      // 3. Optimize topology
      let topology: string | undefined;
      if (this.config.optimizeTopology || payload.optimizeTopology) {
        topology = this.optimizeTopology(analysis, payload);
        metadata.topology = topology;
      }

      // 4. Auto-spawn agents if needed
      let agentsSpawned = 0;
      if ((this.config.autoSpawnAgents || payload.autoSpawnAgents) && analysis) {
        const shouldSpawn = analysis.complexity !== 'low' ||
          (analysis.estimatedMinutes > 15);

        if (shouldSpawn) {
          agentsSpawned = await this.spawnAgents(analysis, context);
          metadata.agentsSpawned = agentsSpawned;

          if (agentsSpawned > 0) {
            sideEffects.push({
              type: 'mcp',
              action: 'agent_spawn',
              data: { count: agentsSpawned, types: analysis.recommendedAgents }
            });
          }
        }
      }

      // 5. Store pre-task context
      sideEffects.push({
        type: 'memory',
        action: 'store',
        data: {
          key: `pre-task/${payload.taskId || Date.now()}`,
          value: {
            description: payload.description,
            timestamp: startTime,
            analysis,
            metadata
          },
          namespace: context.memory.namespace,
          ttl: 86400000 // 24 hours
        }
      });

      return {
        continue: true,
        reason: 'Pre-task preparation complete',
        metadata: {
          ...metadata,
          duration: Date.now() - startTime,
          memoryLoaded,
          agentsSpawned
        },
        sideEffects
      };
    } catch (error) {
      return {
        continue: true, // Don't block on hook failure
        reason: 'Pre-task hook failed but continuing',
        warnings: [error instanceof Error ? error.message : String(error)],
        metadata: { duration: Date.now() - startTime, error: true }
      };
    }
  }

  /**
   * Analyze task complexity and requirements
   */
  private async analyzeTask(
    payload: PreTaskPayload,
    context: HookContext
  ): Promise<PreTaskAnalysis> {
    const description = payload.description.toLowerCase();

    // Complexity indicators
    const complexityKeywords = {
      critical: ['architecture', 'refactor', 'redesign', 'migration', 'rewrite'],
      high: ['implement', 'build', 'create', 'develop', 'feature', 'api', 'database'],
      medium: ['update', 'modify', 'improve', 'enhance', 'optimize', 'debug'],
      low: ['fix', 'tweak', 'adjust', 'format', 'lint', 'typo', 'comment']
    };

    // Determine complexity
    let complexity: PreTaskAnalysis['complexity'] = 'low';
    for (const [level, keywords] of Object.entries(complexityKeywords)) {
      if (keywords.some(kw => description.includes(kw))) {
        complexity = level as PreTaskAnalysis['complexity'];
        break;
      }
    }

    // Count components
    const components = this.extractComponents(description);
    if (components.length >= 5) complexity = 'critical';
    else if (components.length >= 3 && complexity !== 'critical') complexity = 'high';

    // Estimate duration
    const estimatedMinutes = this.estimateDuration(description, complexity, components.length);

    // Recommend agents based on complexity and components
    const recommendedAgents = this.recommendAgents(description, components, complexity);

    // Recommend topology
    const recommendedTopology = this.recommendTopology(complexity, components.length);

    // Find relevant memory keys
    const memoryKeys = this.findRelevantMemoryKeys(description, components);

    // Extract dependencies
    const dependencies = this.extractDependencies(description);

    return {
      complexity,
      estimatedMinutes,
      recommendedAgents,
      recommendedTopology,
      memoryKeys,
      dependencies
    };
  }

  /**
   * Extract components from task description
   */
  private extractComponents(description: string): string[] {
    const componentPatterns = [
      /\b(api|backend|frontend|database|ui|auth|payment|notification|cache|queue)\b/gi,
      /\b(test|spec|integration|unit|e2e)\b/gi,
      /\b(docs?|readme|documentation)\b/gi,
      /\b(ci|cd|pipeline|deploy|docker)\b/gi
    ];

    const components = new Set<string>();
    for (const pattern of componentPatterns) {
      const matches = description.match(pattern);
      if (matches) {
        matches.forEach(m => components.add(m.toLowerCase()));
      }
    }

    return Array.from(components);
  }

  /**
   * Estimate task duration in minutes
   */
  private estimateDuration(
    description: string,
    complexity: PreTaskAnalysis['complexity'],
    componentCount: number
  ): number {
    const baseMinutes: Record<typeof complexity, number> = {
      low: 10,
      medium: 30,
      high: 60,
      critical: 120
    };

    let minutes = baseMinutes[complexity];

    // Add time for additional components
    minutes += componentCount * 15;

    // Adjust for specific keywords
    if (description.includes('test')) minutes += 20;
    if (description.includes('docs')) minutes += 15;
    if (description.includes('refactor')) minutes *= 1.5;

    return Math.round(minutes);
  }

  /**
   * Recommend agent types for the task
   */
  private recommendAgents(
    description: string,
    components: string[],
    complexity: PreTaskAnalysis['complexity']
  ): string[] {
    const agents = new Set<string>();

    // Always include task orchestrator for medium+ complexity
    if (complexity !== 'low') {
      agents.add('task-orchestrator');
    }

    // Add agents based on components
    if (components.some(c => ['api', 'backend'].includes(c))) {
      agents.add('backend-dev');
    }
    if (components.some(c => ['frontend', 'ui'].includes(c))) {
      agents.add('coder');
    }
    if (components.some(c => ['database', 'db'].includes(c))) {
      agents.add('code-analyzer');
    }
    if (components.some(c => ['test', 'spec'].includes(c))) {
      agents.add('tester');
    }
    if (components.some(c => ['auth', 'security'].includes(c))) {
      agents.add('reviewer');
    }

    // Add based on complexity
    if (complexity === 'critical') {
      agents.add('system-architect');
      agents.add('researcher');
    }
    if (complexity === 'high') {
      agents.add('planner');
    }

    return Array.from(agents);
  }

  /**
   * Recommend swarm topology
   */
  private recommendTopology(
    complexity: PreTaskAnalysis['complexity'],
    componentCount: number
  ): PreTaskAnalysis['recommendedTopology'] {
    if (complexity === 'critical' || componentCount >= 5) {
      return 'hierarchical';
    }
    if (complexity === 'high' || componentCount >= 3) {
      return 'adaptive';
    }
    if (componentCount >= 2) {
      return 'mesh';
    }
    return 'ring';
  }

  /**
   * Find relevant memory keys from previous sessions
   */
  private findRelevantMemoryKeys(description: string, components: string[]): string[] {
    const keys: string[] = [];

    // Extract topic keywords
    const topics = components.concat(
      description.split(/\s+/).filter(w => w.length > 4)
    );

    // Generate potential memory keys
    for (const topic of topics.slice(0, 5)) {
      keys.push(`swarm/*/context/${topic}`);
      keys.push(`patterns/${topic}`);
    }

    return keys;
  }

  /**
   * Extract dependencies from description
   */
  private extractDependencies(description: string): string[] {
    const deps: string[] = [];

    // Look for dependency indicators
    const depPatterns = [
      /depends?\s+on\s+(\w+)/gi,
      /requires?\s+(\w+)/gi,
      /needs?\s+(\w+)/gi,
      /after\s+(\w+)/gi
    ];

    for (const pattern of depPatterns) {
      let match: RegExpExecArray | null;
      while ((match = pattern.exec(description)) !== null) {
        deps.push(match[1]!.toLowerCase());
      }
    }

    return deps;
  }

  /**
   * Load relevant memory for the task
   */
  private async loadRelevantMemory(
    payload: PreTaskPayload,
    context: HookContext,
    analysis?: PreTaskAnalysis
  ): Promise<string[]> {
    const memoryKeys: string[] = [];

    if (analysis?.memoryKeys) {
      memoryKeys.push(...analysis.memoryKeys);
    }

    // Add context-specific keys
    const topic = payload.description.split(' ').slice(0, 3).join('-').toLowerCase();
    memoryKeys.push(`swarm/${topic}/context`);

    return memoryKeys;
  }

  /**
   * Optimize topology based on analysis
   */
  private optimizeTopology(
    analysis: PreTaskAnalysis | undefined,
    payload: PreTaskPayload
  ): string {
    if (analysis?.recommendedTopology) {
      return analysis.recommendedTopology;
    }
    return 'mesh';
  }

  /**
   * Spawn agents for the task
   */
  private async spawnAgents(
    analysis: PreTaskAnalysis,
    context: HookContext
  ): Promise<number> {
    // In a real implementation, this would call MCP tools or APIs
    // For now, return the count of recommended agents
    return analysis.recommendedAgents.length;
  }

  /**
   * Update configuration
   */
  updateConfig(config: Partial<PreTaskHookConfig>): void {
    this.config = { ...this.config, ...config };
  }

  /**
   * Get current configuration
   */
  getConfig(): PreTaskHookConfig {
    return { ...this.config };
  }
}
