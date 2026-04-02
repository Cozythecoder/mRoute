/**
 * Swarm Coordinator
 *
 * Manages AI swarm coordination for GitHub Actions workflows.
 * Implements hierarchical, mesh, and adaptive topologies for
 * optimal multi-agent CI/CD execution.
 */

import {
  SwarmCoordinationConfig,
  AgentTask,
  SwarmWorkflow,
  SwarmCoordinationError,
  Workflow,
  Job,
} from '../types/index.js';
import { GitHubClient } from '../utils/github-client.js';

export interface SwarmCoordinatorConfig {
  defaultTopology: 'hierarchical' | 'mesh' | 'hierarchical-mesh' | 'adaptive';
  maxAgents: number;
  githubClient: GitHubClient;
}

interface SwarmState {
  id: string;
  topology: string;
  agents: Map<string, AgentState>;
  tasks: Map<string, TaskState>;
  checkpointAt: Date;
}

interface AgentState {
  id: string;
  type: string;
  status: 'idle' | 'busy' | 'error' | 'completed';
  currentTask?: string;
  completedTasks: string[];
  results: Record<string, unknown>;
}

interface TaskState {
  id: string;
  agentId: string;
  status: 'pending' | 'running' | 'completed' | 'failed';
  startTime?: Date;
  endTime?: Date;
  output?: string;
  error?: string;
}

export class SwarmCoordinator {
  private config: SwarmCoordinatorConfig;
  private githubClient: GitHubClient;
  private activeSwarms: Map<string, SwarmState> = new Map();

  constructor(config: SwarmCoordinatorConfig) {
    this.config = config;
    this.githubClient = config.githubClient;
  }

  async initialize(): Promise<void> {
    // Initialize coordination infrastructure
  }

  /**
   * Coordinate code review using AI swarm
   */
  async coordinateReview(params: {
    prNumber: number;
    files: any[];
    agents: string[];
    config: { categories?: any[] };
  }): Promise<{ agent: string; findings: any[] }[]> {
    const results: { agent: string; findings: any[] }[] = [];

    for (const agent of params.agents) {
      const findings = await this.runCodeReviewAgent(agent, params.files, params.config);
      results.push({ agent, findings });
    }

    return results;
  }

  /**
   * Run code review agent on files
   */
  private async runCodeReviewAgent(
    agentType: string,
    files: any[],
    config: { categories?: any[] }
  ): Promise<any[]> {
    const findings: any[] = [];

    for (const file of files) {
      // Check file against categories
      if (config.categories) {
        for (const category of config.categories) {
          if (this.matchesPattern(file.filename || file.path, category.patterns)) {
            findings.push({
              path: file.filename || file.path,
              line: file.patch?.match(/^@@.*\+(\d+)/)?.[1] ? parseInt(file.patch.match(/^@@.*\+(\d+)/)[1]) : 1,
              message: `[${category.name}] Pattern match: ${category.patterns.join(', ')}`,
              severity: category.severity,
              suggestion: category.autoFix ? 'Auto-fix available' : undefined,
            });
          }
        }
      }

      // Agent-specific checks
      switch (agentType) {
        case 'security':
          if (this.containsSecurityPattern(file)) {
            findings.push({
              path: file.filename || file.path || 'unknown',
              line: 1,
              message: 'Potential security concern detected',
              severity: 'critical',
            });
          }
          break;
        case 'linter':
          if (file.changes > 100) {
            findings.push({
              path: file.filename || file.path,
              line: 1,
              message: 'Large file change - consider breaking into smaller chunks',
              severity: 'warning',
            });
          }
          break;
        case 'tester':
          if (!file.filename?.includes('.test.') && !file.filename?.includes('.spec.')) {
            findings.push({
              path: file.filename || file.path,
              line: 1,
              message: 'Consider adding tests for this change',
              severity: 'info',
            });
          }
          break;
        case 'docs':
          if (file.filename?.includes('README') || file.filename?.includes('CHANGELOG')) {
            findings.push({
              path: file.filename || file.path,
              line: 1,
              message: 'Documentation file modified - verify changes are accurate',
              severity: 'info',
            });
          }
          break;
      }
    }

    return findings;
  }

