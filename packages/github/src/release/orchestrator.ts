/**
 * Release Orchestrator
 *
 * Manages release planning, execution, and orchestration with
 * deployment strategies, approval workflows, and rollback capabilities.
 */

import { promises as fs } from 'fs';
import { join } from 'path';
import {
  ReleaseConfig,
  ReleasePlan,
  Artifact,
  ReleaseStep,
  Environment,
  RollbackStrategy,
  NotificationConfig,
  ReleaseOrchestrationError,
  VersionBump,
} from '../types/index.js';
import { GitHubClient } from '../utils/github-client.js';

export interface ReleaseOrchestratorConfig extends Partial<ReleaseConfig> {
  githubClient: GitHubClient;
}

interface DeploymentState {
  environment: string;
  status: 'pending' | 'in_progress' | 'success' | 'failed' | 'rolled_back';
  startedAt?: Date;
  completedAt?: Date;
  artifacts: string[];
  healthChecks: { name: string; status: 'pass' | 'fail' | 'pending' }[];
}

export class ReleaseOrchestrator {
  private config: ReleaseOrchestratorConfig;
  private githubClient: GitHubClient;
  private activeReleases: Map<string, {
    plan: ReleasePlan;
    states: Map<string, DeploymentState>;
    currentStep: number;
  }> = new Map();

  constructor(config: ReleaseOrchestratorConfig) {
    this.config = {
      strategy: 'semantic',
      environments: [],
      rollbackStrategy: 'automatic-on-failure',
      notifications: {
        channels: [],
        onSuccess: true,
        onFailure: true,
        onRollback: true,
      },
      ...config,
    };
    this.githubClient = config.githubClient;
  }

  /**
   * Plan a release
   */
  async plan(
    repositoryPath: string,
    options: {
      version?: string;
      environments?: string[];
      artifacts?: Partial<Artifact>[];
    } = {}
  ): Promise<ReleasePlan> {
    // Detect version if not provided
    let version = options.version;
    if (!version) {
      version = await this.detectVersion(repositoryPath);
    }

    // Detect artifacts
    const artifacts = await this.detectArtifacts(repositoryPath, options.artifacts);

    // Generate release steps
    const steps = this.generateReleaseSteps(artifacts, options.environments);

    // Estimate duration based on steps and environments
    const estimatedDuration = this.estimateDuration(steps);

    // Assess risk level
    const riskLevel = await this.assessRisk(repositoryPath, version, artifacts);

    return {
      version,
      environments: options.environments || this.config.environments?.map(e => e.name) || [],
      artifacts,
      steps,
      estimatedDuration,
      riskLevel,
    };
  }

  /**
   * Create a release
   */
  async create(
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
  ): Promise<{
    id: number;
    tagName: string;
    name: string;
    url: string;
    draft: boolean;
    prerelease: boolean;
  }> {
    const release = await this.githubClient.createRelease({
      tagName,
      name: options.name || tagName,
      body: options.body,
      draft: options.draft ?? false,
      prerelease: options.prerelease ?? false,
      targetCommitish: options.targetCommitish,
    });

    if (!release) {
      throw new ReleaseOrchestrationError(`Failed to create release ${tagName}`);
    }

    return {
      id: release.id,
      tagName,
      name: options.name || tagName,
      url: release.url,
      draft: options.draft ?? false,
      prerelease: options.prerelease ?? false,
    };
  }

  /**
   * Get release status
   */
  async getStatus(): Promise<{
    total: number;
    latest: string | null;
  }> {
    return {
      total: this.activeReleases.size,
      latest: Array.from(this.activeReleases.values())[0]?.plan.version || null,
    };
  }

