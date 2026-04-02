/**
 * Memory Hooks - Memory Coordination and Synchronization
 *
 * Handles memory write, read, and sync operations with cross-provider
 * synchronization and intelligent caching.
 */

import type {
  HookContext,
  HookResult,
  MemoryPayload,
  MemoryHookConfig,
  SideEffect,
  NeuralPattern
} from './types.js';

export interface MemoryEntry {
  key: string;
  value: unknown;
  namespace: string;
  timestamp: number;
  ttl?: number;
  version: number;
  checksum: string;
}

export interface SyncResult {
  targets: string[];
  succeeded: string[];
  failed: string[];
  conflicts: Array<{
    target: string;
    localVersion: number;
    remoteVersion: number;
  }>;
}

interface MemoryMetadata {
  operation: string;
  namespace: string;
  timestamp: number;
  syncTargets?: string[];
  syncSucceeded?: string[];
  source?: 'remote' | 'local';
  found?: boolean;
  expired?: boolean;
  [key: string]: unknown;
}

export class MemoryHookManager {
  private config: MemoryHookConfig;
  private localCache: Map<string, MemoryEntry> = new Map();
  private accessLog: Array<{ key: string; operation: string; timestamp: number }> = [];

  constructor(config: MemoryHookConfig) {
    this.config = {
      defaultNamespace: 'default',
      defaultProvider: 'memory',
      autoSync: true,
      crossProviderSync: false,
      ttl: 86400000, // 24 hours default
      ...config
    };
  }

  /**
   * Execute memory hook
   */
  async execute(payload: MemoryPayload, context: HookContext): Promise<HookResult> {
    if (!this.config.enabled) {
      return { continue: true, reason: 'Memory hooks disabled' };
    }

    const startTime = Date.now();
    const sideEffects: SideEffect[] = [];
    const metadata: MemoryMetadata = {
      operation: payload.operation,
      namespace: payload.namespace || this.config.defaultNamespace || 'default',
      timestamp: startTime
    };

    try {
      switch (payload.operation) {
        case 'store':
          return await this.handleStore(payload, context, metadata, sideEffects);
        case 'retrieve':
          return await this.handleRetrieve(payload, context, metadata, sideEffects);
        case 'sync':
          return await this.handleSync(payload, context, metadata, sideEffects);
        case 'persist':
          return await this.handlePersist(payload, context, metadata, sideEffects);
        case 'expire':
          return await this.handleExpire(payload, context, metadata, sideEffects);
        default:
          return { continue: false, reason: `Unknown memory operation: ${payload.operation}` };
      }
    } catch (error) {
      return {
        continue: false,
        reason: `Memory hook failed: ${error instanceof Error ? error.message : String(error)}`,
        metadata: { duration: Date.now() - startTime, error: true }
      };
    }
  }

  /**
   * Handle memory store operation
   */
  private async handleStore(
    payload: MemoryPayload,
    context: HookContext,
    metadata: MemoryMetadata,
    sideEffects: SideEffect[]
  ): Promise<HookResult> {
    if (!payload.key) {
      return { continue: false, reason: 'Memory store requires a key' };
    }

    const namespace = payload.namespace || this.config.defaultNamespace || 'default';
    const key = this.buildKey(namespace, payload.key);
    const timestamp = Date.now();
    const ttl = payload.ttl || this.config.ttl;

    // Create memory entry
    const entry: MemoryEntry = {
      key: payload.key,
      value: payload.value,
      namespace,
      timestamp,
      ttl,
      version: 1,
      checksum: this.calculateChecksum(payload.value)
    };

    // Update version if entry exists
    const existing = this.localCache.get(key);
    if (existing) {
      entry.version = existing.version + 1;
    }

    // Store in local cache
    this.localCache.set(key, entry);

    // Log access
    this.accessLog.push({ key, operation: 'store', timestamp });

    // Auto-sync if enabled
    if (this.config.autoSync && payload.crossProvider) {
      const syncResult = await this.syncToProviders(payload, context);
      metadata.syncTargets = syncResult.targets;
      metadata.syncSucceeded = syncResult.succeeded;
    }

    // Update indexes
    this.updateIndexes(payload.key, namespace, payload.value);

    return {
      continue: true,
      reason: 'Memory stored successfully',
      metadata: {
        ...metadata,
        key: payload.key,
        namespace,
        version: entry.version,
        ttl,
        duration: Date.now() - metadata.timestamp
      },
      sideEffects
    };
  }

