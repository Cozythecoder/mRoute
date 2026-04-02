/**
 * GitHub Client - Octokit wrapper for GitHub API operations
 */

import { Octokit } from '@octokit/rest';
import type {
  GitHubConfig,
  Repository,
  Issue,
  PullRequest,
  Workflow,
  WorkflowRun,
  Label,
  Milestone,
  Release,
  PRCheck,
} from '../types/index.js';

export interface CreateIssueParams {
  title: string;
  body: string;
  labels?: string[];
  assignees?: string[];
  milestone?: number;
}

export interface CreatePRParams {
  title: string;
  head: string;
  base: string;
  body?: string;
  draft?: boolean;
}

export interface MergePRParams {
  mergeMethod?: 'merge' | 'squash' | 'rebase';
  commitTitle?: string;
  commitMessage?: string;
}

export interface ListIssuesOptions {
  state?: 'open' | 'closed' | 'all';
  labels?: string[];
  assignee?: string;
  milestone?: number;
  perPage?: number;
}

export class GitHubClient {
  private octokit: Octokit;
  private config: GitHubConfig;

  constructor(config: GitHubConfig) {
    this.config = config;
    this.octokit = new Octokit({
      auth: config.token,
      baseUrl: config.enterpriseUrl,
    });
  }

  async authenticate(): Promise<void> {
    const { data } = await this.octokit.users.getAuthenticated();
    console.log(`Authenticated as ${data.login}`);
  }

  async disconnect(): Promise<void> {
    // Cleanup if needed
  }

  // Repository access verification
  async verifyAccess(repoFullName: string): Promise<boolean> {
    try {
      const [owner, repo] = repoFullName.split('/');
      if (!owner || !repo) return false;
      await this.octokit.repos.get({ owner, repo });
      return true;
    } catch {
      return false;
    }
  }

  // File operations
  async fileExists(repoFullName: string, path: string): Promise<boolean> {
    try {
      const [owner, repo] = repoFullName.split('/');
      if (!owner || !repo) return false;
      await this.octokit.repos.getContent({ owner, repo, path });
      return true;
    } catch {
      return false;
    }
  }

  // Branch operations
  async createBranch(repoFullName: string, branchName: string, baseBranch: string): Promise<void> {
    const [owner, repo] = repoFullName.split('/');
    if (!owner || !repo) {
      throw new Error(`Invalid repoFullName: ${repoFullName}`);
    }

    // Get the SHA of the base branch
    const { data: ref } = await this.octokit.git.getRef({
      owner: owner!,
      repo: repo!,
      ref: `heads/${baseBranch}`,
    });

    // Create the new branch
    await this.octokit.git.createRef({
      owner: owner!,
      repo: repo!,
      ref: `refs/heads/${branchName}`,
      sha: ref.object.sha,
    });
  }

  // File content operations
  async createOrUpdateFile(
    repoFullName: string,
    path: string,
    content: string,
    branch: string,
    message?: string
  ): Promise<void> {
    const [owner, repo] = repoFullName.split('/');
    if (!owner || !repo) {
      throw new Error(`Invalid repoFullName: ${repoFullName}`);
    }

    // Try to get existing file to get SHA
    let sha: string | undefined;
    try {
      const { data: existing } = await this.octokit.repos.getContent({
        owner: owner!,
        repo: repo!,
        path,
        ref: branch,
      });
      if ('sha' in existing) {
        sha = existing.sha;
      }
    } catch {
      // File doesn't exist, that's fine
    }

    // Create or update the file
    await this.octokit.repos.createOrUpdateFileContents({
      owner: owner!,
      repo: repo!,
      path,
      message: message || `Update ${path}`,
      content: Buffer.from(content).toString('base64'),
      branch,
      sha,
    });
  }

  // Repository operations
  async getRepository(): Promise<Repository> {
    if (!this.config.owner || !this.config.repo) {
      throw new Error('GitHub owner and repo must be configured');
    }
    const { data } = await this.octokit.repos.get({
      owner: this.config.owner,
      repo: this.config.repo,
    });

    return {
      owner: this.config.owner,
      name: this.config.repo,
      fullName: data.full_name,
      defaultBranch: data.default_branch,
      private: data.private,
      url: data.html_url,
      cloneUrl: data.clone_url,
    };
  }

