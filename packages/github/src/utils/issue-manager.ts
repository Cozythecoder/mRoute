/**
 * Issue Manager - GitHub Issue Management with AI Swarm Coordination
 *
 * Automated issue tracking, triage, and management with swarm intelligence.
 */

import type { GitHubClient } from './github-client.js';
import type { Issue, Label, Milestone } from '../types/index.js';

export interface CreateIssueOptions {
  labels?: string[];
  assignees?: string[];
  milestone?: number;
  useSwarm?: boolean;
}

export interface IssueListOptions {
  state?: 'open' | 'closed' | 'all';
  labels?: string[];
  assignee?: string;
  milestone?: number;
  swarmAnalysis?: boolean;
}

export interface TriageOptions {
  dryRun?: boolean;
  maxIssues?: number;
}

export interface TriageResult {
  triaged: number;
  labeled: number;
  assigned: number;
  closed: number;
  recommendations: string[];
}

export class IssueManager {
  private client: GitHubClient;

  constructor(client: GitHubClient) {
    this.client = client;
  }

  /**
   * Create a new issue
   */
  async create(
    title: string,
    body: string,
    options: CreateIssueOptions = {}
  ): Promise<Issue> {
    const issue = await this.client.createIssue({
      title,
      body,
      labels: options.labels,
      assignees: options.assignees,
      milestone: options.milestone,
    });

    if (options.useSwarm) {
      await this.swarmAnalyzeIssue(issue);
    }

    return issue;
  }

  /**
   * List and analyze issues
   */
  async listAndAnalyze(
    options: IssueListOptions = {}
  ): Promise<{
    issues: Issue[];
    analysis?: {
      criticalCount: number;
      staleCount: number;
      recommendations: string[];
    };
  }> {
    const issues = await this.client.listIssues({
      state: options.state || 'open',
      labels: options.labels,
      assignee: options.assignee,
      milestone: options.milestone,
    });

    if (!options.swarmAnalysis) {
      return { issues };
    }

    // Swarm analysis
    const analysis = await this.analyzeIssuesWithSwarm(issues);

    return {
      issues,
      analysis: {
        criticalCount: analysis.criticalCount,
        staleCount: analysis.staleCount,
        recommendations: analysis.recommendations,
      },
    };
  }

  /**
   * Auto-triage issues using swarm intelligence
   */
  async autoTriage(options: TriageOptions = {}): Promise<TriageResult> {
    const { dryRun = false, maxIssues = 50 } = options;

    const issues = await this.client.listIssues({
      state: 'open',
      perPage: maxIssues,
    });

    const result: TriageResult = {
      triaged: 0,
      labeled: 0,
      assigned: 0,
      closed: 0,
      recommendations: [],
    };

    for (const issue of issues) {
      const triageResult = await this.triageSingleIssue(issue, dryRun);

      if (triageResult.triaged) result.triaged++;
      if (triageResult.labeled) result.labeled++;
      if (triageResult.assigned) result.assigned++;
      if (triageResult.closed) result.closed++;
    }

    // Generate recommendations
    result.recommendations = this.generateTriageRecommendations(issues, result);

    return result;
  }

  /**
   * Update an issue
   */
  async update(
    issueNumber: number,
    updates: {
      title?: string;
      body?: string;
      state?: 'open' | 'closed';
      labels?: string[];
      assignees?: string[];
      milestone?: number | null;
    }
  ): Promise<Issue> {
    return this.client.updateIssue(issueNumber, updates);
  }

  /**
   * Add labels to an issue
   */
  async addLabels(issueNumber: number, labels: string[]): Promise<void> {
    await this.client.addIssueLabels(issueNumber, labels);
  }

  /**
   * Remove labels from an issue
   */
  async removeLabels(issueNumber: number, labels: string[]): Promise<void> {
    await this.client.removeIssueLabels(issueNumber, labels);
  }

  /**
   * Assign issue to users
   */
  async assign(issueNumber: number, assignees: string[]): Promise<void> {
    await this.client.assignIssue(issueNumber, assignees);
  }

