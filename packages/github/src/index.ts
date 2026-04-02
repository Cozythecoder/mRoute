/**
 * GitHub Automation Module - Main Entry Point
 *
 * Comprehensive GitHub workflow automation with AI swarm coordination.
 * Provides intelligent CI/CD pipelines, automated versioning, testing,
 * multi-repo coordination, and release orchestration.
 *
 * Based on ruflo architecture for swarm-powered GitHub automation.
 */

import type {
  GitHubConfig,
  Workflow,
  SwarmWorkflow,
  VersionConfig,
  TestPipelineConfig,
  MultiRepoConfig,
  ReleaseConfig,
  WorkflowAnalysis,
  ReleasePlan,
  Repository,
  Issue,
  PullRequest,
  Release,
  SwarmConfig,
  SwarmAgent,
  AutomationRule,
  WorkflowMetrics,
  SwarmMetrics,
  CodeReviewConfig,
  ReviewComment,
  GitHubAutomationError,
} from './types/index.js';

import { WorkflowGenerator } from './workflows/generator.js';
import { SwarmCoordinator } from './orchestration/swarm-coordinator.js';
import { VersionManager } from './versioning/version-manager.js';
import { TestPipeline } from './testing/test-pipeline.js';
import { MultiRepoManager } from './multi-repo/manager.js';
import { ReleaseOrchestrator } from './release/orchestrator.js';
import { WorkflowAnalyzer } from './workflows/analyzer.js';
import { GitHubClient } from './utils/github-client.js';
import { WorkflowSerializer } from './utils/serializer.js';
import { IssueManager } from './utils/issue-manager.js';
import { PRManager } from './utils/pr-manager.js';
import { SwarmWorkflowAutomation } from './workflows/swarm-automation.js';

export * from './workflows/generator.js';
export * from './orchestration/swarm-coordinator.js';
export * from './versioning/version-manager.js';
export * from './testing/test-pipeline.js';
export * from './multi-repo/manager.js';
export * from './release/orchestrator.js';
export * from './workflows/analyzer.js';
export * from './utils/github-client.js';
export * from './utils/serializer.js';
export * from './utils/issue-manager.js';
export * from './utils/pr-manager.js';
export * from './workflows/swarm-automation.js';

// Re-export types explicitly to avoid duplicate SwarmMetrics export
export type {
  GitHubConfig,
  Workflow,
  SwarmWorkflow,
  VersionConfig,
  TestPipelineConfig,
  MultiRepoConfig,
  ReleaseConfig,
  WorkflowAnalysis,
  ReleasePlan,
  Repository,
  Issue,
  PullRequest,
  Release,
  SwarmConfig,
  SwarmAgent,
  AutomationRule,
  WorkflowMetrics,
  SwarmMetrics,
  CodeReviewConfig,
  ReviewComment,
  Label,
  Milestone,
  PRCheck,
} from './types/index.js';

export {
  GitHubAutomationError,
  WorkflowGenerationError,
  SwarmCoordinationError,
  VersioningError,
  ReleaseOrchestrationError,
} from './types/index.js';

export interface AutomationModuleConfig {
  github: GitHubConfig;
  workflows?: {
    outputDir?: string;
    templatesDir?: string;
  };
  swarm?: SwarmConfig;
  versioning?: Partial<VersionConfig>;
  testing?: Partial<TestPipelineConfig>;
  multiRepo?: Partial<MultiRepoConfig>;
  release?: Partial<ReleaseConfig>;
}

export class GitHubAutomation {
  private config: AutomationModuleConfig;
  private githubClient: GitHubClient;
  public workflowGenerator: WorkflowGenerator;
  public swarmCoordinator: SwarmCoordinator;
  public versionManager: VersionManager;
  public testPipeline: TestPipeline;
  public multiRepoManager: MultiRepoManager;
  public releaseOrchestrator: ReleaseOrchestrator;
  public workflowAnalyzer: WorkflowAnalyzer;
  public serializer: WorkflowSerializer;