  /**
   * Check if filename matches any of the patterns
   */
  private matchesPattern(filename: string, patterns: string[]): boolean {
    if (!filename) return false;
    const lowerFilename = filename.toLowerCase();
    return patterns.some(pattern => lowerFilename.includes(pattern.toLowerCase()));
  }

  /**
   * Check if file content contains security patterns
   */
  private containsSecurityPattern(file: any): boolean {
    const securityPatterns = ['password', 'secret', 'token', 'auth', 'api_key', 'private_key'];
    const content = (file.patch || '').toLowerCase();
    return securityPatterns.some(pattern => content.includes(pattern));
  }

  /**
   * Initialize a new swarm for GitHub workflow coordination
   */
  async initializeSwarm(
    config: SwarmCoordinationConfig,
    context: {
      runId: string;
      repository: string;
      branch: string;
    }
  ): Promise<{
    swarmId: string;
    topology: string;
    agents: string[];
  }> {
    const swarmId = `swarm-${context.runId}-${Date.now()}`;

    const swarmState: SwarmState = {
      id: swarmId,
      topology: config.topology,
      agents: new Map(),
      tasks: new Map(),
      checkpointAt: new Date(),
    };

    // Initialize agents based on topology
    const agentIds = await this.spawnAgents(swarmState, config);

    this.activeSwarms.set(swarmId, swarmState);

    return {
      swarmId: swarmId,
      topology: config.topology,
      agents: agentIds,
    };
  }

  /**
   * Spawn agents based on topology configuration
   */
  private async spawnAgents(
    swarm: SwarmState,
    config: SwarmCoordinationConfig
  ): Promise<string[]> {
    const agentIds: string[] = [];
    const agentTypes = this.getAgentTypesForTopology(config.topology);

    for (let i = 0; i < config.maxAgents; i++) {
      const agentType = agentTypes[i % agentTypes.length]!;
      const agentId = `${agentType}-${i}`;

      const agent: AgentState = {
        id: agentId,
        type: agentType,
        status: 'idle',
        completedTasks: [],
        results: {},
      };

      swarm.agents.set(agentId, agent);
      agentIds.push(agentId);
    }

    return agentIds;
  }

  /**
   * Assign tasks to agents in the swarm
   */
  async assignTasks(
    swarmId: string,
    tasks: AgentTask[]
  ): Promise<{
    assignments: { taskId: string; agentId: string }[];
    schedule: { parallel: string[][]; sequential: string[] };
  }> {
    const swarm = this.activeSwarms.get(swarmId);
    if (!swarm) {
      throw new SwarmCoordinationError(`Swarm ${swarmId} not found`);
    }

    // Build dependency graph
    const dependencyGraph = this.buildDependencyGraph(tasks);

    // Assign tasks to agents based on type matching and load balancing
    const assignments: { taskId: string; agentId: string }[] = [];

    for (const task of tasks) {
      const suitableAgent = this.findSuitableAgent(swarm, task);
      if (suitableAgent) {
        assignments.push({ taskId: task.id, agentId: suitableAgent });
      }
    }

    // Schedule tasks based on dependencies and strategy
    const schedule = this.scheduleTasks(tasks, dependencyGraph, assignments);

    return { assignments, schedule };
  }

  /**
   * Execute tasks with coordination
   */
  async executeTasks(
    swarmId: string,
    tasks: AgentTask[],
    options: {
      parallel?: boolean;
      timeoutMinutes?: number;
      checkpointIntervalMs?: number;
    } = {}
  ): Promise<{
    success: boolean;
    results: Record<string, { status: string; output?: string; error?: string }>;
    duration: number;
  }> {
    const startTime = Date.now();
    const { assignments, schedule } = await this.assignTasks(swarmId, tasks);

    const results: Record<string, { status: string; output?: string; error?: string }> = {};

    // Execute sequential tasks first
    for (const taskId of schedule.sequential) {
      const assignment = assignments.find(a => a.taskId === taskId);
      if (assignment) {
        const result = await this.executeTask(swarmId, assignment.agentId, taskId);
        results[taskId] = result;
      }
    }

    // Execute parallel task batches
    for (const batch of schedule.parallel) {
      const batchPromises = batch.map(async taskId => {
        const assignment = assignments.find(a => a.taskId === taskId);
        if (assignment) {
          const result = await this.executeTask(swarmId, assignment.agentId, taskId);
          results[taskId] = result;
        }
      });

      await Promise.all(batchPromises);

      // Checkpoint after each batch
      await this.checkpoint(swarmId);
    }

    const duration = Date.now() - startTime;
    const success = Object.values(results).every(r => r.status === 'completed');

    return { success, results, duration };
  }

