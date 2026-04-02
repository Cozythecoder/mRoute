/**
 * Multi-Repo Manager
 *
 * Coordinates workflows across multiple repositories with
 * dependency management, sync strategies, and cross-repo orchestration.
 */

import {
  MultiRepoConfig,
  RepositoryConfig,
  CrossRepoWorkflow,
  SyncPoint,
  RepoMatrix,
  Repository,
  Workflow,
  SwarmCoordinationError,
  Job,
  Step,
} from '../types/index.js';
import { GitHubClient } from '../utils/github-client.js';

export interface MultiRepoManagerConfig extends Partial<MultiRepoConfig> {
  githubClient: GitHubClient;
}

interface RepoWorkflowStatus {
  repository: string;
  workflowId: string;
  status: 'pending' | 'running' | 'success' | 'failure' | 'skipped';
  url?: string;
  startedAt?: Date;
  completedAt?: Date;
}

export class MultiRepoManager {
  private config: MultiRepoManagerConfig;
  private githubClient: GitHubClient;
  private activeCoordinations: Map<string, RepoWorkflowStatus[]> = new Map();

  constructor(config: MultiRepoManagerConfig) {
    this.config = {
      coordination: 'parallel',
      syncStrategy: 'pr-based',
      sharedWorkflows: ['ci.yml', 'security.yml'],
      repositories: [],
      ...config,
    };
    this.githubClient = config.githubClient;
  }

  /**
   * Synchronize multiple repositories
   */
  async sync(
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
    const results: Record<string, { status: string; pr?: number; url?: string }> = {};

    if (options.parallel) {
      await Promise.all(
        repositories.map(async repo => {
          try {
            const pr = await this.syncRepository(repo, options.syncType, options.createPRs);
            results[repo] = { status: 'synced', pr: pr?.number, url: pr?.url };
          } catch {
            results[repo] = { status: 'failed' };
          }
        })
      );
    } else {
      for (const repo of repositories) {
        try {
          const pr = await this.syncRepository(repo, options.syncType, options.createPRs);
          results[repo] = { status: 'synced', pr: pr?.number, url: pr?.url };
        } catch {
          results[repo] = { status: 'failed' };
        }
      }
    }

    return {
      operation: options.syncType || 'config',
      status: 'completed',
      results,
    };
  }

  /**
   * Sync a single repository
   */
  private async syncRepository(
    repo: string,
    syncType?: string,
    createPR?: boolean
  ): Promise<{ number: number; url: string } | undefined> {
    // This would implement actual sync logic
    if (createPR) {
      return {
        number: 1,
        url: `https://github.com/${repo}/pull/1`,
      };
    }
    return undefined;
  }

  /**
   * Initialize multi-repo coordination
   */
  async initialize(config: MultiRepoConfig): Promise<{
    coordinationId: string;
    repositories: string[];
    syncStrategy: string;
  }> {
    const coordinationId = `multi-repo-${Date.now()}`;

    // Validate repository access
    for (const repo of config.repositories) {
      const hasAccess = await this.githubClient.verifyAccess(repo.fullName);
      if (!hasAccess) {
        throw new SwarmCoordinationError(`No access to repository ${repo.fullName}`);
      }
    }

    // Initialize shared workflows
    await this.setupSharedWorkflows(config);

    return {
      coordinationId,
      repositories: config.repositories.map(r => r.fullName),
      syncStrategy: config.syncStrategy,
    };
  }