  constructor(config: AutomationModuleConfig) {
    this.config = config;
    this.githubClient = new GitHubClient(config.github);
    this.serializer = new WorkflowSerializer();

    this.workflowGenerator = new WorkflowGenerator({
      outputDir: config.workflows?.outputDir || '.github/workflows',
      templatesDir: config.workflows?.templatesDir,
      githubClient: this.githubClient,
    });

    this.swarmCoordinator = new SwarmCoordinator({
      defaultTopology: config.swarm?.defaultTopology || 'hierarchical',
      maxAgents: config.swarm?.maxAgents || 8,
      githubClient: this.githubClient,
    });

    this.versionManager = new VersionManager({
      ...this.getDefaultVersionConfig(),
      ...config.versioning,
      githubClient: this.githubClient,
    });

    this.testPipeline = new TestPipeline({
      ...this.getDefaultTestConfig(),
      ...config.testing,
    });

    this.multiRepoManager = new MultiRepoManager({
      ...this.getDefaultMultiRepoConfig(),
      ...config.multiRepo,
      githubClient: this.githubClient,
    });

    this.releaseOrchestrator = new ReleaseOrchestrator({
      ...this.getDefaultReleaseConfig(),
      ...config.release,
      githubClient: this.githubClient,
    });

    this.workflowAnalyzer = new WorkflowAnalyzer({
      githubClient: this.githubClient,
    });
  }

  /**
   * Initialize the GitHub automation module
   */
  async initialize(): Promise<void> {
    await this.githubClient.authenticate();
    await this.workflowGenerator.initialize();
    await this.swarmCoordinator.initialize();
  }

  /**
   * Initialize swarm coordination for GitHub workflows
   */
  async initializeSwarm(config?: Partial<SwarmConfig>): Promise<{
    swarmId: string;
    agents: string[];
    topology: string;
  }> {
    const swarmId = `swarm-${Date.now()}`;

    const result = await this.swarmCoordinator.initializeSwarm(
      {
        topology: config?.topology || this.config.swarm?.topology || 'hierarchical',
        maxAgents: config?.maxAgents || this.config.swarm?.maxAgents || 8,
        strategy: (config?.strategy || this.config.swarm?.strategy || 'specialized') as 'specialized' | 'balanced' | 'aggressive',
        consensus: config?.consensus || this.config.swarm?.consensus || 'raft',
        enableAutoLearning: config?.enableAutoLearning ?? this.config.swarm?.enableAutoLearning ?? true,
      },
      {
        runId: swarmId,
        repository: `${this.config.github.owner}/${this.config.github.repo}`,
        branch: 'main',
      }
    );

    return {
      swarmId: result.swarmId,
      agents: result.agents,
      topology: result.topology,
    };
  }

  /**
   * Create intelligent CI/CD workflow with swarm coordination
   */
  async createSwarmWorkflow(
    repositoryPath: string,
    swarmConfig: Partial<SwarmConfig> = {}
  ): Promise<SwarmWorkflow> {
    return this.workflowGenerator.generateSwarmWorkflow(repositoryPath, {
      topology: swarmConfig.topology || this.config.swarm?.topology || 'hierarchical',
      maxAgents: swarmConfig.maxAgents || this.config.swarm?.maxAgents || 8,
      strategy: (swarmConfig.strategy || this.config.swarm?.strategy || 'specialized') as 'specialized' | 'balanced' | 'aggressive',
      consensus: swarmConfig.consensus || this.config.swarm?.consensus || 'raft',
      enableAutoLearning: swarmConfig.enableAutoLearning ?? this.config.swarm?.enableAutoLearning ?? true,
    });
  }

  /**
   * Deploy AI swarm into GitHub Actions workflow
   */
  async deploySwarmToWorkflow(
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
    return this.swarmCoordinator.deployToWorkflow(workflowPath, swarmId, {
      autoOptimize: options.autoOptimize ?? true,
      enableSelfHealing: options.enableSelfHealing ?? true,
      enablePredictiveAnalysis: options.enablePredictiveAnalysis ?? true,
    });
  }

