/**
 * Branch Management Tests
 * Tests for git branch operations
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { EventEmitter } from 'node:events';

// ============================================================================
// Types and Interfaces
// ============================================================================

interface GitBranch {
  name: string;
  current: boolean;
  remote?: string;
  upstream?: string;
  ahead: number;
  behind: number;
  lastCommit?: string;
  lastCommitDate?: string;
  isMerged: boolean;
}

interface BranchListOptions {
  all?: boolean;
  remote?: boolean;
  merged?: boolean;
  noMerged?: boolean;
  sort?: 'alphabetical' | 'committerdate';
}

interface BranchCreateOptions {
  checkout?: boolean;
  track?: boolean;
  from?: string;
}

interface BranchRenameOptions {
  force?: boolean;
}

interface BranchMergeOptions {
  noFastForward?: boolean;
  squash?: boolean;
  message?: string;
}

// ============================================================================
// Mock Branch Manager
// ============================================================================

class MockBranchManager extends EventEmitter {
  private branches: GitBranch[] = [
    { name: 'main', current: true, remote: 'origin/main', upstream: 'origin/main', ahead: 0, behind: 0, isMerged: true },
    { name: 'develop', current: false, remote: 'origin/develop', upstream: 'origin/develop', ahead: 3, behind: 1, isMerged: false },
    { name: 'feature/auth', current: false, ahead: 5, behind: 0, isMerged: false },
    { name: 'feature/ui', current: false, remote: 'origin/feature/ui', upstream: 'origin/feature/ui', ahead: 0, behind: 0, isMerged: true },
    { name: 'hotfix/critical', current: false, ahead: 2, behind: 0, isMerged: false },
  ];

  private currentBranch = 'main';
  private counter = 0;

  async list(options: BranchListOptions = {}): Promise<GitBranch[]> {
    let branches = [...this.branches];

    if (!options.all && !options.remote) {
      branches = branches.filter(b => !b.remote || b.current);
    }

    if (options.merged) {
      branches = branches.filter(b => b.isMerged);
    }

    if (options.noMerged) {
      branches = branches.filter(b => !b.isMerged);
    }

    if (options.sort === 'committerdate') {
      branches.sort((a, b) => (b.lastCommitDate || '').localeCompare(a.lastCommitDate || ''));
    }

    return branches;
  }

  async create(name: string, options: BranchCreateOptions = {}): Promise<GitBranch> {
    if (this.branches.some(b => b.name === name)) {
      throw new Error(`A branch named '${name}' already exists`);
    }

    this.counter++;
    const newBranch: GitBranch = {
      name,
      current: options.checkout ?? false,
      upstream: options.track ? `origin/${name}` : undefined,
      ahead: 0,
      behind: 0,
      isMerged: false,
    };

    if (options.from) {
      const source = this.branches.find(b => b.name === options.from);
      if (!source) {
        throw new Error(`Source branch '${options.from}' not found`);
      }
    }

    this.branches.push(newBranch);

    if (options.checkout) {
      this.branches.forEach(b => b.current = false);
      newBranch.current = true;
      this.currentBranch = name;
    }

    this.emit('branch:created', { name, from: options.from, checkout: options.checkout });

    return newBranch;
  }

  async checkout(name: string, options: { create?: boolean; force?: boolean; merge?: boolean } = {}): Promise<void> {
    let branch = this.branches.find(b => b.name === name);

    if (!branch && options.create) {
      branch = await this.create(name, { checkout: false });
    }

    if (!branch) {
      throw new Error(`pathspec '${name}' did not match any file(s) known to git`);
    }

    if (branch.current) {
      return; // Already on this branch
    }

    this.branches.forEach(b => b.current = false);
    branch.current = true;
    this.currentBranch = name;

    this.emit('branch:checkedout', { from: this.getPreviousBranch(), to: name });
  }

  async rename(oldName: string, newName: string, options: BranchRenameOptions = {}): Promise<void> {
    const branch = this.branches.find(b => b.name === oldName);
    if (!branch) {
      throw new Error(`Invalid branch name: '${oldName}'`);
    }

    if (this.branches.some(b => b.name === newName) && !options.force) {
      throw new Error(`A branch named '${newName}' already exists`);
    }

    branch.name = newName;

    if (branch.current) {
      this.currentBranch = newName;
    }

    this.emit('branch:renamed', { oldName, newName });
  }

  async delete(name: string, force = false): Promise<void> {
    const index = this.branches.findIndex(b => b.name === name);
    if (index === -1) {
      throw new Error(`branch '${name}' not found`);
    }

    const branch = this.branches[index]!;

    if (branch.current) {
      throw new Error(`Cannot delete branch '${name}' checked out at`);
    }

    if (!branch.isMerged && !force) {
      throw new Error(`The branch '${name}' is not fully merged`);
    }

    this.branches.splice(index, 1);
    this.emit('branch:deleted', { name, force });
  }

  async merge(branchName: string, options: BranchMergeOptions = {}): Promise<{ success: boolean; commits: number; conflicts: string[] }> {
    const sourceBranch = this.branches.find(b => b.name === branchName);
    if (!sourceBranch) {
      throw new Error(`Branch '${branchName}' not found`);
    }

    const current = this.branches.find(b => b.current);
    if (!current) {
      throw new Error('No current branch');
    }

    if (sourceBranch.name === current.name) {
      throw new Error('Cannot merge a branch into itself');
    }

    // Simulate merge
    const commits = sourceBranch.ahead;
    const conflicts: string[] = [];

    if (branchName.includes('conflict')) {
      conflicts.push('src/file.ts', 'src/other.ts');
      this.emit('merge:conflict', { branch: branchName, files: conflicts });
      return { success: false, commits, conflicts };
    }

    sourceBranch.isMerged = true;
    current.ahead += sourceBranch.ahead;
    sourceBranch.ahead = 0;

    this.emit('merge:completed', { branch: branchName, commits, noFastForward: options.noFastForward });

    return { success: true, commits, conflicts: [] };
  }

  async setUpstream(branch: string, upstream: string): Promise<void> {
    const target = this.branches.find(b => b.name === branch);
    if (!target) {
      throw new Error(`Branch '${branch}' not found`);
    }

    target.upstream = upstream;
    target.remote = upstream;
  }

  async unsetUpstream(branch: string): Promise<void> {
    const target = this.branches.find(b => b.name === branch);
    if (!target) {
      throw new Error(`Branch '${branch}' not found`);
    }

    target.upstream = undefined;
  }

  async getCurrent(): Promise<string> {
    return this.currentBranch;
  }

  async isMerged(branch: string): Promise<boolean> {
    const target = this.branches.find(b => b.name === branch);
    return target?.isMerged ?? false;
  }

  private getPreviousBranch(): string {
    return this.currentBranch;
  }

  // Test helpers
  setBranches(branches: GitBranch[]): void {
    this.branches = branches;
  }

  getBranchCount(): number {
    return this.branches.length;
  }
}

// ============================================================================
// Tests
// ============================================================================

describe('Branch Management', () => {
  let manager: MockBranchManager;

  beforeEach(() => {
    manager = new MockBranchManager();
  });

  afterEach(() => {
    manager.removeAllListeners();
  });

  describe('List Branches', () => {
    it('should list all local branches', async () => {
      const branches = await manager.list();

      expect(branches).toHaveLength(5);
    });

    it('should identify current branch', async () => {
      const branches = await manager.list();
      const current = branches.find(b => b.current);

      expect(current).toBeDefined();
      expect(current!.name).toBe('main');
    });

    it('should show branch ahead/behind counts', async () => {
      const branches = await manager.list();
      const develop = branches.find(b => b.name === 'develop');

      expect(develop!.ahead).toBe(3);
      expect(develop!.behind).toBe(1);
    });

    it('should show remote tracking branches', async () => {
      const branches = await manager.list();
      const main = branches.find(b => b.name === 'main');

      expect(main!.remote).toBe('origin/main');
      expect(main!.upstream).toBe('origin/main');
    });

    it('should filter merged branches', async () => {
      const branches = await manager.list({ merged: true });

      expect(branches).toHaveLength(2);
      expect(branches.every(b => b.isMerged)).toBe(true);
    });

    it('should filter unmerged branches', async () => {
      const branches = await manager.list({ noMerged: true });

      expect(branches.length).toBeGreaterThan(0);
      expect(branches.every(b => !b.isMerged)).toBe(true);
    });

    it('should support alphabetical sorting', async () => {
      const branches = await manager.list({ sort: 'alphabetical' });

      const names = branches.map(b => b.name);
      const sorted = [...names].sort();
      expect(names).toEqual(sorted);
    });
  });

  describe('Create Branch', () => {
    it('should create new branch', async () => {
      const branch = await manager.create('feature/new');

      expect(branch.name).toBe('feature/new');
      expect(branch.current).toBe(false);
      expect(branch.ahead).toBe(0);
    });

    it('should emit creation event', async () => {
      const createSpy = vi.fn();
      manager.on('branch:created', createSpy);

      await manager.create('feature/event-test');

      expect(createSpy).toHaveBeenCalledWith(expect.objectContaining({
        name: 'feature/event-test',
        checkout: false,
      }));
    });

    it('should fail if branch exists', async () => {
      await expect(manager.create('main')).rejects.toThrow("already exists");
    });

    it('should create and checkout with checkout option', async () => {
      const branch = await manager.create('feature/auto-checkout', { checkout: true });

      expect(branch.current).toBe(true);
      expect(await manager.getCurrent()).toBe('feature/auto-checkout');
    });

    it('should create from specific branch', async () => {
      const createSpy = vi.fn();
      manager.on('branch:created', createSpy);

      await manager.create('feature/from-develop', { from: 'develop' });

      expect(createSpy).toHaveBeenCalledWith(expect.objectContaining({
        from: 'develop',
      }));
    });

    it('should fail to create from non-existent branch', async () => {
      await expect(manager.create('feature/test', { from: 'nonexistent' }))
        .rejects.toThrow("not found");
    });

    it('should set upstream with track option', async () => {
      const branch = await manager.create('feature/track', { track: true });

      expect(branch.upstream).toBe('origin/feature/track');
    });

    it('should create branch with slash in name', async () => {
      const branch = await manager.create('feature/JIRA-123-fix-login');

      expect(branch.name).toBe('feature/JIRA-123-fix-login');
    });
  });

  describe('Checkout Branch', () => {
    it('should switch to existing branch', async () => {
      await manager.checkout('develop');

      const current = await manager.getCurrent();
      expect(current).toBe('develop');
    });

    it('should emit checkout event', async () => {
      const checkoutSpy = vi.fn();
      manager.on('branch:checkedout', checkoutSpy);

      await manager.checkout('feature/auth');

      expect(checkoutSpy).toHaveBeenCalledWith(expect.objectContaining({
        from: 'main',
        to: 'feature/auth',
      }));
    });

    it('should fail to checkout non-existent branch', async () => {
      await expect(manager.checkout('nonexistent')).rejects.toThrow("did not match any file");
    });

    it('should create and checkout with create option', async () => {
      await manager.checkout('feature/brand-new', { create: true });

      const current = await manager.getCurrent();
      expect(current).toBe('feature/brand-new');

      const branches = await manager.list();
      expect(branches.some(b => b.name === 'feature/brand-new')).toBe(true);
    });

    it('should not switch if already on branch', async () => {
      const checkoutSpy = vi.fn();
      manager.on('branch:checkedout', checkoutSpy);

      await manager.checkout('main');

      expect(checkoutSpy).not.toHaveBeenCalled();
    });
  });

  describe('Rename Branch', () => {
    it('should rename branch', async () => {
      await manager.rename('hotfix/critical', 'hotfix/urgent');

      const branches = await manager.list();
      expect(branches.some(b => b.name === 'hotfix/critical')).toBe(false);
      expect(branches.some(b => b.name === 'hotfix/urgent')).toBe(true);
    });

    it('should emit rename event', async () => {
      const renameSpy = vi.fn();
      manager.on('branch:renamed', renameSpy);

      await manager.rename('hotfix/critical', 'hotfix/renamed');

      expect(renameSpy).toHaveBeenCalledWith(expect.objectContaining({
        oldName: 'hotfix/critical',
        newName: 'hotfix/renamed',
      }));
    });

    it('should fail to rename non-existent branch', async () => {
      await expect(manager.rename('nonexistent', 'newname')).rejects.toThrow("Invalid branch name");
    });

    it('should fail to rename to existing branch', async () => {
      await expect(manager.rename('hotfix/critical', 'main')).rejects.toThrow("already exists");
    });

    it('should force rename to existing branch', async () => {
      // First create a temporary branch to replace
      await manager.create('temp-branch');

      await manager.rename('hotfix/critical', 'temp-branch', { force: true });

      const branches = await manager.list();
      expect(branches.filter(b => b.name === 'temp-branch')).toHaveLength(1);
    });

    it('should update current branch reference when renaming current', async () => {
      await manager.create('temp-current', { checkout: true });
      await manager.rename('temp-current', 'renamed-current');

      expect(await manager.getCurrent()).toBe('renamed-current');
    });
  });

  describe('Delete Branch', () => {
    it('should delete branch', async () => {
      await manager.delete('hotfix/critical');

      const branches = await manager.list();
      expect(branches.some(b => b.name === 'hotfix/critical')).toBe(false);
    });

    it('should emit delete event', async () => {
      const deleteSpy = vi.fn();
      manager.on('branch:deleted', deleteSpy);

      await manager.delete('hotfix/critical');

      expect(deleteSpy).toHaveBeenCalledWith(expect.objectContaining({
        name: 'hotfix/critical',
        force: false,
      }));
    });

    it('should fail to delete current branch', async () => {
      await expect(manager.delete('main')).rejects.toThrow("Cannot delete branch");
    });

    it('should fail to delete non-existent branch', async () => {
      await expect(manager.delete('nonexistent')).rejects.toThrow("not found");
    });

    it('should fail to delete unmerged branch', async () => {
      await expect(manager.delete('feature/auth')).rejects.toThrow("not fully merged");
    });

    it('should force delete unmerged branch', async () => {
      await manager.delete('feature/auth', true);

      const branches = await manager.list();
      expect(branches.some(b => b.name === 'feature/auth')).toBe(false);
    });

    it('should emit force delete event', async () => {
      const deleteSpy = vi.fn();
      manager.on('branch:deleted', deleteSpy);

      await manager.delete('feature/auth', true);

      expect(deleteSpy).toHaveBeenCalledWith(expect.objectContaining({
        force: true,
      }));
    });
  });

  describe('Merge Branch', () => {
    it('should merge branch into current', async () => {
      const result = await manager.merge('feature/auth');

      expect(result.success).toBe(true);
      expect(result.commits).toBe(5);
    });

    it('should emit merge completed event', async () => {
      const mergeSpy = vi.fn();
      manager.on('merge:completed', mergeSpy);

      await manager.merge('feature/auth');

      expect(mergeSpy).toHaveBeenCalledWith(expect.objectContaining({
        branch: 'feature/auth',
        commits: 5,
      }));
    });

    it('should mark branch as merged after merge', async () => {
      await manager.merge('feature/auth');

      const isMerged = await manager.isMerged('feature/auth');
      expect(isMerged).toBe(true);
    });

    it('should fail to merge non-existent branch', async () => {
      await expect(manager.merge('nonexistent')).rejects.toThrow("not found");
    });

    it('should fail to merge branch into itself', async () => {
      await expect(manager.merge('main')).rejects.toThrow("into itself");
    });

    it('should handle merge conflicts', async () => {
      await manager.create('feature/conflict-test');

      const result = await manager.merge('feature/conflict-test');

      expect(result.success).toBe(false);
      expect(result.conflicts).toHaveLength(2);
    });

    it('should emit conflict event', async () => {
      await manager.create('feature/conflict-emit');

      const conflictSpy = vi.fn();
      manager.on('merge:conflict', conflictSpy);

      await manager.merge('feature/conflict-emit');

      expect(conflictSpy).toHaveBeenCalledWith(expect.objectContaining({
        branch: 'feature/conflict-emit',
        files: expect.arrayContaining(['src/file.ts']),
      }));
    });

    it('should support no-fast-forward option', async () => {
      const mergeSpy = vi.fn();
      manager.on('merge:completed', mergeSpy);

      await manager.merge('feature/auth', { noFastForward: true });

      expect(mergeSpy).toHaveBeenCalledWith(expect.objectContaining({
        noFastForward: true,
      }));
    });

    it('should support squash option', async () => {
      const result = await manager.merge('feature/auth', { squash: true });

      expect(result.success).toBe(true);
    });
  });

  describe('Upstream Management', () => {
    it('should set upstream for branch', async () => {
      await manager.setUpstream('feature/auth', 'origin/feature/auth');

      const branches = await manager.list();
      const branch = branches.find(b => b.name === 'feature/auth');
      expect(branch!.upstream).toBe('origin/feature/auth');
    });

    it('should fail to set upstream for non-existent branch', async () => {
      await expect(manager.setUpstream('nonexistent', 'origin/test'))
        .rejects.toThrow("not found");
    });

    it('should unset upstream', async () => {
      await manager.unsetUpstream('main');

      const branches = await manager.list();
      const main = branches.find(b => b.name === 'main');
      expect(main!.upstream).toBeUndefined();
    });

    it('should fail to unset upstream for non-existent branch', async () => {
      await expect(manager.unsetUpstream('nonexistent'))
        .rejects.toThrow("not found");
    });
  });

  describe('Current Branch', () => {
    it('should get current branch name', async () => {
      const current = await manager.getCurrent();
      expect(current).toBe('main');
    });

    it('should update current after checkout', async () => {
      await manager.checkout('develop');

      const current = await manager.getCurrent();
      expect(current).toBe('develop');
    });
  });

  describe('Merge Status', () => {
    it('should check if branch is merged', async () => {
      expect(await manager.isMerged('main')).toBe(true);
      expect(await manager.isMerged('feature/auth')).toBe(false);
    });

    it('should return false for non-existent branch', async () => {
      expect(await manager.isMerged('nonexistent')).toBe(false);
    });
  });

  describe('Complex Branch Names', () => {
    it('should handle feature/ prefix', async () => {
      const branches = await manager.list();
      const features = branches.filter(b => b.name.startsWith('feature/'));
      expect(features.length).toBeGreaterThanOrEqual(2);
    });

    it('should handle hotfix/ prefix', async () => {
      const branches = await manager.list();
      const hotfixes = branches.filter(b => b.name.startsWith('hotfix/'));
      expect(hotfixes.length).toBeGreaterThanOrEqual(1);
    });

    it('should handle release/ prefix', async () => {
      await manager.create('release/v1.0.0');

      const branches = await manager.list();
      expect(branches.some(b => b.name === 'release/v1.0.0')).toBe(true);
    });

    it('should handle bugfix/ prefix', async () => {
      await manager.create('bugfix/JIRA-123-login-error');

      const branches = await manager.list();
      expect(branches.some(b => b.name === 'bugfix/JIRA-123-login-error')).toBe(true);
    });
  });

  describe('Events', () => {
    it('should emit all expected events', async () => {
      const events: string[] = [];

      manager.on('branch:created', () => events.push('created'));
      manager.on('branch:checkedout', () => events.push('checkout'));
      manager.on('branch:renamed', () => events.push('renamed'));
      manager.on('branch:deleted', () => events.push('deleted'));
      manager.on('merge:completed', () => events.push('merge'));

      await manager.create('event-test-branch');
      await manager.checkout('develop');
      await manager.rename('hotfix/critical', 'hotfix/temp');
      await manager.delete('hotfix/temp', true);
      await manager.merge('feature/ui');

      expect(events).toContain('created');
      expect(events).toContain('checkout');
      expect(events).toContain('renamed');
      expect(events).toContain('deleted');
      expect(events).toContain('merge');
    });
  });
});
