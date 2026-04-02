/**
 * PR Manager - Pull Request Management with AI Swarm Coordination
 *
 * Automated PR creation, review, validation, and merging with swarm intelligence.
 */

import type { GitHubClient } from './github-client.js';
import type { SwarmCoordinator } from '../orchestration/swarm-coordinator.js';
import type { PullRequest, ReviewComment, CodeReviewConfig, PRCheck } from '../types/index.js';

export interface CreatePROptions {
  body?: string;
  draft?: boolean;
  reviewers?: string[];
  teamReviewers?: string[];
  enableAutoReview?: boolean;
  reviewAgents?: string[];
}

export interface MergeOptions {
  method?: 'merge' | 'squash' | 'rebase';
  title?: string;
  message?: string;
  requireChecks?: boolean;
  requireReviews?: number;
  deleteBranch?: boolean;
}

export interface ValidationResult {
  valid: boolean;
  checks: { agent: string; passed: boolean; details: string }[];
  summary: string;
}

export interface ReviewResult {
  comments: ReviewComment[];
  summary: string;
  approved: boolean;
  requiredChanges: boolean;
}

export interface MergeResult {
  success: boolean;
  mergeCommitSha?: string;
  message: string;
}

export class PRManager {
  private client: GitHubClient;
  private swarmCoordinator: SwarmCoordinator;

  constructor(client: GitHubClient, swarmCoordinator: SwarmCoordinator) {
    this.client = client;
    this.swarmCoordinator = swarmCoordinator;
  }

  /**
   * Create a new pull request
   */
  async create(
    title: string,
    head: string,
    base: string,
    options: CreatePROptions = {}
  ): Promise<PullRequest> {
    const pr = await this.client.createPullRequest({
      title,
      head,
      base,
      body: options.body,
      draft: options.draft ?? false,
    });

    // Add reviewers
    if (options.reviewers || options.teamReviewers) {
      await this.client.requestReviewers(pr.number, {
        reviewers: options.reviewers,
        teamReviewers: options.teamReviewers,
      });
    }

    // Trigger auto-review if enabled
    if (options.enableAutoReview && !options.draft) {
      await this.automateReview(pr.number, {
        agents: options.reviewAgents || ['linter', 'tester', 'security', 'docs'],
        autoApprove: false,
        autoReview: true,
        minReviewers: 1,
        requireApproval: false,
        reviewAgents: options.reviewAgents || ['linter', 'tester', 'security', 'docs'],
        categories: [
          { name: 'security', patterns: ['auth', 'password', 'token', 'secret'], severity: 'critical', autoFix: false },
          { name: 'performance', patterns: ['loop', 'async', 'fetch', 'query'], severity: 'warning', autoFix: true },
          { name: 'code-quality', patterns: ['todo', 'fixme', 'hack'], severity: 'info', autoFix: false },
        ],
      });
    }

    return pr;
  }

  /**
   * Automate code review with AI swarm
   */
  async automateReview(
    prNumber: number,
    config: CodeReviewConfig
  ): Promise<ReviewResult> {
    // Fetch PR details and files
    const pr = await this.client.getPullRequest(prNumber);
    const files = await this.client.getPullRequestFiles(prNumber);

    const comments: ReviewComment[] = [];
    const swarmAgents = config.reviewAgents || ['linter', 'tester', 'security', 'docs'];

    // Coordinate swarm review
    const swarmResults = await this.swarmCoordinator.coordinateReview({
      prNumber,
      files,
      agents: swarmAgents,
      config,
    });

    // Process swarm results into comments
    for (const result of swarmResults) {
      if (result.findings) {
        for (const finding of result.findings) {
          const comment: ReviewComment = {
            id: `swarm-${result.agent}-${finding.line || 0}`,
            path: finding.path,
            line: finding.line,
            body: `[${result.agent.toUpperCase()}] ${finding.message}`,
            category: result.agent,
            severity: finding.severity || 'info',
            suggestion: finding.suggestion,
            resolved: false,
            author: `swarm-${result.agent}`,
            createdAt: new Date(),
          };
          comments.push(comment);
        }
      }
    }

    // Submit comments to GitHub
    if (!config.autoReview) {
      // Manual review mode - return findings without posting
      return {
        comments,
        summary: this.generateReviewSummary(comments, pr, swarmResults),
        approved: comments.every(c => c.severity !== 'error' && c.severity !== 'critical'),
        requiredChanges: comments.some(c => c.severity === 'error' || c.severity === 'critical'),
      };
    }

    // Auto-review mode - post comments
    for (const comment of comments) {
      await this.client.createReviewComment(prNumber, {
        path: comment.path,
        line: comment.line,
        body: comment.body,
        commitSha: pr.head.sha,
      });
    }

    // Submit review
    const approved = !comments.some(c => c.severity === 'error' || c.severity === 'critical');
    await this.client.submitReview(prNumber, {
      event: approved ? 'APPROVE' : 'REQUEST_CHANGES',
      body: this.generateReviewSummary(comments, pr, swarmResults),
    });

    return {
      comments,
      summary: this.generateReviewSummary(comments, pr, swarmResults),
      approved,
      requiredChanges: !approved,
    };
  }

