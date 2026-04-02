/**
 * Worktree Isolation Tests
 * Tests for worktree creation, isolation, and management
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { EventEmitter } from 'node:events';

// ============================================================================
// Mock Worktree Manager
// ============================================================================

interface Worktree {
  id: string;
  path: string;
  branch: string;
  parentPath: string;
  agents: string[];
  createdAt: Date;
  isClean: boolean;
}

interface WorktreeOptions {
  branch?: string;
  parentPath?: string;
  keep?: boolean;
}

class MockWorktreeManager extends EventEmitter {
  private worktrees = new Map<string, Worktree>();
  private counter = 0;

  async create(options: WorktreeOptions = {}): Promise<Worktree> {
    this.counter++;
    const id = `wt-${Date.now()}-${this.counter}`;
    const path = `/tmp/worktrees/${id}`;

    const worktree: Worktree = {
      id,
      path,
      branch: options.branch ?? `worktree-${this.counter}`,
      parentPath: options.parentPath ?? process.cwd(),
      agents: [],
      createdAt: new Date(),
      isClean: true,
    };

    this.worktrees.set(id, worktree);
    this.emit('worktree:created', { worktreeId: id, path });

    return worktree;
  }

  async remove(worktreeId: string, force = false): Promise<boolean> {
    const worktree = this.worktrees.get(worktreeId);
    if (!worktree) {
      return false;
    }

    if (!worktree.isClean && !force) {
      throw new Error(`Worktree ${worktreeId} has uncommitted changes. Use force=true to remove.`);
    }

    this.worktrees.delete(worktreeId);
    this.emit('worktree:removed', { worktreeId, force });

    return true;
  }

  async enter(worktreeId: string): Promise<string> {
    const worktree = this.worktrees.get(worktreeId);
    if (!worktree) {
      throw new Error(`Worktree not found: ${worktreeId}`);
    }

    this.emit('worktree:entered', { worktreeId, path: worktree.path });
    return worktree.path;
  }

  async exit(worktreeId: string, action: 'keep' | 'remove' = 'keep'): Promise<void> {
    const worktree = this.worktrees.get(worktreeId);
    if (!worktree) {
      throw new Error(`Worktree not found: ${worktreeId}`);
    }

    this.emit('worktree:exited', { worktreeId, action });

    if (action === 'remove') {
      await this.remove(worktreeId);
    }
  }

  async list(): Promise<Worktree[]> {
    return Array.from(this.worktrees.values());
  }

  async get(worktreeId: string): Promise<Worktree | undefined> {
    return this.worktrees.get(worktreeId);
  }

  async attachAgent(worktreeId: string, agentId: string): Promise<boolean> {
    const worktree = this.worktrees.get(worktreeId);
    if (!worktree) {
      return false;
    }

    worktree.agents.push(agentId);
    this.emit('agent:attached', { worktreeId, agentId });

    return true;
  }

  async detachAgent(worktreeId: string, agentId: string): Promise<boolean> {
    const worktree = this.worktrees.get(worktreeId);
    if (!worktree) {
      return false;
    }

    const index = worktree.agents.indexOf(agentId);
    if (index === -1) {
      return false;
    }

    worktree.agents.splice(index, 1);
    this.emit('agent:detached', { worktreeId, agentId });

    return true;
  }

  async isIsolated(worktreeId: string): Promise<boolean> {
    const worktree = this.worktrees.get(worktreeId);
    if (!worktree) {
      return false;
    }

    // Check if worktree has its own path separate from parent
    return worktree.path !== worktree.parentPath;
  }

  async getAgentCount(worktreeId: string): Promise<number> {
    const worktree = this.worktrees.get(worktreeId);
    return worktree?.agents.length ?? 0;
  }

  async markDirty(worktreeId: string): Promise<void> {
    const worktree = this.worktrees.get(worktreeId);
    if (worktree) {
      worktree.isClean = false;
    }
  }

  async markClean(worktreeId: string): Promise<void> {
    const worktree = this.worktrees.get(worktreeId);
    if (worktree) {
      worktree.isClean = true;
    }
  }
}

// ============================================================================
// Tests
// ============================================================================

describe('Worktree Isolation', () => {
  let manager: MockWorktreeManager;

  beforeEach(() => {
    manager = new MockWorktreeManager();
  });

  afterEach(() => {
    manager.removeAllListeners();
  });

  describe('Worktree Creation', () => {
    it('should create a new worktree', async () => {
      const worktree = await manager.create();

      expect(worktree.id).toBeDefined();
      expect(worktree.path).toContain('/tmp/worktrees/');
      expect(worktree.branch).toBeDefined();
      expect(worktree.agents).toHaveLength(0);
      expect(worktree.isClean).toBe(true);
    });

    it('should emit creation event', async () => {
      const createSpy = vi.fn();
      manager.on('worktree:created', createSpy);

      const worktree = await manager.create();

      expect(createSpy).toHaveBeenCalledWith(expect.objectContaining({
        worktreeId: worktree.id,
        path: worktree.path,
      }));
    });

    it('should create worktree with custom branch', async () => {
      const worktree = await manager.create({ branch: 'feature-branch' });

      expect(worktree.branch).toBe('feature-branch');
    });

    it('should create worktree with parent path', async () => {
      const worktree = await manager.create({ parentPath: '/repo/main' });

      expect(worktree.parentPath).toBe('/repo/main');
    });

    it('should create multiple isolated worktrees', async () => {
      const wt1 = await manager.create();
      const wt2 = await manager.create();
      const wt3 = await manager.create();

      expect(wt1.id).not.toBe(wt2.id);
      expect(wt2.id).not.toBe(wt3.id);
      expect(wt1.path).not.toBe(wt2.path);
      expect(wt2.path).not.toBe(wt3.path);
    });

    it('should verify isolation', async () => {
      const worktree = await manager.create();

      const isIsolated = await manager.isIsolated(worktree.id);

      expect(isIsolated).toBe(true);
    });
  });

  describe('Worktree Removal', () => {
    it('should remove a worktree', async () => {
      const worktree = await manager.create();

      const removed = await manager.remove(worktree.id);

      expect(removed).toBe(true);
      const found = await manager.get(worktree.id);
      expect(found).toBeUndefined();
    });

    it('should emit removal event', async () => {
      const worktree = await manager.create();
      const removeSpy = vi.fn();
      manager.on('worktree:removed', removeSpy);

      await manager.remove(worktree.id);

      expect(removeSpy).toHaveBeenCalledWith(expect.objectContaining({
        worktreeId: worktree.id,
        force: false,
      }));
    });

    it('should return false for non-existent worktree', async () => {
      const removed = await manager.remove('non-existent');
      expect(removed).toBe(false);
    });

    it('should prevent removal of dirty worktree', async () => {
      const worktree = await manager.create();
      await manager.markDirty(worktree.id);

      await expect(
        manager.remove(worktree.id)
      ).rejects.toThrow('uncommitted changes');
    });

    it('should allow force removal of dirty worktree', async () => {
      const worktree = await manager.create();
      await manager.markDirty(worktree.id);

      const removed = await manager.remove(worktree.id, true);

      expect(removed).toBe(true);
    });
  });

  describe('Worktree Navigation', () => {
    it('should enter a worktree', async () => {
      const worktree = await manager.create();

      const path = await manager.enter(worktree.id);

      expect(path).toBe(worktree.path);
    });

    it('should emit enter event', async () => {
      const worktree = await manager.create();
      const enterSpy = vi.fn();
      manager.on('worktree:entered', enterSpy);

      await manager.enter(worktree.id);

      expect(enterSpy).toHaveBeenCalledWith(expect.objectContaining({
        worktreeId: worktree.id,
        path: worktree.path,
      }));
    });

    it('should throw for non-existent worktree', async () => {
      await expect(
        manager.enter('non-existent')
      ).rejects.toThrow('Worktree not found');
    });

    it('should exit and keep worktree', async () => {
      const worktree = await manager.create();
      const exitSpy = vi.fn();
      manager.on('worktree:exited', exitSpy);

      await manager.exit(worktree.id, 'keep');

      expect(exitSpy).toHaveBeenCalledWith(expect.objectContaining({
        worktreeId: worktree.id,
        action: 'keep',
      }));

      const stillExists = await manager.get(worktree.id);
      expect(stillExists).toBeDefined();
    });

    it('should exit and remove worktree', async () => {
      const worktree = await manager.create();

      await manager.exit(worktree.id, 'remove');

      const removed = await manager.get(worktree.id);
      expect(removed).toBeUndefined();
    });
  });

  describe('Agent Attachment', () => {
    it('should attach agent to worktree', async () => {
      const worktree = await manager.create();

      const attached = await manager.attachAgent(worktree.id, 'agent-123');

      expect(attached).toBe(true);
      const updated = await manager.get(worktree.id);
      expect(updated?.agents).toContain('agent-123');
    });

    it('should emit attach event', async () => {
      const worktree = await manager.create();
      const attachSpy = vi.fn();
      manager.on('agent:attached', attachSpy);

      await manager.attachAgent(worktree.id, 'agent-456');

      expect(attachSpy).toHaveBeenCalledWith(expect.objectContaining({
        worktreeId: worktree.id,
        agentId: 'agent-456',
      }));
    });

    it('should attach multiple agents', async () => {
      const worktree = await manager.create();

      await manager.attachAgent(worktree.id, 'agent-1');
      await manager.attachAgent(worktree.id, 'agent-2');
      await manager.attachAgent(worktree.id, 'agent-3');

      const count = await manager.getAgentCount(worktree.id);
      expect(count).toBe(3);
    });

    it('should return false for non-existent worktree', async () => {
      const attached = await manager.attachAgent('non-existent', 'agent-123');
      expect(attached).toBe(false);
    });

    it('should detach agent from worktree', async () => {
      const worktree = await manager.create();
      await manager.attachAgent(worktree.id, 'agent-123');

      const detached = await manager.detachAgent(worktree.id, 'agent-123');

      expect(detached).toBe(true);
      const updated = await manager.get(worktree.id);
      expect(updated?.agents).not.toContain('agent-123');
    });

    it('should emit detach event', async () => {
      const worktree = await manager.create();
      await manager.attachAgent(worktree.id, 'agent-123');

      const detachSpy = vi.fn();
      manager.on('agent:detached', detachSpy);

      await manager.detachAgent(worktree.id, 'agent-123');

      expect(detachSpy).toHaveBeenCalledWith(expect.objectContaining({
        worktreeId: worktree.id,
        agentId: 'agent-123',
      }));
    });

    it('should return false when detaching non-attached agent', async () => {
      const worktree = await manager.create();

      const detached = await manager.detachAgent(worktree.id, 'not-attached');

      expect(detached).toBe(false);
    });
  });

  describe('Worktree Listing', () => {
    it('should list all worktrees', async () => {
      await manager.create({ branch: 'wt1' });
      await manager.create({ branch: 'wt2' });
      await manager.create({ branch: 'wt3' });

      const list = await manager.list();

      expect(list).toHaveLength(3);
    });

    it('should return empty array when no worktrees', async () => {
      const list = await manager.list();
      expect(list).toHaveLength(0);
    });

    it('should get specific worktree', async () => {
      const created = await manager.create();

      const retrieved = await manager.get(created.id);

      expect(retrieved).toBeDefined();
      expect(retrieved?.id).toBe(created.id);
    });
  });

  describe('Clean/Dirty State', () => {
    it('should mark worktree as dirty', async () => {
      const worktree = await manager.create();
      expect(worktree.isClean).toBe(true);

      await manager.markDirty(worktree.id);

      const updated = await manager.get(worktree.id);
      expect(updated?.isClean).toBe(false);
    });

    it('should mark worktree as clean', async () => {
      const worktree = await manager.create();
      await manager.markDirty(worktree.id);

      await manager.markClean(worktree.id);

      const updated = await manager.get(worktree.id);
      expect(updated?.isClean).toBe(true);
    });
  });

  describe('Isolation Verification', () => {
    it('should verify worktree is isolated from parent', async () => {
      const worktree = await manager.create({ parentPath: '/parent' });

      const isIsolated = await manager.isIsolated(worktree.id);

      expect(isIsolated).toBe(true);
    });

    it('should handle non-existent worktree isolation check', async () => {
      const isIsolated = await manager.isIsolated('non-existent');
      expect(isIsolated).toBe(false);
    });
  });
});
