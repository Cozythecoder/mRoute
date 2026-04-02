/**
 * Git Manager Tests
 * Tests for GitManager - core git operations management
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { EventEmitter } from 'node:events';

// ============================================================================
// Types and Interfaces
// ============================================================================

interface GitStatus {
  branch: string;
  ahead: number;
  behind: number;
  staged: GitFileChange[];
  unstaged: GitFileChange[];
  untracked: string[];
  conflicted: string[];
  stashed: number;
  clean: boolean;
}

interface GitFileChange {
  path: string;
  status: 'added' | 'modified' | 'deleted' | 'renamed';
  originalPath?: string;
  diff?: string;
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
  oldPath?: string;
  status: 'added' | 'modified' | 'deleted' | 'renamed';
  additions: number;
  deletions: number;
  diff: string;
}

interface GitStash {
  index: number;
  message: string;
  branch: string;
  date: string;
}

interface CommitOptions {
  files?: string[];
  amend?: boolean;
  noVerify?: boolean;
  signOff?: boolean;
}

interface PushOptions {
  force?: boolean;
  setUpstream?: boolean;
  remote?: string;
  branch?: string;
}

interface BranchOptions {
  create?: boolean;
  from?: string;
  switch?: boolean;
}

// ============================================================================
// Mock Git Manager
// ============================================================================

class MockGitManager extends EventEmitter {
  private status: GitStatus = {
    branch: 'main',
    ahead: 0,
    behind: 0,
    staged: [],
    unstaged: [],
    untracked: [],
    conflicted: [],
    stashed: 0,
    clean: true,
  };

  private branches: GitBranch[] = [
    { name: 'main', current: true, remote: 'origin/main', ahead: 0, behind: 0 },
    { name: 'develop', current: false, remote: 'origin/develop', ahead: 2, behind: 1 },
  ];

  private commits: GitCommit[] = [];
  private stashes: GitStash[] = [];
  private config: Map<string, string> = new Map();
  private isRepo = true;
  private counter = 0;

  async isGitRepo(cwd?: string): Promise<boolean> {
    return this.isRepo;
  }

  async getStatus(cwd?: string): Promise<GitStatus> {
    if (!this.isRepo) {
      throw new Error('Not a git repository');
    }
    return { ...this.status };
  }

  async getBranches(cwd?: string): Promise<GitBranch[]> {
    if (!this.isRepo) {
      throw new Error('Not a git repository');
    }
    return [...this.branches];
  }

  async getCurrentBranch(cwd?: string): Promise<string> {
    if (!this.isRepo) {
      throw new Error('Not a git repository');
    }
    return this.status.branch;
  }

  async createCommit(message: string, options: CommitOptions = {}): Promise<{ hash: string; shortHash: string }> {
    if (!this.isRepo) {
      throw new Error('Not a git repository');
    }

    if (this.status.clean && !options.amend) {
      throw new Error('No changes to commit');
    }

    this.counter++;
    const hash = `abc${this.counter.toString().padStart(7, '0')}`;
    const shortHash = hash.slice(0, 7);

    const commit: GitCommit = {
      hash,
      shortHash,
      message,
      author: 'Test User',
      email: 'test@example.com',
      date: new Date().toISOString(),
      relativeDate: 'just now',
    };

    this.commits.unshift(commit);

    // Clear staged changes
    this.status.staged = [];
    this.status.unstaged = [];
    this.status.untracked = [];
    this.status.conflicted = [];
    this.status.clean = true;

    this.emit('commit:created', { hash, shortHash, message });

    return { hash, shortHash };
  }

  async push(options: PushOptions = {}): Promise<void> {
    if (!this.isRepo) {
      throw new Error('Not a git repository');
    }

    const currentBranch = this.branches.find(b => b.current);
    if (!currentBranch) {
      throw new Error('No current branch');
    }

    // Check if behind remote
    if (this.status.behind > 0 && !options.force) {
      throw new Error('Cannot push: behind remote. Pull first or use force.');
    }

    currentBranch.ahead = 0;
    this.status.ahead = 0;

    this.emit('push:completed', { branch: currentBranch.name, remote: options.remote || 'origin' });
  }

  async createBranch(name: string, options: BranchOptions = {}): Promise<void> {
    if (!this.isRepo) {
      throw new Error('Not a git repository');
    }

    if (this.branches.some(b => b.name === name)) {
      throw new Error(`Branch '${name}' already exists`);
    }

    const newBranch: GitBranch = {
      name,
      current: options.switch ?? true,
      ahead: 0,
      behind: 0,
    };

    if (options.switch) {
      this.branches.forEach(b => b.current = false);
    }

    this.branches.push(newBranch);
    this.status.branch = newBranch.current ? name : this.status.branch;

    this.emit('branch:created', { name, switched: newBranch.current });
  }

  async switchBranch(name: string): Promise<void> {
    if (!this.isRepo) {
      throw new Error('Not a git repository');
    }

    const branch = this.branches.find(b => b.name === name);
    if (!branch) {
      throw new Error(`Branch '${name}' not found`);
    }

    this.branches.forEach(b => b.current = false);
    branch.current = true;
    this.status.branch = name;

    this.emit('branch:switched', { from: this.status.branch, to: name });
  }

  async deleteBranch(name: string, force = false): Promise<void> {
    if (!this.isRepo) {
      throw new Error('Not a git repository');
    }

    const index = this.branches.findIndex(b => b.name === name);
    if (index === -1) {
      throw new Error(`Branch '${name}' not found`);
    }

    const branch = this.branches[index];
    if (branch.current && !force) {
      throw new Error(`Cannot delete current branch '${name}'. Switch first.`);
    }

    if (branch.ahead > 0 && !force) {
      throw new Error(`Branch '${name}' has unmerged commits. Use force to delete.`);
    }

    this.branches.splice(index, 1);
    this.emit('branch:deleted', { name });
  }

  async getDiff(files?: string[], staged = false): Promise<GitDiff[]> {
    if (!this.isRepo) {
      throw new Error('Not a git repository');
    }

    const changes = staged ? this.status.staged : this.status.unstaged;
    const targetFiles = files || changes.map(c => c.path);

    return targetFiles.map(file => ({
      path: file,
      status: 'modified',
      additions: 10,
      deletions: 5,
      diff: `diff --git a/${file} b/${file}\n--- a/${file}\n+++ b/${file}\n@@ -1,5 +1,5 @@\n context\n-removed\n+added\n context`,
    }));
  }

  async stash(message?: string, options: { keepIndex?: boolean; includeUntracked?: boolean } = {}): Promise<number> {
    if (!this.isRepo) {
      throw new Error('Not a git repository');
    }

    if (this.status.clean) {
      throw new Error('No local changes to save');
    }

    const stash: GitStash = {
      index: this.stashes.length,
      message: message || `WIP on ${this.status.branch}`,
      branch: this.status.branch,
      date: new Date().toISOString(),
    };

    this.stashes.unshift(stash);

    // Update stash indices
    this.stashes.forEach((s, i) => s.index = this.stashes.length - 1 - i);
    this.status.stashed = this.stashes.length;

    if (!options.keepIndex) {
      this.status.staged = [];
      this.status.unstaged = [];
      this.status.untracked = options.includeUntracked ? [] : this.status.untracked;
      this.status.clean = this.status.untracked.length === 0;
    }

    this.emit('stash:created', { index: stash.index, message: stash.message });

    return this.stashes.length;
  }

  async popStash(index = 0): Promise<void> {
    if (!this.isRepo) {
      throw new Error('Not a git repository');
    }

    if (index >= this.stashes.length) {
      throw new Error(`Invalid stash index: ${index}`);
    }

    const stash = this.stashes[index];
    this.stashes.splice(index, 1);

    // Update indices
    this.stashes.forEach((s, i) => s.index = this.stashes.length - 1 - i);
    this.status.stashed = this.stashes.length;

    // Restore changes
    this.status.clean = false;

    this.emit('stash:popped', { index, message: stash.message });
  }

  async getStashList(): Promise<GitStash[]> {
    if (!this.isRepo) {
      throw new Error('Not a git repository');
    }
    return [...this.stashes];
  }

  async getLog(maxCount = 50): Promise<GitCommit[]> {
    if (!this.isRepo) {
      throw new Error('Not a git repository');
    }
    return this.commits.slice(0, maxCount);
  }

  async getConfig(key: string): Promise<string | undefined> {
    return this.config.get(key);
  }

  async setConfig(key: string, value: string, global = false): Promise<void> {
    this.config.set(key, value);
  }

  async add(files: string[]): Promise<void> {
    if (!this.isRepo) {
      throw new Error('Not a git repository');
    }

    for (const file of files) {
      const unstagedIndex = this.status.unstaged.findIndex(u => u.path === file);
      const untrackedIndex = this.status.untracked.indexOf(file);

      if (unstagedIndex !== -1) {
        const change = this.status.unstaged.splice(unstagedIndex, 1)[0]!;
        this.status.staged.push(change);
      } else if (untrackedIndex !== -1) {
        this.status.untracked.splice(untrackedIndex, 1);
        this.status.staged.push({ path: file, status: 'added' });
      }
    }

    this.status.clean = this.status.staged.length === 0 &&
                        this.status.unstaged.length === 0 &&
                        this.status.untracked.length === 0 &&
                        this.status.conflicted.length === 0;

    this.emit('files:staged', { files });
  }

  async reset(files?: string[], hard = false): Promise<void> {
    if (!this.isRepo) {
      throw new Error('Not a git repository');
    }

    if (hard) {
      this.status.unstaged = [];
      this.status.untracked = [];
    } else {
      const targetFiles = files || this.status.staged.map(s => s.path);
      for (const file of targetFiles) {
        const stagedIndex = this.status.staged.findIndex(s => s.path === file);
        if (stagedIndex !== -1) {
          const change = this.status.staged.splice(stagedIndex, 1)[0]!;
          this.status.unstaged.push(change);
        }
      }
    }

    this.status.clean = this.status.staged.length === 0 &&
                        this.status.unstaged.length === 0 &&
                        this.status.untracked.length === 0;
  }

  async fetch(remote?: string): Promise<void> {
    if (!this.isRepo) {
      throw new Error('Not a git repository');
    }

    this.emit('fetch:completed', { remote: remote || 'origin' });
  }

  async pull(options: { rebase?: boolean; ffOnly?: boolean } = {}): Promise<void> {
    if (!this.isRepo) {
      throw new Error('Not a git repository');
    }

    const currentBranch = this.branches.find(b => b.current);
    if (currentBranch) {
      currentBranch.behind = 0;
      this.status.behind = 0;
    }

    this.emit('pull:completed', { branch: this.status.branch });
  }

  // Test helpers
  setMockStatus(status: Partial<GitStatus>): void {
    this.status = { ...this.status, ...status };
  }

  setMockRepo(isRepo: boolean): void {
    this.isRepo = isRepo;
  }

  addMockChange(change: GitFileChange, staged = false): void {
    if (staged) {
      this.status.staged.push(change);
    } else {
      this.status.unstaged.push(change);
    }
    this.status.clean = false;
  }

  addMockUntracked(file: string): void {
    this.status.untracked.push(file);
    this.status.clean = false;
  }

  addMockConflicted(file: string): void {
    this.status.conflicted.push(file);
    this.status.clean = false;
  }
}

// ============================================================================
// Tests
// ============================================================================

describe('GitManager', () => {
  let git: MockGitManager;

  beforeEach(() => {
    git = new MockGitManager();
  });

  afterEach(() => {
    git.removeAllListeners();
  });

  describe('Repository Detection', () => {
    it('should detect git repository', async () => {
      const isRepo = await git.isGitRepo();
      expect(isRepo).toBe(true);
    });

    it('should detect non-git repository', async () => {
      git.setMockRepo(false);
      const isRepo = await git.isGitRepo();
      expect(isRepo).toBe(false);
    });

    it('should throw when getting status in non-repo', async () => {
      git.setMockRepo(false);
      await expect(git.getStatus()).rejects.toThrow('Not a git repository');
    });
  });

  describe('Status', () => {
    it('should get clean status', async () => {
      const status = await git.getStatus();
      expect(status.clean).toBe(true);
      expect(status.staged).toHaveLength(0);
      expect(status.unstaged).toHaveLength(0);
    });

    it('should detect staged changes', async () => {
      git.addMockChange({ path: 'file.ts', status: 'added' }, true);

      const status = await git.getStatus();
      expect(status.clean).toBe(false);
      expect(status.staged).toHaveLength(1);
      expect(status.staged[0]!.path).toBe('file.ts');
    });

    it('should detect unstaged changes', async () => {
      git.addMockChange({ path: 'file.ts', status: 'modified' }, false);

      const status = await git.getStatus();
      expect(status.clean).toBe(false);
      expect(status.unstaged).toHaveLength(1);
    });

    it('should detect untracked files', async () => {
      git.addMockUntracked('new-file.ts');

      const status = await git.getStatus();
      expect(status.untracked).toContain('new-file.ts');
      expect(status.clean).toBe(false);
    });

    it('should detect conflicted files', async () => {
      git.addMockConflicted('conflict.ts');

      const status = await git.getStatus();
      expect(status.conflicted).toContain('conflict.ts');
    });

    it('should show ahead/behind counts', async () => {
      git.setMockStatus({ ahead: 3, behind: 2 });

      const status = await git.getStatus();
      expect(status.ahead).toBe(3);
      expect(status.behind).toBe(2);
    });

    it('should show current branch', async () => {
      git.setMockStatus({ branch: 'feature-branch' });

      const status = await git.getStatus();
      expect(status.branch).toBe('feature-branch');
    });
  });

  describe('Commit', () => {
    it('should create commit with message', async () => {
      git.addMockChange({ path: 'file.ts', status: 'added' }, true);

      const result = await git.createCommit('Add new feature');

      expect(result.hash).toBeDefined();
      expect(result.shortHash).toHaveLength(7);
      expect(result.hash.startsWith('abc')).toBe(true);
    });

    it('should emit commit event', async () => {
      git.addMockChange({ path: 'file.ts', status: 'added' }, true);
      const commitSpy = vi.fn();
      git.on('commit:created', commitSpy);

      await git.createCommit('Test commit');

      expect(commitSpy).toHaveBeenCalledWith(expect.objectContaining({
        message: 'Test commit',
      }));
    });

    it('should clear staged changes after commit', async () => {
      git.addMockChange({ path: 'file.ts', status: 'added' }, true);

      await git.createCommit('Test commit');
      const status = await git.getStatus();

      expect(status.staged).toHaveLength(0);
      expect(status.clean).toBe(true);
    });

    it('should fail when no changes to commit', async () => {
      await expect(git.createCommit('No changes')).rejects.toThrow('No changes to commit');
    });

    it('should support amend option', async () => {
      const result = await git.createCommit('Amended commit', { amend: true });
      expect(result.hash).toBeDefined();
    });

    it('should support no-verify option', async () => {
      git.addMockChange({ path: 'file.ts', status: 'added' }, true);

      const result = await git.createCommit('Commit with no-verify', { noVerify: true });
      expect(result.hash).toBeDefined();
    });
  });

  describe('Push', () => {
    it('should push changes', async () => {
      git.setMockStatus({ ahead: 5 });
      const pushSpy = vi.fn();
      git.on('push:completed', pushSpy);

      await git.push();

      const status = await git.getStatus();
      expect(status.ahead).toBe(0);
      expect(pushSpy).toHaveBeenCalled();
    });

    it('should push to specific remote', async () => {
      const pushSpy = vi.fn();
      git.on('push:completed', pushSpy);

      await git.push({ remote: 'upstream' });

      expect(pushSpy).toHaveBeenCalledWith(expect.objectContaining({
        remote: 'upstream',
      }));
    });

    it('should fail when behind remote without force', async () => {
      git.setMockStatus({ behind: 5 });

      await expect(git.push()).rejects.toThrow('Cannot push: behind remote');
    });

    it('should allow force push when behind', async () => {
      git.setMockStatus({ ahead: 3, behind: 2 });

      await expect(git.push({ force: true })).resolves.not.toThrow();
    });

    it('should support set-upstream option', async () => {
      await git.push({ setUpstream: true, branch: 'feature' });

      const branches = await git.getBranches();
      const current = branches.find(b => b.current);
      expect(current).toBeDefined();
    });
  });

  describe('Branch Management', () => {
    it('should list branches', async () => {
      const branches = await git.getBranches();

      expect(branches).toHaveLength(2);
      expect(branches[0]!.name).toBe('main');
      expect(branches[1]!.name).toBe('develop');
    });

    it('should identify current branch', async () => {
      const branches = await git.getBranches();
      const current = branches.find(b => b.current);

      expect(current).toBeDefined();
      expect(current!.name).toBe('main');
    });

    it('should show branch ahead/behind', async () => {
      const branches = await git.getBranches();
      const develop = branches.find(b => b.name === 'develop');

      expect(develop!.ahead).toBe(2);
      expect(develop!.behind).toBe(1);
    });

    it('should create new branch', async () => {
      await git.createBranch('feature-branch');

      const branches = await git.getBranches();
      expect(branches).toHaveLength(3);
      expect(branches.some(b => b.name === 'feature-branch')).toBe(true);
    });

    it('should emit branch creation event', async () => {
      const branchSpy = vi.fn();
      git.on('branch:created', branchSpy);

      await git.createBranch('feature-branch');

      expect(branchSpy).toHaveBeenCalledWith(expect.objectContaining({
        name: 'feature-branch',
        switched: true,
      }));
    });

    it('should switch to new branch by default', async () => {
      await git.createBranch('feature-branch');

      const status = await git.getStatus();
      expect(status.branch).toBe('feature-branch');
    });

    it('should create branch without switching', async () => {
      await git.createBranch('feature-branch', { switch: false });

      const status = await git.getStatus();
      expect(status.branch).toBe('main');

      const branches = await git.getBranches();
      const newBranch = branches.find(b => b.name === 'feature-branch');
      expect(newBranch!.current).toBe(false);
    });

    it('should create branch from specific commit', async () => {
      await git.createBranch('hotfix', { from: 'abc1234' });

      const branches = await git.getBranches();
      expect(branches.some(b => b.name === 'hotfix')).toBe(true);
    });

    it('should fail to create duplicate branch', async () => {
      await expect(git.createBranch('main')).rejects.toThrow("Branch 'main' already exists");
    });

    it('should switch branches', async () => {
      await git.switchBranch('develop');

      const status = await git.getStatus();
      expect(status.branch).toBe('develop');

      const branches = await git.getBranches();
      const develop = branches.find(b => b.name === 'develop');
      expect(develop!.current).toBe(true);
    });

    it('should emit switch event', async () => {
      const switchSpy = vi.fn();
      git.on('branch:switched', switchSpy);

      await git.switchBranch('develop');

      expect(switchSpy).toHaveBeenCalledWith(expect.objectContaining({
        to: 'develop',
      }));
    });

    it('should fail to switch to non-existent branch', async () => {
      await expect(git.switchBranch('non-existent')).rejects.toThrow("Branch 'non-existent' not found");
    });

    it('should delete branch', async () => {
      await git.createBranch('temp-branch', { switch: false });
      await git.deleteBranch('temp-branch');

      const branches = await git.getBranches();
      expect(branches.some(b => b.name === 'temp-branch')).toBe(false);
    });

    it('should fail to delete current branch', async () => {
      await expect(git.deleteBranch('main')).rejects.toThrow('Cannot delete current branch');
    });

    it('should force delete current branch', async () => {
      await git.createBranch('temp', { switch: true });
      await git.switchBranch('main');

      await git.deleteBranch('temp', true);

      const branches = await git.getBranches();
      expect(branches.some(b => b.name === 'temp')).toBe(false);
    });

    it('should fail to delete branch with unmerged commits', async () => {
      // Create feature branch and make it have unmerged commits
      await git.createBranch('feature', { switch: true });
      git.addMockChange({ path: 'feature.ts', status: 'added' }, true);
      await git.createCommit('Feature commit');
      await git.switchBranch('main');

      await expect(git.deleteBranch('feature')).rejects.toThrow('unmerged commits');
    });
  });

  describe('Diff', () => {
    it('should get diff for unstaged changes', async () => {
      git.addMockChange({ path: 'file.ts', status: 'modified' }, false);

      const diffs = await git.getDiff();

      expect(diffs).toHaveLength(1);
      expect(diffs[0]!.path).toBe('file.ts');
      expect(diffs[0]!.diff).toContain('diff --git');
    });

    it('should get diff for staged changes', async () => {
      git.addMockChange({ path: 'file.ts', status: 'added' }, true);

      const diffs = await git.getDiff(undefined, true);

      expect(diffs).toHaveLength(1);
    });

    it('should get diff for specific files', async () => {
      git.addMockChange({ path: 'file1.ts', status: 'modified' }, false);
      git.addMockChange({ path: 'file2.ts', status: 'modified' }, false);

      const diffs = await git.getDiff(['file1.ts']);

      expect(diffs).toHaveLength(1);
      expect(diffs[0]!.path).toBe('file1.ts');
    });

    it('should include addition/deletion counts', async () => {
      git.addMockChange({ path: 'file.ts', status: 'modified' }, false);

      const diffs = await git.getDiff();

      expect(diffs[0]!.additions).toBeGreaterThan(0);
      expect(diffs[0]!.deletions).toBeGreaterThan(0);
    });
  });

  describe('Stash', () => {
    it('should create stash', async () => {
      git.addMockChange({ path: 'file.ts', status: 'modified' }, false);

      const count = await git.stash('WIP: feature work');

      expect(count).toBe(1);
    });

    it('should emit stash event', async () => {
      git.addMockChange({ path: 'file.ts', status: 'modified' }, false);
      const stashSpy = vi.fn();
      git.on('stash:created', stashSpy);

      await git.stash('My stash');

      expect(stashSpy).toHaveBeenCalledWith(expect.objectContaining({
        message: 'My stash',
      }));
    });

    it('should fail when no changes to stash', async () => {
      await expect(git.stash()).rejects.toThrow('No local changes to save');
    });

    it('should keep staged changes with keepIndex option', async () => {
      git.addMockChange({ path: 'staged.ts', status: 'added' }, true);
      git.addMockChange({ path: 'unstaged.ts', status: 'modified' }, false);

      await git.stash('Keep index', { keepIndex: true });

      const status = await git.getStatus();
      expect(status.staged).toHaveLength(1);
      expect(status.unstaged).toHaveLength(0);
    });

    it('should include untracked with includeUntracked option', async () => {
      git.addMockChange({ path: 'tracked.ts', status: 'modified' }, false);
      git.addMockUntracked('untracked.ts');

      await git.stash('With untracked', { includeUntracked: true });

      const status = await git.getStatus();
      expect(status.untracked).toHaveLength(0);
    });

    it('should preserve untracked without includeUntracked option', async () => {
      git.addMockChange({ path: 'tracked.ts', status: 'modified' }, false);
      git.addMockUntracked('untracked.ts');

      await git.stash('Without untracked', { includeUntracked: false });

      const status = await git.getStatus();
      expect(status.untracked).toContain('untracked.ts');
    });

    it('should list stashes', async () => {
      git.addMockChange({ path: 'file.ts', status: 'modified' }, false);
      await git.stash('First stash');
      git.addMockChange({ path: 'file2.ts', status: 'modified' }, false);
      await git.stash('Second stash');

      const stashes = await git.getStashList();

      expect(stashes).toHaveLength(2);
      expect(stashes[0]!.message).toBe('Second stash');
      expect(stashes[0]!.index).toBe(0);
    });

    it('should pop stash', async () => {
      git.addMockChange({ path: 'file.ts', status: 'modified' }, false);
      await git.stash('To be popped');

      await git.popStash(0);

      const stashes = await git.getStashList();
      expect(stashes).toHaveLength(0);
    });

    it('should emit pop event', async () => {
      git.addMockChange({ path: 'file.ts', status: 'modified' }, false);
      await git.stash('To pop');

      const popSpy = vi.fn();
      git.on('stash:popped', popSpy);

      await git.popStash(0);

      expect(popSpy).toHaveBeenCalledWith(expect.objectContaining({
        index: 0,
        message: 'To pop',
      }));
    });

    it('should fail to pop invalid stash index', async () => {
      await expect(git.popStash(99)).rejects.toThrow('Invalid stash index');
    });

    it('should update status after pop', async () => {
      git.addMockChange({ path: 'file.ts', status: 'modified' }, false);
      await git.stash();

      expect((await git.getStatus()).clean).toBe(true);

      await git.popStash(0);

      expect((await git.getStatus()).clean).toBe(false);
    });
  });

  describe('Configuration', () => {
    it('should set config value', async () => {
      await git.setConfig('user.name', 'Test User');

      const value = await git.getConfig('user.name');
      expect(value).toBe('Test User');
    });

    it('should set global config', async () => {
      await git.setConfig('user.email', 'test@example.com', true);

      const value = await git.getConfig('user.email');
      expect(value).toBe('test@example.com');
    });

    it('should return undefined for unset config', async () => {
      const value = await git.getConfig('nonexistent.key');
      expect(value).toBeUndefined();
    });
  });

  describe('Add and Reset', () => {
    it('should stage files', async () => {
      git.addMockChange({ path: 'file.ts', status: 'modified' }, false);

      await git.add(['file.ts']);

      const status = await git.getStatus();
      expect(status.staged).toHaveLength(1);
      expect(status.unstaged).toHaveLength(0);
    });

    it('should emit staged event', async () => {
      git.addMockChange({ path: 'file.ts', status: 'modified' }, false);
      const stageSpy = vi.fn();
      git.on('files:staged', stageSpy);

      await git.add(['file.ts']);

      expect(stageSpy).toHaveBeenCalledWith(expect.objectContaining({
        files: ['file.ts'],
      }));
    });

    it('should stage untracked files', async () => {
      git.addMockUntracked('new-file.ts');

      await git.add(['new-file.ts']);

      const status = await git.getStatus();
      expect(status.staged[0]!.status).toBe('added');
    });

    it('should unstage files', async () => {
      git.addMockChange({ path: 'file.ts', status: 'added' }, true);

      await git.reset(['file.ts']);

      const status = await git.getStatus();
      expect(status.staged).toHaveLength(0);
      expect(status.unstaged).toHaveLength(1);
    });

    it('should hard reset all changes', async () => {
      git.addMockChange({ path: 'file1.ts', status: 'modified' }, true);
      git.addMockChange({ path: 'file2.ts', status: 'modified' }, false);
      git.addMockUntracked('new.ts');

      await git.reset(undefined, true);

      const status = await git.getStatus();
      expect(status.staged).toHaveLength(0);
      expect(status.unstaged).toHaveLength(0);
      expect(status.untracked).toHaveLength(0);
      expect(status.clean).toBe(true);
    });
  });

  describe('Fetch and Pull', () => {
    it('should fetch from remote', async () => {
      const fetchSpy = vi.fn();
      git.on('fetch:completed', fetchSpy);

      await git.fetch('origin');

      expect(fetchSpy).toHaveBeenCalledWith(expect.objectContaining({
        remote: 'origin',
      }));
    });

    it('should pull changes', async () => {
      git.setMockStatus({ behind: 5 });
      const pullSpy = vi.fn();
      git.on('pull:completed', pullSpy);

      await git.pull();

      const status = await git.getStatus();
      expect(status.behind).toBe(0);
      expect(pullSpy).toHaveBeenCalled();
    });

    it('should support rebase option', async () => {
      await git.pull({ rebase: true });

      const status = await git.getStatus();
      expect(status.behind).toBe(0);
    });

    it('should support ff-only option', async () => {
      await git.pull({ ffOnly: true });

      const status = await git.getStatus();
      expect(status.behind).toBe(0);
    });
  });

  describe('Commit History', () => {
    it('should return empty log for new repo', async () => {
      const log = await git.getLog();
      expect(log).toHaveLength(0);
    });

    it('should list commits', async () => {
      git.addMockChange({ path: 'file.ts', status: 'added' }, true);
      await git.createCommit('First commit');
      await git.createCommit('Second commit', { amend: true });

      const log = await git.getLog();
      expect(log).toHaveLength(2);
    });

    it('should limit commit count', async () => {
      git.addMockChange({ path: 'file.ts', status: 'added' }, true);
      await git.createCommit('First');
      await git.createCommit('Second', { amend: true });
      await git.createCommit('Third', { amend: true });

      const log = await git.getLog(2);
      expect(log).toHaveLength(2);
    });

    it('should include commit metadata', async () => {
      git.addMockChange({ path: 'file.ts', status: 'added' }, true);
      await git.createCommit('Test commit');

      const log = await git.getLog();
      expect(log[0]!).toMatchObject({
        message: 'Test commit',
        author: 'Test User',
        email: 'test@example.com',
      });
      expect(log[0]!.hash).toBeDefined();
      expect(log[0]!.shortHash).toBeDefined();
      expect(log[0]!.date).toBeDefined();
      expect(log[0]!.relativeDate).toBe('just now');
    });
  });

  describe('Events', () => {
    it('should emit all expected events', async () => {
      const events: string[] = [];

      git.on('commit:created', () => events.push('commit'));
      git.on('push:completed', () => events.push('push'));
      git.on('branch:created', () => events.push('branch'));
      git.on('stash:created', () => events.push('stash'));
      git.on('files:staged', () => events.push('staged'));

      git.addMockChange({ path: 'f.ts', status: 'added' }, true);
      await git.createCommit('Test');
      await git.push();
      await git.createBranch('b');
      git.addMockChange({ path: 'g.ts', status: 'modified' }, false);
      await git.stash();
      git.addMockChange({ path: 'h.ts', status: 'modified' }, false);
      await git.add(['h.ts']);

      expect(events).toContain('commit');
      expect(events).toContain('push');
      expect(events).toContain('branch');
      expect(events).toContain('stash');
      expect(events).toContain('staged');
    });
  });
});