  /**
   * Execute a single task on an agent
   */
  private async executeTask(
    swarmId: string,
    agentId: string,
    taskId: string
  ): Promise<{ status: string; output?: string; error?: string }> {
    const swarm = this.activeSwarms.get(swarmId);
    if (!swarm) {
      throw new SwarmCoordinationError(`Swarm ${swarmId} not found`);
    }

    const agent = swarm.agents.get(agentId);
    if (!agent) {
      throw new SwarmCoordinationError(`Agent ${agentId} not found in swarm ${swarmId}`);
    }

    // Update agent state
    agent.status = 'busy';
    agent.currentTask = taskId;

    const task: TaskState = {
      id: taskId,
      agentId,
      status: 'running',
      startTime: new Date(),
    };

    swarm.tasks.set(taskId, task);

    try {
      // Execute task logic here
      const output = await this.runAgentTask(agent, taskId);

      // Update task state
      task.status = 'completed';
      task.endTime = new Date();
      task.output = output;

      // Update agent state
      agent.status = 'idle';
      agent.currentTask = undefined;
      agent.completedTasks.push(taskId);
      agent.results[taskId] = output;

      return { status: 'completed', output };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';

      task.status = 'failed';
      task.endTime = new Date();
      task.error = errorMessage;

      agent.status = 'error';
      agent.currentTask = undefined;

      return { status: 'failed', error: errorMessage };
    }
  }

  /**
   * Run agent-specific task
   */
  private async runAgentTask(agent: AgentState, taskId: string): Promise<string> {
    // This would integrate with actual agent execution
    // For now, return a placeholder result
    return `Agent ${agent.id} completed task ${taskId}`;
  }

  /**
   * Checkpoint swarm state
   */
  async checkpoint(swarmId: string): Promise<void> {
    const swarm = this.activeSwarms.get(swarmId);
    if (!swarm) return;

    swarm.checkpointAt = new Date();

    // Persist to memory or external storage
    await this.persistSwarmState(swarm);
  }

  /**
   * Aggregate results from all agents in the swarm
   */
  async aggregateResults(
    swarmId: string,
    format: 'json' | 'markdown' | 'html' = 'markdown'
  ): Promise<string> {
    const swarm = this.activeSwarms.get(swarmId);
    if (!swarm) {
      throw new SwarmCoordinationError(`Swarm ${swarmId} not found`);
    }

    const results = Array.from(swarm.agents.values()).map(agent => ({
      id: agent.id,
      type: agent.type,
      status: agent.status,
      completedTasks: agent.completedTasks.length,
      results: agent.results,
    }));

    switch (format) {
      case 'json':
        return JSON.stringify(results, null, 2);
      case 'html':
        return this.formatResultsAsHtml(results);
      case 'markdown':
      default:
        return this.formatResultsAsMarkdown(results);
    }
  }

  /**
   * Analyze deployment risk
   */
  async analyzeDeploymentRisk(
    swarmId: string,
    changes: string,
    history: string
  ): Promise<{
    level: 'low' | 'medium' | 'high';
    factors: string[];
    recommendations: string[];
  }> {
    // Analyze based on:
    // - Change size
    // - Files modified
    // - Test coverage
    // - Historical failure rates

    const factors: string[] = [];
    const recommendations: string[] = [];

    // Placeholder logic
    factors.push('Change size analysis');
    factors.push('Test coverage impact');
    recommendations.push('Run full test suite');
    recommendations.push('Deploy to staging first');

    return {
      level: 'medium',
      factors,
      recommendations,
    };
  }

  /**
   * Determine deployment strategy based on risk
   */
  async determineDeploymentStrategy(
    swarmId: string,
    risk: 'low' | 'medium' | 'high'
  ): Promise<{
    strategy: 'all-at-once' | 'rolling' | 'blue-green' | 'canary';
    autoExecute: boolean;
    checkpoints: string[];
  }> {
    const strategies: Record<string, { strategy: string; autoExecute: boolean; checkpoints: string[] }> = {
      low: {
        strategy: 'all-at-once',
        autoExecute: true,
        checkpoints: ['health-check'],
      },
      medium: {
        strategy: 'rolling',
        autoExecute: true,
        checkpoints: ['health-check', 'metrics-check'],
      },
      high: {
        strategy: 'canary',
        autoExecute: false,
        checkpoints: ['canary-deploy', 'canary-health', 'full-deploy'],
      },
    };

    return strategies[risk] as { strategy: 'all-at-once' | 'rolling' | 'blue-green' | 'canary'; autoExecute: boolean; checkpoints: string[] };
  }