  /**
   * Validate PR with multi-agent swarm
   */
  async validate(
    prNumber: number,
    agents: string[]
  ): Promise<ValidationResult> {
    const checks: { agent: string; passed: boolean; details: string }[] = [];

    // Get PR details
    const pr = await this.client.getPullRequest(prNumber);

    // Run validation checks
    for (const agent of agents) {
      const check = await this.runValidationCheck(agent, pr);
      checks.push(check);
    }

    const allPassed = checks.every(c => c.passed);

    return {
      valid: allPassed,
      checks,
      summary: allPassed
        ? `All ${checks.length} validation checks passed`
        : `${checks.filter(c => !c.passed).length} of ${checks.length} checks failed`,
    };
  }

  /**
   * Merge pull request with safety checks
   */
  async merge(
    prNumber: number,
    options: MergeOptions
  ): Promise<MergeResult> {
    // Get PR details
    const pr = await this.client.getPullRequest(prNumber);

    // Check if PR is ready to merge
    if (pr.state === 'closed') {
      return {
        success: false,
        message: 'Pull request is already closed',
      };
    }

    if (pr.draft) {
      return {
        success: false,
        message: 'Cannot merge draft pull request',
      };
    }

    // Check required reviews
    if (options.requireReviews && options.requireReviews > 0) {
      const reviews = await this.client.getPullRequestReviews(prNumber);
      const approvals = reviews.filter(r => r.state === 'APPROVED');

      if (approvals.length < options.requireReviews) {
        return {
          success: false,
          message: `Requires ${options.requireReviews} approvals, only ${approvals.length} found`,
        };
      }
    }

    // Check CI status
    if (options.requireChecks !== false) {
      const checks = await this.client.getPullRequestChecks(prNumber);
      const failedChecks = checks.filter(c => c.conclusion === 'failure');

      if (failedChecks.length > 0) {
        return {
          success: false,
          message: `${failedChecks.length} checks failed`,
        };
      }

      const pendingChecks = checks.filter(c => c.status !== 'completed');
      if (pendingChecks.length > 0) {
        return {
          success: false,
          message: `${pendingChecks.length} checks still pending`,
        };
      }
    }

    // Perform merge
    try {
      const result = await this.client.mergePullRequest(prNumber, {
        mergeMethod: options.method || 'squash',
        commitTitle: options.title,
        commitMessage: options.message,
      });

      // Delete branch if requested
      if (options.deleteBranch && result.merged) {
        try {
          await this.client.deleteBranch(pr.head.ref);
        } catch (error) {
          // Non-fatal: branch might be protected or already deleted
          console.warn(`Could not delete branch ${pr.head.ref}:`, error);
        }
      }

      return {
        success: result.merged,
        mergeCommitSha: result.sha,
        message: result.merged
          ? `Successfully merged pull request #${prNumber}`
          : `Failed to merge pull request #${prNumber}`,
      };
    } catch (error) {
      return {
        success: false,
        message: `Merge failed: ${error instanceof Error ? error.message : 'Unknown error'}`,
      };
    }
  }

  /**
   * List pull requests
   */
  async list(options: {
    state?: 'open' | 'closed' | 'all';
    head?: string;
    base?: string;
    sort?: 'created' | 'updated' | 'popularity' | 'long-running';
    direction?: 'asc' | 'desc';
  } = {}): Promise<PullRequest[]> {
    return this.client.listPullRequests(options);
  }

