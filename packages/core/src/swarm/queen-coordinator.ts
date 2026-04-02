/**
 * Queen Coordinator - Central Orchestrator for Swarm
 * Based on ruflo architecture - Strategic decision-maker for multi-agent systems
 */

import { EventEmitter } from 'events';
import type { AgentState, AgentType, TaskDefinition, TaskType, TaskPriority, ConsensusResult } from './types.js';
import type { AgentDomain, DomainConfig, DomainStatus } from './types.js';

// =============================================================================
// Types
// =============================================================================

export interface TaskAnalysis {
  analysisId: string;
  taskId: string;
  complexity: number;
  estimatedDurationMs: number;
  requiredCapabilities: string[];
  recommendedDomain: AgentDomain;
  subtasks: SubTask[];
  matchedPatterns: MatchedPattern[];
  resourceRequirements: ResourceRequirements;
  confidence: number;
  timestamp: Date;
}

export interface SubTask {
  id: string;
  name: string;
  description: string;
  type: TaskType;
  priority: TaskPriority;
  dependencies: string[];
  estimatedDurationMs: number;
  requiredCapabilities: string[];
  recommendedDomain: AgentDomain;
}

export interface MatchedPattern {
  patternId: string;
  strategy: string;
  successRate: number;
  relevanceScore: number;
  keyLearnings: string[];
}

export interface ResourceRequirements {
  minAgents: number;
  maxAgents: number;
  memoryMb: number;
  cpuIntensive: boolean;
  ioIntensive: boolean;
  networkRequired: boolean;
}

export interface DelegationPlan {
  planId: string;
  taskId: string;
  analysisId: string;
  primaryAgent: AgentAssignment;
  backupAgents: AgentAssignment[];
  parallelAssignments: ParallelAssignment[];
  strategy: ExecutionStrategy;
  estimatedCompletionMs: number;
  timestamp: Date;
}

export interface AgentAssignment {
  agentId: string;
  domain: AgentDomain;
  taskId: string;
  score: number;
  assignedAt: Date;
}

export interface ParallelAssignment {
  subtaskId: string;
  agentId: string;
  domain: AgentDomain;
  dependencies: string[];
}

export type ExecutionStrategy =
  | 'sequential'
  | 'parallel'
  | 'pipeline'
  | 'fan-out-fan-in'
  | 'hybrid';

export interface AgentScore {
  agentId: string;
  domain: AgentDomain;
  totalScore: number;
  capabilityScore: number;
  loadScore: number;
  performanceScore: number;
  healthScore: number;
  availabilityScore: number;
}

export interface HealthReport {
  reportId: string;
  timestamp: Date;
  overallHealth: number;
  domainHealth: Map<AgentDomain, DomainHealthStatus>;
  agentHealth: AgentHealthEntry[];
  bottlenecks: Bottleneck[];
  alerts: HealthAlert[];
  metrics: HealthMetrics;
  recommendations: string[];
}

export interface DomainHealthStatus {
  domain: AgentDomain;
  health: number;
  activeAgents: number;
  totalAgents: number;
  queuedTasks: number;
  avgResponseTimeMs: number;
  errorRate: number;
}

export interface AgentHealthEntry {
  agentId: string;
  domain: AgentDomain;
  health: number;
  status: string;
  lastHeartbeat: Date;
  currentLoad: number;
  recentErrors: number;
}

export interface Bottleneck {
  type: 'agent' | 'domain' | 'task' | 'resource';
  location: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  description: string;
  impact: string;
  suggestedAction: string;
}

export interface HealthAlert {
  alertId: string;
  type: 'warning' | 'error' | 'critical';
  source: string;
  message: string;
  timestamp: Date;
  acknowledged: boolean;
}

export interface HealthMetrics {
  totalAgents: number;
  activeAgents: number;
  idleAgents: number;
  errorAgents: number;
  totalTasks: number;
  completedTasks: number;
  failedTasks: number;
  avgTaskDurationMs: number;
  taskThroughputPerMin: number;
  consensusSuccessRate: number;
}

export interface Decision {
  decisionId: string;
  type: DecisionType;
  proposal: unknown;
  requiredConsensus: ConsensusType;
  timeout: number;
  initiator: string;
  metadata: Record<string, unknown>;
}

export type DecisionType =
  | 'task-assignment'
  | 'resource-allocation'
  | 'topology-change'
  | 'agent-termination'
  | 'priority-override'
  | 'emergency-action';

export type ConsensusType =
  | 'majority'
  | 'supermajority'
  | 'unanimous'
  | 'weighted'
  | 'queen-override';

export interface TaskResult {
  taskId: string;
  success: boolean;
  output?: unknown;
  error?: string;
  durationMs: number;
  agentId: string;
  domain: AgentDomain;
  metrics: TaskMetrics;
}

export interface TaskMetrics {
  startTime: Date;
  endTime: Date;
  retries: number;
  resourceUsage: {
    memoryMb: number;
    cpuPercent: number;
  };
  stepsCompleted: number;
  qualityScore: number;
}

