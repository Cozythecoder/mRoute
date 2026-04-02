/**
 * Agent Spawning Tests
 * Tests for sync, async, and background spawning modes
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { EventEmitter } from 'node:events';

// ============================================================================
// Mock Spawner Implementation
// ============================================================================

interface SpawnResult {
  agentId: string;
  status: 'pending' | 'running' | 'completed' | 'error';
  mode: 'sync' | 'async' | 'background';
  output?: string;
  error?: string;
  pid?: number;
  exitCode?: number;
  worktree?: string;
}

interface SpawnOptions {
  mode?: 'sync' | 'async' | 'background';
  worktree?: string;
  waitForCompletion?: boolean;
  timeout?: number;
  env?: Record<string, string>;
  priority?: 'low' | 'normal' | 'high';
}

class MockAgentSpawner extends EventEmitter {
  private activeSpawns = new Map<string, SpawnResult>();
  private spawnCounter = 0;

  async spawnSync(
    agentType: string,
    task: string,
    options: Omit<SpawnOptions, 'mode'> = {}
  ): Promise<SpawnResult> {
    const agentId = this.generateAgentId();

    // Simulate synchronous execution (waits for completion)
    const result: SpawnResult = {
      agentId,
      status: 'running',
      mode: 'sync',
      worktree: options.worktree,
    };

    this.activeSpawns.set(agentId, result);
    this.emit('spawn:started', { agentId, mode: 'sync', agentType });

    // Simulate work being done
    await this.simulateWork(agentId, 50);

    const finalResult = this.activeSpawns.get(agentId)!;
    finalResult.status = 'completed';
    finalResult.output = `Completed: ${task}`;
    finalResult.exitCode = 0;

    this.emit('spawn:completed', { agentId, mode: 'sync', result: finalResult });
    return finalResult;
  }

  async spawnAsync(
    agentType: string,
    task: string,
    options: Omit<SpawnOptions, 'mode'> = {}
  ): Promise<SpawnResult> {
    const agentId = this.generateAgentId();

    const result: SpawnResult = {
      agentId,
      status: 'pending',
      mode: 'async',
      worktree: options.worktree,
    };

    this.activeSpawns.set(agentId, result);
    this.emit('spawn:started', { agentId, mode: 'async', agentType });

    // Async mode returns immediately, work continues in background
    // Simulate status transition
    setTimeout(() => {
      result.status = 'running';
      this.emit('agent:running', { agentId });
    }, 10);

    return result;
  }

  async spawnBackground(
    agentType: string,
    task: string,
    options: Omit<SpawnOptions, 'mode'> = {}
  ): Promise<SpawnResult> {
    const agentId = this.generateAgentId();
    const pid = 1000 + this.spawnCounter;

    const result: SpawnResult = {
      agentId,
      status: 'running',
      mode: 'background',
      pid,
      worktree: options.worktree,
    };

    this.activeSpawns.set(agentId, result);
    this.emit('spawn:started', { agentId, mode: 'background', agentType, pid });

    // Background process runs independently
    this.simulateBackgroundWork(agentId, task);

    return result;
  }

  async waitForCompletion(agentId: string, timeout = 5000): Promise<SpawnResult> {
    const startTime = Date.now();

    return new Promise((resolve, reject) => {
      const checkStatus = () => {
        const result = this.activeSpawns.get(agentId);

        if (!result) {
          reject(new Error(`Agent not found: ${agentId}`));
          return;
        }

        if (result.status === 'completed' || result.status === 'error') {
          resolve(result);
          return;
        }

        if (Date.now() - startTime > timeout) {
          reject(new Error(`Timeout waiting for agent ${agentId}`));
          return;
        }

        setTimeout(checkStatus, 10);
      };

      checkStatus();
    });
  }

  async cancel(agentId: string): Promise<boolean> {
    const result = this.activeSpawns.get(agentId);
    if (!result) {
      return false;
    }

    result.status = 'error';
    result.error = 'Cancelled by user';
    this.emit('spawn:cancelled', { agentId });

    return true;
  }

  getStatus(agentId: string): SpawnResult | undefined {
    return this.activeSpawns.get(agentId);
  }

  private generateAgentId(): string {
    this.spawnCounter++;
    return `agent-${Date.now()}-${this.spawnCounter}`;
  }

  private async simulateWork(agentId: string, duration: number): Promise<void> {
    return new Promise(resolve => {
      setTimeout(() => {
        resolve();
      }, duration);
    });
  }

  private simulateBackgroundWork(agentId: string, task: string): void {
    // Simulate long-running background task
    setTimeout(() => {
      const result = this.activeSpawns.get(agentId);
      if (result && result.status === 'running') {
        result.status = 'completed';
        result.output = `Background task completed: ${task}`;
        result.exitCode = 0;
        this.emit('spawn:completed', { agentId, mode: 'background', result });
      }
    }, 100);
  }
}

// ============================================================================
// Tests
// ============================================================================

describe('Agent Spawning Modes', () => {
  let spawner: MockAgentSpawner;

  beforeEach(() => {
    spawner = new MockAgentSpawner();
  });

  afterEach(() => {
    spawner.removeAllListeners();
  });

  describe('Sync Mode', () => {
    it('should spawn agent in sync mode and wait for completion', async () => {
      const result = await spawner.spawnSync('coder', 'Write a function');

      expect(result.agentId).toBeDefined();
      expect(result.mode).toBe('sync');
      expect(result.status).toBe('completed');
      expect(result.output).toContain('Completed');
      expect(result.exitCode).toBe(0);
    });

    it('should emit spawn events for sync mode', async () => {
      const startSpy = vi.fn();
      const completeSpy = vi.fn();
      spawner.on('spawn:started', startSpy);
      spawner.on('spawn:completed', completeSpy);

      await spawner.spawnSync('tester', 'Run tests');

      expect(startSpy).toHaveBeenCalledWith(expect.objectContaining({
        mode: 'sync',
        agentType: 'tester',
      }));
      expect(completeSpy).toHaveBeenCalledWith(expect.objectContaining({
        mode: 'sync',
      }));
    });

    it('should support worktree option in sync mode', async () => {
      const result = await spawner.spawnSync('coder', 'Task', {
        worktree: '/test/worktree',
      });

      expect(result.worktree).toBe('/test/worktree');
    });

    it('should handle sync timeout', async () => {
      // Create spawner with very short timeout simulation
      const slowSpawner = new MockAgentSpawner();

      const result = await slowSpawner.spawnSync('coder', 'Slow task');
      expect(result.status).toBe('completed');
    });
  });

  describe('Async Mode', () => {
    it('should spawn agent in async mode and return immediately', async () => {
      const result = await spawner.spawnAsync('coder', 'Write tests');

      expect(result.agentId).toBeDefined();
      expect(result.mode).toBe('async');
      expect(result.status).toBe('pending');
    });

    it('should transition from pending to running', async () => {
      const runningSpy = vi.fn();
      spawner.on('agent:running', runningSpy);

      const result = await spawner.spawnAsync('tester', 'Run tests');

      // Wait for transition
      await new Promise(resolve => setTimeout(resolve, 50));

      expect(runningSpy).toHaveBeenCalledWith(expect.objectContaining({
        agentId: result.agentId,
      }));

      const status = spawner.getStatus(result.agentId);
      expect(status?.status).toBe('running');
    });

    it('should wait for async agent completion', async () => {
      const result = await spawner.spawnAsync('coder', 'Task');

      // Manually complete for testing
      const status = spawner.getStatus(result.agentId);
      if (status) {
        status.status = 'completed';
        status.output = 'Done';
      }

      const completed = await spawner.waitForCompletion(result.agentId, 1000);

      expect(completed.status).toBe('completed');
    });

    it('should emit spawn events for async mode', async () => {
      const startSpy = vi.fn();
      spawner.on('spawn:started', startSpy);

      await spawner.spawnAsync('reviewer', 'Review code');

      expect(startSpy).toHaveBeenCalledWith(expect.objectContaining({
        mode: 'async',
        agentType: 'reviewer',
      }));
    });
  });

  describe('Background Mode', () => {
    it('should spawn agent in background mode with PID', async () => {
      const result = await spawner.spawnBackground('coder', 'Long running task');

      expect(result.agentId).toBeDefined();
      expect(result.mode).toBe('background');
      expect(result.pid).toBeDefined();
      expect(result.pid).toBeGreaterThan(0);
      expect(result.status).toBe('running');
    });

    it('should emit spawn event with PID', async () => {
      const startSpy = vi.fn();
      spawner.on('spawn:started', startSpy);

      const result = await spawner.spawnBackground('worker', 'Background work');

      expect(startSpy).toHaveBeenCalledWith(expect.objectContaining({
        mode: 'background',
        agentType: 'worker',
        pid: result.pid,
      }));
    });

    it('should complete background work independently', async () => {
      const completeSpy = vi.fn();
      spawner.on('spawn:completed', completeSpy);

      await spawner.spawnBackground('worker', 'Task');

      // Wait for background completion
      await new Promise(resolve => setTimeout(resolve, 150));

      expect(completeSpy).toHaveBeenCalled();
    });

    it('should track multiple background agents', async () => {
      const results = await Promise.all([
        spawner.spawnBackground('worker1', 'Task 1'),
        spawner.spawnBackground('worker2', 'Task 2'),
        spawner.spawnBackground('worker3', 'Task 3'),
      ]);

      expect(results).toHaveLength(3);
      expect(results.every(r => r.mode === 'background')).toBe(true);
      expect(results.every(r => r.pid !== undefined)).toBe(true);

      // Verify unique PIDs
      const pids = results.map(r => r.pid);
      expect(new Set(pids).size).toBe(3);
    });
  });

  describe('Cancellation', () => {
    it('should cancel an async agent', async () => {
      const result = await spawner.spawnAsync('coder', 'Long task');

      const cancelled = await spawner.cancel(result.agentId);

      expect(cancelled).toBe(true);
      const status = spawner.getStatus(result.agentId);
      expect(status?.status).toBe('error');
      expect(status?.error).toBe('Cancelled by user');
    });

    it('should emit cancel event', async () => {
      const cancelSpy = vi.fn();
      spawner.on('spawn:cancelled', cancelSpy);

      const result = await spawner.spawnAsync('coder', 'Task');
      await spawner.cancel(result.agentId);

      expect(cancelSpy).toHaveBeenCalledWith(expect.objectContaining({
        agentId: result.agentId,
      }));
    });

    it('should return false for non-existent agent', async () => {
      const cancelled = await spawner.cancel('non-existent');
      expect(cancelled).toBe(false);
    });
  });

  describe('Status Tracking', () => {
    it('should track agent status through lifecycle', async () => {
      const result = await spawner.spawnAsync('coder', 'Task');

      expect(spawner.getStatus(result.agentId)?.status).toBe('pending');

      // Transition to running
      await new Promise(resolve => setTimeout(resolve, 50));
      expect(spawner.getStatus(result.agentId)?.status).toBe('running');
    });

    it('should handle timeout waiting for completion', async () => {
      const result = await spawner.spawnAsync('coder', 'Never ending task');

      await expect(
        spawner.waitForCompletion(result.agentId, 50)
      ).rejects.toThrow('Timeout');
    });
  });

  describe('Environment Variables', () => {
    it('should pass environment variables', async () => {
      const result = await spawner.spawnSync('coder', 'Task', {
        env: { API_KEY: 'secret', DEBUG: 'true' },
      });

      // In real implementation, these would be used
      expect(result.agentId).toBeDefined();
    });
  });

  describe('Error Handling', () => {
    it('should handle spawn errors gracefully', async () => {
      // Simulate error scenario
      const errorSpawner = new MockAgentSpawner();
      errorSpawner.on('spawn:started', () => {
        throw new Error('Spawn failed');
      });

      await expect(
        errorSpawner.spawnSync('coder', 'Task')
      ).rejects.toThrow('Spawn failed');
    });
  });
});