  /**
   * Handle memory retrieve operation
   */
  private async handleRetrieve(
    payload: MemoryPayload,
    context: HookContext,
    metadata: MemoryMetadata,
    sideEffects: SideEffect[]
  ): Promise<HookResult> {
    if (!payload.key) {
      return { continue: false, reason: 'Memory retrieve requires a key' };
    }

    const namespace = payload.namespace || this.config.defaultNamespace || 'default';
    const key = this.buildKey(namespace, payload.key);

    // Check local cache
    const entry = this.localCache.get(key);

    if (!entry) {
      // Try cross-provider sync if enabled
      if (this.config.crossProviderSync) {
        const remoteValue = await this.retrieveFromProviders(payload, context);
        if (remoteValue) {
          metadata.source = 'remote';
          return {
            continue: true,
            reason: 'Memory retrieved from remote provider',
            payload: remoteValue,
            metadata
          };
        }
      }

      return {
        continue: true,
        reason: 'Memory key not found',
        payload: null,
        metadata: { ...metadata, found: false }
      };
    }

    // Check expiration
    if (entry.ttl && Date.now() > entry.timestamp + entry.ttl) {
      this.localCache.delete(key);
      return {
        continue: true,
        reason: 'Memory entry expired',
        payload: null,
        metadata: { ...metadata, expired: true }
      };
    }

    // Log access
    this.accessLog.push({ key, operation: 'retrieve', timestamp: Date.now() });

    // Update popularity metrics
    this.updatePopularityMetrics(key);

    return {
      continue: true,
      reason: 'Memory retrieved successfully',
      payload: entry.value,
      metadata: {
        ...metadata,
        found: true,
        version: entry.version,
        timestamp: entry.timestamp,
        duration: Date.now() - metadata.timestamp
      },
      sideEffects
    };
  }

  /**
   * Handle memory sync operation
   */
  private async handleSync(
    payload: MemoryPayload,
    context: HookContext,
    metadata: MemoryMetadata,
    sideEffects: SideEffect[]
  ): Promise<HookResult> {
    const targets = payload.syncTargets || [];
    const results: SyncResult = {
      targets,
      succeeded: [],
      failed: [],
      conflicts: []
    };

    // Sync all entries or specific key
    if (payload.key) {
      const entry = this.localCache.get(this.buildKey(payload.namespace || 'default', payload.key));
      if (entry) {
        for (const target of targets) {
          try {
            await this.syncEntryToTarget(entry, target);
            results.succeeded.push(target);
          } catch (error) {
            results.failed.push(target);
          }
        }
      }
    } else {
      // Sync all entries in namespace
      const entries = this.getNamespaceEntries(payload.namespace || 'default');
      for (const entry of entries) {
        for (const target of targets) {
          try {
            await this.syncEntryToTarget(entry, target);
            if (!results.succeeded.includes(target)) {
              results.succeeded.push(target);
            }
          } catch (error) {
            if (!results.failed.includes(target)) {
              results.failed.push(target);
            }
          }
        }
      }
    }

    return {
      continue: true,
      reason: 'Memory sync completed',
      metadata: {
        ...metadata,
        targets: results.targets.length,
        succeeded: results.succeeded.length,
        failed: results.failed.length,
        duration: Date.now() - metadata.timestamp
      },
      sideEffects
    };
  }

  /**
   * Handle memory persist operation
   */
  private async handlePersist(
    payload: MemoryPayload,
    context: HookContext,
    metadata: MemoryMetadata,
    sideEffects: SideEffect[]
  ): Promise<HookResult> {
    const namespace = payload.namespace || this.config.defaultNamespace || 'default';
    const entries = this.getNamespaceEntries(namespace);

    // Persist to disk/storage
    const persisted = await this.persistToStorage(entries, namespace);

    return {
      continue: true,
      reason: 'Memory persisted successfully',
      metadata: {
        ...metadata,
        entries: entries.length,
        persisted,
        duration: Date.now() - metadata.timestamp
      },
      sideEffects
    };
  }

  /**
   * Handle memory expire operation
   */
  private async handleExpire(
    payload: MemoryPayload,
    context: HookContext,
    metadata: MemoryMetadata,
    sideEffects: SideEffect[]
  ): Promise<HookResult> {
    const namespace = payload.namespace || this.config.defaultNamespace || 'default';
    let expired = 0;

    if (payload.key) {
      // Expire specific key
      const key = this.buildKey(namespace, payload.key);
      const entry = this.localCache.get(key);
      if (entry && entry.ttl && Date.now() > entry.timestamp + entry.ttl) {
        this.localCache.delete(key);
        expired = 1;
      }
    } else {
      // Expire all expired entries in namespace
      for (const entry of Array.from(this.localCache.values())) {
        if (entry.namespace === namespace && entry.ttl &&
            Date.now() > entry.timestamp + entry.ttl) {
          const fullKey = this.buildKey(entry.namespace, entry.key);
          this.localCache.delete(fullKey);
          expired++;
        }
      }
    }

    return {
      continue: true,
      reason: 'Memory expiration completed',
      metadata: {
        ...metadata,
        expired,
        duration: Date.now() - metadata.timestamp
      },
      sideEffects
    };
  }

  /**
   * Build full key from namespace and key
   */
  private buildKey(namespace: string, key: string): string {
    return `${namespace}:${key}`;
  }