  /**
   * Create a comment on an issue
   */
  async comment(issueNumber: number, body: string): Promise<void> {
    await this.client.createIssueComment(issueNumber, body);
  }

  /**
   * Close an issue
   */
  async close(issueNumber: number, comment?: string): Promise<void> {
    if (comment) {
      await this.client.createIssueComment(issueNumber, comment);
    }
    await this.client.updateIssue(issueNumber, { state: 'closed' });
  }

  /**
   * Reopen an issue
   */
  async reopen(issueNumber: number, comment?: string): Promise<void> {
    if (comment) {
      await this.client.createIssueComment(issueNumber, comment);
    }
    await this.client.updateIssue(issueNumber, { state: 'open' });
  }

  /**
   * Find stale issues
   */
  async findStaleIssues(
    daysThreshold: number = 30
  ): Promise<Issue[]> {
    const issues = await this.client.listIssues({
      state: 'open',
      perPage: 100,
    });

    const now = new Date();
    const staleThreshold = new Date(now.getTime() - daysThreshold * 24 * 60 * 60 * 1000);

    return issues.filter(issue => {
      const updatedAt = new Date(issue.updatedAt);
      return updatedAt < staleThreshold &&
             !issue.labels.some(l => l.name === 'stale' || l.name === 'in-progress');
    });
  }

  /**
   * Mark stale issues
   */
  async markStaleIssues(
    options: {
      daysThreshold?: number;
      dryRun?: boolean;
      closeAfterDays?: number;
    } = {}
  ): Promise<{
    markedStale: number;
    closed: number;
    notified: number;
  }> {
    const { daysThreshold = 30, dryRun = false, closeAfterDays = 7 } = options;

    const staleIssues = await this.findStaleIssues(daysThreshold);
    const result = {
      markedStale: 0,
      closed: 0,
      notified: 0,
    };

    for (const issue of staleIssues) {
      if (dryRun) {
        result.markedStale++;
        continue;
      }

      // Check if already marked stale
      const isStale = issue.labels.some(l => l.name === 'stale');
      if (!isStale) {
        await this.addLabels(issue.number, ['stale']);
        await this.comment(
          issue.number,
          `This issue has been automatically marked as stale because it has not had recent activity. ` +
          `It will be closed in ${closeAfterDays} days if no further activity occurs.`
        );
        result.markedStale++;
        result.notified++;
      } else {
        // Check if stale for longer than closeAfterDays
        const staleLabel = issue.labels.find(l => l.name === 'stale');
        if (staleLabel) {
          const daysSinceStale = this.getDaysSinceLabelAdded(issue, 'stale');
          if (daysSinceStale >= closeAfterDays) {
            await this.close(issue.number, 'Closing due to inactivity. Please reopen if still relevant.');
            result.closed++;
          }
        }
      }
    }

    return result;
  }

  // ============================================================================
  // Private Methods
  // ============================================================================

  private async swarmAnalyzeIssue(issue: Issue): Promise<void> {
    // Simulate swarm analysis
    // In real implementation, this would use SwarmCoordinator
    await new Promise(resolve => setTimeout(resolve, 100));
  }

  private async analyzeIssuesWithSwarm(
    issues: Issue[]
  ): Promise<{
    criticalCount: number;
    staleCount: number;
    recommendations: string[];
  }> {
    const criticalIssues = issues.filter(i =>
      i.labels.some(l => l.name === 'critical' || l.name === 'security' || l.name === 'bug')
    );

    const staleIssues = await this.findStaleIssues(30);

    const recommendations: string[] = [];

    if (criticalIssues.length > 10) {
      recommendations.push(`High number of critical issues (${criticalIssues.length}). Consider prioritizing bug fixes.`);
    }

    if (staleIssues.length > 20) {
      recommendations.push(`Many stale issues (${staleIssues.length}). Consider auto-triage or bulk cleanup.`);
    }

    const unassignedIssues = issues.filter(i => i.assignees.length === 0);
    if (unassignedIssues.length > issues.length * 0.5) {
      recommendations.push(`Many unassigned issues (${unassignedIssues.length}). Consider automated assignment.`);
    }

    return {
      criticalCount: criticalIssues.length,
      staleCount: staleIssues.length,
      recommendations,
    };
  }