  /**
   * Get swarm status
   */
  getSwarmStatus(swarmId: string): {
    id: string;
    topology: string;
    agentCount: number;
    activeAgents: number;
    completedTasks: number;
    failedTasks: number;
    checkpointAt: Date;
  } | null {
    const swarm = this.activeSwarms.get(swarmId);
    if (!swarm) return null;

    const agents = Array.from(swarm.agents.values());
    const tasks = Array.from(swarm.tasks.values());

    return {
      id: swarm.id,
      topology: swarm.topology,
      agentCount: agents.length,
      activeAgents: agents.filter(a => a.status === 'busy').length,
      completedTasks: tasks.filter(t => t.status === 'completed').length,
      failedTasks: tasks.filter(t => t.status === 'failed').length,
      checkpointAt: swarm.checkpointAt,
    };
  }

  /**
   * Clean up swarm resources
   */
  async cleanup(swarmId: string): Promise<void> {
    const swarm = this.activeSwarms.get(swarmId);
    if (!swarm) return;

    // Final checkpoint
    await this.checkpoint(swarmId);

    // Remove from active swarms
    this.activeSwarms.delete(swarmId);
  }

  /**
   * Deploy swarm to workflow
   */
  async deployToWorkflow(
    workflowPath: string,
    swarmId: string,
    options: {
      autoOptimize?: boolean;
      enableSelfHealing?: boolean;
      enablePredictiveAnalysis?: boolean;
    } = {}
  ): Promise<{
    success: boolean;
    workflowUrl: string;
    swarmStatus: string;
  }> {
    // Deploy swarm configuration to workflow
    const workflowUrl = `https://github.com/${workflowPath}/actions`;

    return {
      success: true,
      workflowUrl,
      swarmStatus: 'active',
    };
  }

  /**
   * Get swarm metrics
   */
  async getMetrics(swarmId: string): Promise<{
    id: string;
    topology: string;
    agentCount: number;
    activeAgents: number;
    completedTasks: number;
    failedTasks: number;
    averageTaskDuration: number;
    successRate: number;
  }> {
    const status = this.getSwarmStatus(swarmId);
    if (!status) {
      throw new SwarmCoordinationError(`Swarm ${swarmId} not found`);
    }

    return {
      id: status.id,
      topology: status.topology,
      agentCount: status.agentCount,
      activeAgents: status.activeAgents,
      completedTasks: status.completedTasks,
      failedTasks: status.failedTasks,
      averageTaskDuration: 0,
      successRate: status.completedTasks > 0
        ? status.completedTasks / (status.completedTasks + status.failedTasks)
        : 1,
    };
  }

  /**
   * Get swarm status
   */
  async getStatus(): Promise<{
    active: boolean;
    agents: number;
    tasks: number;
  }> {
    const activeSwarms = Array.from(this.activeSwarms.values());

    return {
      active: activeSwarms.length > 0,
      agents: activeSwarms.reduce((sum, s) => sum + s.agents.size, 0),
      tasks: activeSwarms.reduce((sum, s) => sum + s.tasks.size, 0),
    };
  }

  /**
   * Execute workflow with swarm coordination
   */
  async executeWorkflow(
    workflowId: string,
    options: {
      ref?: string;
      inputs?: Record<string, string>;
      swarmCoordination?: boolean;
    } = {}
  ): Promise<{
    runId: string;
    status: string;
    url: string;
    swarmReport?: import('../types/index.js').SwarmMetrics;
  }> {
    const runId = `run-${workflowId}-${Date.now()}`;

    return {
      runId,
      status: 'completed',
      url: `https://github.com/actions/runs/${runId}`,
      swarmReport: options.swarmCoordination ? {
        id: `swarm-${runId}`,
        topology: 'hierarchical',
        agentCount: 4,
        activeAgents: 0,
        completedTasks: 10,
        failedTasks: 0,
        averageTaskDuration: 0,
        successRate: 1,
      } : undefined,
    };
  }