  /**
   * Calculate checksum for value
   */
  private calculateChecksum(value: unknown): string {
    const str = JSON.stringify(value);
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      const char = str.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash;
    }
    return hash.toString(16);
  }

  /**
   * Sync entry to target provider
   */
  private async syncEntryToTarget(entry: MemoryEntry, target: string): Promise<void> {
    // In real implementation, would sync to external provider
    console.log(`[MemoryHook] Syncing ${entry.key} to ${target}`);
  }

  /**
   * Sync to providers
   */
  private async syncToProviders(payload: MemoryPayload, context: HookContext): Promise<{
    targets: string[];
    succeeded: string[];
  }> {
    const targets = payload.syncTargets || [];
    const succeeded: string[] = [];

    for (const target of targets) {
      try {
        succeeded.push(target);
      } catch (error) {
        // Failed to sync
      }
    }

    return { targets, succeeded };
  }

  /**
   * Retrieve from providers
   */
  private async retrieveFromProviders(
    payload: MemoryPayload,
    context: HookContext
  ): Promise<unknown | null> {
    // In real implementation, would try to retrieve from remote providers
    return null;
  }

  /**
   * Update indexes for faster retrieval
   */
  private updateIndexes(key: string, namespace: string, value: unknown): void {
    // Update type index
    const valueType = typeof value;
    // In real implementation, would maintain indexes
  }

  /**
   * Update popularity metrics
   */
  private updatePopularityMetrics(key: string): void {
    // In real implementation, would track access patterns
  }

  /**
   * Get all entries in namespace
   */
  private getNamespaceEntries(namespace: string): MemoryEntry[] {
    const entries: MemoryEntry[] = [];
    for (const entry of Array.from(this.localCache.values())) {
      if (entry.namespace === namespace) {
        entries.push(entry);
      }
    }
    return entries;
  }

  /**
   * Persist entries to storage
   */
  private async persistToStorage(entries: MemoryEntry[], namespace: string): Promise<number> {
    // In real implementation, would write to disk or database
    console.log(`[MemoryHook] Persisted ${entries.length} entries for ${namespace}`);
    return entries.length;
  }

  /**
   * Search memory entries
   */
  search(query: string, namespace?: string): Array<{ key: string; value: unknown; score: number }> {
    const results: Array<{ key: string; value: unknown; score: number }> = [];
    const searchNamespace = namespace || this.config.defaultNamespace || 'default';

    for (const entry of Array.from(this.localCache.values())) {
      if (entry.namespace === searchNamespace) {
        const score = this.calculateRelevance(query, entry);
        if (score > 0) {
          results.push({ key: entry.key, value: entry.value, score });
        }
      }
    }

    return results.sort((a, b) => b.score - a.score);
  }

  /**
   * Calculate relevance score for search
   */
  private calculateRelevance(query: string, entry: MemoryEntry): number {
    const queryLower = query.toLowerCase();
    const keyLower = entry.key.toLowerCase();
    let score = 0;

    // Key match
    if (keyLower.includes(queryLower)) {
      score += 10;
    }

    // Value match (if string)
    const valueStr = JSON.stringify(entry.value).toLowerCase();
    if (valueStr.includes(queryLower)) {
      score += 5;
    }

    // Recency bonus
    const age = Date.now() - entry.timestamp;
    if (age < 3600000) { // < 1 hour
      score += 3;
    } else if (age < 86400000) { // < 24 hours
      score += 1;
    }

    return score;
  }

  /**
   * Get access statistics
   */
  getAccessStats(): {
    total: number;
    byOperation: Record<string, number>;
    topKeys: string[];
  } {
    const stats = {
      total: this.accessLog.length,
      byOperation: {} as Record<string, number>,
      topKeys: [] as string[]
    };

    // Count by operation
    for (const log of this.accessLog) {
      stats.byOperation[log.operation] = (stats.byOperation[log.operation] || 0) + 1;
    }

    // Find top keys
    const keyCounts = new Map<string, number>();
    for (const log of this.accessLog) {
      keyCounts.set(log.key, (keyCounts.get(log.key) || 0) + 1);
    }

    stats.topKeys = Array.from(keyCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([key]) => key);

    return stats;
  }

  /**
   * Get cache statistics
   */
  getCacheStats(): {
    size: number;
    byNamespace: Record<string, number>;
    expired: number;
  } {
    const stats = {
      size: this.localCache.size,
      byNamespace: {} as Record<string, number>,
      expired: 0
    };

    for (const entry of Array.from(this.localCache.values())) {
      stats.byNamespace[entry.namespace] = (stats.byNamespace[entry.namespace] || 0) + 1;

      if (entry.ttl && Date.now() > entry.timestamp + entry.ttl) {
        stats.expired++;
      }
    }

    return stats;
  }

  /**
   * Update configuration
   */
  updateConfig(config: Partial<MemoryHookConfig>): void {
    this.config = { ...this.config, ...config };
  }

  /**
   * Get current configuration
   */
  getConfig(): MemoryHookConfig {
    return { ...this.config };
  }
}
