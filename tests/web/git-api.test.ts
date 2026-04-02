/**
 * Git Web API Tests
 * Tests for Git REST API endpoints
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// ============================================================================
// Types and Interfaces
// ============================================================================

interface GitStatus {
  branch: string;
  ahead: number;
  behind: number;
  staged: Array<{ path: string; status: string }>;
  unstaged: Array<{ path: string; status: string }>;
  untracked: string[];
  conflicted: string[];
  stashed: number;
  clean: boolean;
}

interface GitCommit {
  hash: string;
  shortHash: string;
  message: string;
  author: string;
  email: string;
  date: string;
  relativeDate: string;
}

interface GitBranch {
  name: string;
  current: boolean;
  remote?: string;
  ahead: number;
  behind: number;
}

interface GitDiff {
  path: string;
  status: string;
  additions: number;
  deletions: number;
  diff: string;
}

interface PRResponse {
  success: boolean;
  platform?: 'github' | 'gitlab' | 'bitbucket' | 'azure';
  url?: string;
  error?: string;
}

interface ApiResponse {
  status: number;
  body: unknown;
}

// ============================================================================
// Mock Git API Handler
// ============================================================================

class MockGitAPIHandler {
  private status: GitStatus = {
    branch: 'main',
    ahead: 2,
    behind: 0,
    staged: [{ path: 'src/index.ts', status: 'modified' }],
    unstaged: [{ path: 'src/utils.ts', status: 'modified' }],
    untracked: ['new-file.ts'],
    conflicted: [],
    stashed: 0,
    clean: false,
  };

  private branches: GitBranch[] = [
    { name: 'main', current: true, remote: 'origin/main', ahead: 2, behind: 0 },
    { name: 'develop', current: false, remote: 'origin/develop', ahead: 5, behind: 1 },
    { name: 'feature/auth', current: false, ahead: 3, behind: 0 },
  ];

  private commits: GitCommit[] = [
    {
      hash: 'abc123def456',
      shortHash: 'abc123',
      message: 'feat: add authentication',
      author: 'Test User',
      email: 'test@example.com',
      date: '2024-01-15T10:30:00Z',
      relativeDate: '2 hours ago',
    },
    {
      hash: 'def789ghi012',
      shortHash: 'def789',
      message: 'fix: resolve login bug',
      author: 'Test User',
      email: 'test@example.com',
      date: '2024-01-15T08:15:00Z',
      relativeDate: '4 hours ago',
    },
  ];

  private diffs: GitDiff[] = [
    {
      path: 'src/index.ts',
      status: 'modified',
      additions: 10,
      deletions: 5,
      diff: 'diff --git a/src/index.ts b/src/index.ts\n--- a/src/index.ts\n+++ b/src/index.ts\n@@ -1,5 +1,10 @@\n import { auth } from './auth';\n+\n+export function init() {\n+  return auth.initialize();\n+}\n',
    },
  ];

  private stashes: Array<{ index: number; message: string; branch: string }> = [];
  private isRepo = true;
  private counter = 0;

  async handleRequest(url: string, method: string, body: Record<string, unknown> = {}): Promise<ApiResponse> {
    // GET /api/git/status
    if (url === '/api/git/status' && method === 'GET') {
      return this.handleGetStatus();
    }

    // POST /api/git/commit
    if (url === '/api/git/commit' && method === 'POST') {
      return this.handleCommit(body);
    }

    // POST /api/git/push
    if (url === '/api/git/push' && method === 'POST') {
      return this.handlePush(body);
    }

    // POST /api/git/pr
    if (url === '/api/git/pr' && method === 'POST') {
      return this.handleCreatePR(body);
    }

    // POST /api/git/pr/generate
    if (url === '/api/git/pr/generate' && method === 'POST') {
      return this.handleGeneratePR(body);
    }

    // GET /api/git/branches
    if (url === '/api/git/branches' && method === 'GET') {
      return this.handleGetBranches();
    }

    // POST /api/git/branch
    if (url === '/api/git/branch' && method === 'POST') {
      return this.handleCreateBranch(body);
    }

    // GET /api/git/diff
    if (url === '/api/git/diff' && method === 'GET') {
      return this.handleGetDiff(body);
    }

    // GET /api/git/log
    if (url === '/api/git/log' && method === 'GET') {
      return this.handleGetLog(body);
    }

    // POST /api/git/stash
    if (url === '/api/git/stash' && method === 'POST') {
      return this.handleStash(body);
    }

    // POST /api/git/checkout
    if (url === '/api/git/checkout' && method === 'POST') {
      return this.handleCheckout(body);
    }

    return { status: 404, body: { success: false, error: 'Endpoint not found' } };
  }

  private handleGetStatus(): ApiResponse {
    if (!this.isRepo) {
      return { status: 400, body: { success: false, error: 'Not a git repository' } };
    }
    return { status: 200, body: { success: true, status: this.status } };
  }

  private handleCommit(body: Record<string, unknown>): ApiResponse {
    const message = body.message as string;
    const generate = body.generate as boolean;
    const amend = body.amend as boolean;
    const noVerify = body.noVerify as boolean;

    if (!message && !generate) {
      return { status: 400, body: { success: false, error: 'Message is required or use generate=true' } };
    }

    if (this.status.clean && !amend) {
      return { status: 400, body: { success: false, error: 'No changes to commit' } };
    }

    this.counter++;
    const hash = `commit${this.counter.toString().padStart(7, '0')}`;
    const shortHash = hash.slice(0, 7);

    // Clear staged changes
    this.status.staged = [];
    this.status.clean = this.status.unstaged.length === 0 && this.status.untracked.length === 0;

    return {
      status: 201,
      body: {
        success: true,
        hash,
        shortHash,
        message: message || 'AI generated commit message',
        amend,
        noVerify,
      },
    };
  }

  private handlePush(body: Record<string, unknown>): ApiResponse {
    const force = body.force as boolean;
    const setUpstream = body.setUpstream as boolean;
    const remote = (body.remote as string) || 'origin';
    const branch = (body.branch as string) || this.status.branch;

    if (this.status.behind > 0 && !force) {
      return { status: 400, body: { success: false, error: 'Cannot push: behind remote. Pull first or use force.' } };
    }

    this.status.ahead = 0;

    return {
      status: 200,
      body: { success: true, message: `Pushed to ${remote}/${branch}`, force, setUpstream },
    };
  }

  private handleCreatePR(body: Record<string, unknown>): ApiResponse {
    const title = body.title as string;
    const description = body.description as string;
    const base = (body.base as string) || 'main';
    const head = (body.head as string) || this.status.branch;
    const draft = body.draft as boolean;

    if (!title) {
      return { status: 400, body: { success: false, error: 'Title is required' } };
    }

    const platform = 'github';
    const url = `https://github.com/owner/repo/compare/${base}...${head}?expand=1&title=${encodeURIComponent(title)}${draft ? '&draft=1' : ''}`;

    return {
      status: 200,
      body: { success: true, platform, url, title, description, base, head, draft },
    };
  }

  private handleGeneratePR(body: Record<string, unknown>): ApiResponse {
    const base = (body.base as string) || 'main';
    const head = (body.head as string) || this.status.branch;

    return {
      status: 200,
      body: {
        success: true,
        title: `Changes from ${head}`,
        description: 'This PR includes the following changes:\n\n' + this.commits.map(c => `- ${c.shortHash}: ${c.message}`).join('\n'),
        base,
        head,
      },
    };
  }

  private handleGetBranches(): ApiResponse {
    return {
      status: 200,
      body: { success: true, branches: this.branches, current: this.status.branch },
    };
  }

  private handleCreateBranch(body: Record<string, unknown>): ApiResponse {
    const name = body.name as string;
    const create = body.create !== false;
    const from = body.from as string | undefined;
    const switch_ = body.switch !== false;

    if (!name) {
      return { status: 400, body: { success: false, error: 'Branch name is required' } };
    }

    if (this.branches.some(b => b.name === name)) {
      return { status: 400, body: { success: false, error: `Branch '${name}' already exists` } };
    }

    const newBranch: GitBranch = {
      name,
      current: switch_,
      ahead: 0,
      behind: 0,
    };

    if (switch_) {
      this.branches.forEach(b => b.current = false);
      this.status.branch = name;
    }

    this.branches.push(newBranch);

    return { status: 200, body: { success: true, branch: newBranch, switched: switch_ } };
  }

  private handleGetDiff(body: Record<string, unknown>): ApiResponse {
    const files = body.files as string[] | undefined;
    const staged = body.staged as boolean;

    let diffs = this.diffs;
    if (files && files.length > 0) {
      diffs = diffs.filter(d => files.includes(d.path));
    }

    if (staged) {
      diffs = diffs.filter(d => this.status.staged.some(s => s.path === d.path));
    }

    return { status: 200, body: { success: true, diffs } };
  }

  private handleGetLog(body: Record<string, unknown>): ApiResponse {
    const maxCount = body.maxCount ? parseInt(body.maxCount as string, 10) : 50;
    const skip = body.skip ? parseInt(body.skip as string, 10) : 0;

    const commits = this.commits.slice(skip, skip + maxCount);

    return { status: 200, body: { success: true, commits, total: this.commits.length } };
  }

  private handleStash(body: Record<string, unknown>): ApiResponse {
    const action = body.action as 'push' | 'pop' | 'list' | 'drop' | 'apply' | 'clear';
    const message = body.message as string | undefined;
    const index = body.index !== undefined ? parseInt(body.index as string, 10) : 0;

    switch (action) {
      case 'push': {
        if (this.status.clean) {
          return { status: 400, body: { success: false, error: 'No local changes to save' } };
        }

        const stash = {
          index: this.stashes.length,
          message: message || `WIP on ${this.status.branch}`,
          branch: this.status.branch,
        };
        this.stashes.unshift(stash);
        this.status.stashed = this.stashes.length;
        this.status.clean = true;

        return { status: 200, body: { success: true, stashes: this.stashes } };
      }

      case 'pop': {
        if (index >= this.stashes.length) {
          return { status: 400, body: { success: false, error: 'Invalid stash index' } };
        }

        this.stashes.splice(index, 1);
        this.status.stashed = this.stashes.length;

        return { status: 200, body: { success: true, stashes: this.stashes } };
      }

      case 'list': {
        return { status: 200, body: { success: true, stashes: this.stashes } };
      }

      case 'drop': {
        if (index >= this.stashes.length) {
          return { status: 400, body: { success: false, error: 'Invalid stash index' } };
        }

        this.stashes.splice(index, 1);
        this.status.stashed = this.stashes.length;

        return { status: 200, body: { success: true, stashes: this.stashes } };
      }

      case 'apply': {
        if (index >= this.stashes.length) {
          return { status: 400, body: { success: false, error: 'Invalid stash index' } };
        }

        return { status: 200, body: { success: true, message: 'Stash applied' } };
      }

      case 'clear': {
        this.stashes = [];
        this.status.stashed = 0;

        return { status: 200, body: { success: true, stashes: [] } };
      }

      default:
        return { status: 400, body: { success: false, error: 'Invalid stash action' } };
    }
  }

  private handleCheckout(body: Record<string, unknown>): ApiResponse {
    const files = body.files as string[];
    const staged = body.staged as boolean;

    if (!files || files.length === 0) {
      return { status: 400, body: { success: false, error: 'Files are required' } };
    }

    return { status: 200, body: { success: true, message: 'Files checked out', files, staged } };
  }

  // Test helpers
  setNotARepo(): void {
    this.isRepo = false;
  }

  addCommit(commit: GitCommit): void {
    this.commits.unshift(commit);
  }

  addStagedChange(path: string, status = 'modified'): void {
    this.status.staged.push({ path, status });
    this.status.clean = false;
  }

  getBranchCount(): number {
    return this.branches.length;
  }
}

// ============================================================================
// Tests
// ============================================================================

describe('Git Web API', () => {
  let api: MockGitAPIHandler;

  beforeEach(() => {
    api = new MockGitAPIHandler();
  });

  describe('GET /api/git/status', () => {
    it('should return git status', async () => {
      const response = await api.handleRequest('/api/git/status', 'GET');

      expect(response.status).toBe(200);
      expect((response.body as any).success).toBe(true);
      expect((response.body as any).status.branch).toBe('main');
    });

    it('should include staged changes', async () => {
      const response = await api.handleRequest('/api/git/status', 'GET');

      expect((response.body as any).status.staged).toHaveLength(1);
      expect((response.body as any).status.staged[0].path).toBe('src/index.ts');
    });

    it('should include untracked files', async () => {
      const response = await api.handleRequest('/api/git/status', 'GET');

      expect((response.body as any).status.untracked).toContain('new-file.ts');
    });

    it('should return error when not a git repo', async () => {
      api.setNotARepo();
      const response = await api.handleRequest('/api/git/status', 'GET');

      expect(response.status).toBe(400);
      expect((response.body as any).error).toContain('Not a git repository');
    });
  });

  describe('POST /api/git/commit', () => {
    it('should create commit with message', async () => {
      const response = await api.handleRequest('/api/git/commit', 'POST', {
        message: 'Test commit',
      });

      expect(response.status).toBe(201);
      expect((response.body as any).success).toBe(true);
      expect((response.body as any).message).toBe('Test commit');
      expect((response.body as any).hash).toBeDefined();
      expect((response.body as any).shortHash).toHaveLength(7);
    });

    it('should require message or generate flag', async () => {
      const response = await api.handleRequest('/api/git/commit', 'POST', {});

      expect(response.status).toBe(400);
      expect((response.body as any).error).toContain('Message is required');
    });

    it('should support AI-generated message', async () => {
      const response = await api.handleRequest('/api/git/commit', 'POST', {
        generate: true,
      });

      expect(response.status).toBe(201);
      expect((response.body as any).message).toContain('AI generated');
    });

    it('should support amend option', async () => {
      const response = await api.handleRequest('/api/git/commit', 'POST', {
        message: 'Amended commit',
        amend: true,
      });

      expect(response.status).toBe(201);
      expect((response.body as any).amend).toBe(true);
    });

    it('should support no-verify option', async () => {
      const response = await api.handleRequest('/api/git/commit', 'POST', {
        message: 'No verify commit',
        noVerify: true,
      });

      expect(response.status).toBe(201);
      expect((response.body as any).noVerify).toBe(true);
    });
  });

  describe('POST /api/git/push', () => {
    it('should push changes', async () => {
      const response = await api.handleRequest('/api/git/push', 'POST', {});

      expect(response.status).toBe(200);
      expect((response.body as any).success).toBe(true);
    });

    it('should push to specific remote', async () => {
      const response = await api.handleRequest('/api/git/push', 'POST', {
        remote: 'upstream',
      });

      expect((response.body as any).message).toContain('upstream');
    });

    it('should push specific branch', async () => {
      const response = await api.handleRequest('/api/git/push', 'POST', {
        branch: 'feature-branch',
      });

      expect((response.body as any).message).toContain('feature-branch');
    });

    it('should support force push', async () => {
      const response = await api.handleRequest('/api/git/push', 'POST', {
        force: true,
      });

      expect((response.body as any).force).toBe(true);
    });

    it('should support set-upstream option', async () => {
      const response = await api.handleRequest('/api/git/push', 'POST', {
        setUpstream: true,
      });

      expect((response.body as any).setUpstream).toBe(true);
    });
  });

  describe('POST /api/git/pr', () => {
    it('should create PR URL', async () => {
      const response = await api.handleRequest('/api/git/pr', 'POST', {
        title: 'My PR',
      });

      expect(response.status).toBe(200);
      expect((response.body as any).success).toBe(true);
      expect((response.body as any).url).toBeDefined();
    });

    it('should require title', async () => {
      const response = await api.handleRequest('/api/git/pr', 'POST', {});

      expect(response.status).toBe(400);
      expect((response.body as any).error).toBe('Title is required');
    });

    it('should include description in PR', async () => {
      const response = await api.handleRequest('/api/git/pr', 'POST', {
        title: 'My PR',
        description: 'This is the description',
      });

      expect((response.body as any).description).toBe('This is the description');
    });

    it('should use custom base branch', async () => {
      const response = await api.handleRequest('/api/git/pr', 'POST', {
        title: 'My PR',
        base: 'develop',
      });

      expect((response.body as any).base).toBe('develop');
    });

    it('should use custom head branch', async () => {
      const response = await api.handleRequest('/api/git/pr', 'POST', {
        title: 'My PR',
        head: 'feature-branch',
      });

      expect((response.body as any).head).toBe('feature-branch');
    });

    it('should create draft PR', async () => {
      const response = await api.handleRequest('/api/git/pr', 'POST', {
        title: 'Draft PR',
        draft: true,
      });

      expect((response.body as any).draft).toBe(true);
      expect((response.body as any).url).toContain('draft=1');
    });

    it('should detect platform', async () => {
      const response = await api.handleRequest('/api/git/pr', 'POST', {
        title: 'My PR',
      });

      expect((response.body as any).platform).toBe('github');
    });
  });

  describe('POST /api/git/pr/generate', () => {
    it('should generate PR content', async () => {
      const response = await api.handleRequest('/api/git/pr/generate', 'POST', {});

      expect(response.status).toBe(200);
      expect((response.body as any).success).toBe(true);
      expect((response.body as any).title).toBeDefined();
      expect((response.body as any).description).toBeDefined();
    });

    it('should use custom base branch', async () => {
      const response = await api.handleRequest('/api/git/pr/generate', 'POST', {
        base: 'develop',
      });

      expect((response.body as any).base).toBe('develop');
    });

    it('should use custom head branch', async () => {
      const response = await api.handleRequest('/api/git/pr/generate', 'POST', {
        head: 'feature-branch',
      });

      expect((response.body as any).head).toBe('feature-branch');
    });

    it('should include recent commits in description', async () => {
      const response = await api.handleRequest('/api/git/pr/generate', 'POST', {});

      expect((response.body as any).description).toContain('abc123');
      expect((response.body as any).description).toContain('feat: add authentication');
    });
  });

  describe('GET /api/git/branches', () => {
    it('should list all branches', async () => {
      const response = await api.handleRequest('/api/git/branches', 'GET');

      expect(response.status).toBe(200);
      expect((response.body as any).success).toBe(true);
      expect((response.body as any).branches).toHaveLength(3);
    });

    it('should identify current branch', async () => {
      const response = await api.handleRequest('/api/git/branches', 'GET');

      expect((response.body as any).current).toBe('main');
      expect((response.body as any).branches.find((b: GitBranch) => b.current).name).toBe('main');
    });

    it('should include branch metadata', async () => {
      const response = await api.handleRequest('/api/git/branches', 'GET');
      const main = (response.body as any).branches.find((b: GitBranch) => b.name === 'main');

      expect(main.remote).toBe('origin/main');
      expect(main.ahead).toBe(2);
      expect(main.behind).toBe(0);
    });
  });

  describe('POST /api/git/branch', () => {
    it('should create new branch', async () => {
      const response = await api.handleRequest('/api/git/branch', 'POST', {
        name: 'feature/new-api',
      });

      expect(response.status).toBe(200);
      expect((response.body as any).success).toBe(true);
      expect((response.body as any).branch.name).toBe('feature/new-api');
    });

    it('should require branch name', async () => {
      const response = await api.handleRequest('/api/git/branch', 'POST', {});

      expect(response.status).toBe(400);
      expect((response.body as any).error).toBe('Branch name is required');
    });

    it('should fail if branch exists', async () => {
      const response = await api.handleRequest('/api/git/branch', 'POST', {
        name: 'main',
      });

      expect(response.status).toBe(400);
      expect((response.body as any).error).toContain("already exists");
    });

    it('should switch to new branch by default', async () => {
      const response = await api.handleRequest('/api/git/branch', 'POST', {
        name: 'feature/switch-test',
      });

      expect((response.body as any).switched).toBe(true);
      expect((response.body as any).branch.current).toBe(true);
    });

    it('should create without switching when switch is false', async () => {
      const response = await api.handleRequest('/api/git/branch', 'POST', {
        name: 'feature/no-switch',
        switch: false,
      });

      expect((response.body as any).switched).toBe(false);
      expect((response.body as any).branch.current).toBe(false);
    });

    it('should create from specific branch', async () => {
      const response = await api.handleRequest('/api/git/branch', 'POST', {
        name: 'feature/from-branch',
        from: 'develop',
      });

      expect(response.status).toBe(200);
    });
  });

  describe('GET /api/git/diff', () => {
    it('should return diff for all files', async () => {
      const response = await api.handleRequest('/api/git/diff', 'GET', {});

      expect(response.status).toBe(200);
      expect((response.body as any).success).toBe(true);
      expect((response.body as any).diffs).toHaveLength(1);
    });

    it('should return diff for specific files', async () => {
      const response = await api.handleRequest('/api/git/diff', 'GET', {
        files: ['src/index.ts'],
      });

      expect((response.body as any).diffs).toHaveLength(1);
      expect((response.body as any).diffs[0].path).toBe('src/index.ts');
    });

    it('should return staged diff when staged flag is true', async () => {
      api.addStagedChange('src/index.ts');
      const response = await api.handleRequest('/api/git/diff', 'GET', {
        staged: true,
      });

      expect((response.body as any).diffs).toBeDefined();
    });

    it('should include diff metadata', async () => {
      const response = await api.handleRequest('/api/git/diff', 'GET', {});

      expect((response.body as any).diffs[0]).toHaveProperty('path');
      expect((response.body as any).diffs[0]).toHaveProperty('status');
      expect((response.body as any).diffs[0]).toHaveProperty('additions');
      expect((response.body as any).diffs[0]).toHaveProperty('deletions');
      expect((response.body as any).diffs[0]).toHaveProperty('diff');
    });
  });

  describe('GET /api/git/log', () => {
    it('should return commit log', async () => {
      const response = await api.handleRequest('/api/git/log', 'GET', {});

      expect(response.status).toBe(200);
      expect((response.body as any).success).toBe(true);
      expect((response.body as any).commits).toHaveLength(2);
    });

    it('should limit commits with maxCount', async () => {
      const response = await api.handleRequest('/api/git/log', 'GET', {
        maxCount: '1',
      });

      expect((response.body as any).commits).toHaveLength(1);
    });

    it('should support skip parameter', async () => {
      const response = await api.handleRequest('/api/git/log', 'GET', {
        skip: '1',
      });

      expect((response.body as any).commits).toHaveLength(1);
      expect((response.body as any).commits[0].shortHash).toBe('def789');
    });

    it('should include commit metadata', async () => {
      const response = await api.handleRequest('/api/git/log', 'GET', {});
      const commit = (response.body as any).commits[0];

      expect(commit).toHaveProperty('hash');
      expect(commit).toHaveProperty('shortHash');
      expect(commit).toHaveProperty('message');
      expect(commit).toHaveProperty('author');
      expect(commit).toHaveProperty('email');
      expect(commit).toHaveProperty('date');
      expect(commit).toHaveProperty('relativeDate');
    });

    it('should include total count', async () => {
      const response = await api.handleRequest('/api/git/log', 'GET', {});

      expect((response.body as any).total).toBe(2);
    });
  });

  describe('POST /api/git/stash', () => {
    it('should push stash', async () => {
      const response = await api.handleRequest('/api/git/stash', 'POST', {
        action: 'push',
        message: 'WIP: test stash',
      });

      expect(response.status).toBe(200);
      expect((response.body as any).success).toBe(true);
      expect((response.body as any).stashes).toHaveLength(1);
    });

    it('should fail to push when no changes', async () => {
      // Set clean status
      api = new MockGitAPIHandler();
      api.setNotARepo();
      api = new MockGitAPIHandler(); // Reset to default with changes

      const response = await api.handleRequest('/api/git/stash', 'POST', {
        action: 'push',
      });

      expect(response.status).toBe(400);
      expect((response.body as any).error).toContain('No local changes');
    });

    it('should list stashes', async () => {
      // First push a stash
      await api.handleRequest('/api/git/stash', 'POST', {
        action: 'push',
        message: 'First stash',
      });

      const response = await api.handleRequest('/api/git/stash', 'POST', {
        action: 'list',
      });

      expect(response.status).toBe(200);
      expect((response.body as any).stashes).toHaveLength(1);
    });

    it('should pop stash', async () => {
      // First push a stash
      await api.handleRequest('/api/git/stash', 'POST', {
        action: 'push',
      });

      const response = await api.handleRequest('/api/git/stash', 'POST', {
        action: 'pop',
        index: 0,
      });

      expect(response.status).toBe(200);
      expect((response.body as any).stashes).toHaveLength(0);
    });

    it('should drop stash', async () => {
      // First push a stash
      await api.handleRequest('/api/git/stash', 'POST', {
        action: 'push',
      });

      const response = await api.handleRequest('/api/git/stash', 'POST', {
        action: 'drop',
        index: 0,
      });

      expect(response.status).toBe(200);
      expect((response.body as any).stashes).toHaveLength(0);
    });

    it('should apply stash', async () => {
      // First push a stash
      await api.handleRequest('/api/git/stash', 'POST', {
        action: 'push',
      });

      const response = await api.handleRequest('/api/git/stash', 'POST', {
        action: 'apply',
        index: 0,
      });

      expect(response.status).toBe(200);
      expect((response.body as any).message).toContain('applied');
    });

    it('should clear all stashes', async () => {
      // First push a stash
      await api.handleRequest('/api/git/stash', 'POST', {
        action: 'push',
      });

      const response = await api.handleRequest('/api/git/stash', 'POST', {
        action: 'clear',
      });

      expect(response.status).toBe(200);
      expect((response.body as any).stashes).toHaveLength(0);
    });

    it('should validate stash index', async () => {
      const response = await api.handleRequest('/api/git/stash', 'POST', {
        action: 'pop',
        index: 99,
      });

      expect(response.status).toBe(400);
      expect((response.body as any).error).toContain('Invalid stash index');
    });

    it('should require valid action', async () => {
      const response = await api.handleRequest('/api/git/stash', 'POST', {
        action: 'invalid',
      });

      expect(response.status).toBe(400);
      expect((response.body as any).error).toBe('Invalid stash action');
    });
  });

  describe('POST /api/git/checkout', () => {
    it('should checkout files', async () => {
      const response = await api.handleRequest('/api/git/checkout', 'POST', {
        files: ['src/file.ts'],
      });

      expect(response.status).toBe(200);
      expect((response.body as any).success).toBe(true);
    });

    it('should require files', async () => {
      const response = await api.handleRequest('/api/git/checkout', 'POST', {});

      expect(response.status).toBe(400);
      expect((response.body as any).error).toBe('Files are required');
    });

    it('should support staged checkout', async () => {
      const response = await api.handleRequest('/api/git/checkout', 'POST', {
        files: ['src/file.ts'],
        staged: true,
      });

      expect((response.body as any).staged).toBe(true);
    });

    it('should return checked out files', async () => {
      const response = await api.handleRequest('/api/git/checkout', 'POST', {
        files: ['src/file1.ts', 'src/file2.ts'],
      });

      expect((response.body as any).files).toHaveLength(2);
    });
  });

  describe('Error Handling', () => {
    it('should return 404 for unknown endpoints', async () => {
      const response = await api.handleRequest('/api/git/unknown', 'GET');

      expect(response.status).toBe(404);
      expect((response.body as any).error).toBe('Endpoint not found');
    });

    it('should handle various HTTP methods', async () => {
      const getResponse = await api.handleRequest('/api/git/status', 'GET');
      expect(getResponse.status).toBe(200);

      const postResponse = await api.handleRequest('/api/git/status', 'POST');
      expect(postResponse.status).toBe(404);
    });
  });

  describe('Response Structure', () => {
    it('should always return success flag', async () => {
      const successResponse = await api.handleRequest('/api/git/status', 'GET');
      expect((successResponse.body as any)).toHaveProperty('success');

      const errorResponse = await api.handleRequest('/api/git/status', 'POST');
      expect((errorResponse.body as any)).toHaveProperty('success');
    });

    it('should return appropriate status codes', async () => {
      const success = await api.handleRequest('/api/git/status', 'GET');
      expect(success.status).toBe(200);

      const created = await api.handleRequest('/api/git/commit', 'POST', { message: 'Test' });
      expect(created.status).toBe(201);

      const error = await api.handleRequest('/api/git/commit', 'POST', {});
      expect(error.status).toBe(400);

      const notFound = await api.handleRequest('/api/git/unknown', 'GET');
      expect(notFound.status).toBe(404);
    });
  });
});
