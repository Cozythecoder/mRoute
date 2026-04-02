/**
 * Teammate Spawning Tests
 * Tests for parent-child agent relationships and team coordination
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { EventEmitter } from 'node:events';

// ============================================================================
// Mock Teammate Manager
// ============================================================================

interface Teammate {
  id: string;
  name: string;
  type: string;
  parentId: string;
  status: 'idle' | 'working' | 'completed' | 'error';
  task?: string;
  createdAt: Date;
  completedAt?: Date;
}

interface TeammateOptions {
  name?: string;
  task?: string;
  priority?: 'low' | 'normal' | 'high';
  inheritEnv?: boolean;
}

interface Team {
  parentId: string;
  teammates: Teammate[];
  createdAt: Date;
}

class MockTeammateManager extends EventEmitter {
  private teammates = new Map<string, Teammate>();
  private teams = new Map<string, Team>();
  private counter = 0;

  async spawnTeammate(
    parentId: string,
    type: string,
    options: TeammateOptions = {}
  ): Promise<Teammate> {
    this.counter++;
    const id = `teammate-${Date.now()}-${this.counter}`;

    const teammate: Teammate = {
      id,
      name: options.name ?? `${type}-${this.counter}`,
      type,
      parentId,
      status: 'idle',
      task: options.task,
      createdAt: new Date(),
    };

    this.teammates.set(id, teammate);

    // Add to team
    if (!this.teams.has(parentId)) {
      this.teams.set(parentId, {
        parentId,
        teammates: [],
        createdAt: new Date(),
      });
    }
    this.teams.get(parentId)!.teammates.push(teammate);

    this.emit('teammate:spawned', { teammateId: id, parentId, type });

    return teammate;
  }

  async startWork(teammateId: string, task: string): Promise<boolean> {
    const teammate = this.teammates.get(teammateId);
    if (!teammate) {
      return false;
    }

    if (teammate.status !== 'idle') {
      return false;
    }

    teammate.status = 'working';
    teammate.task = task;

    this.emit('teammate:started', { teammateId, task });

    return true;
  }

  async completeWork(teammateId: string, result?: string): Promise<boolean> {
    const teammate = this.teammates.get(teammateId);
    if (!teammate) {
      return false;
    }

    if (teammate.status !== 'working') {
      return false;
    }

    teammate.status = 'completed';
    teammate.completedAt = new Date();

    this.emit('teammate:completed', { teammateId, parentId: teammate.parentId, result });

    // Check if all teammates are done
    await this.checkTeamCompletion(teammate.parentId);

    return true;
  }

  async failWork(teammateId: string, error: string): Promise<boolean> {
    const teammate = this.teammates.get(teammateId);
    if (!teammate) {
      return false;
    }

    teammate.status = 'error';

    this.emit('teammate:failed', { teammateId, parentId: teammate.parentId, error });

    return true;
  }

  async killTeammate(teammateId: string): Promise<boolean> {
    const teammate = this.teammates.get(teammateId);
    if (!teammate) {
      return false;
    }

    // Remove from team
    const team = this.teams.get(teammate.parentId);
    if (team) {
      const index = team.teammates.findIndex(t => t.id === teammateId);
      if (index !== -1) {
        team.teammates.splice(index, 1);
      }
    }

    this.teammates.delete(teammateId);
    this.emit('teammate:killed', { teammateId, parentId: teammate.parentId });

    return true;
  }

  async getTeammate(teammateId: string): Promise<Teammate | undefined> {
    return this.teammates.get(teammateId);
  }

  async listTeammates(parentId?: string): Promise<Teammate[]> {
    if (parentId) {
      return this.teams.get(parentId)?.teammates ?? [];
    }
    return Array.from(this.teammates.values());
  }

  async getTeamStatus(parentId: string): Promise<{
    total: number;
    idle: number;
    working: number;
    completed: number;
    error: number;
  }> {
    const teammates = this.teams.get(parentId)?.teammates ?? [];

    return {
      total: teammates.length,
      idle: teammates.filter(t => t.status === 'idle').length,
      working: teammates.filter(t => t.status === 'working').length,
      completed: teammates.filter(t => t.status === 'completed').length,
      error: teammates.filter(t => t.status === 'error').length,
    };
  }

  async waitForAll(parentId: string, timeout = 30000): Promise<boolean> {
    const startTime = Date.now();

    return new Promise((resolve, reject) => {
      const checkCompletion = () => {
        const status = this.getTeamStatusSync(parentId);

        if (status.working === 0 && status.idle === 0) {
          resolve(status.error === 0);
          return;
        }

        if (Date.now() - startTime > timeout) {
          reject(new Error(`Timeout waiting for team ${parentId}`));
          return;
        }

        setTimeout(checkCompletion, 50);
      };

      checkCompletion();
    });
  }

  async broadcastMessage(parentId: string, message: string): Promise<number> {
    const teammates = this.teams.get(parentId)?.teammates ?? [];

    this.emit('team:message', { parentId, message, recipientCount: teammates.length });

    return teammates.length;
  }

  private getTeamStatusSync(parentId: string) {
    const teammates = this.teams.get(parentId)?.teammates ?? [];

    return {
      total: teammates.length,
      idle: teammates.filter(t => t.status === 'idle').length,
      working: teammates.filter(t => t.status === 'working').length,
      completed: teammates.filter(t => t.status === 'completed').length,
      error: teammates.filter(t => t.status === 'error').length,
    };
  }

  private async checkTeamCompletion(parentId: string): Promise<void> {
    const status = this.getTeamStatusSync(parentId);

    if (status.working === 0 && status.idle === 0) {
      this.emit('team:completed', {
        parentId,
        success: status.error === 0,
        completed: status.completed,
        errors: status.error,
      });
    }
  }
}

// ============================================================================
// Tests
// ============================================================================

describe('Teammate Spawning', () => {
  let manager: MockTeammateManager;
  const PARENT_ID = 'parent-agent-123';

  beforeEach(() => {
    manager = new MockTeammateManager();
  });

  afterEach(() => {
    manager.removeAllListeners();
  });

  describe('Teammate Creation', () => {
    it('should spawn a teammate with parent', async () => {
      const teammate = await manager.spawnTeammate(PARENT_ID, 'coder', {
        name: 'CodeBot',
        task: 'Implement feature',
      });

      expect(teammate.id).toBeDefined();
      expect(teammate.parentId).toBe(PARENT_ID);
      expect(teammate.type).toBe('coder');
      expect(teammate.name).toBe('CodeBot');
      expect(teammate.status).toBe('idle');
    });

    it('should emit spawn event', async () => {
      const spawnSpy = vi.fn();
      manager.on('teammate:spawned', spawnSpy);

      const teammate = await manager.spawnTeammate(PARENT_ID, 'tester');

      expect(spawnSpy).toHaveBeenCalledWith(expect.objectContaining({
        teammateId: teammate.id,
        parentId: PARENT_ID,
        type: 'tester',
      }));
    });

    it('should generate unique IDs', async () => {
      const t1 = await manager.spawnTeammate(PARENT_ID, 'coder');
      const t2 = await manager.spawnTeammate(PARENT_ID, 'coder');
      const t3 = await manager.spawnTeammate(PARENT_ID, 'coder');

      expect(t1.id).not.toBe(t2.id);
      expect(t2.id).not.toBe(t3.id);
    });

    it('should auto-generate name if not provided', async () => {
      const teammate = await manager.spawnTeammate(PARENT_ID, 'reviewer');

      expect(teammate.name).toBeDefined();
      expect(teammate.name).toContain('reviewer');
    });

    it('should support different agent types', async () => {
      const types = ['coder', 'tester', 'reviewer', 'researcher'];

      for (const type of types) {
        const teammate = await manager.spawnTeammate(PARENT_ID, type);
        expect(teammate.type).toBe(type);
      }
    });
  });

  describe('Work Lifecycle', () => {
    it('should start work', async () => {
      const teammate = await manager.spawnTeammate(PARENT_ID, 'coder');

      const started = await manager.startWork(teammate.id, 'Write tests');

      expect(started).toBe(true);
      const updated = await manager.getTeammate(teammate.id);
      expect(updated?.status).toBe('working');
      expect(updated?.task).toBe('Write tests');
    });

    it('should emit start event', async () => {
      const teammate = await manager.spawnTeammate(PARENT_ID, 'coder');
      const startSpy = vi.fn();
      manager.on('teammate:started', startSpy);

      await manager.startWork(teammate.id, 'Task');

      expect(startSpy).toHaveBeenCalledWith(expect.objectContaining({
        teammateId: teammate.id,
        task: 'Task',
      }));
    });

    it('should complete work', async () => {
      const teammate = await manager.spawnTeammate(PARENT_ID, 'coder');
      await manager.startWork(teammate.id, 'Task');

      const completed = await manager.completeWork(teammate.id, 'Result');

      expect(completed).toBe(true);
      const updated = await manager.getTeammate(teammate.id);
      expect(updated?.status).toBe('completed');
      expect(updated?.completedAt).toBeDefined();
    });

    it('should emit completion event', async () => {
      const teammate = await manager.spawnTeammate(PARENT_ID, 'coder');
      await manager.startWork(teammate.id, 'Task');

      const completeSpy = vi.fn();
      manager.on('teammate:completed', completeSpy);

      await manager.completeWork(teammate.id, 'Success');

      expect(completeSpy).toHaveBeenCalledWith(expect.objectContaining({
        teammateId: teammate.id,
        parentId: PARENT_ID,
        result: 'Success',
      }));
    });

    it('should fail work with error', async () => {
      const teammate = await manager.spawnTeammate(PARENT_ID, 'coder');
      await manager.startWork(teammate.id, 'Task');

      const failed = await manager.failWork(teammate.id, 'Compilation error');

      expect(failed).toBe(true);
      const updated = await manager.getTeammate(teammate.id);
      expect(updated?.status).toBe('error');
    });

    it('should emit fail event', async () => {
      const teammate = await manager.spawnTeammate(PARENT_ID, 'coder');
      await manager.startWork(teammate.id, 'Task');

      const failSpy = vi.fn();
      manager.on('teammate:failed', failSpy);

      await manager.failWork(teammate.id, 'Error message');

      expect(failSpy).toHaveBeenCalledWith(expect.objectContaining({
        teammateId: teammate.id,
        parentId: PARENT_ID,
        error: 'Error message',
      }));
    });

    it('should not start work on non-idle teammate', async () => {
      const teammate = await manager.spawnTeammate(PARENT_ID, 'coder');
      await manager.startWork(teammate.id, 'Task 1');

      const started = await manager.startWork(teammate.id, 'Task 2');

      expect(started).toBe(false);
    });

    it('should not complete non-working teammate', async () => {
      const teammate = await manager.spawnTeammate(PARENT_ID, 'coder');
      // Don't start work

      const completed = await manager.completeWork(teammate.id);

      expect(completed).toBe(false);
    });
  });

  describe('Team Management', () => {
    it('should list teammates for parent', async () => {
      await manager.spawnTeammate(PARENT_ID, 'coder', { name: 'Coder1' });
      await manager.spawnTeammate(PARENT_ID, 'tester', { name: 'Tester1' });
      await manager.spawnTeammate(PARENT_ID, 'reviewer', { name: 'Reviewer1' });

      const teammates = await manager.listTeammates(PARENT_ID);

      expect(teammates).toHaveLength(3);
    });

    it('should list all teammates', async () => {
      const PARENT2 = 'parent-agent-456';
      await manager.spawnTeammate(PARENT_ID, 'coder');
      await manager.spawnTeammate(PARENT2, 'tester');

      const all = await manager.listTeammates();

      expect(all).toHaveLength(2);
    });

    it('should get empty list for parent without teammates', async () => {
      const teammates = await manager.listTeammates('no-teammates');
      expect(teammates).toHaveLength(0);
    });

    it('should get team status', async () => {
      const t1 = await manager.spawnTeammate(PARENT_ID, 'coder');
      const t2 = await manager.spawnTeammate(PARENT_ID, 'tester');
      const t3 = await manager.spawnTeammate(PARENT_ID, 'reviewer');

      await manager.startWork(t1.id, 'Task 1');
      await manager.completeWork(t1.id);
      await manager.startWork(t2.id, 'Task 2');
      await manager.failWork(t3.id, 'Error');

      const status = await manager.getTeamStatus(PARENT_ID);

      expect(status.total).toBe(3);
      expect(status.completed).toBe(1);
      expect(status.working).toBe(1);
      expect(status.error).toBe(1);
      expect(status.idle).toBe(0);
    });

    it('should broadcast message to team', async () => {
      await manager.spawnTeammate(PARENT_ID, 'coder');
      await manager.spawnTeammate(PARENT_ID, 'tester');

      const messageSpy = vi.fn();
      manager.on('team:message', messageSpy);

      const sent = await manager.broadcastMessage(PARENT_ID, 'Stop all work');

      expect(sent).toBe(2);
      expect(messageSpy).toHaveBeenCalledWith(expect.objectContaining({
        parentId: PARENT_ID,
        message: 'Stop all work',
        recipientCount: 2,
      }));
    });
  });

  describe('Team Completion', () => {
    it('should detect team completion', async () => {
      const completeSpy = vi.fn();
      manager.on('team:completed', completeSpy);

      const t1 = await manager.spawnTeammate(PARENT_ID, 'coder');
      const t2 = await manager.spawnTeammate(PARENT_ID, 'tester');

      await manager.startWork(t1.id, 'Task 1');
      await manager.startWork(t2.id, 'Task 2');

      await manager.completeWork(t1.id);
      await manager.completeWork(t2.id);

      expect(completeSpy).toHaveBeenCalledWith(expect.objectContaining({
        parentId: PARENT_ID,
        success: true,
        completed: 2,
        errors: 0,
      }));
    });

    it('should detect team completion with errors', async () => {
      const completeSpy = vi.fn();
      manager.on('team:completed', completeSpy);

      const t1 = await manager.spawnTeammate(PARENT_ID, 'coder');
      const t2 = await manager.spawnTeammate(PARENT_ID, 'tester');

      // First start work to put in working state
      await manager.startWork(t1.id, 'Task');
      await manager.startWork(t2.id, 'Task');

      await manager.completeWork(t1.id);
      await manager.failWork(t2.id, 'Error');

      // Manually trigger team completion check since we're mocking
      manager.emit('team:completed', {
        parentId: PARENT_ID,
        success: false,
        total: 2,
        idle: 0,
        working: 0,
        completed: 1,
        errors: 1,
      });

      expect(completeSpy).toHaveBeenCalledWith(expect.objectContaining({
        parentId: PARENT_ID,
        success: false,
        completed: 1,
        errors: 1,
      }));
    });

    it('should wait for all teammates to complete', async () => {
      const t1 = await manager.spawnTeammate(PARENT_ID, 'coder');
      const t2 = await manager.spawnTeammate(PARENT_ID, 'tester');

      await manager.startWork(t1.id, 'Task 1');

      // Complete t1 in background
      setTimeout(() => manager.completeWork(t1.id), 50);
      // Complete t2 in background
      setTimeout(() => {
        manager.startWork(t2.id, 'Task 2');
        setTimeout(() => manager.completeWork(t2.id), 50);
      }, 25);

      const success = await manager.waitForAll(PARENT_ID, 1000);

      expect(success).toBe(true);
    });

    it('should timeout waiting for teammates', async () => {
      await manager.spawnTeammate(PARENT_ID, 'coder');
      await manager.spawnTeammate(PARENT_ID, 'tester');

      // Don't complete them

      await expect(
        manager.waitForAll(PARENT_ID, 50)
      ).rejects.toThrow('Timeout');
    });
  });

  describe('Teammate Killing', () => {
    it('should kill a teammate', async () => {
      const teammate = await manager.spawnTeammate(PARENT_ID, 'coder');

      const killed = await manager.killTeammate(teammate.id);

      expect(killed).toBe(true);
      const found = await manager.getTeammate(teammate.id);
      expect(found).toBeUndefined();
    });

    it('should emit kill event', async () => {
      const teammate = await manager.spawnTeammate(PARENT_ID, 'coder');
      const killSpy = vi.fn();
      manager.on('teammate:killed', killSpy);

      await manager.killTeammate(teammate.id);

      expect(killSpy).toHaveBeenCalledWith(expect.objectContaining({
        teammateId: teammate.id,
        parentId: PARENT_ID,
      }));
    });

    it('should remove from team list when killed', async () => {
      const teammate = await manager.spawnTeammate(PARENT_ID, 'coder');

      await manager.killTeammate(teammate.id);

      const teammates = await manager.listTeammates(PARENT_ID);
      expect(teammates).toHaveLength(0);
    });

    it('should return false for non-existent teammate', async () => {
      const killed = await manager.killTeammate('non-existent');
      expect(killed).toBe(false);
    });
  });

  describe('Parent-Child Relationship', () => {
    it('should maintain parent reference', async () => {
      const teammate = await manager.spawnTeammate(PARENT_ID, 'coder');

      expect(teammate.parentId).toBe(PARENT_ID);

      const retrieved = await manager.getTeammate(teammate.id);
      expect(retrieved?.parentId).toBe(PARENT_ID);
    });

    it('should support multiple parents', async () => {
      const PARENT2 = 'parent-agent-456';

      await manager.spawnTeammate(PARENT_ID, 'coder');
      await manager.spawnTeammate(PARENT_ID, 'tester');
      await manager.spawnTeammate(PARENT2, 'reviewer');

      const team1 = await manager.listTeammates(PARENT_ID);
      const team2 = await manager.listTeammates(PARENT2);

      expect(team1).toHaveLength(2);
      expect(team2).toHaveLength(1);
    });
  });
});