  /**
   * Coordinate workflows across repositories
   */
  async coordinate(
    config: MultiRepoConfig,
    trigger: {
      event: string;
      branch?: string;
      commit?: string;
    }
  ): Promise<{
    coordinationId: string;
    repositories: string[];
    results: Record<string, { status: string; url?: string; workflowId?: string }>;
  }> {
    const { coordinationId } = await this.initialize(config);

    const results: Record<string, { status: string; url?: string; workflowId?: string }> = {};

    switch (config.coordination) {
      case 'independent':
        // Each repo runs independently
        for (const repo of config.repositories) {
          const result = await this.triggerWorkflow(repo, trigger);
          results[repo.fullName] = result;
        }
        break;

      case 'sequential':
        // Run in dependency order
        const orderedRepos = this.orderByDependencies(config.repositories);
        for (const repo of orderedRepos) {
          const result = await this.triggerWorkflow(repo, trigger);
          results[repo.fullName] = result;

          if (result.status === 'failure') {
            // Skip remaining repos on failure
            for (const remainingRepo of orderedRepos.slice(orderedRepos.indexOf(repo) + 1)) {
              results[remainingRepo.fullName] = { status: 'skipped' };
            }
            break;
          }
        }
        break;

      case 'parallel':
        // Trigger all in parallel
        const promises = config.repositories.map(async repo => {
          const result = await this.triggerWorkflow(repo, trigger);
          results[repo.fullName] = result;
        });
        await Promise.all(promises);
        break;

      case 'dependency-graph':
        // Execute based on dependency graph
        await this.executeDependencyGraph(config.repositories, trigger, results);
        break;
    }

    return {
      coordinationId,
      repositories: config.repositories.map(r => r.fullName),
      results,
    };
  }

  /**
   * Synchronize changes across repositories
   */
  async synchronize(
    config: MultiRepoConfig,
    options: {
      sourceRepo: string;
      branch: string;
      changes: string[];
      message: string;
    }
  ): Promise<{
    pullRequests: { repo: string; prNumber: number; url: string }[];
    syncedRepos: string[];
    failedRepos: { repo: string; error: string }[];
  }> {
    const pullRequests: { repo: string; prNumber: number; url: string }[] = [];
    const syncedRepos: string[] = [];
    const failedRepos: { repo: string; error: string }[] = [];

    for (const repo of config.repositories) {
      if (repo.fullName === options.sourceRepo) continue;

      try {
        const pr = await this.syncChangesToRepo(repo, options);
        pullRequests.push(pr);
        syncedRepos.push(repo.fullName);
      } catch (error) {
        failedRepos.push({
          repo: repo.fullName,
          error: error instanceof Error ? error.message : 'Unknown error',
        });
      }
    }

    return { pullRequests, syncedRepos, failedRepos };
  }

  /**
   * Create cross-repo workflow
   */
  async createCrossRepoWorkflow(
    config: MultiRepoConfig,
    baseWorkflow: Workflow,
    syncPoints: SyncPoint[]
  ): Promise<CrossRepoWorkflow> {
    return {
      ...baseWorkflow,
      name: `Cross-Repo: ${baseWorkflow.name}`,
      repositories: config.repositories.map(r => r.fullName),
      syncPoints,
      jobs: this.addCrossRepoCoordination(baseWorkflow.jobs, syncPoints),
    };
  }

  /**
   * Monitor cross-repo workflow status
   */
  async monitorWorkflow(
    coordinationId: string,
    options: {
      intervalMs?: number;
      timeoutMs?: number;
    } = {}
  ): Promise<{
    complete: boolean;
    success: boolean;
    results: Record<string, { status: string; url?: string; duration?: number }>;
  }> {
    const statuses = this.activeCoordinations.get(coordinationId);
    if (!statuses) {
      throw new SwarmCoordinationError(`Coordination ${coordinationId} not found`);
    }

    const startTime = Date.now();
    const timeout = options.timeoutMs || 30 * 60 * 1000; // 30 minutes
    const interval = options.intervalMs || 10000; // 10 seconds

    while (Date.now() - startTime < timeout) {
      let allComplete = true;

      for (const status of statuses) {
        if (status.status === 'pending' || status.status === 'running') {
          allComplete = false;
          // Poll for status update
          const updated = await this.pollWorkflowStatus(status);
          status.status = updated.status;
          if (updated.completedAt) {
            status.completedAt = updated.completedAt;
          }
        }
      }

      if (allComplete) {
        break;
      }

      await this.delay(interval);
    }

    const results: Record<string, { status: string; url?: string; duration?: number }> = {};
    for (const status of statuses) {
      results[status.repository] = {
        status: status.status,
        url: status.url,
        duration: status.completedAt && status.startedAt
          ? status.completedAt.getTime() - status.startedAt.getTime()
          : undefined,
      };
    }

    const complete = statuses.every(s => s.status !== 'pending' && s.status !== 'running');
    const success = statuses.every(s => s.status === 'success' || s.status === 'skipped');

    return { complete, success, results };
  }