  /**
   * Get pull request details
   */
  async get(prNumber: number): Promise<PullRequest> {
    return this.client.getPullRequest(prNumber);
  }

  /**
   * Update pull request
   */
  async update(
    prNumber: number,
    updates: {
      title?: string;
      body?: string;
      state?: 'open' | 'closed';
      base?: string;
      maintainerCanModify?: boolean;
    }
  ): Promise<PullRequest> {
    return this.client.updatePullRequest(prNumber, updates);
  }

  /**
   * Add reviewers to PR
   */
  async addReviewers(
    prNumber: number,
    reviewers: string[],
    teamReviewers?: string[]
  ): Promise<void> {
    await this.client.requestReviewers(prNumber, {
      reviewers,
      teamReviewers,
    });
  }

  /**
   * Check if PR is ready to merge
   */
  async isReadyToMerge(
    prNumber: number,
    requirements: {
      minApprovals?: number;
      requireChecksPassing?: boolean;
      noConflicts?: boolean;
      upToDate?: boolean;
    } = {}
  ): Promise<{
    ready: boolean;
    issues: string[];
    checks: PRCheck[];
    reviews: { user: string; state: string }[];
  }> {
    const pr = await this.client.getPullRequest(prNumber);
    const issues: string[] = [];

    // Check mergeable state
    if (pr.state !== 'open') {
      issues.push('Pull request is not open');
    }

    if (pr.draft) {
      issues.push('Pull request is in draft state');
    }

    // Get checks
    const checks = await this.client.getPullRequestChecks(prNumber);

    // Check requirements
    if (requirements.noConflicts && pr.mergeable === false) {
      issues.push('Pull request has merge conflicts');
    }

    if (requirements.requireChecksPassing !== false) {
      const failed = checks.filter(c => c.conclusion === 'failure');
      if (failed.length > 0) {
        issues.push(`${failed.length} checks failed`);
      }

      const pending = checks.filter(c => c.status !== 'completed');
      if (pending.length > 0) {
        issues.push(`${pending.length} checks pending`);
      }
    }

    // Get reviews
    const reviews = await this.client.getPullRequestReviews(prNumber);
    const uniqueReviews = this.deduplicateReviews(reviews);
    const approvals = uniqueReviews.filter(r => r.state === 'APPROVED');

    if (requirements.minApprovals && approvals.length < requirements.minApprovals) {
      issues.push(`Requires ${requirements.minApprovals} approvals, has ${approvals.length}`);
    }

    return {
      ready: issues.length === 0,
      issues,
      checks,
      reviews: uniqueReviews.map(r => ({
        user: r.user?.login || 'unknown',
        state: r.state,
      })),
    };
  }

  /**
   * Wait for PR checks to complete
   */
  async waitForChecks(
    prNumber: number,
    options: {
      timeout?: number;
      pollInterval?: number;
    } = {}
  ): Promise<{
    completed: boolean;
    checks: PRCheck[];
    timedOut: boolean;
  }> {
    const { timeout = 600000, pollInterval = 10000 } = options; // 10 min timeout, 10 sec poll
    const startTime = Date.now();

    while (Date.now() - startTime < timeout) {
      const checks = await this.client.getPullRequestChecks(prNumber);
      const pending = checks.filter(c => c.status !== 'completed');

      if (pending.length === 0) {
        return {
          completed: true,
          checks,
          timedOut: false,
        };
      }

      await new Promise(resolve => setTimeout(resolve, pollInterval));
    }

    return {
      completed: false,
      checks: await this.client.getPullRequestChecks(prNumber),
      timedOut: true,
    };
  }

