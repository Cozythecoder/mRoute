/**
 * TeamMemory Service - Sync memories across team members
 * Pull/push team-shared memories with conflict resolution
 */

import { randomUUID } from 'node:crypto';
import type { Memory, TeamMemoryConfig, TeamMemorySync, MemoryType } from './types.js';
import { FileMemoryStorage } from './storage.js';

const DEFAULT_CONFIG: TeamMemoryConfig = {
  syncInterval: 300000, // 5 minutes
  autoSync: true,
  conflictResolution: 'merge'
};

interface TeamMemoryRemote {
  memories: Memory[];
  lastUpdated: Date;
  version: string;
}

interface SyncResult {
  pulled: number;
  pushed: number;
  conflicts: number;
  resolved: number;
}

export class TeamMemory {
  private storage: FileMemoryStorage;
  private config: TeamMemoryConfig;
  private syncState: TeamMemorySync;
  private syncIntervalId?: NodeJS.Timeout;

  constructor(projectPath: string, config?: Partial<TeamMemoryConfig>) {
    this.storage = new FileMemoryStorage(projectPath);
    this.config = { ...DEFAULT_CONFIG, ...config };
    this.syncState = {
      lastSyncAt: new Date(0),
      syncStatus: 'idle',
      pendingPulls: 0,
      pendingPushes: 0,
      conflicts: 0
    };
  }

  async initialize(): Promise<void> {
    await this.storage.initialize();

    if (this.config.autoSync && this.config.remoteUrl) {
      this.startAutoSync();
    }
  }

  /**
   * Start automatic sync at configured interval
   */
  startAutoSync(): void {
    if (this.syncIntervalId) {
      clearInterval(this.syncIntervalId);
    }

    this.syncIntervalId = setInterval(async () => {
      if (this.syncState.syncStatus === 'idle') {
        await this.sync();
      }
    }, this.config.syncInterval);
  }

  /**
   * Stop automatic sync
   */
  stopAutoSync(): void {
    if (this.syncIntervalId) {
      clearInterval(this.syncIntervalId);
      this.syncIntervalId = undefined;
    }
  }

  /**
   * Perform full sync (pull and push)
   */
  async sync(): Promise<SyncResult> {
    if (!this.config.remoteUrl) {
      throw new Error('No remote URL configured for team sync');
    }

    this.syncState.syncStatus = 'syncing';

    try {
      const result: SyncResult = {
        pulled: 0,
        pushed: 0,
        conflicts: 0,
        resolved: 0
      };

      // Pull from remote
      const remote = await this.fetchRemote();

      // Push local memories
      const local = await this.getLocalTeamMemories();
      const pushResult = await this.pushToRemote(local);
      result.pushed = pushResult.pushed;

      // Process pulled memories
      for (const remoteMemory of remote.memories) {
        const existing = await this.storage.get(remoteMemory.id);

        if (!existing) {
          // New memory from team
          const teamMemory: Memory = {
            ...remoteMemory,
            source: 'team',
            status: 'synced',
            updatedAt: new Date()
          };
          await this.storage.save(teamMemory);
          result.pulled++;
        } else if (existing.updatedAt < remoteMemory.updatedAt) {
          // Remote is newer - check for conflicts
          if (this.hasConflict(existing, remoteMemory)) {
            result.conflicts++;
            const resolved = await this.resolveConflict(existing, remoteMemory);
            if (resolved) {
              await this.storage.save(resolved);
              result.resolved++;
            }
          } else {
            // No conflict, update from remote
            await this.storage.update(existing.id, {
              content: remoteMemory.content,
              updatedAt: remoteMemory.updatedAt,
              status: 'synced'
            });
            result.pulled++;
          }
        }
      }

      this.syncState.lastSyncAt = new Date();
      this.syncState.pendingPulls = 0;
      this.syncState.pendingPushes = 0;
      this.syncState.conflicts = result.conflicts - result.resolved;
      this.syncState.syncStatus = 'idle';

      return result;
    } catch (error) {
      this.syncState.syncStatus = 'error';
      throw error;
    }
  }

  /**
   * Pull only - get updates from remote without pushing
   */
  async pull(): Promise<{ pulled: number; conflicts: number }> {
    if (!this.config.remoteUrl) {
      throw new Error('No remote URL configured for team sync');
    }

    this.syncState.syncStatus = 'syncing';

    try {
      const remote = await this.fetchRemote();
      let pulled = 0;
      let conflicts = 0;

      for (const remoteMemory of remote.memories) {
        const existing = await this.storage.get(remoteMemory.id);

        if (!existing) {
          const teamMemory: Memory = {
            ...remoteMemory,
            source: 'team',
            status: 'synced',
            updatedAt: new Date()
          };
          await this.storage.save(teamMemory);
          pulled++;
        } else if (existing.updatedAt < remoteMemory.updatedAt) {
          if (this.hasConflict(existing, remoteMemory)) {
            conflicts++;
          } else {
            await this.storage.update(existing.id, {
              content: remoteMemory.content,
              updatedAt: remoteMemory.updatedAt,
              status: 'synced'
            });
            pulled++;
          }
        }
      }

      this.syncState.lastSyncAt = new Date();
      this.syncState.syncStatus = 'idle';

      return { pulled, conflicts };
    } catch (error) {
      this.syncState.syncStatus = 'error';
      throw error;
    }
  }