  // Issue operations
  async createIssue(params: CreateIssueParams): Promise<Issue> {
    const { data } = await this.octokit.issues.create({
      owner: this.config.owner,
      repo: this.config.repo,
      title: params.title,
      body: params.body,
      labels: params.labels,
      assignees: params.assignees,
      milestone: params.milestone,
    });

    return this.mapIssue(data);
  }

  async listIssues(options: ListIssuesOptions = {}): Promise<Issue[]> {
    const { data } = await this.octokit.issues.listForRepo({
      owner: this.config.owner,
      repo: this.config.repo,
      state: options.state || 'open',
      labels: options.labels?.join(','),
      assignee: options.assignee,
      milestone: options.milestone?.toString(),
      per_page: options.perPage || 30,
    });

    return data.map((item: any) => this.mapIssue(item));
  }

  async updateIssue(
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
    const { data } = await this.octokit.issues.update({
      owner: this.config.owner,
      repo: this.config.repo,
      issue_number: issueNumber,
      ...updates,
    });

    return this.mapIssue(data);
  }

  async addIssueLabels(issueNumber: number, labels: string[]): Promise<void> {
    await this.octokit.issues.addLabels({
      owner: this.config.owner,
      repo: this.config.repo,
      issue_number: issueNumber,
      labels,
    });
  }

  async removeIssueLabels(issueNumber: number, labels: string[]): Promise<void> {
    for (const label of labels) {
      await this.octokit.issues.removeLabel({
        owner: this.config.owner,
        repo: this.config.repo,
        issue_number: issueNumber,
        name: label,
      });
    }
  }

  async assignIssue(issueNumber: number, assignees: string[]): Promise<void> {
    await this.octokit.issues.addAssignees({
      owner: this.config.owner,
      repo: this.config.repo,
      issue_number: issueNumber,
      assignees,
    });
  }

  async createIssueComment(issueNumber: number, body: string): Promise<void> {
    await this.octokit.issues.createComment({
      owner: this.config.owner,
      repo: this.config.repo,
      issue_number: issueNumber,
      body,
    });
  }

  // Pull Request operations
  async createPullRequest(params: CreatePRParams): Promise<PullRequest>;
  async createPullRequest(repoFullName: string, params: CreatePRParams): Promise<PullRequest>;
  async createPullRequest(
    repoFullNameOrParams: string | CreatePRParams,
    params?: CreatePRParams
  ): Promise<PullRequest> {
    let owner: string;
    let repo: string;
    let prParams: CreatePRParams;

    if (typeof repoFullNameOrParams === 'string') {
      const parts = repoFullNameOrParams.split('/');
      if (parts.length < 2 || !parts[0] || !parts[1]) {
        throw new Error(`Invalid repository format: ${repoFullNameOrParams}. Expected "owner/repo".`);
      }
      owner = parts[0];
      repo = parts[1];
      prParams = params!;
    } else {
      owner = this.config.owner;
      repo = this.config.repo;
      prParams = repoFullNameOrParams;
    }

    const { data } = await this.octokit.pulls.create({
      owner,
      repo,
      title: prParams.title,
      head: prParams.head,
      base: prParams.base,
      body: prParams.body,
      draft: prParams.draft,
    });

    return this.mapPullRequest(data);
  }

  async getPullRequest(prNumber: number): Promise<PullRequest> {
    const { data } = await this.octokit.pulls.get({
      owner: this.config.owner,
      repo: this.config.repo,
      pull_number: prNumber,
    });

    return this.mapPullRequest(data);
  }

  async listPullRequests(options: {
    state?: 'open' | 'closed' | 'all';
    head?: string;
    base?: string;
    sort?: 'created' | 'updated' | 'popularity' | 'long-running';
    direction?: 'asc' | 'desc';
  } = {}): Promise<PullRequest[]> {
    const { data } = await this.octokit.pulls.list({
      owner: this.config.owner,
      repo: this.config.repo,
      state: options.state || 'open',
      head: options.head,
      base: options.base,
      sort: options.sort,
      direction: options.direction,
    });

    return data.map((item: any) => this.mapPullRequest(item));
  }