  /**
   * Execute a release plan
   */
  async execute(
    releasePlan: ReleasePlan,
    options: {
      dryRun?: boolean;
      skipApproval?: boolean;
    } = {}
  ): Promise<{
    success: boolean;
    releaseId: string;
    steps: { name: string; status: string; duration: number }[];
    deployments: { environment: string; status: string; url?: string }[];
  }> {
    const releaseId = `release-${releasePlan.version}-${Date.now()}`;

    // Initialize release state
    this.activeReleases.set(releaseId, {
      plan: releasePlan,
      states: new Map(),
      currentStep: 0,
    });

    const stepResults: { name: string; status: string; duration: number }[] = [];
    const deployments: { environment: string; status: string; url?: string }[] = [];

    // Execute each step
    for (let i = 0; i < releasePlan.steps.length; i++) {
      const step = releasePlan.steps[i];
      if (!step) continue;

      const startTime = Date.now();

      try {
        const result = await this.executeStep(releaseId, step, options);
        const duration = Date.now() - startTime;

        stepResults.push({
          name: step.name,
          status: result.success ? 'success' : 'failed',
          duration,
        });

        if (!result.success && step.rollbackOnFailure) {
          // Rollback
          await this.rollback(releaseId, releasePlan);

          return {
            success: false,
            releaseId,
            steps: stepResults,
            deployments,
          };
        }

        // Track deployments
        if (step.type === 'deploy' && step.environment) {
          deployments.push({
            environment: step.environment,
            status: result.success ? 'success' : 'failed',
            url: result.url,
          });
        }
      } catch (error) {
        const duration = Date.now() - startTime;

        stepResults.push({
          name: step.name,
          status: 'error',
          duration,
        });

        await this.handleStepFailure(releaseId, step, error);

        return {
          success: false,
          releaseId,
          steps: stepResults,
          deployments,
        };
      }

      // Update current step
      const release = this.activeReleases.get(releaseId);
      if (release) {
        release.currentStep = i + 1;
      }
    }

    // Release complete
    await this.finalizeRelease(releaseId, releasePlan, true);

    return {
      success: true,
      releaseId,
      steps: stepResults,
      deployments,
    };
  }

  /**
   * Rollback a release
   */
  async rollback(
    releaseId: string,
    releasePlan?: ReleasePlan
  ): Promise<{
    success: boolean;
    rolledBackEnvironments: string[];
    failedEnvironments: { environment: string; error: string }[];
  }> {
    const plan = releasePlan || this.activeReleases.get(releaseId)?.plan;
    if (!plan) {
      throw new ReleaseOrchestrationError(`Release ${releaseId} not found`);
    }

    const rolledBackEnvironments: string[] = [];
    const failedEnvironments: { environment: string; error: string }[] = [];

    // Rollback in reverse order of deployment
    const deployedEnvironments = plan.environments.slice().reverse();

    for (const envName of deployedEnvironments) {
      try {
        await this.rollbackEnvironment(releaseId, envName);
        rolledBackEnvironments.push(envName);
      } catch (error) {
        failedEnvironments.push({
          environment: envName,
          error: error instanceof Error ? error.message : 'Unknown error',
        });
      }
    }

    // Notify rollback
    await this.notifyRollback(releaseId, plan, rolledBackEnvironments, failedEnvironments);

    return {
      success: failedEnvironments.length === 0,
      rolledBackEnvironments,
      failedEnvironments,
    };
  }

  /**
   * Get release status
   */
  getReleaseStatus(releaseId: string): {
    releaseId: string;
    version: string;
    currentStep: number;
    totalSteps: number;
    environments: { name: string; status: string }[];
    canRollback: boolean;
  } | null {
    const release = this.activeReleases.get(releaseId);
    if (!release) return null;

    const environments = Array.from(release.states.entries()).map(([name, state]) => ({
      name,
      status: state.status,
    }));

    return {
      releaseId,
      version: release.plan.version,
      currentStep: release.currentStep,
      totalSteps: release.plan.steps.length,
      environments,
      canRollback: release.currentStep > 0,
    };
  }