  /**
   * Analyze and optimize existing workflows
   */
  async analyzeWorkflows(
    repositoryPath: string
  ): Promise<WorkflowAnalysis[]> {
    return this.workflowAnalyzer.analyzeRepository(repositoryPath);
  }

  /**
   * Create a new issue with swarm coordination
   */
  async createIssue(
    title: string,
    body: string,
    options: {
      labels?: string[];
      assignees?: string[];
      milestone?: number;
      useSwarm?: boolean;
    } = {}
  ): Promise<Issue> {
    const issueManager = new IssueManager(this.githubClient);
    return issueManager.create(title, body, options);
  }

  /**
   * Manage issues with AI swarm coordination
   */
  async manageIssues(options: {
    state?: 'open' | 'closed' | 'all';
    labels?: string[];
    assignee?: string;
    milestone?: number;
    swarmAnalysis?: boolean;
  } = {}): Promise<{
    issues: Issue[];
    analysis?: {
      criticalCount: number;
      staleCount: number;
      recommendations: string[];
    };
  }> {
    const issueManager = new IssueManager(this.githubClient);
    return issueManager.listAndAnalyze(options);
  }

  /**
   * Auto-triage issues using swarm intelligence
   */
  async autoTriageIssues(options: {
    dryRun?: boolean;
    maxIssues?: number;
  } = {}): Promise<{
    triaged: number;
    labeled: number;
    assigned: number;
    closed: number;
    recommendations: string[];
  }> {
    const issueManager = new IssueManager(this.githubClient);
    return issueManager.autoTriage({
      dryRun: options.dryRun ?? false,
      maxIssues: options.maxIssues ?? 50,
    });
  }

  /**
   * Create pull request with automated review coordination
   */
  async createPullRequest(
    title: string,
    head: string,
    base: string,
    options: {
      body?: string;
      draft?: boolean;
      reviewers?: string[];
      teamReviewers?: string[];
      enableAutoReview?: boolean;
      reviewAgents?: string[];
    } = {}
  ): Promise<PullRequest> {
    const prManager = new PRManager(this.githubClient, this.swarmCoordinator);
    return prManager.create(title, head, base, {
      body: options.body,
      draft: options.draft ?? false,
      reviewers: options.reviewers,
      teamReviewers: options.teamReviewers,
      enableAutoReview: options.enableAutoReview ?? true,
      reviewAgents: options.reviewAgents || ['linter', 'tester', 'security', 'docs'],
    });
  }

  /**
   * Automate code review with AI swarm
   */
  async automateCodeReview(
    prNumber: number,
    config: Partial<CodeReviewConfig> = {}
  ): Promise<{
    comments: ReviewComment[];
    summary: string;
    approved: boolean;
    requiredChanges: boolean;
  }> {
    const prManager = new PRManager(this.githubClient, this.swarmCoordinator);
    return prManager.automateReview(prNumber, {
      agents: config.agents || ['linter', 'tester', 'security', 'docs'],
      autoApprove: config.autoApprove ?? false,
      autoReview: config.autoReview ?? true,
      minReviewers: config.minReviewers ?? 2,
      requireApproval: config.requireApproval ?? true,
      reviewAgents: config.reviewAgents || ['linter', 'tester', 'security', 'docs'],
      categories: config.categories || [
        { name: 'security', patterns: ['auth', 'password', 'token'], severity: 'critical', autoFix: false },
        { name: 'performance', patterns: ['loop', 'async', 'fetch'], severity: 'warning', autoFix: true },
      ],
    });
  }