export interface QueenCoordinatorConfig {
  enableLearning: boolean;
  patternRetrievalK: number;
  patternThreshold: number;
  complexityThresholds: {
    simple: number;
    moderate: number;
    complex: number;
  };
  healthCheckIntervalMs: number;
  bottleneckThresholds: {
    queueDepth: number;
    errorRate: number;
    responseTimeMs: number;
  };
  consensusTimeouts: {
    majority: number;
    supermajority: number;
    unanimous: number;
  };
  enableFailover: boolean;
  maxDelegationAttempts: number;
}

const DEFAULT_CONFIG: QueenCoordinatorConfig = {
  enableLearning: true,
  patternRetrievalK: 5,
  patternThreshold: 0.6,
  complexityThresholds: {
    simple: 0.3,
    moderate: 0.6,
    complex: 0.85,
  },
  healthCheckIntervalMs: 10000,
  bottleneckThresholds: {
    queueDepth: 10,
    errorRate: 0.1,
    responseTimeMs: 5000,
  },
  consensusTimeouts: {
    majority: 5000,
    supermajority: 10000,
    unanimous: 30000,
  },
  enableFailover: true,
  maxDelegationAttempts: 3,
};

// =============================================================================
// Interfaces for Dependencies
// =============================================================================

export interface ISwarmCoordinator {
  getAgentsByDomain(domain: AgentDomain): AgentState[];
  getAllAgents(): AgentState[];
  getAvailableAgents(): AgentState[];
  getMetrics(): import('./types.js').CoordinatorMetrics;
  getDomainConfigs(): Map<AgentDomain, DomainConfig>;
  getStatus(): {
    domains: DomainStatus[];
    metrics: import('./types.js').CoordinatorMetrics;
  };
  assignTaskToDomain(taskId: string, domain: AgentDomain): Promise<string | undefined>;
  proposeConsensus(value: unknown): Promise<ConsensusResult>;
  broadcastMessage(payload: unknown, priority?: 'urgent' | 'high' | 'normal' | 'low'): Promise<void>;
}

// =============================================================================
// Queen Coordinator Class
// =============================================================================

export class QueenCoordinator extends EventEmitter {
  private config: QueenCoordinatorConfig;
  private swarm: ISwarmCoordinator;

  private analysisCache: Map<string, TaskAnalysis> = new Map();
  private delegationPlans: Map<string, DelegationPlan> = new Map();
  private activeDecisions: Map<string, Decision> = new Map();
  private outcomeHistory: TaskResult[] = [];
  private healthHistory: HealthReport[] = [];

  private analysisCounter = 0;
  private planCounter = 0;
  private reportCounter = 0;
  private decisionCounter = 0;

  private healthCheckInterval?: NodeJS.Timeout;
  private lastHealthReport?: HealthReport;

  private analysisLatencies: number[] = [];
  private delegationLatencies: number[] = [];
  private consensusLatencies: number[] = [];