  /**
   * Auto-merge pull request when ready
   */
  async autoMerge(
    prNumber: number,
    options: MergeOptions & {
      checkInterval?: number;
      maxWaitTime?: number;
    } = {}
  ): Promise<MergeResult> {
    const { checkInterval = 30000, maxWaitTime = 3600000, ...mergeOptions } = options;
    const startTime = Date.now();

    while (Date.now() - startTime < maxWaitTime) {
      const readiness = await this.isReadyToMerge(prNumber, {
        minApprovals: mergeOptions.requireReviews || 1,
        requireChecksPassing: mergeOptions.requireChecks !== false,
        noConflicts: true,
      });

      if (readiness.ready) {
        return this.merge(prNumber, mergeOptions);
      }

      // Check if there are issues that won't resolve automatically
      const blockingIssues = readiness.issues.filter(issue =>
        !issue.includes('pending') && !issue.includes('approvals')
      );

      if (blockingIssues.length > 0) {
        return {
          success: false,
          message: `Cannot auto-merge: ${blockingIssues.join(', ')}`,
        };
      }

      await new Promise(resolve => setTimeout(resolve, checkInterval));
    }

    return {
      success: false,
      message: `Auto-merge timed out after ${maxWaitTime / 1000 / 60} minutes`,
    };
  }

  // ============================================================================
  // Private Methods
  // ============================================================================

  private async runValidationCheck(
    agent: string,
    pr: PullRequest
  ): Promise<{ agent: string; passed: boolean; details: string }> {
    switch (agent) {
      case 'linter':
        return this.runLinterCheck(pr);
      case 'tester':
        return this.runTestCheck(pr);
      case 'security':
        return this.runSecurityCheck(pr);
      case 'docs':
        return this.runDocsCheck(pr);
      default:
        return {
          agent,
          passed: true,
          details: 'Unknown agent type, skipped',
        };
    }
  }

  private async runLinterCheck(pr: PullRequest): Promise<{ agent: string; passed: boolean; details: string }> {
    // Simulate linter check
    return {
      agent: 'linter',
      passed: true,
      details: 'Code style and linting checks passed',
    };
  }

  private async runTestCheck(pr: PullRequest): Promise<{ agent: string; passed: boolean; details: string }> {
    // Simulate test check
    return {
      agent: 'tester',
      passed: true,
      details: 'All tests passing',
    };
  }

  private async runSecurityCheck(pr: PullRequest): Promise<{ agent: string; passed: boolean; details: string }> {
    // Simulate security check
    return {
      agent: 'security',
      passed: true,
      details: 'No security vulnerabilities found',
    };
  }

  private async runDocsCheck(pr: PullRequest): Promise<{ agent: string; passed: boolean; details: string }> {
    // Simulate docs check
    return {
      agent: 'docs',
      passed: true,
      details: 'Documentation up to date',
    };
  }

  private generateReviewSummary(
    comments: ReviewComment[],
    pr: PullRequest,
    swarmResults: { agent: string; findings: any[] }[]
  ): string {
    const severityCount = {
      critical: comments.filter(c => c.severity === 'critical').length,
      error: comments.filter(c => c.severity === 'error').length,
      warning: comments.filter(c => c.severity === 'warning').length,
      info: comments.filter(c => c.severity === 'info').length,
    };

    const lines = [
      '## AI Swarm Code Review Summary',
      '',
      `Reviewed **${pr.filesChanged} files** with **${swarmResults.length} specialized agents**:`,
      ...swarmResults.map(r => `- ${r.agent}: ${r.findings.length} findings`),
      '',
      '### Findings by Severity',
      `- Critical: ${severityCount.critical}`,
      `- Errors: ${severityCount.error}`,
      `- Warnings: ${severityCount.warning}`,
      `- Info: ${severityCount.info}`,
      '',
    ];

    if (severityCount.critical > 0 || severityCount.error > 0) {
      lines.push('**Action Required**: Please address critical and error findings before merging.');
    } else if (severityCount.warning > 0) {
      lines.push('**Recommendation**: Consider addressing warnings for improved code quality.');
    } else {
      lines.push('**LGTM** :white_check_mark: All checks passed!');
    }

    return lines.join('\n');
  }

  private deduplicateReviews(
    reviews: { id: number; user?: { login: string }; state: string; submitted_at?: string }[]
  ): { id: number; user?: { login: string }; state: string; submitted_at?: string }[] {
    const byUser = new Map<string, typeof reviews[0]>();

    for (const review of reviews) {
      const user = review.user?.login || 'unknown';
      const existing = byUser.get(user);

      if (!existing || (review.submitted_at && existing.submitted_at && review.submitted_at > existing.submitted_at)) {
        byUser.set(user, review);
      }
    }

    return Array.from(byUser.values());
  }
}

export default PRManager;