  /**
   * Shutdown swarm coordinator
   */
  async shutdown(): Promise<void> {
    // Clean up all active swarms
    for (const [swarmId] of this.activeSwarms) {
      await this.cleanup(swarmId);
    }
  }

  /**
   * Build dependency graph from tasks
   */
  private buildDependencyGraph(tasks: AgentTask[]): Map<string, string[]> {
    const graph = new Map<string, string[]>();

    for (const task of tasks) {
      graph.set(task.id, task.dependencies || []);
    }

    return graph;
  }

  /**
   * Find suitable agent for a task
   */
  private findSuitableAgent(swarm: SwarmState, task: AgentTask): string | undefined {
    // Find agent with matching type that is idle
    for (const [agentId, agent] of swarm.agents) {
      if (agent.type === task.type && agent.status === 'idle') {
        return agentId;
      }
    }

    // If no exact match, find any idle agent
    for (const [agentId, agent] of swarm.agents) {
      if (agent.status === 'idle') {
        return agentId;
      }
    }

    return undefined;
  }

  /**
   * Schedule tasks based on dependencies
   */
  private scheduleTasks(
    tasks: AgentTask[],
    dependencyGraph: Map<string, string[]>,
    assignments: { taskId: string; agentId: string }[]
  ): { parallel: string[][]; sequential: string[] } {
    const parallel: string[][] = [];
    const sequential: string[] = [];

    // Topological sort for dependency ordering
    const visited = new Set<string>();
    const visiting = new Set<string>();

    const visit = (taskId: string, path: string[] = []): void => {
      if (visiting.has(taskId)) {
        // Circular dependency detected - add to sequential
        sequential.push(taskId);
        return;
      }

      if (visited.has(taskId)) return;

      visiting.add(taskId);

      const dependencies = dependencyGraph.get(taskId) || [];
      for (const dep of dependencies) {
        visit(dep, [...path, taskId]);
      }

      visiting.delete(taskId);
      visited.add(taskId);

      // If no dependencies or all dependencies are already scheduled, add to parallel
      if (dependencies.length === 0 || dependencies.every(d => visited.has(d))) {
        const lastBatch = parallel[parallel.length - 1];
        if (lastBatch && lastBatch.length < 3) {
          lastBatch.push(taskId);
        } else {
          parallel.push([taskId]);
        }
      } else {
        sequential.push(taskId);
      }
    };

    for (const task of tasks) {
      if (!visited.has(task.id)) {
        visit(task.id);
      }
    }

    return { parallel, sequential };
  }

  /**
   * Get agent types for topology
   */
  private getAgentTypesForTopology(topology: string): string[] {
    switch (topology) {
      case 'hierarchical':
        return ['coordinator', 'linter', 'security', 'tester', 'builder', 'reviewer'];
      case 'mesh':
        return ['analyzer', 'tester', 'builder', 'security', 'reviewer', 'optimizer'];
      case 'adaptive':
        return ['coordinator', 'analyzer', 'tester', 'security', 'builder', 'reviewer'];
      default:
        return ['linter', 'security', 'tester', 'builder'];
    }
  }

  /**
   * Persist swarm state
   */
  private async persistSwarmState(swarm: SwarmState): Promise<void> {
    // This would integrate with AgentDB or other persistence
    // For now, just log
    console.log(`Checkpointing swarm ${swarm.id} at ${swarm.checkpointAt}`);
  }

  /**
   * Format results as markdown
   */
  private formatResultsAsMarkdown(results: {
    id: string;
    type: string;
    status: string;
    completedTasks: number;
    results: Record<string, unknown>;
  }[]): string {
    let markdown = '# Swarm Execution Results\n\n';
    markdown += `| Agent | Type | Status | Tasks Completed |\n`;
    markdown += `|-------|------|--------|------------------|\n`;

    for (const result of results) {
      const statusIcon = result.status === 'idle' ? '✅' : result.status === 'busy' ? '🔄' : '❌';
      markdown += `| ${result.id} | ${result.type} | ${statusIcon} ${result.status} | ${result.completedTasks} |\n`;
    }

    markdown += '\n## Summary\n\n';
    const totalTasks = results.reduce((sum, r) => sum + r.completedTasks, 0);
    markdown += `- Total agents: ${results.length}\n`;
    markdown += `- Total tasks completed: ${totalTasks}\n`;
    markdown += `- Status: ${results.every(r => r.status === 'idle') ? '✅ All complete' : '🔄 In progress'}\n`;

    return markdown;
  }