  async updatePullRequest(
    prNumber: number,
    updates: {
      title?: string;
      body?: string;
      state?: 'open' | 'closed';
      base?: string;
      maintainerCanModify?: boolean;
    }
  ): Promise<PullRequest> {
    const { data } = await this.octokit.pulls.update({
      owner: this.config.owner,
      repo: this.config.repo,
      pull_number: prNumber,
      ...updates,
    });

    return this.mapPullRequest(data);
  }

  async requestReviewers(
    prNumber: number,
    params: { reviewers?: string[]; teamReviewers?: string[] }
  ): Promise<void> {
    await this.octokit.pulls.requestReviewers({
      owner: this.config.owner,
      repo: this.config.repo,
      pull_number: prNumber,
      reviewers: params.reviewers,
      team_reviewers: params.teamReviewers,
    });
  }

  async getPullRequestFiles(prNumber: number): Promise<any[]> {
    const { data } = await this.octokit.pulls.listFiles({
      owner: this.config.owner,
      repo: this.config.repo,
      pull_number: prNumber,
    });
    return data;
  }

  async getPullRequestComments(prNumber: number): Promise<any[]> {
    const { data } = await this.octokit.pulls.listReviewComments({
      owner: this.config.owner,
      repo: this.config.repo,
      pull_number: prNumber,
    });
    return data;
  }

  async createReviewComment(
    prNumber: number,
    params: { path: string; line?: number; body: string; commitSha: string }
  ): Promise<void> {
    if (!this.config.owner || !this.config.repo) {
      throw new Error('GitHub owner and repo must be configured');
    }
    await this.octokit.pulls.createReviewComment({
      owner: this.config.owner,
      repo: this.config.repo,
      pull_number: prNumber,
      commit_id: params.commitSha,
      path: params.path,
      line: params.line,
      body: params.body,
    });
  }

  async submitReview(
    prNumber: number,
    params: { event: string; body?: string }
  ): Promise<void> {
    await this.octokit.pulls.createReview({
      owner: this.config.owner,
      repo: this.config.repo,
      pull_number: prNumber,
      event: params.event as any,
      body: params.body,
    });
  }

  async getPullRequestChecks(prNumber: number): Promise<PRCheck[]> {
    const { data } = await this.octokit.checks.listForRef({
      owner: this.config.owner,
      repo: this.config.repo,
      ref: `pull/${prNumber}/head`,
    });

    return data.check_runs.map((check: any) => ({
      name: check.name,
      status: check.status,
      conclusion: check.conclusion,
      detailsUrl: check.details_url,
      startedAt: check.started_at ? new Date(check.started_at) : undefined,
      completedAt: check.completed_at ? new Date(check.completed_at) : undefined,
    }));
  }

  async getPullRequestReviews(prNumber: number): Promise<any[]> {
    const { data } = await this.octokit.pulls.listReviews({
      owner: this.config.owner,
      repo: this.config.repo,
      pull_number: prNumber,
    });
    return data;
  }

  async mergePullRequest(prNumber: number, params: MergePRParams): Promise<{ merged: boolean; sha?: string; message: string }>;
  async mergePullRequest(repoFullName: string, prNumber: number, params: MergePRParams): Promise<{ merged: boolean; sha?: string; message: string }>;
  async mergePullRequest(
    repoFullNameOrPrNumber: string | number,
    prNumberOrParams: number | MergePRParams,
    params?: MergePRParams
  ): Promise<{ merged: boolean; sha?: string; message: string }> {
    let owner: string;
    let repo: string;
    let prNumber: number;
    let mergeParams: MergePRParams;

    if (typeof repoFullNameOrPrNumber === 'string') {
      const parts = repoFullNameOrPrNumber.split('/');
      owner = parts[0]!;
      repo = parts[1]!;
      if (!owner || !repo) {
        throw new Error(`Invalid repoFullName: ${repoFullNameOrPrNumber}`);
      }
      prNumber = prNumberOrParams as number;
      mergeParams = params!;
    } else {
      owner = this.config.owner;
      repo = this.config.repo;
      if (!owner || !repo) {
        throw new Error('GitHub owner and repo must be configured');
      }
      prNumber = repoFullNameOrPrNumber;
      mergeParams = prNumberOrParams as MergePRParams;
    }

    const { data } = await this.octokit.pulls.merge({
      owner,
      repo,
      pull_number: prNumber,
      merge_method: mergeParams.mergeMethod,
      commit_title: mergeParams.commitTitle,
      commit_message: mergeParams.commitMessage,
    });

    return {
      merged: data.merged,
      sha: data.sha,
      message: data.message,
    };
  }

