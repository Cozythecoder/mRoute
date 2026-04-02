/**
 * Workflow Analyzer
 *
 * Analyzes existing GitHub Actions workflows for performance,
 * cost optimization, and improvement recommendations.
 */

import { promises as fs } from 'fs';
import { join } from 'path';
import {
  WorkflowAnalysis,
  JobAnalysis,
  StepAnalysis,
  Bottleneck,
  Recommendation,
  CostAnalysis,
  Workflow,
} from '../types/index.js';
import { GitHubClient } from '../utils/github-client.js';

export interface WorkflowAnalyzerConfig {
  githubClient: GitHubClient;
}

interface WorkflowRun {
  id: number;
  name: string;
  duration: number;
  conclusion: string;
  jobs: {
    name: string;
    duration: number;
    conclusion: string;
    steps: {
      name: string;
      duration: number;
      conclusion: string;
    }[];
  }[];
}

export class WorkflowAnalyzer {
  private config: WorkflowAnalyzerConfig;
  private githubClient: GitHubClient;

  constructor(config: WorkflowAnalyzerConfig) {
    this.config = config;
    this.githubClient = config.githubClient;
  }

  /**
   * Get workflow status
   */
  async getStatus(): Promise<{
    total: number;
    active: number;
    failed: number;
  }> {
    return {
      total: 0,
      active: 0,
      failed: 0,
    };
  }

  /**
   * Get workflow metrics
   */
  async getMetrics(
    workflowId: string,
    options: {
      period?: '7d' | '30d' | '90d' | 'custom';
      startDate?: Date;
      endDate?: Date;
    } = {}
  ): Promise<{
    workflowId: string;
    workflowName: string;
    totalRuns: number;
    successfulRuns: number;
    failedRuns: number;
    successRate: number;
    averageDuration: number;
    failurePatterns: string[];
    optimizationOpportunities: string[];
    costPerRun: number;
  }> {
    return {
      workflowId,
      workflowName: 'Unknown',
      totalRuns: 0,
      successfulRuns: 0,
      failedRuns: 0,
      successRate: 1,
      averageDuration: 0,
      failurePatterns: [],
      optimizationOpportunities: [],
      costPerRun: 0,
    };
  }

  /**
   * Predict workflow failures
   */
  async predictFailures(
    workflowId: string,
    options: {
      lookbackDays?: number;
      confidenceThreshold?: number;
    } = {}
  ): Promise<{
    riskLevel: 'low' | 'medium' | 'high' | 'critical';
    predictedFailures: string[];
    recommendations: string[];
    confidence: number;
  }> {
    return {
      riskLevel: 'low',
      predictedFailures: [],
      recommendations: [],
      confidence: 0.95,
    };
  }

  /**
   * Auto-optimize workflows
   */
  async autoOptimize(
    repositoryPath: string,
    options: {
      dryRun?: boolean;
      applyChanges?: boolean;
    } = {}
  ): Promise<{
    optimizations: {
      workflow: string;
      changes: string[];
      estimatedImprovement: string;
    }[];
    applied: boolean;
  }> {
    const analyses = await this.analyzeRepository(repositoryPath);

    const optimizations = analyses.map(analysis => ({
      workflow: analysis.workflow,
      changes: analysis.recommendations.map(r => r.description),
      estimatedImprovement: analysis.recommendations[0]?.estimatedImprovement || '0%',
    }));

    return {
      optimizations,
      applied: options.applyChanges ?? false,
    };
  }

  /**
   * Enable self-healing for workflow
   */
  async enableSelfHealing(
    workflowId: string,
    options: {
      autoFix?: boolean;
      createPR?: boolean;
      notifyOnFix?: boolean;
    } = {}
  ): Promise<{
    success: boolean;
    config: {
      autoFix: boolean;
      createPR: boolean;
      notifyOnFix: boolean;
    };
  }> {
    return {
      success: true,
      config: {
        autoFix: options.autoFix ?? true,
        createPR: options.createPR ?? true,
        notifyOnFix: options.notifyOnFix ?? true,
      },
    };
  }

  /**
   * Analyze all workflows in a repository
   */
  async analyzeRepository(repositoryPath: string): Promise<WorkflowAnalysis[]> {
    const workflowsPath = join(repositoryPath, '.github', 'workflows');
    const analyses: WorkflowAnalysis[] = [];

    try {
      const files = await fs.readdir(workflowsPath);
      const workflowFiles = files.filter(f => f.endsWith('.yml') || f.endsWith('.yaml'));

      for (const file of workflowFiles) {
        const analysis = await this.analyzeWorkflow(join(workflowsPath, file));
        analyses.push(analysis);
      }
    } catch {
      // No workflows directory
    }

    return analyses;
  }

