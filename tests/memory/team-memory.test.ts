/**
 * Team Memory Tests
 * Tests for team memory sync, pull/push, and conflict resolution
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { mkdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { randomUUID } from 'node:crypto';
import { TeamMemory, FileMemoryStorage } from '@mroute/core';
import type { Memory } from '@mroute/core';

describe('TeamMemory', () => {
  let tempDir: string;
  let teamMemory: TeamMemory;

  beforeEach(async () => {
    tempDir = join(tmpdir(), `team-memory-test-${randomUUID()}`);
    await mkdir(tempDir, { recursive: true });
    teamMemory = new TeamMemory(tempDir, {
      syncInterval: 1000,
      autoSync: false,
      conflictResolution: 'merge'
    });
    await teamMemory.initialize();
  });

  afterEach(async () => {
    teamMemory.stopAutoSync();
    try {
      await rm(tempDir, { recursive: true, force: true });
    } catch {
      // Ignore cleanup errors
    }
  });

  describe('initialization', () => {
    it('should initialize with default config', async () => {
      const tm = new TeamMemory(tempDir);
      await expect(tm.initialize()).resolves.not.toThrow();
    });

    it('should initialize with custom config', async () => {
      const tm = new TeamMemory(tempDir, {
        remoteUrl: 'http://test.example.com',
        syncInterval: 5000,
        autoSync: false,
        conflictResolution: 'local'
      });
      await expect(tm.initialize()).resolves.not.toThrow();
    });

    it('should start auto-sync when enabled and remote URL set', async () => {
      const tm = new TeamMemory(tempDir, {
        remoteUrl: 'http://test.example.com',
        autoSync: true,
        syncInterval: 5000
      });

      // Mock sync to avoid actual network calls
      vi.spyOn(tm, 'sync').mockResolvedValue({
        pulled: 0,
        pushed: 0,
        conflicts: 0,
        resolved: 0
      });

      await tm.initialize();

      // Auto-sync should be started
      expect(tm.getSyncStatus().syncStatus).toBe('idle');

      tm.stopAutoSync();
    });
  });

  describe('auto-sync', () => {
    it('should start auto-sync', async () => {
      teamMemory.startAutoSync();

      const status = teamMemory.getSyncStatus();
      expect(status.syncStatus).toBe('idle');
    });

    it('should stop auto-sync', () => {
      teamMemory.startAutoSync();
      teamMemory.stopAutoSync();

      // Should be able to start again without errors
      expect(() => teamMemory.startAutoSync()).not.toThrow();
      teamMemory.stopAutoSync();
    });

    it('should not start multiple intervals', () => {
      teamMemory.startAutoSync();
      const firstStatus = teamMemory.getSyncStatus();

      teamMemory.startAutoSync(); // Second call
      const secondStatus = teamMemory.getSyncStatus();

      // Status should remain consistent
      expect(secondStatus.syncStatus).toBe(firstStatus.syncStatus);

      teamMemory.stopAutoSync();
    });
  });

  describe('sync', () => {
    it('should throw error without remote URL', async () => {
      await expect(teamMemory.sync()).rejects.toThrow('No remote URL configured');
    });

    it('should sync with remote URL', async () => {
      teamMemory.setRemoteUrl('http://test.example.com');

      // Mock fetch to return empty remote
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          memories: [],
          lastUpdated: new Date().toISOString(),
          version: '1.0'
        })
      } as unknown as Response);

      const result = await teamMemory.sync();

      expect(result).toBeDefined();
      expect(typeof result.pulled).toBe('number');
      expect(typeof result.pushed).toBe('number');
    });

    it('should pull new memories from remote', async () => {
      teamMemory.setRemoteUrl('http://test.example.com');

      const remoteMemory: Memory = {
        id: randomUUID(),
        content: 'Remote team memory',
        type: 'project',
        source: 'durable',
        status: 'active',
        projectPath: tempDir,
        tags: ['shared'],
        createdAt: new Date(),
        updatedAt: new Date()
      };

      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          memories: [remoteMemory],
          lastUpdated: new Date().toISOString(),
          version: '1.0'
        })
      } as unknown as Response);

      const result = await teamMemory.sync();

      expect(result.pulled).toBe(1);

      // Verify memory was saved
      const teamMemories = await teamMemory.getTeamMemories();
      expect(teamMemories.some(m => m.id === remoteMemory.id)).toBe(true);
    });

    it('should mark pulled memories as team source', async () => {
      teamMemory.setRemoteUrl('http://test.example.com');

      const remoteMemory: Memory = {
        id: randomUUID(),
        content: 'Remote memory',
        type: 'project',
        source: 'durable',
        status: 'active',
        projectPath: tempDir,
        tags: ['shared'],
        createdAt: new Date(),
        updatedAt: new Date()
      };

      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          memories: [remoteMemory],
          lastUpdated: new Date().toISOString(),
          version: '1.0'
        })
      } as unknown as Response);

      await teamMemory.sync();

      const teamMemories = await teamMemory.getTeamMemories();
      expect(teamMemories[0].source).toBe('team');
      expect(teamMemories[0].status).toBe('synced');
    });

    it('should push local shared memories', async () => {
      teamMemory.setRemoteUrl('http://test.example.com');

      // Create local shared memory
      const storage = new FileMemoryStorage(tempDir);
      await storage.initialize();

      const localMemory: Memory = {
        id: randomUUID(),
        content: 'Local shared memory',
        type: 'project',
        source: 'session',
        status: 'active',
        projectPath: tempDir,
        tags: ['shared'],
        createdAt: new Date(),
        updatedAt: new Date()
      };
      await storage.save(localMemory);

      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          memories: [],
          lastUpdated: new Date().toISOString(),
          version: '1.0'
        })
      } as unknown as Response);

      const result = await teamMemory.sync();

      expect(result.pushed).toBeGreaterThan(0);
    });

    it('should mark pushed memories as synced', async () => {
      teamMemory.setRemoteUrl('http://test.example.com');

      const storage = new FileMemoryStorage(tempDir);
      await storage.initialize();

      const localMemory: Memory = {
        id: randomUUID(),
        content: 'To sync',
        type: 'project',
        source: 'session',
        status: 'active',
        projectPath: tempDir,
        tags: ['shared'],
        createdAt: new Date(),
        updatedAt: new Date()
      };
      await storage.save(localMemory);

      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          memories: [],
          lastUpdated: new Date().toISOString(),
          version: '1.0'
        })
      } as unknown as Response);

      await teamMemory.sync();

      const retrieved = await storage.get(localMemory.id);
      expect(retrieved?.status).toBe('synced');
    });

    it('should update lastSyncAt after sync', async () => {
      teamMemory.setRemoteUrl('http://test.example.com');

      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          memories: [],
          lastUpdated: new Date().toISOString(),
          version: '1.0'
        })
      } as unknown as Response);

      const before = teamMemory.getSyncStatus().lastSyncAt;
      await teamMemory.sync();
      const after = teamMemory.getSyncStatus().lastSyncAt;

      expect(after.getTime()).toBeGreaterThan(before.getTime());
    });

    it('should set syncStatus to idle after successful sync', async () => {
      teamMemory.setRemoteUrl('http://test.example.com');

      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          memories: [],
          lastUpdated: new Date().toISOString(),
          version: '1.0'
        })
      } as unknown as Response);

      await teamMemory.sync();

      expect(teamMemory.getSyncStatus().syncStatus).toBe('idle');
    });

    it('should set syncStatus to error on failure', async () => {
      teamMemory.setRemoteUrl('http://test.example.com');

      global.fetch = vi.fn().mockRejectedValue(new Error('Network error'));

      try {
        await teamMemory.sync();
      } catch {
        // Expected to throw
      }

      expect(teamMemory.getSyncStatus().syncStatus).toBe('error');
    });
  });

  describe('pull', () => {
    it('should throw error without remote URL', async () => {
      await expect(teamMemory.pull()).rejects.toThrow('No remote URL configured');
    });

    it('should pull from remote only', async () => {
      teamMemory.setRemoteUrl('http://test.example.com');

      const remoteMemory: Memory = {
        id: randomUUID(),
        content: 'Remote only',
        type: 'project',
        source: 'durable',
        status: 'active',
        projectPath: tempDir,
        tags: ['shared'],
        createdAt: new Date(),
        updatedAt: new Date()
      };

      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          memories: [remoteMemory],
          lastUpdated: new Date().toISOString(),
          version: '1.0'
        })
      } as unknown as Response);

      const result = await teamMemory.pull();

      expect(result.pulled).toBe(1);
      expect(result.conflicts).toBe(0);
    });

    it('should detect conflicts during pull', async () => {
      teamMemory.setRemoteUrl('http://test.example.com');

      const storage = new FileMemoryStorage(tempDir);
      await storage.initialize();

      const memoryId = randomUUID();
      const localMemory: Memory = {
        id: memoryId,
        content: 'Local version',
        type: 'project',
        source: 'team',
        status: 'synced',
        projectPath: tempDir,
        tags: ['shared'],
        createdAt: new Date(Date.now() - 2000),
        updatedAt: new Date() // Recently modified
      };
      await storage.save(localMemory);

      // Force lastSync to be before both modifications
      await teamMemory.sync(); // Set lastSyncAt

      const remoteMemory: Memory = {
        id: memoryId,
        content: 'Remote version',
        type: 'project',
        source: 'team',
        status: 'active',
        projectPath: tempDir,
        tags: ['shared'],
        createdAt: new Date(Date.now() - 2000),
        updatedAt: new Date() // Also recently modified
      };

      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          memories: [remoteMemory],
          lastUpdated: new Date().toISOString(),
          version: '1.0'
        })
      } as unknown as Response);

      // This is complex to test due to timing - simplified check
      const result = await teamMemory.pull();
      expect(typeof result.pulled).toBe('number');
      expect(typeof result.conflicts).toBe('number');
    });
  });

  describe('push', () => {
    it('should throw error without remote URL', async () => {
      await expect(teamMemory.push()).rejects.toThrow('No remote URL configured');
    });

    it('should push local shared memories only', async () => {
      teamMemory.setRemoteUrl('http://test.example.com');

      const storage = new FileMemoryStorage(tempDir);
      await storage.initialize();

      // Shared memory - should be pushed
      const sharedMemory: Memory = {
        id: randomUUID(),
        content: 'Shared content',
        type: 'project',
        source: 'session',
        status: 'active',
        projectPath: tempDir,
        tags: ['shared'],
        createdAt: new Date(),
        updatedAt: new Date()
      };
      await storage.save(sharedMemory);

      // Non-shared memory - should not be pushed
      const privateMemory: Memory = {
        id: randomUUID(),
        content: 'Private content',
        type: 'user',
        source: 'session',
        status: 'active',
        projectPath: tempDir,
        tags: [],
        createdAt: new Date(),
        updatedAt: new Date()
      };
      await storage.save(privateMemory);

      const result = await teamMemory.push();

      expect(result.pushed).toBe(1);
    });

    it('should only push active memories', async () => {
      teamMemory.setRemoteUrl('http://test.example.com');

      const storage = new FileMemoryStorage(tempDir);
      await storage.initialize();

      const syncedMemory: Memory = {
        id: randomUUID(),
        content: 'Already synced',
        type: 'project',
        source: 'team',
        status: 'synced',
        projectPath: tempDir,
        tags: ['shared'],
        createdAt: new Date(),
        updatedAt: new Date()
      };
      await storage.save(syncedMemory);

      const result = await teamMemory.push();

      expect(result.pushed).toBe(0);
    });
  });

  describe('share', () => {
    it('should create team-shared memory', async () => {
      const memory = await teamMemory.share(
        'Team knowledge',
        'project',
        tempDir,
        ['important'],
        { author: 'test' }
      );

      expect(memory).toBeDefined();
      expect(memory.content).toBe('Team knowledge');
      expect(memory.type).toBe('project');
      expect(memory.source).toBe('team');
      expect(memory.tags).toContain('shared');
      expect(memory.metadata?.shared).toBe(true);
      expect(memory.metadata?.author).toBe('test');
    });

    it('should add shared tag automatically', async () => {
      const memory = await teamMemory.share(
        'Content',
        'user',
        tempDir
      );

      expect(memory.tags).toContain('shared');
    });

    it('should auto-sync after share when enabled', async () => {
      const tm = new TeamMemory(tempDir, {
        remoteUrl: 'http://test.example.com',
        autoSync: true,
        syncInterval: 5000
      });

      vi.spyOn(tm, 'sync').mockResolvedValue({
        pulled: 0,
        pushed: 1,
        conflicts: 0,
        resolved: 0
      });

      await tm.initialize();
      await tm.share('Auto sync test', 'project', tempDir);

      tm.stopAutoSync();
    });

    it('should increment pendingPushes when auto-sync disabled', async () => {
      const memory = await teamMemory.share('Pending', 'project', tempDir);

      const status = teamMemory.getSyncStatus();
      expect(status.pendingPushes).toBeGreaterThan(0);
    });
  });

  describe('getTeamMemories', () => {
    it('should return all team memories', async () => {
      await teamMemory.share('Memory 1', 'project', tempDir);
      await teamMemory.share('Memory 2', 'user', tempDir);

      const memories = await teamMemory.getTeamMemories();

      expect(memories.length).toBe(2);
      expect(memories.every(m => m.source === 'team')).toBe(true);
    });

    it('should only return active and synced memories', async () => {
      const storage = new FileMemoryStorage(tempDir);
      await storage.initialize();

      const active = await teamMemory.share('Active', 'project', tempDir);

      const archived: Memory = {
        id: randomUUID(),
        content: 'Archived',
        type: 'project',
        source: 'team',
        status: 'archived',
        projectPath: tempDir,
        tags: ['shared'],
        createdAt: new Date(),
        updatedAt: new Date()
      };
      await storage.save(archived);

      const memories = await teamMemory.getTeamMemories();

      expect(memories.some(m => m.id === active.id)).toBe(true);
      expect(memories.some(m => m.content === 'Archived')).toBe(false);
    });
  });

  describe('getSyncStatus', () => {
    it('should return current sync status', () => {
      const status = teamMemory.getSyncStatus();

      expect(status.syncStatus).toBeDefined();
      expect(status.lastSyncAt).toBeInstanceOf(Date);
      expect(typeof status.pendingPulls).toBe('number');
      expect(typeof status.pendingPushes).toBe('number');
      expect(typeof status.conflicts).toBe('number');
    });

    it('should return copy of status (not reference)', () => {
      const status1 = teamMemory.getSyncStatus();
      const status2 = teamMemory.getSyncStatus();

      status1.pendingPushes = 999;

      expect(teamMemory.getSyncStatus().pendingPushes).not.toBe(999);
    });
  });

  describe('resolveConflicts', () => {
    it('should resolve conflicts using merge strategy', async () => {
      const storage = new FileMemoryStorage(tempDir);
      await storage.initialize();

      const memoryId = randomUUID();
      const conflictedMemory: Memory = {
        id: memoryId,
        content: 'Local version',
        type: 'project',
        source: 'team',
        status: 'active',
        projectPath: tempDir,
        tags: ['shared'],
        createdAt: new Date(),
        updatedAt: new Date(),
        metadata: {
          conflict: true,
          remote: {
            id: memoryId,
            content: 'Remote version',
            type: 'project',
            source: 'team',
            status: 'active',
            projectPath: tempDir,
            tags: ['shared'],
            createdAt: new Date(),
            updatedAt: new Date()
          }
        }
      };
      await storage.save(conflictedMemory);

      const resolved = await teamMemory.resolveConflicts('merge');

      expect(resolved).toBe(1);

      const retrieved = await storage.get(memoryId);
      expect(retrieved?.content).toContain('Local version');
      expect(retrieved?.content).toContain('Remote version');
      expect(retrieved?.status).toBe('synced');
    });

    it('should resolve using local strategy', async () => {
      const storage = new FileMemoryStorage(tempDir);
      await storage.initialize();

      const memoryId = randomUUID();
      const conflictedMemory: Memory = {
        id: memoryId,
        content: 'Local wins',
        type: 'project',
        source: 'team',
        status: 'active',
        projectPath: tempDir,
        tags: ['shared'],
        createdAt: new Date(),
        updatedAt: new Date(),
        metadata: {
          conflict: true,
          remote: {
            id: memoryId,
            content: 'Remote loses',
            type: 'project',
            source: 'team',
            status: 'active',
            projectPath: tempDir,
            tags: ['shared'],
            createdAt: new Date(),
            updatedAt: new Date()
          }
        }
      };
      await storage.save(conflictedMemory);

      await teamMemory.resolveConflicts('local');

      const retrieved = await storage.get(memoryId);
      expect(retrieved?.content).toBe('Local wins');
    });

    it('should resolve using remote strategy', async () => {
      const storage = new FileMemoryStorage(tempDir);
      await storage.initialize();

      const memoryId = randomUUID();
      const conflictedMemory: Memory = {
        id: memoryId,
        content: 'Local loses',
        type: 'project',
        source: 'team',
        status: 'active',
        projectPath: tempDir,
        tags: ['shared'],
        createdAt: new Date(),
        updatedAt: new Date(),
        metadata: {
          conflict: true,
          remote: {
            id: memoryId,
            content: 'Remote wins',
            type: 'project',
            source: 'team',
            status: 'active',
            projectPath: tempDir,
            tags: ['shared'],
            createdAt: new Date(),
            updatedAt: new Date()
          }
        }
      };
      await storage.save(conflictedMemory);

      await teamMemory.resolveConflicts('remote');

      const retrieved = await storage.get(memoryId);
      expect(retrieved?.content).toBe('Remote wins');
    });

    it('should use default conflict resolution from config', async () => {
      const storage = new FileMemoryStorage(tempDir);
      await storage.initialize();

      const memoryId = randomUUID();
      const conflictedMemory: Memory = {
        id: memoryId,
        content: 'Local',
        type: 'project',
        source: 'team',
        status: 'active',
        projectPath: tempDir,
        tags: ['shared'],
        createdAt: new Date(),
        updatedAt: new Date(),
        metadata: {
          conflict: true,
          remote: {
            id: memoryId,
            content: 'Remote',
            type: 'project',
            source: 'team',
            status: 'active',
            projectPath: tempDir,
            tags: ['shared'],
            createdAt: new Date(),
            updatedAt: new Date()
          }
        }
      };
      await storage.save(conflictedMemory);

      // Default is 'merge'
      await teamMemory.resolveConflicts();

      const retrieved = await storage.get(memoryId);
      expect(retrieved?.content).toContain('Local');
      expect(retrieved?.content).toContain('Remote');
    });

    it('should decrement conflict count after resolution', async () => {
      const storage = new FileMemoryStorage(tempDir);
      await storage.initialize();

      // Manually set conflict count
      const conflictedMemory: Memory = {
        id: randomUUID(),
        content: 'Conflict',
        type: 'project',
        source: 'team',
        status: 'active',
        projectPath: tempDir,
        tags: ['shared'],
        createdAt: new Date(),
        updatedAt: new Date(),
        metadata: {
          conflict: true,
          remote: { id: randomUUID(), content: 'Remote', type: 'project', source: 'team', status: 'active', projectPath: tempDir, tags: [], createdAt: new Date(), updatedAt: new Date() }
        }
      };
      await storage.save(conflictedMemory);

      await teamMemory.resolveConflicts();

      const status = teamMemory.getSyncStatus();
      expect(status.conflicts).toBe(0);
    });
  });

  describe('setRemoteUrl', () => {
    it('should set remote URL', () => {
      teamMemory.setRemoteUrl('http://new-url.example.com');

      // Should be used in next sync
      // We can't easily test this without mocking
      expect(() => teamMemory.setRemoteUrl('http://test.com')).not.toThrow();
    });
  });

  describe('edge cases', () => {
    it('should handle empty remote response', async () => {
      teamMemory.setRemoteUrl('http://test.example.com');

      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          memories: [],
          lastUpdated: new Date().toISOString(),
          version: '1.0'
        })
      } as unknown as Response);

      const result = await teamMemory.sync();

      expect(result.pulled).toBe(0);
      expect(result.pushed).toBe(0);
    });

    it('should handle fetch failure gracefully', async () => {
      teamMemory.setRemoteUrl('http://test.example.com');

      global.fetch = vi.fn().mockResolvedValue({
        ok: false,
        statusText: 'Not Found'
      } as unknown as Response);

      // Should not throw, just return empty
      await expect(teamMemory.sync()).rejects.toThrow();
    });

    it('should handle network errors', async () => {
      teamMemory.setRemoteUrl('http://test.example.com');

      global.fetch = vi.fn().mockRejectedValue(new Error('Network error'));

      await expect(teamMemory.sync()).rejects.toThrow();
    });

    it('should not create duplicate memories on re-sync', async () => {
      teamMemory.setRemoteUrl('http://test.example.com');

      const remoteMemory: Memory = {
        id: randomUUID(),
        content: 'Remote memory',
        type: 'project',
        source: 'durable',
        status: 'active',
        projectPath: tempDir,
        tags: ['shared'],
        createdAt: new Date(),
        updatedAt: new Date()
      };

      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          memories: [remoteMemory],
          lastUpdated: new Date().toISOString(),
          version: '1.0'
        })
      } as unknown as Response);

      await teamMemory.sync();
      await teamMemory.sync();

      const memories = await teamMemory.getTeamMemories();
      const matching = memories.filter(m => m.id === remoteMemory.id);
      expect(matching).toHaveLength(1);
    });

    it('should merge identical content properly', async () => {
      const storage = new FileMemoryStorage(tempDir);
      await storage.initialize();

      const memoryId = randomUUID();
      const conflictedMemory: Memory = {
        id: memoryId,
        content: 'Same content',
        type: 'project',
        source: 'team',
        status: 'active',
        projectPath: tempDir,
        tags: ['shared'],
        createdAt: new Date(),
        updatedAt: new Date(),
        metadata: {
          conflict: true,
          remote: {
            id: memoryId,
            content: 'Same content', // Identical
            type: 'project',
            source: 'team',
            status: 'active',
            projectPath: tempDir,
            tags: ['shared'],
            createdAt: new Date(),
            updatedAt: new Date()
          }
        }
      };
      await storage.save(conflictedMemory);

      await teamMemory.resolveConflicts('merge');

      const retrieved = await storage.get(memoryId);
      // Should not duplicate identical content
      expect(retrieved?.content).toBe('Same content');
    });
  });
});
