/**
 * Git CLI Command Tests
 * Tests for mroute git CLI commands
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
  staged: Array<{ path: string; status: string }>;
  unstaged: Array<{ path: string; status: string }>;
  untracked: string[];
  conflicted: string[];
  stashed: number;
  clean: boolean;
}

interface GitBranch {
  name: string;
  current: boolean;
  remote?: string;
  ahead: number;
  behind: number;
}

interface GitCommit {
  hash: string;
  shortHash: string;
  message: string;
  author: string;
  date: string;
}

interface CLIOptions {
  staged?: boolean;
  all?: boolean;
  message?: string;
  generate?: boolean;
  amend?: boolean;
  noVerify?: boolean;
  force?: boolean;
  setUpstream?: boolean;
  remote?: string;
  branch?: string;
  base?: string;
  head?: string;
  draft?: boolean;
  title?: string;
  description?: string;
  template?: string;
  keepIndex?: boolean;
  includeUntracked?: boolean;
  json?: boolean;
  short?: boolean;
  porcelain?: boolean;
}

// ============================================================================
// Mock Git CLI
// ============================================================================

class MockGitCLI extends EventEmitter {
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
    { name: 'develop', current: false, remote: 'origin/develop', ahead: 3, behind: 1 },
  ];

  private commits: GitCommit[] = [];
  private stashes: Array<{ index: number; message: string }> = [];
  private counter = 0;
  private isRepo = true;

  async status(options: CLIOptions = {}): Promise<string | Record<string, unknown>> {
    if (!this.isRepo) {
      throw new Error('Not a git repository');
    }

    if (options.json) {
      return { success: true, status: this.status };
    }

    if (options.short) {
      return `${this.status.branch} ${this.status.ahead}:${this.status.behind}`;
    }

    if (options.porcelain) {
      let output = '';
      for (const file of this.status.staged) {
        output += `A ${file.path}\n`;
      }
      for (const file of this.status.unstaged) {
        output += ` M ${file.path}\n`;
      }
      for (const file of this.status.untracked) {
        output += `?? ${file.path}\n`;
      }
      return output.trim();
    }

    // Human-readable format
    let output = `On branch ${this.status.branch}\n`;

    if (this.status.ahead > 0) {
      output += `Your branch is ahead of '${this.status.branch}' by ${this.status.ahead} commit(s).\n`;
    }

    if (this.status.behind > 0) {
      output += `Your branch is behind '${this.status.branch}' by ${this.status.behind} commit(s).\n`;
    }

    if (this.status.clean) {
      output += 'nothing to commit, working tree clean\n';
    } else {
      if (this.status.staged.length > 0) {
        output += '\nChanges to be committed:\n';
        for (const file of this.status.staged) {
          output += `  ${file.status}:    ${file.path}\n`;
        }
      }

      if (this.status.unstaged.length > 0) {
        output += '\nChanges not staged for commit:\n';
        for (const file of this.status.unstaged) {
          output += `  modified:   ${file.path}\n`;
        }
      }

      if (this.status.untracked.length > 0) {
        output += '\nUntracked files:\n';
        for (const file of this.status.untracked) {
          output += `  ${file.path}\n`;
        }
      }
    }

    if (this.status.stashed > 0) {
      output += `\nStashed changes: ${this.status.stashed}\n`;
    }

    return output.trim();
  }

  async commit(options: CLIOptions = {}): Promise<string | Record<string, unknown>> {
    if (!this.isRepo) {
      throw new Error('Not a git repository');
    }

    if (!options.amend && this.status.clean) {
      throw new Error('nothing to commit, working tree clean');
    }

    const message = options.message || (options.generate ? 'AI generated commit' : null);
    if (!message) {
      throw new Error('Aborting commit due to empty commit message.');
    }

    this.counter++;
    const hash = `commit${this.counter.toString().padStart(7, '0')}`;

    this.commits.unshift({
      hash,
      shortHash: hash.slice(0, 7),
      message,
      author: 'Test User <test@example.com>',
      date: new Date().toISOString(),
    });

    // Clear staged
    this.status.staged = [];
    this.status.clean = this.status.unstaged.length === 0 && this.status.untracked.length === 0;

    this.emit('commit', { hash, message });

    if (options.json) {
      return { success: true, hash, message, shortHash: hash.slice(0, 7) };
    }

    let output = `[${this.status.branch} ${hash.slice(0, 7)}] ${message}`;
    if (options.amend) {
      output += ' (amended)';
    }
    if (options.noVerify) {
      output += ' (no-verify)';
    }

    return output;
  }

  async push(options: CLIOptions = {}): Promise<string | Record<string, unknown>> {
    if (!this.isRepo) {
      throw new Error('Not a git repository');
    }

    const remote = options.remote || 'origin';
    const branch = options.branch || this.status.branch;

    if (this.status.behind > 0 && !options.force) {
      throw new Error(`Updates were rejected because the tip of your current branch is behind\nits remote counterpart.`);
    }

    this.status.ahead = 0;

    this.emit('push', { remote, branch, force: options.force });

    if (options.json) {
      return { success: true, remote, branch, forced: options.force || false };
    }

    let output = `To ${remote}\n`;
    output += `   ${branch}\n`;
    if (options.force) {
      output += ' + forced update\n';
    }

    return output.trim();
  }

  async pr(options: CLIOptions = {}): Promise<string | Record<string, unknown>> {
    const title = options.title || 'Update code';
    const base = options.base || 'main';
    const head = options.head || this.status.branch;
    const draft = options.draft || false;

    const url = `https://github.com/owner/repo/compare/${base}...${head}?expand=1&title=${encodeURIComponent(title)}${draft ? '&draft=1' : ''}`;

    this.emit('pr', { title, base, head, draft, url });

    if (options.json) {
      return { success: true, url, title, base, head, draft };
    }

    return `Open ${url} to create PR:\n\nTitle: ${title}\nBase: ${base}\nHead: ${head}\n${draft ? 'Draft: yes' : ''}`;
  }

  async branch(options: CLIOptions = {}): Promise<string | Record<string, unknown>> {
    if (!this.isRepo) {
      throw new Error('Not a git repository');
    }

    if (options.json) {
      return { success: true, branches: this.branches, current: this.status.branch };
    }

    let output = '';
    for (const branch of this.branches) {
      const prefix = branch.current ? '* ' : '  ';
      const remote = branch.remote ? ` [${branch.remote}]` : '';
      const aheadBehind = branch.ahead > 0 || branch.behind > 0
        ? ` (ahead ${branch.ahead}, behind ${branch.behind})`
        : '';
      output += `${prefix}${branch.name}${remote}${aheadBehind}\n`;
    }

    return output.trim();
  }

  async createBranch(name: string, options: CLIOptions = {}): Promise<string | Record<string, unknown>> {
    if (this.branches.some(b => b.name === name)) {
      throw new Error(`A branch named '${name}' already exists.`);
    }

    const newBranch: GitBranch = {
      name,
      current: options.setUpstream ?? false,
      ahead: 0,
      behind: 0,
    };

    if (newBranch.current) {
      this.branches.forEach(b => b.current = false);
      this.status.branch = name;
    }

    this.branches.push(newBranch);

    this.emit('branch:created', { name, checkout: newBranch.current });

    if (options.json) {
      return { success: true, branch: newBranch };
    }

    return `Created branch '${name}'${newBranch.current ? ' and switched to it' : ''}`;
  }

  async checkout(name: string, options: CLIOptions = {}): Promise<string | Record<string, unknown>> {
    const branch = this.branches.find(b => b.name === name);
    if (!branch && !options.force) {
      throw new Error(`pathspec '${name}' did not match any file(s) known to git`);
    }

    if (branch) {
      this.branches.forEach(b => b.current = false);
      branch.current = true;
      this.status.branch = name;
    }

    this.emit('checkout', { to: name });

    if (options.json) {
      return { success: true, branch: name };
    }

    return `Switched to branch '${name}'`;
  }

  async stash(options: CLIOptions = {}): Promise<string | Record<string, unknown>> {
    if (!this.isRepo) {
      throw new Error('Not a git repository');
    }

    if (this.status.clean) {
      throw new Error('No local changes to save');
    }

    const message = options.message || `WIP on ${this.status.branch}`;
    const stash = { index: this.stashes.length, message };
    this.stashes.unshift(stash);
    this.status.stashed = this.stashes.length;

    if (!options.keepIndex) {
      this.status.staged = [];
      this.status.unstaged = [];
      this.status.untracked = options.includeUntracked ? [] : this.status.untracked;
      this.status.clean = this.status.untracked.length === 0;
    }

    this.emit('stash', { message, index: stash.index });

    if (options.json) {
      return { success: true, stash };
    }

    return `Saved working directory and index state ${message}`;
  }

  async stashList(options: CLIOptions = {}): Promise<string | Record<string, unknown>> {
    if (options.json) {
      return { success: true, stashes: this.stashes };
    }

    if (this.stashes.length === 0) {
      return 'No stashes';
    }

    let output = '';
    for (const stash of this.stashes) {
      output += `stash@{${stash.index}}: ${stash.message}\n`;
    }

    return output.trim();
  }

  async stashPop(index = 0, options: CLIOptions = {}): Promise<string | Record<string, unknown>> {
    if (index >= this.stashes.length) {
      throw new Error(`Invalid stash index: ${index}`);
    }

    const stash = this.stashes.splice(index, 1)[0]!;
    this.status.stashed = this.stashes.length;
    this.status.clean = false;

    this.emit('stash:pop', { index, message: stash.message });

    if (options.json) {
      return { success: true, stash };
    }

    return `Dropped refs/stash@{${index}} (${stash.message})`;
  }

  async diff(options: CLIOptions = {}): Promise<string | Record<string, unknown>> {
    if (!this.isRepo) {
      throw new Error('Not a git repository');
    }

    if (options.json) {
      return {
        success: true,
        files: this.status.staged.map(s => s.path),
        staged: options.staged || false,
      };
    }

    if (this.status.staged.length === 0 && this.status.unstaged.length === 0) {
      return 'No changes';
    }

    let output = '';
    if (options.staged) {
      output += 'Staged changes:\n';
      for (const file of this.status.staged) {
        output += `  ${file.path} (${file.status})\n`;
      }
    } else {
      output += 'Unstaged changes:\n';
      for (const file of this.status.unstaged) {
        output += `  ${file.path} (${file.status})\n`;
      }
    }

    return output.trim();
  }

  async log(options: CLIOptions = {}): Promise<string | Record<string, unknown>> {
    if (options.json) {
      return { success: true, commits: this.commits.slice(0, options.all ? undefined : 10) };
    }

    if (this.commits.length === 0) {
      return 'No commits yet';
    }

    let output = '';
    for (const commit of this.commits.slice(0, options.all ? undefined : 10)) {
      output += `${commit.shortHash} - ${commit.message} (${commit.author})\n`;
    }

    return output.trim();
  }

  async add(files: string[], options: CLIOptions = {}): Promise<string | Record<string, unknown>> {
    if (!this.isRepo) {
      throw new Error('Not a git repository');
    }

    // Move files from unstaged to staged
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
                        this.status.untracked.length === 0;

    this.emit('add', { files });

    if (options.json) {
      return { success: true, staged: files };
    }

    return options.all ? 'All changes staged' : `Staged ${files.length} file(s)`;
  }

  async reset(files: string[], options: CLIOptions = {}): Promise<string | Record<string, unknown>> {
    // Move files from staged to unstaged
    for (const file of files) {
      const stagedIndex = this.status.staged.findIndex(s => s.path === file);
      if (stagedIndex !== -1) {
        const change = this.status.staged.splice(stagedIndex, 1)[0]!;
        this.status.unstaged.push(change);
      }
    }

    this.status.clean = this.status.staged.length === 0 &&
                        this.status.unstaged.length === 0 &&
                        this.status.untracked.length === 0;

    if (options.json) {
      return { success: true, unstaged: files };
    }

    return `Unstaged ${files.length} file(s)`;
  }

  // Test helpers
  setNotARepo(): void {
    this.isRepo = false;
  }

  addStagedChange(path: string, status = 'modified'): void {
    this.status.staged.push({ path, status });
    this.status.clean = false;
  }

  addUnstagedChange(path: string, status = 'modified'): void {
    this.status.unstaged.push({ path, status });
    this.status.clean = false;
  }

  addUntrackedFile(path: string): void {
    this.status.untracked.push(path);
    this.status.clean = false;
  }

  addStash(message: string): void {
    this.stashes.push({ index: this.stashes.length, message });
    this.status.stashed = this.stashes.length;
  }
}

// ============================================================================
// Tests
// ============================================================================

describe('Git CLI Commands', () => {
  let cli: MockGitCLI;

  beforeEach(() => {
    cli = new MockGitCLI();
  });

  afterEach(() => {
    cli.removeAllListeners();
  });

  describe('mroute git status', () => {
    it('should show status', async () => {
      const result = await cli.status();

      expect(result).toContain('On branch main');
      expect(result).toContain('working tree clean');
    });

    it('should show staged changes', async () => {
      cli.addStagedChange('src/file.ts', 'added');

      const result = await cli.status();

      expect(result).toContain('Changes to be committed');
      expect(result).toContain('src/file.ts');
    });

    it('should show unstaged changes', async () => {
      cli.addUnstagedChange('src/file.ts', 'modified');

      const result = await cli.status();

      expect(result).toContain('Changes not staged for commit');
      expect(result).toContain('src/file.ts');
    });

    it('should show untracked files', async () => {
      cli.addUntrackedFile('new-file.ts');

      const result = await cli.status();

      expect(result).toContain('Untracked files');
      expect(result).toContain('new-file.ts');
    });

    it('should show ahead/behind counts', async () => {
      cli = new MockGitCLI();
      (cli as any).status = {
        branch: 'main',
        ahead: 3,
        behind: 2,
        staged: [],
        unstaged: [],
        untracked: [],
        conflicted: [],
        stashed: 0,
        clean: true,
      };

      const result = await cli.status();

      expect(result).toContain('ahead');
      expect(result).toContain('behind');
    });

    it('should show stash count', async () => {
      cli.addStash('WIP');

      const result = await cli.status();

      expect(result).toContain('Stashed changes: 1');
    });

    it('should support JSON output', async () => {
      const result = await cli.status({ json: true });

      expect((result as any).success).toBe(true);
      expect((result as any).status.branch).toBe('main');
    });

    it('should support short format', async () => {
      const result = await cli.status({ short: true });

      expect(result).toBe('main 0:0');
    });

    it('should support porcelain format', async () => {
      cli.addStagedChange('file.ts', 'added');

      const result = await cli.status({ porcelain: true });

      expect(result).toContain('A file.ts');
    });

    it('should fail outside repo', async () => {
      cli.setNotARepo();

      await expect(cli.status()).rejects.toThrow('Not a git repository');
    });
  });

  describe('mroute git commit', () => {
    it('should commit with message', async () => {
      cli.addStagedChange('file.ts');

      const result = await cli.commit({ message: 'Test commit' });

      expect(result).toContain('[main');
      expect(result).toContain('Test commit');
    });

    it('should emit commit event', async () => {
      cli.addStagedChange('file.ts');
      const commitSpy = vi.fn();
      cli.on('commit', commitSpy);

      await cli.commit({ message: 'Test' });

      expect(commitSpy).toHaveBeenCalledWith(expect.objectContaining({
        message: 'Test',
      }));
    });

    it('should fail without message', async () => {
      cli.addStagedChange('file.ts');

      await expect(cli.commit({})).rejects.toThrow('empty commit message');
    });

    it('should fail when clean', async () => {
      await expect(cli.commit({ message: 'Test' })).rejects.toThrow('nothing to commit');
    });

    it('should support AI-generated message', async () => {
      cli.addStagedChange('file.ts');

      const result = await cli.commit({ generate: true });

      expect(result).toContain('AI generated');
    });

    it('should support amend option', async () => {
      const result = await cli.commit({ message: 'Amend', amend: true });

      expect(result).toContain('amended');
    });

    it('should support no-verify option', async () => {
      cli.addStagedChange('file.ts');

      const result = await cli.commit({ message: 'Test', noVerify: true });

      expect(result).toContain('no-verify');
    });

    it('should support JSON output', async () => {
      cli.addStagedChange('file.ts');

      const result = await cli.commit({ message: 'Test', json: true });

      expect((result as any).success).toBe(true);
      expect((result as any).hash).toBeDefined();
      expect((result as any).shortHash).toBeDefined();
    });

    it('should clear staged after commit', async () => {
      cli.addStagedChange('file.ts');

      await cli.commit({ message: 'Test' });
      const status = await cli.status({ json: true }) as any;

      expect(status.status.staged).toHaveLength(0);
    });
  });

  describe('mroute git push', () => {
    it('should push changes', async () => {
      const result = await cli.push();

      expect(result).toContain('origin');
    });

    it('should emit push event', async () => {
      const pushSpy = vi.fn();
      cli.on('push', pushSpy);

      await cli.push();

      expect(pushSpy).toHaveBeenCalledWith(expect.objectContaining({
        remote: 'origin',
      }));
    });

    it('should push to specific remote', async () => {
      const result = await cli.push({ remote: 'upstream' });

      expect(result).toContain('upstream');
    });

    it('should push specific branch', async () => {
      const result = await cli.push({ branch: 'feature' });

      expect(result).toContain('feature');
    });

    it('should fail when behind without force', async () => {
      cli = new MockGitCLI();
      (cli as any).status.behind = 5;

      await expect(cli.push()).rejects.toThrow('behind');
    });

    it('should support force push', async () => {
      cli = new MockGitCLI();
      (cli as any).status.behind = 5;

      const result = await cli.push({ force: true });

      expect(result).toContain('forced');
    });

    it('should support set-upstream option', async () => {
      const result = await cli.push({ setUpstream: true });

      expect(result).toBeDefined();
    });

    it('should support JSON output', async () => {
      const result = await cli.push({ json: true });

      expect((result as any).success).toBe(true);
      expect((result as any).remote).toBe('origin');
      expect((result as any).forced).toBe(false);
    });
  });

  describe('mroute git pr', () => {
    it('should create PR with title', async () => {
      const result = await cli.pr({ title: 'My PR' });

      expect(result).toContain('github.com');
      expect(result).toContain('My PR');
    });

    it('should emit pr event', async () => {
      const prSpy = vi.fn();
      cli.on('pr', prSpy);

      await cli.pr({ title: 'Test PR' });

      expect(prSpy).toHaveBeenCalledWith(expect.objectContaining({
        title: 'Test PR',
      }));
    });

    it('should use default title', async () => {
      const result = await cli.pr({});

      expect(result).toContain('Update code');
    });

    it('should use custom base branch', async () => {
      const result = await cli.pr({ title: 'PR', base: 'develop' });

      expect(result).toContain('develop');
    });

    it('should use custom head branch', async () => {
      const result = await cli.pr({ title: 'PR', head: 'feature-branch' });

      expect(result).toContain('feature-branch');
    });

    it('should create draft PR', async () => {
      const result = await cli.pr({ title: 'Draft', draft: true });

      expect(result).toContain('Draft: yes');
    });

    it('should support JSON output', async () => {
      const result = await cli.pr({ title: 'PR', json: true });

      expect((result as any).success).toBe(true);
      expect((result as any).url).toContain('github.com');
    });
  });

  describe('mroute git branch', () => {
    it('should list branches', async () => {
      const result = await cli.branch();

      expect(result).toContain('* main');
      expect(result).toContain('develop');
    });

    it('should indicate current branch', async () => {
      const result = await cli.branch();

      expect(result).toContain('* main');
    });

    it('should show remote tracking', async () => {
      const result = await cli.branch();

      expect(result).toContain('[origin/main]');
    });

    it('should show ahead/behind counts', async () => {
      const result = await cli.branch();

      expect(result).toContain('(ahead 3, behind 1)');
    });

    it('should support JSON output', async () => {
      const result = await cli.branch({ json: true });

      expect((result as any).success).toBe(true);
      expect((result as any).branches).toHaveLength(2);
    });
  });

  describe('mroute git branch --create', () => {
    it('should create new branch', async () => {
      const result = await cli.createBranch('feature/new');

      expect(result).toContain("Created branch 'feature/new'");
    });

    it('should emit branch:created event', async () => {
      const branchSpy = vi.fn();
      cli.on('branch:created', branchSpy);

      await cli.createBranch('feature/event');

      expect(branchSpy).toHaveBeenCalledWith(expect.objectContaining({
        name: 'feature/event',
      }));
    });

    it('should fail if branch exists', async () => {
      await expect(cli.createBranch('main')).rejects.toThrow("already exists");
    });

    it('should create and checkout with flag', async () => {
      const result = await cli.createBranch('feature/checkout', { setUpstream: true });

      expect(result).toContain('switched to it');
    });

    it('should support JSON output', async () => {
      const result = await cli.createBranch('feature/json', { json: true });

      expect((result as any).success).toBe(true);
      expect((result as any).branch.name).toBe('feature/json');
    });
  });

  describe('mroute git checkout', () => {
    it('should checkout branch', async () => {
      const result = await cli.checkout('develop');

      expect(result).toContain("Switched to branch 'develop'");
    });

    it('should emit checkout event', async () => {
      const checkoutSpy = vi.fn();
      cli.on('checkout', checkoutSpy);

      await cli.checkout('develop');

      expect(checkoutSpy).toHaveBeenCalledWith(expect.objectContaining({
        to: 'develop',
      }));
    });

    it('should fail for non-existent branch', async () => {
      await expect(cli.checkout('nonexistent')).rejects.toThrow("did not match");
    });

    it('should support force checkout', async () => {
      // Force allows checkout even if doesn't exist in list
      const result = await cli.checkout('orphan-branch', { force: true });

      expect(result).toContain("Switched to branch");
    });

    it('should support JSON output', async () => {
      const result = await cli.checkout('develop', { json: true });

      expect((result as any).success).toBe(true);
      expect((result as any).branch).toBe('develop');
    });
  });

  describe('mroute git stash', () => {
    it('should stash changes', async () => {
      cli.addUnstagedChange('file.ts');

      const result = await cli.stash();

      expect(result).toContain('Saved working directory');
    });

    it('should emit stash event', async () => {
      cli.addUnstagedChange('file.ts');
      const stashSpy = vi.fn();
      cli.on('stash', stashSpy);

      await cli.stash();

      expect(stashSpy).toHaveBeenCalled();
    });

    it('should fail when clean', async () => {
      await expect(cli.stash()).rejects.toThrow('No local changes');
    });

    it('should stash with message', async () => {
      cli.addUnstagedChange('file.ts');

      const result = await cli.stash({ message: 'WIP: feature' });

      expect(result).toContain('WIP: feature');
    });

    it('should support keep-index option', async () => {
      cli.addStagedChange('staged.ts');
      cli.addUnstagedChange('unstaged.ts');

      const result = await cli.stash({ keepIndex: true });
      const status = await cli.status({ json: true }) as any;

      expect(status.status.staged).toHaveLength(1);
    });

    it('should support include-untracked option', async () => {
      cli.addUnstagedChange('file.ts');
      cli.addUntrackedFile('new.ts');

      await cli.stash({ includeUntracked: true });
      const status = await cli.status({ json: true }) as any;

      expect(status.status.untracked).toHaveLength(0);
    });

    it('should support JSON output', async () => {
      cli.addUnstagedChange('file.ts');

      const result = await cli.stash({ json: true });

      expect((result as any).success).toBe(true);
      expect((result as any).stash).toBeDefined();
    });
  });

  describe('mroute git stash list', () => {
    it('should list stashes', async () => {
      cli.addStash('First stash');
      cli.addStash('Second stash');

      const result = await cli.stashList();

      expect(result).toContain('stash@{0}');
      expect(result).toContain('stash@{1}');
    });

    it('should show empty list', async () => {
      const result = await cli.stashList();

      expect(result).toBe('No stashes');
    });

    it('should support JSON output', async () => {
      cli.addStash('Test');

      const result = await cli.stashList({ json: true });

      expect((result as any).success).toBe(true);
      expect((result as any).stashes).toHaveLength(1);
    });
  });

  describe('mroute git stash pop', () => {
    it('should pop stash', async () => {
      cli.addUnstagedChange('file.ts');
      await cli.stash({ message: 'To pop' });

      const result = await cli.stashPop(0);

      expect(result).toContain('Dropped');
    });

    it('should emit stash:pop event', async () => {
      cli.addUnstagedChange('file.ts');
      await cli.stash({ message: 'To pop' });

      const popSpy = vi.fn();
      cli.on('stash:pop', popSpy);

      await cli.stashPop(0);

      expect(popSpy).toHaveBeenCalled();
    });

    it('should fail for invalid index', async () => {
      await expect(cli.stashPop(99)).rejects.toThrow('Invalid stash index');
    });

    it('should support JSON output', async () => {
      cli.addUnstagedChange('file.ts');
      await cli.stash();

      const result = await cli.stashPop(0, { json: true });

      expect((result as any).success).toBe(true);
      expect((result as any).stash).toBeDefined();
    });
  });

  describe('mroute git diff', () => {
    it('should show unstaged diff', async () => {
      cli.addUnstagedChange('file.ts');

      const result = await cli.diff();

      expect(result).toContain('Unstaged changes');
    });

    it('should show staged diff with flag', async () => {
      cli.addStagedChange('file.ts');

      const result = await cli.diff({ staged: true });

      expect(result).toContain('Staged changes');
    });

    it('should show no changes when clean', async () => {
      const result = await cli.diff();

      expect(result).toBe('No changes');
    });

    it('should support JSON output', async () => {
      cli.addStagedChange('file.ts');

      const result = await cli.diff({ json: true });

      expect((result as any).success).toBe(true);
      expect((result as any).files).toContain('file.ts');
    });
  });

  describe('mroute git log', () => {
    it('should show log', async () => {
      cli.addStagedChange('file.ts');
      await cli.commit({ message: 'Test commit' });

      const result = await cli.log();

      expect(result).toContain('Test commit');
    });

    it('should show no commits', async () => {
      const result = await cli.log();

      expect(result).toBe('No commits yet');
    });

    it('should support all flag', async () => {
      // Create many commits
      for (let i = 0; i < 15; i++) {
        cli.addStagedChange(`file${i}.ts`);
        await cli.commit({ message: `Commit ${i}` });
      }

      const result = await cli.log({ all: true });

      // Should show all commits (more than 10)
      const lineCount = (result as string).split('\n').length;
      expect(lineCount).toBeGreaterThan(10);
    });

    it('should support JSON output', async () => {
      cli.addStagedChange('file.ts');
      await cli.commit({ message: 'Test' });

      const result = await cli.log({ json: true });

      expect((result as any).success).toBe(true);
      expect((result as any).commits).toHaveLength(1);
    });
  });

  describe('mroute git add', () => {
    it('should stage files', async () => {
      cli.addUnstagedChange('file.ts');

      const result = await cli.add(['file.ts']);

      expect(result).toContain('1 file');
    });

    it('should emit add event', async () => {
      cli.addUnstagedChange('file.ts');
      const addSpy = vi.fn();
      cli.on('add', addSpy);

      await cli.add(['file.ts']);

      expect(addSpy).toHaveBeenCalledWith(expect.objectContaining({
        files: ['file.ts'],
      }));
    });

    it('should stage all with --all flag', async () => {
      cli.addUnstagedChange('file1.ts');
      cli.addUnstagedChange('file2.ts');

      const result = await cli.add([], { all: true });

      expect(result).toContain('All changes staged');
    });

    it('should stage untracked files', async () => {
      cli.addUntrackedFile('new.ts');

      await cli.add(['new.ts']);
      const status = await cli.status({ json: true }) as any;

      expect(status.status.staged[0].status).toBe('added');
    });

    it('should support JSON output', async () => {
      cli.addUnstagedChange('file.ts');

      const result = await cli.add(['file.ts'], { json: true });

      expect((result as any).success).toBe(true);
      expect((result as any).staged).toContain('file.ts');
    });
  });

  describe('mroute git reset', () => {
    it('should unstage files', async () => {
      cli.addStagedChange('file.ts');

      const result = await cli.reset(['file.ts']);

      expect(result).toContain('Unstaged');
    });

    it('should move staged to unstaged', async () => {
      cli.addStagedChange('file.ts');

      await cli.reset(['file.ts']);
      const status = await cli.status({ json: true }) as any;

      expect(status.status.staged).toHaveLength(0);
      expect(status.status.unstaged).toHaveLength(1);
    });

    it('should support JSON output', async () => {
      cli.addStagedChange('file.ts');

      const result = await cli.reset(['file.ts'], { json: true });

      expect((result as any).success).toBe(true);
      expect((result as any).unstaged).toContain('file.ts');
    });
  });

  describe('Command Options', () => {
    it('should handle multiple format options', async () => {
      cli.addStagedChange('file.ts');

      const human = await cli.commit({ message: 'Test' });
      const json = await cli.commit({ message: 'Test 2', json: true });

      expect(typeof human).toBe('string');
      expect(typeof json).toBe('object');
    });

    it('should emit events consistently', async () => {
      const events: string[] = [];

      cli.on('commit', () => events.push('commit'));
      cli.on('push', () => events.push('push'));
      cli.on('stash', () => events.push('stash'));
      cli.on('branch:created', () => events.push('branch'));
      cli.on('checkout', () => events.push('checkout'));
      cli.on('add', () => events.push('add'));

      cli.addStagedChange('f1.ts');
      await cli.commit({ message: 'Test' });
      await cli.push();
      cli.addUnstagedChange('f2.ts');
      await cli.stash();
      await cli.createBranch('b1');
      await cli.checkout('main');
      cli.addUnstagedChange('f3.ts');
      await cli.add(['f3.ts']);

      expect(events).toContain('commit');
      expect(events).toContain('push');
      expect(events).toContain('stash');
      expect(events).toContain('branch');
      expect(events).toContain('checkout');
      expect(events).toContain('add');
    });
  });

  describe('Error Messages', () => {
    it('should provide helpful error for non-repo', async () => {
      cli.setNotARepo();

      await expect(cli.status()).rejects.toThrow('Not a git repository');
      await expect(cli.commit({ message: 'Test' })).rejects.toThrow('Not a git repository');
    });

    it('should provide helpful error for clean working tree', async () => {
      await expect(cli.commit({ message: 'Test' })).rejects.toThrow('nothing to commit');
    });

    it('should provide helpful error for duplicate branch', async () => {
      await expect(cli.createBranch('main')).rejects.toThrow("already exists");
    });
  });
});