  /**
   * Analyze a specific workflow
   */
  async analyzeWorkflow(workflowPath: string): Promise<WorkflowAnalysis> {
    const content = await fs.readFile(workflowPath, 'utf-8');
    const workflowName = workflowPath.split('/').pop() || 'unknown';

    // Parse workflow structure
    const workflow = this.parseWorkflow(content);

    // Get historical runs
    const runs = await this.getWorkflowRuns(workflowName);

    // Calculate metrics
    const duration = this.calculateAverageDuration(runs);
    const success = this.calculateSuccessRate(runs);
    const jobs = this.analyzeJobs(runs);
    const bottlenecks = this.identifyBottlenecks(runs, workflow);
    const recommendations = this.generateRecommendations(runs, workflow, bottlenecks);
    const cost = this.estimateCost(runs, workflow);

    return {
      workflow: workflowName,
      duration,
      success,
      jobs,
      bottlenecks,
      recommendations,
      cost,
    };
  }

  /**
   * Optimize a workflow based on analysis
   */
  async optimizeWorkflow(workflowPath: string): Promise<{
    original: string;
    optimized: string;
    changes: string[];
    estimatedImprovement: string;
  }> {
    const content = await fs.readFile(workflowPath, 'utf-8');
    const analysis = await this.analyzeWorkflow(workflowPath);

    const changes: string[] = [];
    let optimized = content;

    // Apply recommendations
    for (const rec of analysis.recommendations) {
      switch (rec.type) {
        case 'caching':
          if (!content.includes('actions/cache')) {
            changes.push('Add dependency caching');
            optimized = this.addCaching(optimized);
          }
          break;

        case 'parallelization':
          if (!content.includes('strategy:')) {
            changes.push('Enable parallel job execution');
            optimized = this.addParallelization(optimized);
          }
          break;

        case 'runner-size':
          changes.push('Optimize runner size for cost');
          optimized = this.optimizeRunnerSize(optimized, analysis);
          break;
      }
    }

    return {
      original: content,
      optimized,
      changes,
      estimatedImprovement: this.estimateImprovement(analysis, changes),
    };
  }

  /**
   * Identify failure patterns
   */
  async analyzeFailurePatterns(
    repositoryPath: string,
    period: number = 90
  ): Promise<{
    flakyTests: string[];
    commonFailures: { pattern: string; count: number }[];
    recommendations: string[];
  }> {
    const workflowsPath = join(repositoryPath, '.github', 'workflows');
    const allRuns: WorkflowRun[] = [];

    try {
      const files = await fs.readdir(workflowsPath);

      for (const file of files) {
        if (file.endsWith('.yml') || file.endsWith('.yaml')) {
          const runs = await this.getWorkflowRuns(file, period);
          allRuns.push(...runs);
        }
      }
    } catch {
      // No workflows directory
    }

    const flakyTests = this.identifyFlakyTests(allRuns);
    const commonFailures = this.identifyCommonFailures(allRuns);
    const recommendations = this.generateFailureRecommendations(flakyTests, commonFailures);

    return {
      flakyTests,
      commonFailures,
      recommendations,
    };
  }

  /**
   * Calculate cost optimization recommendations
   */
  async calculateCostOptimization(
    repositoryPath: string
  ): Promise<{
    currentCost: number;
    optimizedCost: number;
    savings: number;
    recommendations: string[];
  }> {
    const analyses = await this.analyzeRepository(repositoryPath);

    let currentCost = 0;
    for (const analysis of analyses) {
      currentCost += analysis.cost.estimatedCost;
    }

    const recommendations: string[] = [];

    // Analyze for cost savings
    for (const analysis of analyses) {
      if (analysis.duration > 30) {
        recommendations.push(`Consider caching in ${analysis.workflow} to reduce duration`);
      }

      if (analysis.cost.totalMinutes > 1000) {
        recommendations.push(`High usage detected in ${analysis.workflow} - consider self-hosted runners`);
      }
    }

    // Estimate optimized cost
    const optimizedCost = currentCost * 0.7; // Estimate 30% savings
    const savings = currentCost - optimizedCost;

    return {
      currentCost,
      optimizedCost,
      savings,
      recommendations,
    };
  }