  /**
   * Validate PR with multi-agent swarm
   */
  async validatePullRequest(
    prNumber: number,
    agents: string[] = ['linter', 'tester', 'security', 'docs']
  ): Promise<{
    valid: boolean;
    checks: { agent: string; passed: boolean; details: string }[];
    summary: string;
  }> {
    const prManager = new PRManager(this.githubClient, this.swarmCoordinator);
    return prManager.validate(prNumber, agents);
  }

  /**
   * Merge pull request with safety checks
   */
  async mergePullRequest(
    prNumber: number,
    options: {
      method?: 'merge' | 'squash' | 'rebase';
      title?: string;
      message?: string;
      requireChecks?: boolean;
      requireReviews?: number;
      deleteBranch?: boolean;
    } = {}
  ): Promise<{
    success: boolean;
    mergeCommitSha?: string;
    message: string;
  }> {
    const prManager = new PRManager(this.githubClient, this.swarmCoordinator);
    return prManager.merge(prNumber, {
      method: options.method || 'squash',
      title: options.title,
      message: options.message,
      requireChecks: options.requireChecks ?? true,
      requireReviews: options.requireReviews ?? 2,
      deleteBranch: options.deleteBranch ?? true,
    });
  }

  /**
   * Bump version based on conventional commits
   */
  async bumpVersion(
    repositoryPath: string,
    options: {
      type?: 'auto' | 'major' | 'minor' | 'patch' | 'prerelease';
      dryRun?: boolean;
      createTag?: boolean;
      createRelease?: boolean;
    } = {}
  ): Promise<{
    previousVersion: string;
    newVersion: string;
    bumpType: string;
    changelog: string;
    tag?: string;
    release?: { id: number; url: string };
  }> {
    return this.versionManager.bump(repositoryPath, {
      type: options.type || 'auto',
      dryRun: options.dryRun ?? false,
      createTag: options.createTag ?? true,
      createRelease: options.createRelease ?? false,
    });
  }

  /**
   * Create a release with swarm coordination
   */
  async createRelease(
    tagName: string,
    options: {
      name?: string;
      body?: string;
      draft?: boolean;
      prerelease?: boolean;
      generateReleaseNotes?: boolean;
      targetCommitish?: string;
      artifacts?: string[];
      orchestrate?: boolean;
    } = {}
  ): Promise<Release> {
    return this.releaseOrchestrator.create(tagName, {
      name: options.name,
      body: options.body,
      draft: options.draft ?? false,
      prerelease: options.prerelease ?? false,
      generateReleaseNotes: options.generateReleaseNotes ?? true,
      targetCommitish: options.targetCommitish,
      artifacts: options.artifacts,
      orchestrate: options.orchestrate ?? true,
    }) as Promise<Release>;
  }

  /**
   * Plan and execute comprehensive release
   */
  async planAndExecuteRelease(
    options: {
      version?: string;
      type?: 'auto' | 'major' | 'minor' | 'patch';
      environments?: string[];
      dryRun?: boolean;
      orchestrateSwarm?: boolean;
    } = {}
  ): Promise<{
    plan: ReleasePlan;
    release: Release;
    success: boolean;
    executedSteps: { name: string; status: string; duration: number }[];
  }> {
    const repoPath = process.cwd();

    // Bump version if auto
    let version = options.version;
    if (!version || options.type === 'auto') {
      const bumpResult = await this.bumpVersion(repoPath, {
        type: options.type || 'auto',
        dryRun: options.dryRun ?? false,
        createTag: false,
        createRelease: false,
      });
      version = bumpResult.newVersion;
    }

    // Create release plan
    const plan = await this.releaseOrchestrator.plan(repoPath, {
      version,
      environments: options.environments,
    });

    // Create release
    const release = await this.createRelease(`v${version}`, {
      name: `Release v${version}`,
      generateReleaseNotes: true,
      orchestrate: options.orchestrateSwarm ?? true,
    });

    // Execute if not dry run
    const execution = await this.releaseOrchestrator.execute(plan, {
      dryRun: options.dryRun ?? false,
      skipApproval: options.dryRun ?? false,
    });

    return {
      plan,
      release,
      success: execution.success,
      executedSteps: execution.steps,
    };
  }