  async deleteBranch(branch: string): Promise<void> {
    await this.octokit.git.deleteRef({
      owner: this.config.owner,
      repo: this.config.repo,
      ref: `heads/${branch}`,
    });
  }

  // Release operations
  async createRelease(params: {
    tagName: string;
    name?: string;
    body?: string;
    draft?: boolean;
    prerelease?: boolean;
    targetCommitish?: string;
  }): Promise<Release> {
    const { data } = await this.octokit.repos.createRelease({
      owner: this.config.owner,
      repo: this.config.repo,
      tag_name: params.tagName,
      name: params.name,
      body: params.body,
      draft: params.draft,
      prerelease: params.prerelease,
      target_commitish: params.targetCommitish,
    });

    return this.mapRelease(data);
  }

  // Tag operations
  async listTags(): Promise<{ name: string; sha: string }[]> {
    const { data } = await this.octokit.repos.listTags({
      owner: this.config.owner,
      repo: this.config.repo,
    });

    return data.map(tag => ({
      name: tag.name,
      sha: tag.commit.sha,
    }));
  }

  async createTag(tag: string, message: string, object?: string): Promise<void> {
    // Get the SHA of the default branch if no object provided
    let targetSha = object;
    if (!targetSha) {
      const { data: repo } = await this.octokit.repos.get({
        owner: this.config.owner,
        repo: this.config.repo,
      });
      const { data: ref } = await this.octokit.git.getRef({
        owner: this.config.owner,
        repo: this.config.repo,
        ref: `heads/${repo.default_branch}`,
      });
      targetSha = ref.object.sha;
    }

    // Create the tag object
    const { data: tagObject } = await this.octokit.git.createTag({
      owner: this.config.owner,
      repo: this.config.repo,
      tag,
      message,
      object: targetSha!,
      type: 'commit',
    });

    // Create the ref
    await this.octokit.git.createRef({
      owner: this.config.owner,
      repo: this.config.repo,
      ref: `refs/tags/${tag}`,
      sha: tagObject.sha,
    });
  }

  // Commit operations
  async listCommits(since?: string): Promise<{ sha: string; message: string; author?: string }[]> {
    const { data } = await this.octokit.repos.listCommits({
      owner: this.config.owner,
      repo: this.config.repo,
      since,
    });

    return data.map(commit => ({
      sha: commit.sha,
      message: commit.commit.message,
      author: commit.author?.login,
    }));
  }

  // Status operations
  async getIssueStatus(): Promise<{ open: number; stale: number; triaged: number }> {
    const open = await this.listIssues({ state: 'open' });
    const stale = open.filter(i => {
      const daysSinceUpdate = (Date.now() - new Date(i.updatedAt).getTime()) / (1000 * 60 * 60 * 24);
      return daysSinceUpdate > 30;
    });
    const triaged = open.filter(i => i.labels.length > 0);

    return {
      open: open.length,
      stale: stale.length,
      triaged: triaged.length,
    };
  }

  async getPRStatus(): Promise<{ open: number; awaitingReview: number; readyToMerge: number }> {
    const open = await this.listPullRequests({ state: 'open' });
    const awaitingReview = open.filter(p => p.reviewers.length === 0);
    const readyToMerge = open.filter(p => p.mergeable !== false && !p.draft);

    return {
      open: open.length,
      awaitingReview: awaitingReview.length,
      readyToMerge: readyToMerge.length,
    };
  }