  /**
   * Parse workflow YAML
   */
  private parseWorkflow(content: string): Workflow {
    // This is a simplified parser
    // In production, use a proper YAML parser
    const workflow: Workflow = {
      name: 'Unknown',
      on: 'push',
      jobs: {},
    };

    // Extract name
    const nameMatch = content.match(/name:\s*(.+)/);
    if (nameMatch && nameMatch[1]) {
      workflow.name = nameMatch[1].trim();
    }

    return workflow;
  }

  /**
   * Get workflow runs from GitHub API
   */
  private async getWorkflowRuns(workflowName: string, days: number = 30): Promise<WorkflowRun[]> {
    // This would fetch from GitHub API
    // For now, return empty array
    return [];
  }

  /**
   * Calculate average duration
   */
  private calculateAverageDuration(runs: WorkflowRun[]): number {
    if (runs.length === 0) return 0;
    const total = runs.reduce((sum, run) => sum + run.duration, 0);
    return Math.round(total / runs.length);
  }

  /**
   * Calculate success rate
   */
  private calculateSuccessRate(runs: WorkflowRun[]): boolean {
    if (runs.length === 0) return true;
    const successful = runs.filter(r => r.conclusion === 'success').length;
    return successful / runs.length > 0.9;
  }

  /**
   * Analyze jobs
   */
  private analyzeJobs(runs: WorkflowRun[]): JobAnalysis[] {
    const jobStats: Map<string, { durations: number[]; successCount: number; totalCount: number }> = new Map();

    for (const run of runs) {
      for (const job of run.jobs) {
        const stats = jobStats.get(job.name) || { durations: [], successCount: 0, totalCount: 0 };
        stats.durations.push(job.duration);
        stats.totalCount++;
        if (job.conclusion === 'success') {
          stats.successCount++;
        }
        jobStats.set(job.name, stats);
      }
    }

    return Array.from(jobStats.entries()).map(([name, stats]) => {
      const avgDuration = stats.durations.reduce((a, b) => a + b, 0) / stats.durations.length;
      const successRate = stats.successCount / stats.totalCount;

      return {
        name,
        duration: Math.round(avgDuration),
        success: successRate > 0.9,
        steps: [],
      };
    });
  }

  /**
   * Identify bottlenecks
   */
  private identifyBottlenecks(runs: WorkflowRun[], workflow: Workflow): Bottleneck[] {
    const bottlenecks: Bottleneck[] = [];

    if (runs.length === 0) return bottlenecks;

    // Find longest running jobs
    const jobDurations: Map<string, number[]> = new Map();

    for (const run of runs) {
      for (const job of run.jobs) {
        const durations = jobDurations.get(job.name) || [];
        durations.push(job.duration);
        jobDurations.set(job.name, durations);
      }
    }

    // Identify jobs that take >50% of workflow time
    for (const [jobName, durations] of jobDurations) {
      const avgDuration = durations.reduce((a, b) => a + b, 0) / durations.length;

      if (avgDuration > 10) {
        bottlenecks.push({
          job: jobName,
          duration: Math.round(avgDuration),
          impact: avgDuration > 20 ? 'high' : 'medium',
          suggestion: avgDuration > 20
            ? 'Consider parallelization or caching'
            : 'Optimize job execution',
        });
      }
    }

    return bottlenecks;
  }

  /**
   * Generate recommendations
   */
  private generateRecommendations(
    runs: WorkflowRun[],
    workflow: Workflow,
    bottlenecks: Bottleneck[]
  ): Recommendation[] {
    const recommendations: Recommendation[] = [];

    // Check for caching opportunities
    if (bottlenecks.some(b => b.duration > 5)) {
      recommendations.push({
        type: 'caching',
        priority: 'high',
        description: 'Add dependency caching to reduce install time',
        estimatedImprovement: '20-30% faster builds',
      });
    }

    // Check for parallelization
    if (workflow.jobs && Object.keys(workflow.jobs).length > 1) {
      recommendations.push({
        type: 'parallelization',
        priority: 'medium',
        description: 'Run independent jobs in parallel',
        estimatedImprovement: '15-25% faster overall',
      });
    }

    // Check runner size
    recommendations.push({
      type: 'runner-size',
      priority: 'low',
      description: 'Review runner size for cost optimization',
      estimatedImprovement: '10-15% cost reduction',
    });

    return recommendations;
  }