  /**
   * Execute rollback for failed release
   */
  async rollbackRelease(
    releaseId: string
  ): Promise<{
    success: boolean;
    rolledBackEnvironments: string[];
    failedEnvironments: { environment: string; error: string }[];
  }> {
    return this.releaseOrchestrator.rollback(releaseId);
  }

  /**
   * Coordinate workflows across multiple repositories
   */
  async coordinateMultiRepo(
    config: MultiRepoConfig,
    trigger: {
      event: string;
      branch?: string;
      commit?: string;
    }
  ): Promise<{
    repositories: string[];
    results: Record<string, { status: string; url?: string }>;
  }> {
    return this.multiRepoManager.coordinate(config, trigger);
  }

  /**
   * Generate test pipeline configuration
   */
  async generateTestConfig(
    repositoryPath: string
  ): Promise<TestPipelineConfig> {
    return this.testPipeline.detectConfig(repositoryPath);
  }

  /**
   * Serialize workflow to YAML
   */
  serializeWorkflow(workflow: Workflow | SwarmWorkflow): string {
    return this.serializer.toYaml(workflow);
  }

  /**
   * Write workflow to file
   */
  async writeWorkflow(
    workflow: Workflow | SwarmWorkflow,
    filename?: string
  ): Promise<string> {
    const name = filename || `${(workflow.name || 'workflow').toLowerCase().replace(/\s+/g, '-')}.yml`;

    await this.workflowGenerator.writeWorkflow(workflow, name);
    const outputDir = this.config.workflows?.outputDir || '.github/workflows';
    return `${outputDir}/${name}`;
  }

  /**
   * Get workflow templates
   */
  getWorkflowTemplates(): { name: string; description: string; category: string }[] {
    return this.workflowGenerator.getAvailableTemplates();
  }

  /**
   * Get workflow analytics and performance metrics
   */
  async getWorkflowMetrics(
    workflowId: string,
    options: {
      period?: '7d' | '30d' | '90d' | 'custom';
      startDate?: Date;
      endDate?: Date;
    } = {}
  ): Promise<WorkflowMetrics> {
    return this.workflowAnalyzer.getMetrics(workflowId, options);
  }

  /**
   * Get swarm performance metrics
   */
  async getSwarmMetrics(swarmId: string): Promise<SwarmMetrics> {
    return this.swarmCoordinator.getMetrics(swarmId);
  }

  /**
   * Predict workflow failures using swarm intelligence
   */
  async predictWorkflowFailures(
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
    return this.workflowAnalyzer.predictFailures(workflowId, {
      lookbackDays: options.lookbackDays ?? 30,
      confidenceThreshold: options.confidenceThreshold ?? 0.8,
    });
  }

  /**
   * Auto-optimize workflows based on analytics
   */
  async autoOptimizeWorkflows(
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
    return this.workflowAnalyzer.autoOptimize(repositoryPath, {
      dryRun: options.dryRun ?? true,
      applyChanges: options.applyChanges ?? false,
    });
  }

  /**
   * Create automation rule for GitHub workflows
   */
  async createAutomationRule(
    rule: Omit<AutomationRule, 'id'>
  ): Promise<AutomationRule> {
    return this.workflowGenerator.createAutomationRule(rule);
  }