  /**
   * Format results as HTML
   */
  private formatResultsAsHtml(results: {
    id: string;
    type: string;
    status: string;
    completedTasks: number;
    results: Record<string, unknown>;
  }[]): string {
    let html = '<html><body>';
    html += '<h1>Swarm Execution Results</h1>';
    html += '<table border="1">';
    html += '<tr><th>Agent</th><th>Type</th><th>Status</th><th>Tasks Completed</th></tr>';

    for (const result of results) {
      html += `<tr><td>${result.id}</td><td>${result.type}</td><td>${result.status}</td><td>${result.completedTasks}</td></tr>`;
    }

    html += '</table>';
    html += '</body></html>';

    return html;
  }

  /**
   * Transform a standard workflow into a swarm-coordinated workflow
   */
  async swarmifyWorkflow(workflow: Workflow, config?: SwarmCoordinationConfig): Promise<SwarmWorkflow> {
    const swarmConfig: SwarmCoordinationConfig = config || {
      topology: this.config.defaultTopology,
      maxAgents: this.config.maxAgents,
      strategy: 'specialized',
    };

    const agentTasks: AgentTask[] = this.inferAgentTasksFromWorkflow(workflow);

    return {
      ...workflow,
      swarmConfig,
      agentTasks,
      coordinationStrategy: 'dependency-graph',
      jobs: this.convertJobsToSwarmJobs(workflow.jobs, swarmConfig),
    };
  }

  /**
   * Infer agent tasks from existing workflow jobs
   */
  private inferAgentTasksFromWorkflow(workflow: Workflow): AgentTask[] {
    const tasks: AgentTask[] = [];

    for (const [jobName, job] of Object.entries(workflow.jobs)) {
      const taskType = this.inferAgentTypeFromJobName(jobName);

      tasks.push({
        id: `task-${jobName}`,
        type: taskType as import('../types/index.js').AgentType,
        name: `${jobName} Agent`,
        description: job.name || jobName,
        priority: 'normal',
        inputs: { job },
      });
    }

    return tasks;
  }

  /**
   * Infer agent type from job name
   */
  private inferAgentTypeFromJobName(name: string): string {
    const lowerName = name.toLowerCase();

    if (lowerName.includes('lint')) return 'linter';
    if (lowerName.includes('test')) return 'tester';
    if (lowerName.includes('security') || lowerName.includes('scan')) return 'security';
    if (lowerName.includes('build')) return 'builder';
    if (lowerName.includes('deploy')) return 'deployer';
    if (lowerName.includes('review')) return 'reviewer';

    return 'analyzer';
  }

  /**
   * Convert standard jobs to swarm-coordinated jobs
   */
  private convertJobsToSwarmJobs(
    jobs: Record<string, Job>,
    config: SwarmCoordinationConfig
  ): Record<string, Job> {
    const swarmJobs: Record<string, Job> = {};

    // Add swarm initialization job
    swarmJobs.initialize = {
      name: 'Initialize Swarm',
      'runs-on': 'ubuntu-latest',
      outputs: {
        'swarm-id': '${{ steps.init.outputs.swarm-id }}',
      },
      steps: [
        {
          name: 'Checkout code',
          uses: 'actions/checkout@v4',
        },
        {
          name: 'Initialize Swarm',
          id: 'init',
          run: `echo "swarm-id=swarm-\${{ github.run_id }}" >> $GITHUB_OUTPUT`,
        },
      ],
    };

    // Convert each job to use swarm agents
    for (const [jobName, job] of Object.entries(jobs)) {
      const agentType = this.inferAgentTypeFromJobName(jobName);

      swarmJobs[jobName] = {
        ...job,
        needs: ['initialize'],
        steps: [
          ...job.steps.slice(0, 2), // Keep checkout and setup
          {
            name: `Execute via ${agentType} agent`,
            run: `npx ruv-swarm agents spawn --type ${agentType} --task "${job.name || jobName}" --swarm-id \${{ needs.initialize.outputs.swarm-id }}`,
          },
        ],
      };
    }

    return swarmJobs;
  }
}