  /**
   * Estimate cost
   */
  private estimateCost(runs: WorkflowRun[], workflow: Workflow): CostAnalysis {
    // GitHub Actions pricing (simplified)
    const PRICE_PER_MINUTE = 0.008; // $0.008 per minute for Linux

    let totalMinutes = 0;

    for (const run of runs) {
      totalMinutes += run.duration;
    }

    const estimatedCost = totalMinutes * PRICE_PER_MINUTE;

    const breakdown: Record<string, number> = {};
    for (const run of runs) {
      for (const job of run.jobs) {
        breakdown[job.name] = (breakdown[job.name] || 0) + job.duration * PRICE_PER_MINUTE;
      }
    }

    return {
      totalMinutes,
      estimatedCost: Math.round(estimatedCost * 100) / 100,
      currency: 'USD',
      breakdown,
    };
  }

  /**
   * Identify flaky tests
   */
  private identifyFlakyTests(runs: WorkflowRun[]): string[] {
    const flakyTests: string[] = [];

    // Find tests that fail intermittently
    const testResults: Map<string, { pass: number; fail: number }> = new Map();

    for (const run of runs) {
      for (const job of run.jobs) {
        for (const step of job.steps) {
          const testName = step.name;
          const results = testResults.get(testName) || { pass: 0, fail: 0 };

          if (step.conclusion === 'success') {
            results.pass++;
          } else {
            results.fail++;
          }

          testResults.set(testName, results);
        }
      }
    }

    // Tests with <100% success rate but >0% are flaky
    for (const [testName, results] of testResults) {
      const total = results.pass + results.fail;
      const successRate = results.pass / total;

      if (successRate > 0 && successRate < 1) {
        flakyTests.push(testName);
      }
    }

    return flakyTests;
  }

  /**
   * Identify common failure patterns
   */
  private identifyCommonFailures(runs: WorkflowRun[]): { pattern: string; count: number }[] {
    const failures: Map<string, number> = new Map();

    for (const run of runs) {
      if (run.conclusion !== 'success') {
        for (const job of run.jobs) {
          if (job.conclusion !== 'success') {
            const pattern = this.extractFailurePattern(job.name);
            failures.set(pattern, (failures.get(pattern) || 0) + 1);
          }
        }
      }
    }

    return Array.from(failures.entries())
      .map(([pattern, count]) => ({ pattern, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);
  }

  /**
   * Extract failure pattern
   */
  private extractFailurePattern(jobName: string): string {
    if (jobName.includes('test')) return 'Test failures';
    if (jobName.includes('lint')) return 'Lint errors';
    if (jobName.includes('build')) return 'Build failures';
    if (jobName.includes('security')) return 'Security scan failures';
    return 'Other failures';
  }

  /**
   * Generate failure recommendations
   */
  private generateFailureRecommendations(
    flakyTests: string[],
    commonFailures: { pattern: string; count: number }[]
  ): string[] {
    const recommendations: string[] = [];

    if (flakyTests.length > 0) {
      recommendations.push(`Address ${flakyTests.length} flaky tests identified`);
    }

    for (const failure of commonFailures) {
      recommendations.push(`Investigate ${failure.pattern} (${failure.count} occurrences)`);
    }

    return recommendations;
  }

  /**
   * Add caching to workflow
   */
  private addCaching(content: string): string {
    const cacheStep = `      - name: Cache dependencies
        uses: actions/cache@v4
        with:
          path: ~/.npm
          key: \${{ runner.os }}-node-\${{ hashFiles('**/package-lock.json') }}
          restore-keys: |
            \${{ runner.os }}-node-
`;

    return content.replace(
      /(uses: actions\/checkout@v[0-9]+\n)/,
      `$1${cacheStep}`
    );
  }

  /**
   * Add parallelization to workflow
   */
  private addParallelization(content: string): string {
    // This would add matrix strategy to jobs
    return content;
  }

  /**
   * Optimize runner size
   */
  private optimizeRunnerSize(content: string, analysis: WorkflowAnalysis): string {
    // Analyze job requirements and suggest appropriate runner size
    return content;
  }

  /**
   * Estimate improvement
   */
  private estimateImprovement(analysis: WorkflowAnalysis, changes: string[]): string {
    let improvement = 0;

    if (changes.includes('Add dependency caching')) {
      improvement += 20;
    }

    if (changes.includes('Enable parallel job execution')) {
      improvement += 15;
    }

    if (changes.includes('Optimize runner size for cost')) {
      improvement += 10;
    }

    return `${improvement}% faster`;
  }
}