  /**
   * Get repository matrix for workflow
   */
  async generateRepoMatrix(config: MultiRepoConfig): Promise<{
    include: RepoMatrix[];
  }> {
    const include: RepoMatrix[] = [];

    for (const repo of config.repositories) {
      include.push({
        repository: repo.fullName,
        branch: repo.defaultBranch,
        commit: 'HEAD',
        status: 'pending',
      });
    }

    return { include };
  }

  /**
   * Propagate changes across repositories
   */
  async propagateChanges(
    config: MultiRepoConfig,
    options: {
      source: {
        repository: string;
        commit: string;
      };
      changeType: 'dependency' | 'shared-code' | 'configuration';
      autoMerge?: boolean;
    }
  ): Promise<{
    propagated: { repo: string; pr: number; merged: boolean }[];
    failed: { repo: string; error: string }[];
  }> {
    const propagated: { repo: string; pr: number; merged: boolean }[] = [];
    const failed: { repo: string; error: string }[] = [];

    for (const repo of config.repositories) {
      if (repo.fullName === options.source.repository) continue;

      try {
        // Check if repo has dependency on source
        const hasDependency = repo.dependencies.includes(options.source.repository);

        if (hasDependency || options.changeType === 'shared-code') {
          const pr = await this.createPropagationPR(repo, options);

          let merged = false;
          if (options.autoMerge) {
            merged = await this.autoMergePR(repo, pr);
          }

          propagated.push({ repo: repo.fullName, pr, merged });
        }
      } catch (error) {
        failed.push({
          repo: repo.fullName,
          error: error instanceof Error ? error.message : 'Unknown error',
        });
      }
    }

    return { propagated, failed };
  }

  /**
   * Setup shared workflows across repositories
   */
  private async setupSharedWorkflows(config: MultiRepoConfig): Promise<void> {
    // Ensure shared workflows exist in each repo
    for (const workflow of config.sharedWorkflows) {
      for (const repo of config.repositories) {
        // Check if workflow exists
        const exists = await this.githubClient.fileExists(
          repo.fullName,
          `.github/workflows/${workflow}`
        );

        if (!exists) {
          // Copy shared workflow template
          await this.copySharedWorkflow(repo, workflow);
        }
      }
    }
  }

  /**
   * Copy shared workflow to repository
   */
  private async copySharedWorkflow(repo: RepositoryConfig, workflowName: string): Promise<void> {
    // This would copy from a template repository
    // For now, placeholder
    console.log(`Copying ${workflowName} to ${repo.fullName}`);
  }

  /**
   * Trigger workflow for a repository
   */
  private async triggerWorkflow(
    repo: RepositoryConfig,
    trigger: { event: string; branch?: string; commit?: string }
  ): Promise<{ status: string; url?: string; workflowId?: string }> {
    // This would trigger a workflow run via GitHub API
    // For now, return pending status
    return {
      status: 'pending',
      workflowId: `workflow-${repo.fullName}-${Date.now()}`,
    };
  }

  /**
   * Order repositories by dependencies
   */
  private orderByDependencies(repos: RepositoryConfig[]): RepositoryConfig[] {
    const ordered: RepositoryConfig[] = [];
    const visited = new Set<string>();

    const visit = (repo: RepositoryConfig): void => {
      if (visited.has(repo.fullName)) return;
      visited.add(repo.fullName);

      // Visit dependencies first
      for (const depName of repo.dependencies) {
        const dep = repos.find(r => r.fullName === depName);
        if (dep) {
          visit(dep);
        }
      }

      ordered.push(repo);
    };

    for (const repo of repos) {
      visit(repo);
    }

    return ordered;
  }