  /**
   * Enable self-healing for workflows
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
    return this.workflowAnalyzer.enableSelfHealing(workflowId, {
      autoFix: options.autoFix ?? true,
      createPR: options.createPR ?? true,
      notifyOnFix: options.notifyOnFix ?? true,
    });
  }

  /**
   * Execute GitHub Actions workflow with swarm coordination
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
    swarmReport?: SwarmMetrics;
  }> {
    return this.swarmCoordinator.executeWorkflow(workflowId, {
      ref: options.ref,
      inputs: options.inputs,
      swarmCoordination: options.swarmCoordination ?? true,
    });
  }

  /**
   * Synchronize multiple repositories with swarm coordination
   */
  async syncMultiRepo(
    repositories: string[],
    options: {
      syncType?: 'version' | 'config' | 'workflow' | 'dependency';
      createPRs?: boolean;
      parallel?: boolean;
      swarmCoordination?: boolean;
    } = {}
  ): Promise<{
    operation: string;
    status: string;
    results: Record<string, { status: string; pr?: number; url?: string }>;
  }> {
    return this.multiRepoManager.sync(repositories, {
      syncType: options.syncType || 'config',
      createPRs: options.createPRs ?? true,
      parallel: options.parallel ?? true,
      swarmCoordination: options.swarmCoordination ?? true,
    });
  }

  /**
   * Get comprehensive automation status
   */
  async getAutomationStatus(): Promise<{
    workflows: { total: number; active: number; failed: number };
    issues: { open: number; stale: number; triaged: number };
    pullRequests: { open: number; awaitingReview: number; readyToMerge: number };
    releases: { total: number; latest: string | null };
    swarm: { active: boolean; agents: number; tasks: number };
  }> {
    const [workflowStatus, issueStatus, prStatus, releaseStatus, swarmStatus] = await Promise.all([
      this.workflowAnalyzer.getStatus(),
      this.githubClient.getIssueStatus(),
      this.githubClient.getPRStatus(),
      this.releaseOrchestrator.getStatus(),
      this.swarmCoordinator.getStatus(),
    ]);

    return {
      workflows: workflowStatus,
      issues: issueStatus,
      pullRequests: prStatus,
      releases: releaseStatus,
      swarm: swarmStatus,
    };
  }

  /**
   * Shutdown automation module gracefully
   */
  async shutdown(): Promise<void> {
    await this.swarmCoordinator.shutdown();
    await this.githubClient.disconnect();
  }

  private getDefaultVersionConfig(): Partial<VersionConfig> {
    return {
      scheme: 'semver',
      initialVersion: '0.1.0',
      bumpStrategy: 'conventional-commits',
      changelogFormat: 'keepachangelog',
    };
  }

  private getDefaultTestConfig(): Partial<TestPipelineConfig> {
    return {
      parallelization: 'file',
      coverage: {
        enabled: true,
        threshold: 80,
        paths: ['src/', 'lib/', 'packages/*/src/'],
        exclude: ['**/*.test.*', '**/*.spec.*', 'tests/', '__tests__/'],
        reporters: ['text', 'html', 'lcov'],
        failOnThreshold: false,
      },
      performance: {
        enabled: false,
        baselineBranch: 'main',
        thresholdPercent: 10,
        scenarios: [],
      },
      security: {
        enabled: true,
        scanners: ['snyk', 'trivy', 'codeql'],
        failOn: 'high',
        ignoreFiles: ['.snyk', '.trivyignore'],
      },
    };
  }

  private getDefaultMultiRepoConfig(): Partial<MultiRepoConfig> {
    return {
      coordination: 'parallel',
      syncStrategy: 'pr-based',
      sharedWorkflows: ['ci.yml', 'security.yml'],
    };
  }

  private getDefaultReleaseConfig(): Partial<ReleaseConfig> {
    return {
      strategy: 'semantic',
      environments: [
        {
          name: 'staging',
          requiresApproval: false,
          deploymentStrategy: 'blue-green',
          autoPromote: true,
        },
        {
          name: 'production',
          requiresApproval: true,
          deploymentStrategy: 'canary',
          autoPromote: false,
        },
      ],
      rollbackStrategy: 'automatic-on-failure',
      notifications: {
        channels: [],
        onSuccess: true,
        onFailure: true,
        onRollback: true,
      },
    };
  }
}

// Factory function for quick initialization
export function createGitHubAutomation(config: AutomationModuleConfig): GitHubAutomation {
  return new GitHubAutomation(config);
}

// Default export
export default GitHubAutomation;