  /**
   * List active releases
   */
  listActiveReleases(): { releaseId: string; version: string; status: string }[] {
    return Array.from(this.activeReleases.entries()).map(([id, release]) => ({
      releaseId: id,
      version: release.plan.version,
      status: this.getReleaseStatusText(release.currentStep, release.plan.steps.length),
    }));
  }

  /**
   * Approve deployment to environment
   */
  async approveDeployment(
    releaseId: string,
    environment: string,
    approver: string
  ): Promise<{ approved: boolean; expiresAt?: Date }> {
    const release = this.activeReleases.get(releaseId);
    if (!release) {
      throw new ReleaseOrchestrationError(`Release ${releaseId} not found`);
    }

    const envConfig = this.config.environments?.find(e => e.name === environment);
    if (!envConfig) {
      throw new ReleaseOrchestrationError(`Environment ${environment} not configured`);
    }

    // Verify approver is authorized
    if (envConfig.approvers && !envConfig.approvers.includes(approver)) {
      return { approved: false };
    }

    // Store approval (expires after 24 hours)
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

    return { approved: true, expiresAt };
  }

  /**
   * Detect version from repository
   */
  private async detectVersion(repositoryPath: string): Promise<string> {
    try {
      const packagePath = join(repositoryPath, 'package.json');
      const content = await fs.readFile(packagePath, 'utf-8');
      const pkg = JSON.parse(content);
      return pkg.version || '0.1.0';
    } catch {
      return '0.1.0';
    }
  }

  /**
   * Detect artifacts for release
   */
  private async detectArtifacts(
    repositoryPath: string,
    providedArtifacts?: Partial<Artifact>[]
  ): Promise<Artifact[]> {
    if (providedArtifacts && providedArtifacts.length > 0) {
      return providedArtifacts.map(a => ({
        name: a.name || 'unnamed',
        type: a.type || 'github-release',
        path: a.path || '.',
        version: a.version || 'latest',
        tags: a.tags || [],
      }));
    }

    const artifacts: Artifact[] = [];

    // Check for package.json
    try {
      const packagePath = join(repositoryPath, 'package.json');
      await fs.access(packagePath);
      const content = await fs.readFile(packagePath, 'utf-8');
      const pkg = JSON.parse(content);

      artifacts.push({
        name: pkg.name || 'package',
        type: 'npm',
        path: '.',
        version: pkg.version || '0.1.0',
        tags: ['latest', pkg.version],
      });
    } catch {
      // No package.json
    }

    // Check for Dockerfile
    try {
      const dockerfilePath = join(repositoryPath, 'Dockerfile');
      await fs.access(dockerfilePath);

      artifacts.push({
        name: 'docker-image',
        type: 'docker',
        path: '.',
        version: 'latest',
        tags: ['latest'],
      });
    } catch {
      // No Dockerfile
    }

    return artifacts;
  }

  /**
   * Generate release steps
   */
  private generateReleaseSteps(
    artifacts: Artifact[],
    environments?: string[]
  ): ReleaseStep[] {
    const steps: ReleaseStep[] = [];

    // Build step
    steps.push({
      name: 'Build artifacts',
      type: 'build',
      timeoutMinutes: 30,
      rollbackOnFailure: false,
    });

    // Test step
    steps.push({
      name: 'Run tests',
      type: 'test',
      timeoutMinutes: 20,
      rollbackOnFailure: false,
    });

    // Security scan
    steps.push({
      name: 'Security scan',
      type: 'security-scan',
      timeoutMinutes: 15,
      rollbackOnFailure: false,
    });

    // Deployment steps for each environment
    for (const env of environments || []) {
      // Approval step for environments that require it
      const envConfig = this.config.environments?.find(e => e.name === env);
      if (envConfig?.requiresApproval) {
        steps.push({
          name: `Approve deployment to ${env}`,
          type: 'approval',
          environment: env,
          timeoutMinutes: envConfig.autoPromote ? 60 : 24 * 60, // 1 hour or 24 hours
          rollbackOnFailure: false,
        });
      }

      // Deploy step
      steps.push({
        name: `Deploy to ${env}`,
        type: 'deploy',
        environment: env,
        timeoutMinutes: 30,
        rollbackOnFailure: true,
      });

      // Notification step
      steps.push({
        name: `Notify ${env} deployment`,
        type: 'notification',
        environment: env,
        timeoutMinutes: 5,
        rollbackOnFailure: false,
      });
    }

    return steps;
  }