  constructor(
    swarm: ISwarmCoordinator,
    config: Partial<QueenCoordinatorConfig> = {}
  ) {
    super();
    this.swarm = swarm;
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  // ===========================================================================
  // Lifecycle
  // ===========================================================================

  async initialize(): Promise<void> {
    this.startHealthMonitoring();
    this.emitEvent('queen.initialized', {
      config: this.config,
      learningEnabled: this.config.enableLearning,
    });
  }

  async shutdown(): Promise<void> {
    this.stopHealthMonitoring();
    this.emitEvent('queen.shutdown', {
      totalAnalyses: this.analysisCounter,
      totalPlans: this.planCounter,
      totalDecisions: this.decisionCounter,
    });
  }

  // ===========================================================================
  // Strategic Task Analysis
  // ===========================================================================

  async analyzeTask(task: TaskDefinition): Promise<TaskAnalysis> {
    const startTime = performance.now();
    this.analysisCounter++;
    const analysisId = `analysis_${Date.now()}_${this.analysisCounter}`;

    const subtasks = this.decomposeTask(task);
    const requiredCapabilities = this.identifyRequiredCapabilities(task);
    const complexity = this.calculateComplexity(task, subtasks);
    const estimatedDurationMs = this.estimateDuration(task, complexity, subtasks);
    const recommendedDomain = this.determineOptimalDomain(task, requiredCapabilities);
    const matchedPatterns: MatchedPattern[] = []; // Simplified - no neural system
    const resourceRequirements = this.estimateResources(task, complexity);
    const confidence = this.calculateAnalysisConfidence(
      matchedPatterns,
      complexity,
      requiredCapabilities
    );

    const analysis: TaskAnalysis = {
      analysisId,
      taskId: task.id.id,
      complexity,
      estimatedDurationMs,
      requiredCapabilities,
      recommendedDomain,
      subtasks,
      matchedPatterns,
      resourceRequirements,
      confidence,
      timestamp: new Date(),
    };

    this.analysisCache.set(analysisId, analysis);
    const latency = performance.now() - startTime;
    this.analysisLatencies.push(latency);
    if (this.analysisLatencies.length > 100) {
      this.analysisLatencies.shift();
    }

    this.emitEvent('queen.task.analyzed', {
      analysisId,
      taskId: task.id.id,
      complexity,
      recommendedDomain,
      patternsFound: matchedPatterns.length,
      latencyMs: latency,
    });

    return analysis;
  }

  private decomposeTask(task: TaskDefinition): SubTask[] {
    const subtasks: SubTask[] = [];
    if (this.isSimpleTask(task)) {
      return subtasks;
    }
    switch (task.type) {
      case 'coding':
        subtasks.push(...this.decomposeCodingTask(task));
        break;
      case 'testing':
        subtasks.push(...this.decomposeTestingTask(task));
        break;
      case 'research':
        subtasks.push(...this.decomposeResearchTask(task));
        break;
      case 'coordination':
        subtasks.push(...this.decomposeCoordinationTask(task));
        break;
      default:
        subtasks.push(...this.decomposeGenericTask(task));
    }
    return subtasks;
  }

  private isSimpleTask(task: TaskDefinition): boolean {
    const descLength = task.description?.length || 0;
    const isSimpleType = ['documentation', 'review'].includes(task.type);
    return descLength < 200 || isSimpleType;
  }

  private decomposeCodingTask(task: TaskDefinition): SubTask[] {
    return [
      {
        id: `${task.id.id}_design`,
        name: 'Design & Planning',
        description: 'Design the solution architecture',
        type: 'analysis',
        priority: task.priority,
        dependencies: [],
        estimatedDurationMs: 10000,
        requiredCapabilities: ['design', 'architecture'],
        recommendedDomain: 'core',
      },
      {
        id: `${task.id.id}_implement`,
        name: 'Implementation',
        description: 'Implement the designed solution',
        type: 'coding',
        priority: task.priority,
        dependencies: [`${task.id.id}_design`],
        estimatedDurationMs: 30000,
        requiredCapabilities: ['coding', 'implementation'],
        recommendedDomain: 'integration',
      },
      {
        id: `${task.id.id}_test`,
        name: 'Testing',
        description: 'Test the implementation',
        type: 'testing',
        priority: task.priority,
        dependencies: [`${task.id.id}_implement`],
        estimatedDurationMs: 15000,
        requiredCapabilities: ['testing', 'validation'],
        recommendedDomain: 'support',
      },
    ];
  }

  private decomposeTestingTask(task: TaskDefinition): SubTask[] {
    return [
      {
        id: `${task.id.id}_analyze`,
        name: 'Test Analysis',
        description: 'Analyze what needs to be tested',
        type: 'analysis',
        priority: task.priority,
        dependencies: [],
        estimatedDurationMs: 5000,
        requiredCapabilities: ['analysis', 'testing'],
        recommendedDomain: 'support',
      },
      {
        id: `${task.id.id}_execute`,
        name: 'Test Execution',
        description: 'Execute the tests',
        type: 'testing',
        priority: task.priority,
        dependencies: [`${task.id.id}_analyze`],
        estimatedDurationMs: 20000,
        requiredCapabilities: ['testing', 'execution'],
        recommendedDomain: 'support',
      },
    ];
  }

  private decomposeResearchTask(task: TaskDefinition): SubTask[] {
    return [
      {
        id: `${task.id.id}_gather`,
        name: 'Information Gathering',
        description: 'Gather relevant information',
        type: 'research',
        priority: task.priority,
        dependencies: [],
        estimatedDurationMs: 15000,
        requiredCapabilities: ['research', 'analysis'],
        recommendedDomain: 'core',
      },
      {
        id: `${task.id.id}_analyze`,
        name: 'Analysis',
        description: 'Analyze gathered information',
        type: 'analysis',
        priority: task.priority,
        dependencies: [`${task.id.id}_gather`],
        estimatedDurationMs: 10000,
        requiredCapabilities: ['analysis', 'synthesis'],
        recommendedDomain: 'core',
      },
    ];
  }

  private decomposeCoordinationTask(task: TaskDefinition): SubTask[] {
    return [
      {
        id: `${task.id.id}_plan`,
        name: 'Planning',
        description: 'Create coordination plan',
        type: 'coordination',
        priority: task.priority,
        dependencies: [],
        estimatedDurationMs: 5000,
        requiredCapabilities: ['planning', 'coordination'],
        recommendedDomain: 'queen',
      },
      {
        id: `${task.id.id}_execute`,
        name: 'Execution',
        description: 'Execute coordination plan',
        type: 'coordination',
        priority: task.priority,
        dependencies: [`${task.id.id}_plan`],
        estimatedDurationMs: 10000,
        requiredCapabilities: ['coordination', 'oversight'],
        recommendedDomain: 'queen',
      },
    ];
  }

  private decomposeGenericTask(task: TaskDefinition): SubTask[] {
    return [
      {
        id: `${task.id.id}_execute`,
        name: 'Task Execution',
        description: task.description,
        type: task.type,
        priority: task.priority,
        dependencies: [],
        estimatedDurationMs: 20000,
        requiredCapabilities: this.identifyRequiredCapabilities(task),
        recommendedDomain: this.inferDomainFromType(task.type),
      },
    ];
  }

  private identifyRequiredCapabilities(task: TaskDefinition): string[] {
    const capabilities: Set<string> = new Set();
    const typeCapabilities: Record<TaskType, string[]> = {
      research: ['research', 'analysis', 'synthesis'],
      analysis: ['analysis', 'reasoning', 'synthesis'],
      coding: ['coding', 'implementation', 'debugging'],
      testing: ['testing', 'validation', 'quality'],
      review: ['review', 'analysis', 'feedback'],
      documentation: ['documentation', 'writing', 'clarity'],
      coordination: ['coordination', 'planning', 'oversight'],
      consensus: ['consensus', 'voting', 'agreement'],
      custom: ['general', 'execution'],
    };
    for (const cap of typeCapabilities[task.type] || ['general']) {
      capabilities.add(cap);
    }
    const descLower = (task.description || '').toLowerCase();
    if (descLower.includes('security')) capabilities.add('security');
    if (descLower.includes('performance')) capabilities.add('performance');
    if (descLower.includes('architecture')) capabilities.add('architecture');
    if (descLower.includes('integration')) capabilities.add('integration');
    if (descLower.includes('deploy')) capabilities.add('deployment');
    return Array.from(capabilities);
  }

  private calculateComplexity(task: TaskDefinition, subtasks: SubTask[]): number {
    let complexity = 0.3;
    complexity += subtasks.length * 0.1;
    const totalDeps = subtasks.reduce((sum, st) => sum + st.dependencies.length, 0);
    complexity += totalDeps * 0.05;
    const priorityMultipliers: Record<TaskPriority, number> = {
      critical: 1.3,
      high: 1.15,
      normal: 1.0,
      low: 0.9,
      background: 0.8,
    };
    complexity *= priorityMultipliers[task.priority];
    const typeComplexity: Record<TaskType, number> = {
      coordination: 0.2,
      consensus: 0.25,
      coding: 0.15,
      testing: 0.1,
      analysis: 0.1,
      research: 0.1,
      review: 0.05,
      documentation: 0.05,
      custom: 0.1,
    };
    complexity += typeComplexity[task.type] || 0.1;
    const descLength = task.description?.length || 0;
    complexity += Math.min(descLength / 2000, 0.2);
    return Math.min(complexity, 1.0);
  }

  private estimateDuration(
    task: TaskDefinition,
    complexity: number,
    subtasks: SubTask[]
  ): number {
    const baseDurations: Record<TaskType, number> = {
      research: 30000,
      analysis: 20000,
      coding: 60000,
      testing: 30000,
      review: 15000,
      documentation: 20000,
      coordination: 10000,
      consensus: 15000,
      custom: 30000,
    };
    const baseDuration = baseDurations[task.type] || 30000;
    const complexityMultiplier = 0.5 + complexity * 1.5;
    const subtaskDuration = subtasks.reduce((sum, st) => sum + st.estimatedDurationMs, 0);
    return Math.round(baseDuration * complexityMultiplier + subtaskDuration * 0.5);
  }

  private determineOptimalDomain(
    task: TaskDefinition,
    capabilities: string[]
  ): AgentDomain {
    if (capabilities.includes('security')) return 'security';
    if (capabilities.includes('coordination') || capabilities.includes('planning')) return 'queen';
    if (capabilities.includes('testing') || capabilities.includes('performance')) return 'support';
    if (capabilities.includes('integration')) return 'integration';
    return this.inferDomainFromType(task.type);
  }

  private inferDomainFromType(type: TaskType): AgentDomain {
    const typeDomains: Record<TaskType, AgentDomain> = {
      coordination: 'queen',
      consensus: 'queen',
      coding: 'integration',
      testing: 'support',
      review: 'security',
      analysis: 'core',
      research: 'core',
      documentation: 'support',
      custom: 'core',
    };
    return typeDomains[type] || 'core';
  }

  private calculateAnalysisConfidence(
    patterns: MatchedPattern[],
    complexity: number,
    capabilities: string[]
  ): number {
    let confidence = 0.5;
    confidence += patterns.length * 0.1;
    confidence += (1 - complexity) * 0.2;
    confidence += Math.min(capabilities.length * 0.05, 0.15);
    const avgPatternSuccess = patterns.length > 0
      ? patterns.reduce((sum, p) => sum + p.successRate, 0) / patterns.length
      : 0;
    confidence += avgPatternSuccess * 0.1;
    return Math.min(confidence, 0.95);
  }

  private estimateResources(
    task: TaskDefinition,
    complexity: number
  ): ResourceRequirements {
    const baseMemory = 512; // MB
    const complexityMultiplier = 1 + complexity * 2;

    return {
      minAgents: 1,
      maxAgents: Math.max(1, Math.ceil(complexity * 3)),
      memoryMb: Math.round(baseMemory * complexityMultiplier),
      cpuIntensive: complexity > 0.6,
      ioIntensive: ['coding', 'testing', 'research'].includes(task.type),
      networkRequired: task.type === 'research' || task.type === 'coordination',
    };
  }

  // ===========================================================================
  // Agent Delegation
  // ===========================================================================

  async delegateToAgents(task: TaskDefinition, analysis: TaskAnalysis): Promise<DelegationPlan> {
    const startTime = performance.now();
    this.planCounter++;
    const planId = `plan_${Date.now()}_${this.planCounter}`;

    const agentScores = this.scoreAgents(task, analysis.matchedPatterns);
    const primaryAgent = this.selectPrimaryAgent(task, agentScores, analysis);
    const backupAgents = this.selectBackupAgents(task, agentScores, primaryAgent);
    const parallelAssignments = this.createParallelAssignments(
      analysis.subtasks,
      agentScores
    );
    const strategy = this.determineExecutionStrategy(analysis);

    const plan: DelegationPlan = {
      planId,
      taskId: task.id.id,
      analysisId: analysis.analysisId,
      primaryAgent,
      backupAgents,
      parallelAssignments,
      strategy,
      estimatedCompletionMs: analysis.estimatedDurationMs,
      timestamp: new Date(),
    };

    this.delegationPlans.set(planId, plan);
    await this.executeDelegation(plan);

    const latency = performance.now() - startTime;
    this.delegationLatencies.push(latency);
    if (this.delegationLatencies.length > 100) {
      this.delegationLatencies.shift();
    }

    this.emitEvent('queen.task.delegated', {
      planId,
      taskId: task.id.id,
      primaryAgent: primaryAgent.agentId,
      strategy,
      latencyMs: latency,
    });

    return plan;
  }

  scoreAgents(task: TaskDefinition, patterns: MatchedPattern[]): AgentScore[] {
    const agents = this.swarm.getAllAgents();
    const scores: AgentScore[] = [];
    for (const agent of agents) {
      const score = this.scoreAgent(agent, task, patterns);
      scores.push(score);
    }
    scores.sort((a, b) => b.totalScore - a.totalScore);
    return scores;
  }

  private scoreAgent(
    agent: AgentState,
    task: TaskDefinition,
    patterns: MatchedPattern[]
  ): AgentScore {
    const domain = this.getAgentDomain(agent);
    const capabilityScore = this.calculateCapabilityScore(agent, task);
    const loadScore = 1 - agent.workload;
    const performanceScore = this.calculatePerformanceScore(agent, patterns);
    const healthScore = agent.health;
    const availabilityScore = agent.status === 'idle' ? 1.0 :
      agent.status === 'busy' ? 0.3 : 0.0;
    const totalScore =
      capabilityScore * 0.30 +
      loadScore * 0.20 +
      performanceScore * 0.25 +
      healthScore * 0.15 +
      availabilityScore * 0.10;

    return {
      agentId: agent.id.id,
      domain,
      totalScore,
      capabilityScore,
      loadScore,
      performanceScore,
      healthScore,
      availabilityScore,
    };
  }

  private calculateCapabilityScore(agent: AgentState, task: TaskDefinition): number {
    let score = 0.5;
    const typeMatches: Record<TaskType, AgentType[]> = {
      research: ['researcher'],
      analysis: ['analyst', 'researcher'],
      coding: ['coder'],
      testing: ['tester'],
      review: ['reviewer'],
      documentation: ['documenter'],
      coordination: ['coordinator', 'queen'],
      consensus: ['coordinator', 'queen'],
      custom: ['worker'],
    };
    const preferredTypes = typeMatches[task.type] || ['worker'];
    if (preferredTypes.includes(agent.type)) {
      score += 0.3;
    }
    const caps = agent.capabilities;
    if (task.type === 'coding' && caps.codeGeneration) score += 0.1;
    if (task.type === 'review' && caps.codeReview) score += 0.1;
    if (task.type === 'testing' && caps.testing) score += 0.1;
    if (task.type === 'coordination' && caps.coordination) score += 0.1;
    return Math.min(score, 1.0);
  }

  private calculatePerformanceScore(
    agent: AgentState,
    patterns: MatchedPattern[]
  ): number {
    let score = agent.metrics.successRate;
    const agentDomain = this.getAgentDomain(agent);
    for (const pattern of patterns) {
      if (pattern.strategy.toLowerCase().includes(agentDomain)) {
        score += pattern.successRate * 0.1;
      }
    }
    return Math.min(score, 1.0);
  }

  private getAgentDomain(agent: AgentState): AgentDomain {
    switch (agent.type) {
      case 'queen':
        return 'queen';
      case 'specialist':
        return 'security';
      case 'architect':
        return 'core';
      case 'coder':
        return 'integration';
      case 'tester':
        return 'support';
      default:
        return 'core';
    }
  }

  private selectPrimaryAgent(
    task: TaskDefinition,
    scores: AgentScore[],
    analysis: TaskAnalysis
  ): AgentAssignment {
    if (scores.length === 0) {
      throw new Error('No agents available for selection');
    }
    const domainAgents = scores.filter(s => s.domain === analysis.recommendedDomain);
    const bestScore = domainAgents.length > 0 ? domainAgents[0] : scores[0];
    if (!bestScore) {
      throw new Error('Failed to select primary agent');
    }
    return {
      agentId: bestScore.agentId,
      domain: bestScore.domain,
      taskId: task.id.id,
      score: bestScore.totalScore,
      assignedAt: new Date(),
    };
  }

  private selectBackupAgents(
    task: TaskDefinition,
    scores: AgentScore[],
    primary: AgentAssignment
  ): AgentAssignment[] {
    const backups: AgentAssignment[] = [];
    for (const score of scores) {
      if (score.agentId === primary.agentId) continue;
      if (score.totalScore < 0.3) continue;
      if (backups.length >= 2) break;
      backups.push({
        agentId: score.agentId,
        domain: score.domain,
        taskId: task.id.id,
        score: score.totalScore,
        assignedAt: new Date(),
      });
    }
    return backups;
  }

  private createParallelAssignments(
    subtasks: SubTask[],
    scores: AgentScore[]
  ): ParallelAssignment[] {
    if (scores.length === 0) {
      return [];
    }
    const assignments: ParallelAssignment[] = [];
    for (const subtask of subtasks) {
      const domainScores = scores.filter(s => s.domain === subtask.recommendedDomain);
      const bestScore = domainScores.length > 0 ? domainScores[0] : scores[0];
      if (!bestScore) continue;
      assignments.push({
        subtaskId: subtask.id,
        agentId: bestScore.agentId,
        domain: subtask.recommendedDomain,
        dependencies: subtask.dependencies,
      });
    }
    return assignments;
  }

  private determineExecutionStrategy(analysis: TaskAnalysis): ExecutionStrategy {
    const subtaskCount = analysis.subtasks.length;
    if (subtaskCount === 0) {
      return 'sequential';
    }
    const hasDependencies = analysis.subtasks.some(st => st.dependencies.length > 0);
    if (!hasDependencies && subtaskCount > 2) {
      return 'parallel';
    }
    if (hasDependencies && subtaskCount > 3) {
      return 'pipeline';
    }
    if (analysis.complexity > 0.7) {
      return 'fan-out-fan-in';
    }
    return 'hybrid';
  }

  private async executeDelegation(plan: DelegationPlan): Promise<void> {
    await this.swarm.assignTaskToDomain(plan.taskId, plan.primaryAgent.domain);
    await this.swarm.broadcastMessage(
      {
        type: 'delegation',
        planId: plan.planId,
        taskId: plan.taskId,
        primaryAgent: plan.primaryAgent.agentId,
        strategy: plan.strategy,
      },
      'normal'
    );
  }

  // ===========================================================================
  // Swarm Health Monitoring
  // ===========================================================================

  async monitorSwarmHealth(): Promise<HealthReport> {
    this.reportCounter++;
    const reportId = `health_${Date.now()}_${this.reportCounter}`;

    const agents = this.swarm.getAllAgents();
    const status = this.swarm.getStatus();
    const metrics = this.swarm.getMetrics();

    const domainHealth = this.computeDomainHealth(status.domains);
    const agentHealth = this.computeAgentHealth(agents);
    const bottlenecks = this.detectBottlenecks(status, agents, metrics);
    const alerts = this.generateAlerts(bottlenecks, agentHealth, metrics);
    const overallHealth = this.calculateOverallHealth(domainHealth, agentHealth, bottlenecks);
    const recommendations = this.generateRecommendations(bottlenecks, overallHealth);

    const healthMetrics: HealthMetrics = {
      totalAgents: agents.length,
      activeAgents: agents.filter(a => a.status === 'idle' || a.status === 'busy').length,
      idleAgents: agents.filter(a => a.status === 'idle').length,
      errorAgents: agents.filter(a => a.status === 'error').length,
      totalTasks: metrics.totalTasks,
      completedTasks: metrics.completedTasks,
      failedTasks: metrics.failedTasks,
      avgTaskDurationMs: metrics.avgTaskDurationMs,
      taskThroughputPerMin: metrics.completedTasks / Math.max(metrics.uptime / 60, 1),
      consensusSuccessRate: metrics.consensusSuccessRate,
    };

    const report: HealthReport = {
      reportId,
      timestamp: new Date(),
      overallHealth,
      domainHealth,
      agentHealth,
      bottlenecks,
      alerts,
      metrics: healthMetrics,
      recommendations,
    };

    this.healthHistory.push(report);
    if (this.healthHistory.length > 100) {
      this.healthHistory.shift();
    }
    this.lastHealthReport = report;

    this.emitEvent('queen.health.report', {
      reportId,
      overallHealth,
      bottleneckCount: bottlenecks.length,
      alertCount: alerts.length,
    });

    return report;
  }

  private computeDomainHealth(domains: DomainStatus[]): Map<AgentDomain, DomainHealthStatus> {
    const health = new Map<AgentDomain, DomainHealthStatus>();
    for (const domain of domains) {
      const utilization = domain.agentCount > 0
        ? domain.busyAgents / domain.agentCount
        : 0;
      const queuePressure = domain.tasksQueued > 5 ? 0.3 : domain.tasksQueued * 0.05;
      const domainHealth = Math.max(0, 1 - queuePressure - (1 - utilization) * 0.2);
      health.set(domain.name, {
        domain: domain.name,
        health: domainHealth,
        activeAgents: domain.availableAgents + domain.busyAgents,
        totalAgents: domain.agentCount,
        queuedTasks: domain.tasksQueued,
        avgResponseTimeMs: 0,
        errorRate: 0,
      });
    }
    return health;
  }

  private computeAgentHealth(agents: AgentState[]): AgentHealthEntry[] {
    return agents.map(agent => ({
      agentId: agent.id.id,
      domain: this.getAgentDomain(agent),
      health: agent.health,
      status: agent.status,
      lastHeartbeat: agent.lastHeartbeat,
      currentLoad: agent.workload,
      recentErrors: agent.metrics.tasksFailed,
    }));
  }

  private detectBottlenecks(
    status: { domains: DomainStatus[]; metrics: import('./types.js').CoordinatorMetrics },
    agents: AgentState[],
    metrics: import('./types.js').CoordinatorMetrics
  ): Bottleneck[] {
    const bottlenecks: Bottleneck[] = [];
    for (const domain of status.domains) {
      if (domain.tasksQueued > this.config.bottleneckThresholds.queueDepth) {
        bottlenecks.push({
          type: 'domain',
          location: domain.name,
          severity: domain.tasksQueued > 20 ? 'critical' : 'high',
          description: `High task queue depth in ${domain.name} domain`,
          impact: `${domain.tasksQueued} tasks waiting for processing`,
          suggestedAction: `Consider scaling ${domain.name} domain agents`,
        });
      }
    }
    const errorAgents = agents.filter(a => a.status === 'error');
    if (errorAgents.length > 0) {
      bottlenecks.push({
        type: 'agent',
        location: errorAgents.map(a => a.id.id).join(', '),
        severity: errorAgents.length > 3 ? 'critical' : 'medium',
        description: `${errorAgents.length} agents in error state`,
        impact: 'Reduced processing capacity',
        suggestedAction: 'Investigate and recover error agents',
      });
    }
    if (metrics.coordinationLatencyMs > this.config.bottleneckThresholds.responseTimeMs) {
      bottlenecks.push({
        type: 'resource',
        location: 'coordination',
        severity: 'high',
        description: 'High coordination latency detected',
        impact: `Current latency: ${metrics.coordinationLatencyMs}ms`,
        suggestedAction: 'Optimize coordination or reduce concurrent tasks',
      });
    }
    return bottlenecks;
  }

  private generateAlerts(
    bottlenecks: Bottleneck[],
    agentHealth: AgentHealthEntry[],
    metrics: import('./types.js').CoordinatorMetrics
  ): HealthAlert[] {
    const alerts: HealthAlert[] = [];
    for (const bottleneck of bottlenecks) {
      if (bottleneck.severity === 'critical' || bottleneck.severity === 'high') {
        alerts.push({
          alertId: `alert_${Date.now()}_${alerts.length}`,
          type: bottleneck.severity === 'critical' ? 'critical' : 'error',
          source: bottleneck.location,
          message: bottleneck.description,
          timestamp: new Date(),
          acknowledged: false,
        });
      }
    }
    const avgHealth = agentHealth.length > 0
      ? agentHealth.reduce((sum, a) => sum + a.health, 0) / agentHealth.length
      : 1.0;
    if (avgHealth < 0.5) {
      alerts.push({
        alertId: `alert_${Date.now()}_health`,
        type: avgHealth < 0.3 ? 'critical' : 'warning',
        source: 'swarm',
        message: `Low average agent health: ${(avgHealth * 100).toFixed(1)}%`,
        timestamp: new Date(),
        acknowledged: false,
      });
    }
    const failureRate = metrics.totalTasks > 0
      ? metrics.failedTasks / metrics.totalTasks
      : 0;
    if (failureRate > this.config.bottleneckThresholds.errorRate) {
      alerts.push({
        alertId: `alert_${Date.now()}_failures`,
        type: failureRate > 0.2 ? 'critical' : 'warning',
        source: 'tasks',
        message: `High task failure rate: ${(failureRate * 100).toFixed(1)}%`,
        timestamp: new Date(),
        acknowledged: false,
      });
    }
    return alerts;
  }

  private calculateOverallHealth(
    domainHealth: Map<AgentDomain, DomainHealthStatus>,
    agentHealth: AgentHealthEntry[],
    bottlenecks: Bottleneck[]
  ): number {
    const domainHealthAvg = domainHealth.size > 0
      ? Array.from(domainHealth.values()).reduce((sum, d) => sum + d.health, 0) / domainHealth.size
      : 1.0;
    const agentHealthAvg = agentHealth.length > 0
      ? agentHealth.reduce((sum, a) => sum + a.health, 0) / agentHealth.length
      : 1.0;
    const bottleneckPenalty = bottlenecks.reduce((penalty, b) => {
      switch (b.severity) {
        case 'critical': return penalty + 0.2;
        case 'high': return penalty + 0.1;
        case 'medium': return penalty + 0.05;
        case 'low': return penalty + 0.02;
        default: return penalty;
      }
    }, 0);
    const overallHealth = (domainHealthAvg * 0.4 + agentHealthAvg * 0.4) - bottleneckPenalty;
    return Math.max(0, Math.min(1, overallHealth));
  }

  private generateRecommendations(bottlenecks: Bottleneck[], overallHealth: number): string[] {
    const recommendations: string[] = [];
    for (const bottleneck of bottlenecks) {
      recommendations.push(bottleneck.suggestedAction);
    }
    if (overallHealth < 0.5) {
      recommendations.push('Consider reducing task load or adding more agents');
    }
    if (overallHealth < 0.3) {
      recommendations.push('URGENT: Investigate system-wide issues immediately');
    }
    return [...new Set(recommendations)];
  }

  private startHealthMonitoring(): void {
    this.healthCheckInterval = setInterval(async () => {
      try {
        await this.monitorSwarmHealth();
      } catch (error) {
        this.emitEvent('queen.health.error', { error: String(error) });
      }
    }, this.config.healthCheckIntervalMs);
  }

  private stopHealthMonitoring(): void {
    if (this.healthCheckInterval) {
      clearInterval(this.healthCheckInterval);
      this.healthCheckInterval = undefined;
    }
  }

  // ===========================================================================
  // Consensus Coordination
  // ===========================================================================

  async coordinateConsensus(decision: Decision): Promise<ConsensusResult> {
    const startTime = performance.now();
    this.decisionCounter++;

    const result = await this.swarm.proposeConsensus(decision.proposal);

    const latency = performance.now() - startTime;
    this.consensusLatencies.push(latency);
    if (this.consensusLatencies.length > 100) {
      this.consensusLatencies.shift();
    }

    this.emitEvent('queen.consensus.completed', {
      decisionId: decision.decisionId,
      type: decision.requiredConsensus,
      approved: result.approved,
      approvalRate: result.approvalRate,
      latencyMs: latency,
    });

    return result;
  }

  // ===========================================================================
  // Learning from Outcomes
  // ===========================================================================

  async recordOutcome(task: TaskDefinition, result: TaskResult): Promise<void> {
    this.outcomeHistory.push(result);
    if (this.outcomeHistory.length > 1000) {
      this.outcomeHistory.shift();
    }

    this.emitEvent('queen.outcome.recorded', {
      taskId: task.id.id,
      success: result.success,
      durationMs: result.durationMs,
      qualityScore: result.metrics.qualityScore,
    });
  }

  // ===========================================================================
  // Utility Methods
  // ===========================================================================

  getLastHealthReport(): HealthReport | undefined {
    return this.lastHealthReport;
  }

  getOutcomeHistory(): TaskResult[] {
    return [...this.outcomeHistory];
  }

  getAnalysisCache(): Map<string, TaskAnalysis> {
    return new Map(this.analysisCache);
  }

  getDelegationPlans(): Map<string, DelegationPlan> {
    return new Map(this.delegationPlans);
  }

  getPerformanceStats() {
    const avg = (arr: number[]) => arr.length > 0
      ? arr.reduce((a, b) => a + b, 0) / arr.length
      : 0;
    return {
      avgAnalysisLatencyMs: avg(this.analysisLatencies),
      avgDelegationLatencyMs: avg(this.delegationLatencies),
      avgConsensusLatencyMs: avg(this.consensusLatencies),
      totalAnalyses: this.analysisCounter,
      totalDelegations: this.planCounter,
      totalDecisions: this.decisionCounter,
    };
  }

  isLearningEnabled(): boolean {
    return this.config.enableLearning;
  }

  private emitEvent(type: string, data: Record<string, unknown>): void {
    const event = {
      id: `event_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`,
      type,
      source: 'queen-coordinator',
      timestamp: new Date(),
      data,
    };
    this.emit(type, event);
    this.emit('event', event);
  }
}

// =============================================================================
// Factory Function
// =============================================================================

export function createQueenCoordinator(
  swarm: ISwarmCoordinator,
  config?: Partial<QueenCoordinatorConfig>
): QueenCoordinator {
  return new QueenCoordinator(swarm, config);
}

export default QueenCoordinator;