  // Mappers
  private mapIssue(data: any): Issue {
    return {
      number: data.number,
      title: data.title,
      body: data.body || '',
      state: data.state,
      labels: data.labels?.map((l: any) => ({
        name: l.name,
        color: l.color,
        description: l.description,
      })) || [],
      assignees: data.assignees?.map((a: any) => a.login) || [],
      milestone: data.milestone ? this.mapMilestone(data.milestone) : undefined,
      createdAt: data.created_at ? new Date(data.created_at) : new Date(),
      updatedAt: data.updated_at ? new Date(data.updated_at) : new Date(),
      closedAt: data.closed_at ? new Date(data.closed_at) : undefined,
      url: data.html_url || '',
      author: data.user?.login || 'unknown',
      comments: data.comments,
    };
  }

  private mapMilestone(data: any): Milestone {
    return {
      number: data.number,
      title: data.title,
      description: data.description,
      state: data.state,
      dueOn: data.due_on ? new Date(data.due_on) : undefined,
      createdAt: data.created_at ? new Date(data.created_at) : new Date(),
      updatedAt: data.updated_at ? new Date(data.updated_at) : new Date(),
      closedAt: data.closed_at ? new Date(data.closed_at) : undefined,
      openIssues: data.open_issues || 0,
      closedIssues: data.closed_issues || 0,
    };
  }

  private mapPullRequest(data: any): PullRequest {
    const headRepo = data.head?.repo || {};
    const baseRepo = data.base?.repo || {};

    return {
      number: data.number,
      title: data.title,
      body: data.body || '',
      state: data.merged ? 'merged' : data.state,
      draft: data.draft || false,
      url: data.html_url || '',
      reviewers: data.requested_reviewers?.map((r: any) => r.login) || [],
      labels: data.labels?.map((l: any) => ({
        name: l.name,
        color: l.color,
        description: l.description,
      })) || [],
      assignees: data.assignees?.map((a: any) => a.login) || [],
      head: {
        ref: data.head?.ref || '',
        sha: data.head?.sha || '',
        repo: {
          owner: headRepo.owner?.login || this.config.owner,
          name: headRepo.name || this.config.repo,
          fullName: headRepo.full_name || `${this.config.owner}/${this.config.repo}`,
          defaultBranch: headRepo.default_branch || 'main',
          private: headRepo.private || false,
          url: headRepo.html_url || '',
          cloneUrl: headRepo.clone_url || '',
        },
      },
      base: {
        ref: data.base?.ref || '',
        sha: data.base?.sha || '',
        repo: {
          owner: baseRepo.owner?.login || this.config.owner,
          name: baseRepo.name || this.config.repo,
          fullName: baseRepo.full_name || `${this.config.owner}/${this.config.repo}`,
          defaultBranch: baseRepo.default_branch || 'main',
          private: baseRepo.private || false,
          url: baseRepo.html_url || '',
          cloneUrl: baseRepo.clone_url || '',
        },
      },
      author: data.user?.login || 'unknown',
      createdAt: data.created_at ? new Date(data.created_at) : new Date(),
      updatedAt: data.updated_at ? new Date(data.updated_at) : new Date(),
      closedAt: data.closed_at ? new Date(data.closed_at) : undefined,
      mergedAt: data.merged_at ? new Date(data.merged_at) : undefined,
      mergeCommitSha: data.merge_commit_sha,
      mergeable: data.mergeable,
      checks: [],
      filesChanged: data.changed_files,
      additions: data.additions,
      deletions: data.deletions,
    };
  }

  private mapRelease(data: any): Release {
    return {
      id: Number(data.id),
      tagName: data.tag_name,
      name: data.name || '',
      body: data.body || '',
      draft: data.draft || false,
      prerelease: data.prerelease || false,
      createdAt: data.created_at || new Date().toISOString(),
      publishedAt: data.published_at || undefined,
      url: data.html_url || '',
      assets: data.assets?.map((a: any) => ({
        id: Number(a.id),
        name: a.name,
        size: a.size,
        downloadUrl: a.browser_download_url,
        contentType: a.content_type,
      })) || [],
    };
  }
}

export default GitHubClient;