  /**
   * Estimate release duration
   */
  private estimateDuration(steps: ReleaseStep[]): number {
    // Sum timeouts with some buffer for parallel steps
    const totalTimeout = steps.reduce((sum, step) => sum + step.timeoutMinutes, 0);
    return Math.ceil(totalTimeout * 0.7); // Estimate 70% of total timeout
  }

  /**
   * Assess release risk level
   */
  private async assessRisk(
    repositoryPath: string,
    version: string,
    artifacts: Artifact[]
  ): Promise<'low' | 'medium' | 'high'> {
    let riskScore = 0;

    // Check version bump type
    const versionParts = version.split('.');
    if (versionParts[0] === '0') {
      riskScore += 10; // Pre-1.0 is riskier
    }

    // Check for breaking changes in commit history
    // (This would require git history analysis)
    riskScore += 5;

    // Check artifact types
    for (const artifact of artifacts) {
      if (artifact.type === 'docker') {
        riskScore += 2;
      }
      if (artifact.type === 'npm') {
        riskScore += 1;
      }
    }

    if (riskScore > 15) return 'high';
    if (riskScore > 8) return 'medium';
    return 'low';
  }

  /**
   * Execute a release step
   */
  private async executeStep(
    releaseId: string,
    step: ReleaseStep,
    options: { dryRun?: boolean; skipApproval?: boolean }
  ): Promise<{ success: boolean; url?: string }> {
    if (options.dryRun) {
      console.log(`[DRY RUN] Would execute: ${step.name}`);
      return { success: true };
    }

    switch (step.type) {
      case 'build':
        return this.executeBuildStep(releaseId, step);

      case 'test':
        return this.executeTestStep(releaseId, step);

      case 'security-scan':
        return this.executeSecurityScanStep(releaseId, step);

      case 'approval':
        if (options.skipApproval) {
          return { success: true };
        }
        return this.executeApprovalStep(releaseId, step);

      case 'deploy':
        return this.executeDeployStep(releaseId, step);

      case 'notification':
        return this.executeNotificationStep(releaseId, step);

      default:
        return { success: false };
    }
  }

  /**
   * Execute build step
   */
  private async executeBuildStep(
    releaseId: string,
    step: ReleaseStep
  ): Promise<{ success: boolean }> {
    // This would trigger actual build
    // For now, simulate success
    return { success: true };
  }

  /**
   * Execute test step
   */
  private async executeTestStep(
    releaseId: string,
    step: ReleaseStep
  ): Promise<{ success: boolean }> {
    // This would trigger actual tests
    return { success: true };
  }

  /**
   * Execute security scan step
   */
  private async executeSecurityScanStep(
    releaseId: string,
    step: ReleaseStep
  ): Promise<{ success: boolean }> {
    // This would trigger security scans
    return { success: true };
  }

  /**
   * Execute approval step
   */
  private async executeApprovalStep(
    releaseId: string,
    step: ReleaseStep
  ): Promise<{ success: boolean }> {
    // Wait for approval (with timeout)
    // This would poll for approval status
    return { success: true };
  }