  /**
   * Execute based on dependency graph
   */
  private async executeDependencyGraph(
    repos: RepositoryConfig[],
    trigger: { event: string; branch?: string; commit?: string },
    results: Record<string, { status: string; url?: string; workflowId?: string }>
  ): Promise<void> {
    const pending = new Set(repos.map(r => r.fullName));
    const running = new Set<string>();
    const completed = new Set<string>();

    while (pending.size > 0 || running.size > 0) {
      // Find repos ready to run (all dependencies completed)
      const ready = Array.from(pending).filter(repoName => {
        const repo = repos.find(r => r.fullName === repoName);
        if (!repo) return false;

        return repo.dependencies.every(dep => completed.has(dep));
      });

      // Start ready repos
      for (const repoName of ready) {
        const repo = repos.find(r => r.fullName === repoName)!;
        pending.delete(repoName);
        running.add(repoName);

        // Trigger workflow asynchronously
        this.triggerWorkflow(repo, trigger).then(result => {
          results[repoName] = result;
          running.delete(repoName);

          if (result.status === 'success' || result.status === 'failure') {
            completed.add(repoName);
          }
        });
      }

      // Wait a bit before checking again
      if (running.size > 0 || pending.size > 0) {
        await this.delay(5000);
      }
    }
  }

  /**
   * Sync changes to a repository
   */
  private async syncChangesToRepo(
    repo: RepositoryConfig,
    options: {
      sourceRepo: string;
      branch: string;
      changes: string[];
      message: string;
    }
  ): Promise<{ repo: string; prNumber: number; url: string }> {
    // Create branch
    const branchName = `sync-from-${options.sourceRepo.replace('/', '-')}-${Date.now()}`;
    await this.githubClient.createBranch(repo.fullName, branchName, repo.defaultBranch);

    // Apply changes
    for (const change of options.changes) {
      await this.githubClient.createOrUpdateFile(
        repo.fullName,
        change,
        'Sync changes',
        branchName
      );
    }

    // Create PR
    const pr = await this.githubClient.createPullRequest(repo.fullName, {
      title: `Sync: ${options.message}`,
      head: branchName,
      base: repo.defaultBranch,
      body: `Automated sync from ${options.sourceRepo}`,
    });

    return {
      repo: repo.fullName,
      prNumber: pr.number,
      url: pr.url,
    };
  }

  /**
   * Add cross-repo coordination to jobs
   */
  private addCrossRepoCoordination(
    jobs: Record<string, Job>,
    syncPoints: SyncPoint[]
  ): Record<string, Job> {
    const coordinatedJobs: Record<string, Job> = {};

    for (const [jobName, job] of Object.entries(jobs)) {
      const syncPoint = syncPoints.find(sp => sp.name === jobName);

      if (syncPoint && job.steps.length > 0) {
        // Add sync step
        const syncStep: Step = {
          name: 'Sync with other repositories',
          run: `npx ruv-swarm actions sync \\\n            --sync-point ${syncPoint.name} \\\n            --repositories ${syncPoint.repositories.join(',')} \\\n            --condition ${syncPoint.condition}`,
        };

        const lastStep = job.steps[job.steps.length - 1]!;
        const initialSteps = job.steps.slice(0, -1) as Step[];

        coordinatedJobs[jobName] = {
          ...job,
          steps: [...initialSteps, syncStep, lastStep],
        };
      } else {
        coordinatedJobs[jobName] = job;
      }
    }

    return coordinatedJobs;
  }

  /**
   * Poll workflow status
   */
  private async pollWorkflowStatus(
    status: RepoWorkflowStatus
  ): Promise<{ status: RepoMatrix['status']; completedAt?: Date }> {
    // This would poll GitHub API for actual status
    // For now, simulate status check
    return { status: 'running' };
  }

  /**
   * Create propagation PR
   */
  private async createPropagationPR(
    repo: RepositoryConfig,
    options: {
      source: { repository: string; commit: string };
      changeType: string;
    }
  ): Promise<number> {
    const pr = await this.githubClient.createPullRequest(repo.fullName, {
      title: `chore: Sync ${options.changeType} from ${options.source.repository}`,
      head: `sync-${options.source.commit.slice(0, 7)}`,
      base: repo.defaultBranch,
      body: `Propagating ${options.changeType} changes from ${options.source.repository}@${options.source.commit}`,
    });

    return pr.number;
  }

  /**
   * Auto-merge PR
   */
  private async autoMergePR(repo: RepositoryConfig, prNumber: number): Promise<boolean> {
    try {
      await this.githubClient.mergePullRequest(prNumber, {
        mergeMethod: 'squash',
      });
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Delay helper
   */
  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}