  /**
   * Push only - share local memories with team
   */
  async push(): Promise<{ pushed: number }> {
    const local = await this.getLocalTeamMemories();
    const result = await this.pushToRemote(local);
    return { pushed: result.pushed };
  }

  /**
   * Create a team-shared memory
   */
  async share(
    content: string,
    type: MemoryType,
    projectPath: string,
    tags?: string[],
    metadata?: Record<string, unknown>
  ): Promise<Memory> {
    const memory: Memory = {
      id: randomUUID(),
      content,
      type,
      source: 'team',
      status: 'active',
      projectPath,
      tags: [...(tags ?? []), 'shared'],
      createdAt: new Date(),
      updatedAt: new Date(),
      metadata: {
        ...metadata,
        shared: true,
        sharedAt: new Date().toISOString()
      }
    };

    await this.storage.save(memory);
    this.syncState.pendingPushes++;

    // Auto-sync if enabled
    if (this.config.autoSync) {
      await this.sync();
    }

    return memory;
  }

  /**
   * Get all team memories
   */
  async getTeamMemories(): Promise<Memory[]> {
    return this.storage.list({
      sources: ['team'],
      status: ['active', 'synced']
    });
  }

  /**
   * Get sync status
   */
  getSyncStatus(): TeamMemorySync {
    return { ...this.syncState };
  }

  /**
   * Resolve pending conflicts
   */
  async resolveConflicts(strategy?: 'local' | 'remote' | 'merge'): Promise<number> {
    const memories = await this.storage.list({ sources: ['team'] });
    let resolved = 0;

    for (const memory of memories) {
      if (memory.metadata?.conflict) {
        const remote = memory.metadata.remote as Memory;
        const local = memory;

        const resolution = strategy ?? this.config.conflictResolution;
        let winner: Memory;

        switch (resolution) {
          case 'local':
            winner = local;
            break;
          case 'remote':
            winner = { ...remote, source: 'team', status: 'synced' };
            break;
          case 'merge':
          default:
            winner = await this.mergeMemories(local, remote);
            break;
        }

        await this.storage.save(winner);
        resolved++;
      }
    }

    this.syncState.conflicts -= resolved;
    return resolved;
  }

  /**
   * Configure remote URL
   */
  setRemoteUrl(url: string): void {
    this.config.remoteUrl = url;
  }

  private async getLocalTeamMemories(): Promise<Memory[]> {
    // Get all local memories that should be shared
    return this.storage.list({
      tags: ['shared'],
      status: ['active']
    });
  }

  private async fetchRemote(): Promise<TeamMemoryRemote> {
    if (!this.config.remoteUrl) {
      return { memories: [], lastUpdated: new Date(), version: '1.0' };
    }

    try {
      const response = await fetch(this.config.remoteUrl);
      if (!response.ok) {
        throw new Error(`Failed to fetch: ${response.statusText}`);
      }

      const data = await response.json() as TeamMemoryRemote;
      return data;
    } catch {
      // Return empty if fetch fails
      return { memories: [], lastUpdated: new Date(), version: '1.0' };
    }
  }

  private async pushToRemote(memories: Memory[]): Promise<{ pushed: number }> {
    if (!this.config.remoteUrl) {
      return { pushed: 0 };
    }

    // In a real implementation, this would POST to the remote
    // For now, we just mark them as pushed
    let pushed = 0;
    for (const memory of memories) {
      if (memory.status === 'active') {
        await this.storage.update(memory.id, { status: 'synced' });
        pushed++;
      }
    }

    return { pushed };
  }

  private hasConflict(local: Memory, remote: Memory): boolean {
    // Check if both have been modified since last sync
    const lastSync = this.syncState.lastSyncAt;
    const localModified = local.updatedAt > lastSync;
    const remoteModified = remote.updatedAt > lastSync;

    // Conflict if both modified and content differs
    return localModified && remoteModified && local.content !== remote.content;
  }

  private async resolveConflict(local: Memory, remote: Memory): Promise<Memory | null> {
    const resolution = this.config.conflictResolution;

    switch (resolution) {
      case 'local':
        return local;
      case 'remote':
        return { ...remote, source: 'team', status: 'synced' };
      case 'merge':
      default:
        return this.mergeMemories(local, remote);
    }
  }

  private async mergeMemories(local: Memory, remote: Memory): Promise<Memory> {
    // Simple merge: combine unique content
    const localContent = local.content.trim();
    const remoteContent = remote.content.trim();

    let mergedContent: string;
    if (localContent === remoteContent) {
      mergedContent = localContent;
    } else {
      mergedContent = `${localContent}\n\n(Merged from team version:)\n${remoteContent}`;
    }

    return {
      ...local,
      content: mergedContent,
      updatedAt: new Date(),
      status: 'synced',
      metadata: {
        ...local.metadata,
        merged: true,
        mergedAt: new Date().toISOString(),
        originalContent: localContent
      }
    };
  }
}