  private async triageSingleIssue(
    issue: Issue,
    dryRun: boolean
  ): Promise<{ triaged: boolean; labeled: boolean; assigned: boolean; closed: boolean }> {
    const result = {
      triaged: false,
      labeled: false,
      assigned: false,
      closed: false,
    };

    // Auto-label based on content
    const labelsToAdd = this.suggestLabels(issue);
    if (labelsToAdd.length > 0 && !dryRun) {
      await this.addLabels(issue.number, labelsToAdd);
      result.labeled = true;
    }

    // Auto-assign based on labels
    const assignees = this.suggestAssignees(issue, labelsToAdd);
    if (assignees.length > 0 && !dryRun) {
      await this.assign(issue.number, assignees);
      result.assigned = true;
    }

    // Close if duplicate or resolved
    if (this.shouldClose(issue) && !dryRun) {
      await this.close(issue.number, 'Automatically closed: duplicate or resolved.');
      result.closed = true;
    }

    if (result.labeled || result.assigned || result.closed) {
      result.triaged = true;
    }

    return result;
  }

  private suggestLabels(issue: Issue): string[] {
    const labels: string[] = [];
    const title = issue.title.toLowerCase();
    const body = issue.body.toLowerCase();
    const text = `${title} ${body}`;

    // Bug detection
    if (text.includes('bug') || text.includes('error') || text.includes('crash') || text.includes('broken')) {
      labels.push('bug');
    }

    // Feature detection
    if (text.includes('feature') || text.includes('enhancement') || text.includes('add') || text.includes('request')) {
      labels.push('enhancement');
    }

    // Security detection
    if (text.includes('security') || text.includes('vulnerability') || text.includes('cve') || text.includes('exploit')) {
      labels.push('security');
    }

    // Documentation
    if (text.includes('doc') || text.includes('readme') || text.includes('documentation')) {
      labels.push('documentation');
    }

    // Performance
    if (text.includes('performance') || text.includes('slow') || text.includes('speed') || text.includes('memory')) {
      labels.push('performance');
    }

    return labels.filter(l => !issue.labels.some(existing => existing.name === l));
  }

  private suggestAssignees(issue: Issue, labels: string[]): string[] {
    // In real implementation, this would use team data and expertise matching
    // For now, return empty (manual assignment)
    return [];
  }

  private shouldClose(issue: Issue): boolean {
    const text = `${issue.title} ${issue.body}`.toLowerCase();

    // Check for duplicate markers
    if (text.includes('duplicate of #') || text.includes('duplicate:')) {
      return true;
    }

    // Check for resolved markers
    if (text.includes('fixed by') || text.includes('resolved by')) {
      return true;
    }

    return false;
  }

  private generateTriageRecommendations(
    issues: Issue[],
    result: TriageResult
  ): string[] {
    const recommendations: string[] = [];

    if (result.labeled > 0) {
      recommendations.push(`Labeled ${result.labeled} issues automatically.`);
    }

    if (result.assigned > 0) {
      recommendations.push(`Assigned ${result.assigned} issues to team members.`);
    }

    if (result.closed > 0) {
      recommendations.push(`Closed ${result.closed} resolved/duplicate issues.`);
    }

    const unlabeledCount = issues.filter(i => i.labels.length === 0).length;
    if (unlabeledCount > 0) {
      recommendations.push(`${unlabeledCount} issues still need labels.`);
    }

    return recommendations;
  }

  private getDaysSinceLabelAdded(issue: Issue, labelName: string): number {
    // In real implementation, this would check issue events
    // For now, return 0 (unknown)
    return 0;
  }
}

export default IssueManager;