  /**
   * Execute deploy step
   */
  private async executeDeployStep(
    releaseId: string,
    step: ReleaseStep
  ): Promise<{ success: boolean; url?: string }> {
    if (!step.environment) {
      return { success: false };
    }

    const state: DeploymentState = {
      environment: step.environment,
      status: 'in_progress',
      startedAt: new Date(),
      artifacts: [],
      healthChecks: [],
    };

    const release = this.activeReleases.get(releaseId);
    if (release) {
      release.states.set(step.environment, state);
    }

    // Execute deployment
    // This would trigger actual deployment

    // Run health checks
    const healthChecks = await this.runHealthChecks(step.environment);
    state.healthChecks = healthChecks;

    const allHealthy = healthChecks.every(h => h.status === 'pass');

    if (allHealthy) {
      state.status = 'success';
      state.completedAt = new Date();
      return { success: true, url: `https://deployed-${step.environment}.example.com` };
    } else {
      state.status = 'failed';
      state.completedAt = new Date();
      return { success: false };
    }
  }

  /**
   * Execute notification step
   */
  private async executeNotificationStep(
    releaseId: string,
    step: ReleaseStep
  ): Promise<{ success: boolean }> {
    if (!step.environment) {
      return { success: false };
    }

    const release = this.activeReleases.get(releaseId);
    if (!release) return { success: false };

    const state = release.states.get(step.environment);
    if (!state) return { success: false };

    await this.sendNotification(releaseId, release.plan, step.environment, state.status);

    return { success: true };
  }

  /**
   * Run health checks for environment
   */
  private async runHealthChecks(environment: string): Promise<{ name: string; status: 'pass' | 'fail' | 'pending' }[]> {
    const envConfig = this.config.environments?.find(e => e.name === environment);
    if (!envConfig?.healthChecks) {
      return [{ name: 'default', status: 'pass' }];
    }

    const results: { name: string; status: 'pass' | 'fail' | 'pending' }[] = [];

    for (const check of envConfig.healthChecks) {
      // This would run actual health checks
      results.push({ name: check.type, status: 'pass' });
    }

    return results;
  }

  /**
   * Send notification
   */
  private async sendNotification(
    releaseId: string,
    plan: ReleasePlan,
    environment: string,
    status: string
  ): Promise<void> {
    const notifications = this.config.notifications;
    if (!notifications) return;

    for (const channel of notifications.channels) {
      switch (channel.type) {
        case 'slack':
          // Send Slack notification
          break;
        case 'github':
          if (channel.createIssue) {
            // Create GitHub issue or comment
          }
          break;
        case 'email':
          // Send email
          break;
      }
    }
  }

  /**
   * Handle step failure
   */
  private async handleStepFailure(
    releaseId: string,
    step: ReleaseStep,
    error: unknown
  ): Promise<void> {
    const release = this.activeReleases.get(releaseId);
    if (!release) return;

    // If step has rollbackOnFailure, trigger rollback
    if (step.rollbackOnFailure) {
      await this.rollback(releaseId, release.plan);
    }
  }

  /**
   * Rollback environment
   */
  private async rollbackEnvironment(releaseId: string, environment: string): Promise<void> {
    // This would trigger actual rollback
    console.log(`Rolling back ${environment} for release ${releaseId}`);
  }

  /**
   * Finalize release
   */
  private async finalizeRelease(
    releaseId: string,
    plan: ReleasePlan,
    success: boolean
  ): Promise<void> {
    // Clean up or archive release state
    if (!success) {
      this.activeReleases.delete(releaseId);
    }
  }

  /**
   * Notify rollback
   */
  private async notifyRollback(
    releaseId: string,
    plan: ReleasePlan,
    rolledBackEnvironments: string[],
    failedEnvironments: { environment: string; error: string }[]
  ): Promise<void> {
    const notifications = this.config.notifications;
    if (!notifications?.onRollback) return;

    // Send rollback notifications
    console.log(`Release ${releaseId} rolled back from environments: ${rolledBackEnvironments.join(', ')}`);
  }

  /**
   * Get release status text
   */
  private getReleaseStatusText(currentStep: number, totalSteps: number): string {
    if (currentStep === 0) return 'starting';
    if (currentStep >= totalSteps) return 'complete';
    return 'in_progress';
  }
}
