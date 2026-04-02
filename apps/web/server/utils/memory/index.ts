/**
 * Memory Service - Full-featured memory system with semantic search
 * Features: Embeddings, importance scoring, decay, consolidation, summarization
 */

import { join } from 'node:path';
import { homedir } from 'node:os';
import { mkdir, readFile, writeFile, unlink, readdir } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import Database from 'better-sqlite3';
import type {
  Memory,
  MemoryType,
  MemorySource,
  MemoryStatus,
  MemoryFilter,
  MemorySearchResult,
  MemoryStorage,
  MemoryExtraction
} from '@mroute/core';
import { EmbeddingService, createEmbeddingService } from './embeddings';

export interface MemoryServiceConfig {
  /** Maximum memories to keep active */
  maxActiveMemories: number;
  /** Maximum memories in archive */
  maxArchivedMemories: number;
  /** Enable automatic extraction */
  autoExtract: boolean;
  /** Confidence threshold for extraction */
  extractThreshold: number;
  /** Enable automatic summarization */
  autoSummarize: boolean;
  /** Days before archiving */
  archiveAfterDays: number;
  /** Importance decay rate per day (0-1) */
  decayRate: number;
  /** Consolidation threshold (similarity) */
  consolidationThreshold: number;
  /** Maximum memories to consolidate at once */
  consolidationBatchSize: number;
  /** Minimum importance to keep */
  minImportance: number;
  /** Enable semantic search */
  semanticSearch: boolean;
}

export interface EnhancedMemory extends Memory {
  /** Importance score (0-1) */
  importance: number;
  /** Semantic embedding vector */
  embedding?: number[];
  /** Times this memory was recalled */
  recallCount: number;
  /** Last time this memory was accessed */
  lastAccessedAt: Date;
  /** Original importance (before decay) */
  originalImportance: number;
  /** Whether this memory has been consolidated */
  isConsolidated: boolean;
  /** Parent memory IDs (if consolidated) */
  parentIds?: string[];
  /** Summary of consolidated memories */
  summary?: string;
}

export interface SemanticSearchOptions {
  /** Search query */
  query: string;
  /** Minimum similarity score (0-1) */
  threshold?: number;
  /** Maximum results */
  limit?: number;
  /** Memory types to include */
  types?: MemoryType[];
  /** Sources to include */
  sources?: MemorySource[];
  /** Minimum importance score */
  minImportance?: number;
  /** Boost recent memories */
  recencyBoost?: boolean;
  /** Include archived memories */
  includeArchived?: boolean;
}

export interface ConsolidationResult {
  /** New consolidated memory */
  consolidated: EnhancedMemory;
  /** Memories that were merged */
  mergedIds: string[];
  /** Similarity score of the group */
  similarityScore: number;
}

export interface ImportanceMetrics {
  /** Total active memories */
  totalActive: number;
  /** Total archived memories */
  totalArchived: number;
  /** Average importance */
  avgImportance: number;
  /** Memories below threshold */
  belowThreshold: number;
  /** Consolidated groups */
  consolidatedGroups: number;
}

const DEFAULT_CONFIG: MemoryServiceConfig = {
  maxActiveMemories: 500,
  maxArchivedMemories: 2000,
  autoExtract: true,
  extractThreshold: 0.7,
  autoSummarize: true,
  archiveAfterDays: 30,
  decayRate: 0.02,
  consolidationThreshold: 0.85,
  consolidationBatchSize: 10,
  minImportance: 0.1,
  semanticSearch: true
};

/**
 * Calculate importance score for a memory
 */
function calculateImportance(
  content: string,
  type: MemoryType,
  metadata?: Record<string, unknown>
): number {
  let score = 0.5;

  // Type-based importance
  const typeWeights: Record<MemoryType, number> = {
    user: 0.9,      // User preferences are very important
    feedback: 0.6,  // Feedback is moderately important
    project: 0.85,  // Project info is important
    reference: 0.7, // References are somewhat important
    auto: 0.5,      // Auto-extracted baseline
    manual: 0.8     // Manual entries are important
  };
  score = typeWeights[type] ?? 0.5;

  // Length factor - longer, more detailed memories score higher
  if (content.length > 50) {
    score += 0.1;
  }
  if (content.length > 200) {
    score += 0.05;
  }

  // Metadata bonuses
  if (metadata) {
    // High confidence extraction
    if (typeof metadata.confidence === 'number' && metadata.confidence > 0.8) {
      score += 0.1;
    }

    // User explicitly marked as important
    if (metadata.important === true) {
      score += 0.2;
    }

    // Multiple recalls indicate importance
    if (typeof metadata.recallCount === 'number') {
      score += Math.min(metadata.recallCount * 0.02, 0.1);
    }
  }

  return Math.min(score, 1.0);
}

/**
 * Apply time decay to importance
 */
function applyDecay(
  importance: number,
  lastAccessed: Date,
  decayRate: number
): number {
  const daysSinceAccess = (Date.now() - lastAccessed.getTime()) / (1000 * 60 * 60 * 24);
  const decay = Math.pow(1 - decayRate, daysSinceAccess);
  return importance * decay;
}

/**
 * Memory Service - Real storage with SQLite, embeddings, and vector search
 */
export class MemoryService implements MemoryStorage {
  private projectPath: string;
  private config: MemoryServiceConfig;
  private db: Database.Database | null = null;
  private dbPath: string;
  private memoryDir: string;
  private embeddingService: EmbeddingService | null = null;

  constructor(projectPath: string, config?: Partial<MemoryServiceConfig>) {
    this.projectPath = projectPath;
    this.config = { ...DEFAULT_CONFIG, ...config };
    const normalizedPath = projectPath.replace(/[^a-zA-Z0-9]/g, '_');
    this.memoryDir = join(homedir(), '.claude', 'projects', normalizedPath, 'memory');
    this.dbPath = join(this.memoryDir, 'memories.db');
  }

  async initialize(): Promise<void> {
    // Ensure directory exists
    await mkdir(this.memoryDir, { recursive: true });

    // Initialize SQLite database
    this.db = new Database(this.dbPath);
    this.db.pragma('journal_mode = WAL');

    // Create tables
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS memories (
        id TEXT PRIMARY KEY,
        content TEXT NOT NULL,
        type TEXT NOT NULL,
        source TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'active',
        project_path TEXT NOT NULL,
        session_id TEXT,
        tags TEXT NOT NULL, -- JSON array
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        importance REAL NOT NULL DEFAULT 0.5,
        original_importance REAL NOT NULL DEFAULT 0.5,
        recall_count INTEGER NOT NULL DEFAULT 0,
        last_accessed_at INTEGER NOT NULL,
        is_consolidated INTEGER NOT NULL DEFAULT 0,
        parent_ids TEXT, -- JSON array of merged memory IDs
        summary TEXT,
        metadata TEXT -- JSON object
      );

      CREATE INDEX IF NOT EXISTS idx_memories_type ON memories(type);
      CREATE INDEX IF NOT EXISTS idx_memories_source ON memories(source);
      CREATE INDEX IF NOT EXISTS idx_memories_status ON memories(status);
      CREATE INDEX IF NOT EXISTS idx_memories_session ON memories(session_id);
      CREATE INDEX IF NOT EXISTS idx_memories_importance ON memories(importance);
      CREATE INDEX IF NOT EXISTS idx_memories_created ON memories(created_at);
      CREATE INDEX IF NOT EXISTS idx_memories_accessed ON memories(last_accessed_at);

      -- Full-text search index
      CREATE VIRTUAL TABLE IF NOT EXISTS memories_fts USING fts5(
        content,
        tags,
        content_row_id=id
      );

      -- Triggers to keep FTS index in sync
      CREATE TRIGGER IF NOT EXISTS memories_fts_insert AFTER INSERT ON memories BEGIN
        INSERT INTO memories_fts(rowid, content, tags)
        VALUES (new.id, new.content, new.tags);
      END;

      CREATE TRIGGER IF NOT EXISTS memories_fts_update AFTER UPDATE ON memories BEGIN
        UPDATE memories_fts SET
          content = new.content,
          tags = new.tags
        WHERE rowid = old.id;
      END;

      CREATE TRIGGER IF NOT EXISTS memories_fts_delete AFTER DELETE ON memories BEGIN
        DELETE FROM memories_fts WHERE rowid = old.id;
      END;
    `);

    // Initialize embedding service
    if (this.config.semanticSearch) {
      this.embeddingService = await createEmbeddingService(this.projectPath);
    }

    // Run maintenance on startup
    await this.maintenance();
  }

  /**
   * Save a memory with embedding and importance calculation
   */
  async save(memory: Memory): Promise<void> {
    if (!this.db) throw new Error('Database not initialized');

    const enhanced = memory as EnhancedMemory;

    // Calculate importance if not set
    if (!enhanced.importance) {
      enhanced.importance = calculateImportance(memory.content, memory.type, memory.metadata);
      enhanced.originalImportance = enhanced.importance;
    }

    // Set defaults
    enhanced.recallCount = enhanced.recallCount ?? 0;
    enhanced.lastAccessedAt = new Date();
    enhanced.isConsolidated = enhanced.isConsolidated ?? false;

    // Insert into database
    const stmt = this.db.prepare(`
      INSERT OR REPLACE INTO memories (
        id, content, type, source, status, project_path, session_id,
        tags, created_at, updated_at, importance, original_importance,
        recall_count, last_accessed_at, is_consolidated, parent_ids,
        summary, metadata
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    stmt.run(
      memory.id,
      memory.content,
      memory.type,
      memory.source,
      memory.status,
      memory.projectPath,
      memory.sessionId ?? null,
      JSON.stringify(memory.tags),
      memory.createdAt.getTime(),
      memory.updatedAt.getTime(),
      enhanced.importance,
      enhanced.originalImportance,
      enhanced.recallCount,
      enhanced.lastAccessedAt.getTime(),
      enhanced.isConsolidated ? 1 : 0,
      enhanced.parentIds ? JSON.stringify(enhanced.parentIds) : null,
      enhanced.summary ?? null,
      memory.metadata ? JSON.stringify(memory.metadata) : null
    );

    // Generate and store embedding
    if (this.embeddingService && this.config.semanticSearch) {
      try {
        const vector = await this.embeddingService.generateEmbedding(memory.content);
        await this.embeddingService.storeEmbedding(memory.id, memory.content, vector);
        enhanced.embedding = vector;
      } catch (error) {
        console.error('Failed to generate embedding:', error);
      }
    }
  }

  /**
   * Get a memory by ID
   */
  async get(id: string): Promise<EnhancedMemory | undefined> {
    if (!this.db) throw new Error('Database not initialized');

    const row = this.db.prepare('SELECT * FROM memories WHERE id = ?').get(id) as
      | DatabaseRow
      | undefined;

    if (!row) return undefined;

    const memory = this.rowToMemory(row);

    // Update last accessed
    await this.touch(id);

    return memory;
  }

  /**
   * List memories with filtering
   */
  async list(filter?: MemoryFilter): Promise<EnhancedMemory[]> {
    if (!this.db) throw new Error('Database not initialized');

    let query = 'SELECT * FROM memories WHERE 1=1';
    const params: (string | number)[] = [];

    if (filter?.types?.length) {
      query += ` AND type IN (${filter.types.map(() => '?').join(',')})`;
      params.push(...filter.types);
    }

    if (filter?.sources?.length) {
      query += ` AND source IN (${filter.sources.map(() => '?').join(',')})`;
      params.push(...filter.sources);
    }

    if (filter?.status?.length) {
      query += ` AND status IN (${filter.status.map(() => '?').join(',')})`;
      params.push(...filter.status);
    }

    if (filter?.sessionId) {
      query += ' AND session_id = ?';
      params.push(filter.sessionId);
    }

    if (filter?.tags?.length) {
      // Tags are stored as JSON, so we need to check if any tag is in the list
      query += ` AND (${filter.tags.map(() => `tags LIKE ?`).join(' OR ')})`;
      params.push(...filter.tags.map(t => `%${t}%`));
    }

    // Order by importance and recency
    query += ' ORDER BY importance DESC, last_accessed_at DESC';

    // Apply limit and offset
    if (filter?.limit) {
      query += ' LIMIT ?';
      params.push(filter.limit);
    }

    if (filter?.offset) {
      query += ' OFFSET ?';
      params.push(filter.offset);
    }

    const rows = this.db.prepare(query).all(...params) as DatabaseRow[];
    return rows.map(row => this.rowToMemory(row));
  }

  /**
   * Search memories using both keyword and semantic search
   */
  async search(query: string, filter?: MemoryFilter): Promise<MemorySearchResult[]> {
    if (!this.db) throw new Error('Database not initialized');

    const results: MemorySearchResult[] = [];

    // Keyword search via FTS
    try {
      const ftsQuery = query
        .split(' ')
        .filter(w => w.length > 2)
        .map(w => `${w}*`)
        .join(' OR ');

      if (ftsQuery) {
        const ftsRows = this.db.prepare(`
          SELECT memories.*, rank
          FROM memories
          JOIN memories_fts ON memories.id = memories_fts.rowid
          WHERE memories_fts MATCH ?
          ORDER BY rank
          LIMIT ?
        `).all(ftsQuery, filter?.limit ?? 20) as Array<DatabaseRow & { rank: number }>;

        for (const row of ftsRows) {
          results.push({
            memory: this.rowToMemory(row),
            score: 1 / (1 + Math.abs(row.rank)),
            highlights: this.extractHighlights(row.content, query)
          });
        }
      }
    } catch {
      // FTS might fail, fall back to basic search
    }

    // Semantic search if enabled
    if (this.embeddingService && this.config.semanticSearch) {
      try {
        const queryVector = await this.embeddingService.generateEmbedding(query);
        const similar = await this.embeddingService.searchSimilar(queryVector, {
          threshold: 0.5,
          limit: filter?.limit ?? 20
        });

        for (const item of similar) {
          // Check if already in results
          const existing = results.find(r => r.memory.id === item.memoryId);

          if (existing) {
            // Boost score with semantic similarity
            existing.score = Math.max(existing.score, item.score);
          } else {
            const memory = await this.get(item.memoryId);
            if (memory) {
              results.push({
                memory,
                score: item.score,
                highlights: this.extractHighlights(memory.content, query)
              });
            }
          }
        }
      } catch (error) {
        console.error('Semantic search failed:', error);
      }
    }

    // Apply filters
    let filtered = results;

    if (filter?.types?.length) {
      filtered = filtered.filter(r => filter.types!.includes(r.memory.type));
    }

    if (filter?.sources?.length) {
      filtered = filtered.filter(r => filter.sources!.includes(r.memory.source));
    }

    // Sort by score and remove duplicates
    const unique = new Map<string, MemorySearchResult>();
    for (const result of filtered.sort((a, b) => b.score - a.score)) {
      if (!unique.has(result.memory.id)) {
        unique.set(result.memory.id, result);
      }
    }

    return Array.from(unique.values()).slice(0, filter?.limit ?? 20);
  }

  /**
   * Semantic search for memories
   */
  async semanticSearch(options: SemanticSearchOptions): Promise<EnhancedMemory[]> {
    if (!this.embeddingService || !this.config.semanticSearch) {
      // Fall back to keyword search
      const results = await this.search(options.query, {
        types: options.types,
        sources: options.sources,
        limit: options.limit
      });
      return results.map(r => r.memory as EnhancedMemory);
    }

    // Generate query embedding
    const queryVector = await this.embeddingService.generateEmbedding(options.query);

    // Find similar memories
    const similar = await this.embeddingService.searchSimilar(queryVector, {
      threshold: options.threshold ?? 0.5,
      limit: options.limit ?? 10
    });

    const results: EnhancedMemory[] = [];

    for (const item of similar) {
      const memory = await this.get(item.memoryId);
      if (!memory) continue;

      // Apply filters
      if (options.types && !options.types.includes(memory.type)) continue;
      if (options.sources && !options.sources.includes(memory.source)) continue;
      if (options.minImportance && memory.importance < options.minImportance) continue;
      if (!options.includeArchived && memory.status === 'archived') continue;

      // Apply recency boost
      if (options.recencyBoost) {
        const age = Date.now() - memory.createdAt.getTime();
        const ageDays = age / (1000 * 60 * 60 * 24);
        const recencyMultiplier = Math.exp(-ageDays / 30); // 30-day half-life
        item.score *= (1 + recencyMultiplier);
      }

      results.push(memory);
    }

    // Sort by adjusted score
    return results.sort((a, b) => {
      const scoreA = similar.find(s => s.memoryId === a.id)?.score ?? 0;
      const scoreB = similar.find(s => s.memoryId === b.id)?.score ?? 0;
      return scoreB - scoreA;
    });
  }

  /**
   * Delete a memory
   */
  async delete(id: string): Promise<void> {
    if (!this.db) throw new Error('Database not initialized');

    this.db.prepare('DELETE FROM memories WHERE id = ?').run(id);

    // Delete embedding
    if (this.embeddingService) {
      await this.embeddingService.deleteEmbedding(id);
    }
  }

  /**
   * Update a memory
   */
  async update(id: string, updates: Partial<EnhancedMemory>): Promise<EnhancedMemory | undefined> {
    if (!this.db) throw new Error('Database not initialized');

    const existing = await this.get(id);
    if (!existing) return undefined;

    // Build update query
    const sets: string[] = [];
    const params: (string | number | null)[] = [];

    if (updates.content !== undefined) {
      sets.push('content = ?');
      params.push(updates.content);
    }
    if (updates.type !== undefined) {
      sets.push('type = ?');
      params.push(updates.type);
    }
    if (updates.status !== undefined) {
      sets.push('status = ?');
      params.push(updates.status);
    }
    if (updates.tags !== undefined) {
      sets.push('tags = ?');
      params.push(JSON.stringify(updates.tags));
    }
    if (updates.importance !== undefined) {
      sets.push('importance = ?');
      params.push(updates.importance);
    }
    if (updates.recallCount !== undefined) {
      sets.push('recall_count = ?');
      params.push(updates.recallCount);
    }
    if (updates.isConsolidated !== undefined) {
      sets.push('is_consolidated = ?');
      params.push(updates.isConsolidated ? 1 : 0);
    }
    if (updates.summary !== undefined) {
      sets.push('summary = ?');
      params.push(updates.summary);
    }

    sets.push('updated_at = ?');
    params.push(Date.now());

    params.push(id);

    const query = `UPDATE memories SET ${sets.join(', ')} WHERE id = ?`;
    this.db.prepare(query).run(...params);

    // Regenerate embedding if content changed
    if (updates.content && this.embeddingService) {
      const vector = await this.embeddingService.generateEmbedding(updates.content);
      await this.embeddingService.storeEmbedding(id, updates.content, vector);
    }

    return this.get(id);
  }

  /**
   * Update last accessed time and increment recall count
   */
  async touch(id: string): Promise<void> {
    if (!this.db) throw new Error('Database not initialized');

    this.db.prepare(`
      UPDATE memories
      SET last_accessed_at = ?,
          recall_count = recall_count + 1,
          updated_at = ?
      WHERE id = ?
    `).run(Date.now(), Date.now(), id);
  }

  /**
   * Archive old memories
   */
  async archiveOld(olderThanDays?: number): Promise<number> {
    const days = olderThanDays ?? this.config.archiveAfterDays;
    const cutoff = Date.now() - (days * 24 * 60 * 60 * 1000);

    if (!this.db) throw new Error('Database not initialized');

    const result = this.db.prepare(`
      UPDATE memories
      SET status = 'archived', updated_at = ?
      WHERE status = 'active'
        AND last_accessed_at < ?
        AND importance < 0.3
    `).run(Date.now(), cutoff);

    return result.changes;
  }

  /**
   * Apply importance decay to all memories
   */
  async applyDecay(): Promise<ImportanceMetrics> {
    if (!this.db) throw new Error('Database not initialized');

    const memories = await this.list({ status: ['active'] });
    let belowThreshold = 0;

    for (const memory of memories) {
      const decayed = applyDecay(
        memory.originalImportance,
        memory.lastAccessedAt,
        this.config.decayRate
      );

      await this.update(memory.id, { importance: decayed });

      if (decayed < this.config.minImportance) {
        belowThreshold++;
      }
    }

    return this.getImportanceMetrics();
  }

  /**
   * Get importance metrics
   */
  async getImportanceMetrics(): Promise<ImportanceMetrics> {
    if (!this.db) throw new Error('Database not initialized');

    const active = this.db.prepare(`
      SELECT COUNT(*) as count, AVG(importance) as avg
      FROM memories WHERE status = 'active'
    `).get() as { count: number; avg: number };

    const archived = this.db.prepare(`
      SELECT COUNT(*) as count FROM memories WHERE status = 'archived'
    `).get() as { count: number };

    const below = this.db.prepare(`
      SELECT COUNT(*) as count FROM memories
      WHERE status = 'active' AND importance < ?
    `).get(this.config.minImportance) as { count: number };

    const consolidated = this.db.prepare(`
      SELECT COUNT(*) as count FROM memories WHERE is_consolidated = 1
    `).get() as { count: number };

    return {
      totalActive: active.count,
      totalArchived: archived.count,
      avgImportance: active.avg ?? 0,
      belowThreshold: below.count,
      consolidatedGroups: consolidated.count
    };
  }

  /**
   * Find similar memories for consolidation
   */
  async findSimilarMemories(threshold?: number): Promise<ConsolidationResult[]> {
    if (!this.embeddingService) return [];

    const minSimilarity = threshold ?? this.config.consolidationThreshold;
    const allMemories = await this.list({
      status: ['active'],
      limit: this.config.consolidationBatchSize * 2
    });

    const groups: ConsolidationResult[] = [];
    const processed = new Set<string>();

    for (const memory of allMemories) {
      if (processed.has(memory.id)) continue;

      // Find similar memories
      const similar = await this.embeddingService.searchSimilar(
        memory.embedding ?? await this.embeddingService.generateEmbedding(memory.content),
        { threshold: minSimilarity, limit: 10 }
      );

      const similarIds = similar
        .filter(s => s.memoryId !== memory.id && !processed.has(s.memoryId))
        .map(s => s.memoryId);

      if (similarIds.length >= 2) {
        // Get full memories
        const memoriesToMerge = await Promise.all(
          similarIds.map(id => this.get(id))
        );
        const validMemories = memoriesToMerge.filter((m): m is EnhancedMemory => m !== undefined);

        if (validMemories.length >= 2) {
          // Create consolidated memory
          const consolidated = await this.consolidate(memory, validMemories);

          groups.push(consolidated);

          // Mark as processed
          processed.add(memory.id);
          for (const m of validMemories) {
            processed.add(m.id);
          }
        }
      }
    }

    return groups;
  }

  /**
   * Consolidate similar memories into one
   */
  async consolidate(
    primary: EnhancedMemory,
    similar: EnhancedMemory[]
  ): Promise<ConsolidationResult> {
    // Combine contents
    const allContents = [primary, ...similar].map(m => m.content);
    const combined = this.summarizeContents(allContents);

    // Combine tags
    const allTags = new Set<string>();
    for (const m of [primary, ...similar]) {
      for (const tag of m.tags) {
        allTags.add(tag);
      }
    }

    // Calculate combined importance
    const avgImportance = [primary, ...similar].reduce((sum, m) => sum + m.importance, 0)
      / (similar.length + 1);

    // Create consolidated memory
    const consolidated: EnhancedMemory = {
      id: randomUUID(),
      content: combined,
      type: primary.type,
      source: 'durable',
      status: 'active',
      projectPath: primary.projectPath,
      tags: Array.from(allTags),
      createdAt: new Date(),
      updatedAt: new Date(),
      importance: avgImportance,
      originalImportance: avgImportance,
      recallCount: 0,
      lastAccessedAt: new Date(),
      isConsolidated: true,
      parentIds: [primary.id, ...similar.map(m => m.id)],
      summary: `Consolidated from ${similar.length + 1} similar memories`,
      metadata: {
        consolidationCount: similar.length + 1,
        originalIds: [primary.id, ...similar.map(m => m.id)],
        primaryType: primary.type,
        primarySource: primary.source
      }
    };

    // Save consolidated memory
    await this.save(consolidated);

    // Archive original memories
    for (const m of [primary, ...similar]) {
      await this.update(m.id, { status: 'archived' });
    }

    // Calculate average similarity
    const similarities = similar.map(m =>
      this.embeddingService?.calculateSimilarity(primary.id, m.id) ?? 0
    );
    const avgSimilarity = similarities.reduce((a, b) => a + b, 0) / similarities.length;

    return {
      consolidated,
      mergedIds: [primary.id, ...similar.map(m => m.id)],
      similarityScore: avgSimilarity
    };
  }

  /**
   * Summarize multiple memory contents
   */
  private summarizeContents(contents: string[]): string {
    // Simple summarization - combine unique sentences
    const sentences = contents.flatMap(c => c.split(/[.!?]+/).map(s => s.trim()).filter(s => s.length > 10));

    // Remove duplicates (case insensitive)
    const unique = new Map<string, string>();
    for (const s of sentences) {
      const key = s.toLowerCase().slice(0, 50);
      if (!unique.has(key)) {
        unique.set(key, s);
      }
    }

    // Join with periods
    return Array.from(unique.values()).slice(0, 5).join('. ') + '.';
  }

  /**
   * Run maintenance tasks
   */
  async maintenance(): Promise<{
    archived: number;
    decayed: ImportanceMetrics;
    consolidated: number;
    cleaned: number;
  }> {
    const archived = await this.archiveOld();
    const decayed = await this.applyDecay();

    // Consolidate similar memories
    const similar = await this.findSimilarMemories();
    const consolidated = similar.length;

    // Clean up old embeddings
    let cleaned = 0;
    if (this.embeddingService) {
      cleaned = await this.embeddingService.cleanup(90);
    }

    return {
      archived,
      decayed,
      consolidated,
      cleaned
    };
  }

  /**
   * Get memories by tag
   */
  async getByTag(tag: string): Promise<EnhancedMemory[]> {
    return this.list({ tags: [tag] });
  }

  /**
   * Get memories by session
   */
  async getBySession(sessionId: string): Promise<EnhancedMemory[]> {
    return this.list({ sessionId, sources: ['session'] });
  }

  /**
   * Promote session memory to durable
   */
  async promoteToDurable(id: string): Promise<EnhancedMemory | undefined> {
    const memory = await this.get(id);
    if (!memory) return undefined;

    return this.update(id, {
      source: 'durable',
      status: 'promoted',
      importance: Math.max(memory.importance, 0.7)
    });
  }

  /**
   * Import memories from JSON
   */
  async import(data: Memory[]): Promise<number> {
    let imported = 0;
    for (const memory of data) {
      try {
        await this.save(memory);
        imported++;
      } catch (error) {
        console.error('Failed to import memory:', error);
      }
    }
    return imported;
  }

  /**
   * Export memories to JSON
   */
  async export(options: {
    types?: MemoryType[];
    sources?: MemorySource[];
    status?: MemoryStatus[];
    since?: Date;
  } = {}): Promise<Memory[]> {
    const memories = await this.list();

    return memories.filter(m => {
      if (options.types && !options.types.includes(m.type)) return false;
      if (options.sources && !options.sources.includes(m.source)) return false;
      if (options.status && !options.status.includes(m.status)) return false;
      if (options.since && m.createdAt < options.since) return false;
      return true;
    });
  }

  /**
   * Get database stats
   */
  async getStats(): Promise<{
    totalMemories: number;
    byType: Record<MemoryType, number>;
    bySource: Record<MemorySource, number>;
    byStatus: Record<MemoryStatus, number>;
    avgImportance: number;
    totalEmbeddings?: number;
  }> {
    if (!this.db) throw new Error('Database not initialized');

    const total = this.db.prepare('SELECT COUNT(*) as count FROM memories').get() as { count: number };

    const byType: Record<string, number> = {};
    for (const row of this.db.prepare('SELECT type, COUNT(*) as count FROM memories GROUP BY type').all() as Array<{ type: string; count: number }>) {
      byType[row.type] = row.count;
    }

    const bySource: Record<string, number> = {};
    for (const row of this.db.prepare('SELECT source, COUNT(*) as count FROM memories GROUP BY source').all() as Array<{ source: string; count: number }>) {
      bySource[row.source] = row.count;
    }

    const byStatus: Record<string, number> = {};
    for (const row of this.db.prepare('SELECT status, COUNT(*) as count FROM memories GROUP BY status').all() as Array<{ status: string; count: number }>) {
      byStatus[row.status] = row.count;
    }

    const avg = this.db.prepare('SELECT AVG(importance) as avg FROM memories').get() as { avg: number };

    let totalEmbeddings: number | undefined;
    if (this.embeddingService) {
      const stats = await this.embeddingService.getStats();
      totalEmbeddings = stats.totalEmbeddings;
    }

    return {
      totalMemories: total.count,
      byType: byType as Record<MemoryType, number>,
      bySource: bySource as Record<MemorySource, number>,
      byStatus: byStatus as Record<MemoryStatus, number>,
      avgImportance: avg.avg ?? 0,
      totalEmbeddings
    };
  }

  /**
   * Close the service
   */
  async close(): Promise<void> {
    if (this.embeddingService) {
      await this.embeddingService.close();
    }
    if (this.db) {
      this.db.close();
      this.db = null;
    }
  }

  // Private helpers
  private rowToMemory(row: DatabaseRow): EnhancedMemory {
    return {
      id: row.id,
      content: row.content,
      type: row.type as MemoryType,
      source: row.source as MemorySource,
      status: row.status as MemoryStatus,
      projectPath: row.project_path,
      sessionId: row.session_id ?? undefined,
      tags: JSON.parse(row.tags),
      createdAt: new Date(row.created_at),
      updatedAt: new Date(row.updated_at),
      importance: row.importance,
      originalImportance: row.original_importance,
      recallCount: row.recall_count,
      lastAccessedAt: new Date(row.last_accessed_at),
      isConsolidated: row.is_consolidated === 1,
      parentIds: row.parent_ids ? JSON.parse(row.parent_ids) : undefined,
      summary: row.summary ?? undefined,
      metadata: row.metadata ? JSON.parse(row.metadata) : undefined
    };
  }

  private extractHighlights(content: string, query: string): string[] {
    const highlights: string[] = [];
    const lowerContent = content.toLowerCase();
    const lowerQuery = query.toLowerCase();

    // Split query into words
    const words = lowerQuery.split(' ').filter(w => w.length > 2);

    for (const word of words) {
      let index = lowerContent.indexOf(word);
      while (index !== -1 && highlights.length < 3) {
        const start = Math.max(0, index - 30);
        const end = Math.min(content.length, index + word.length + 30);
        const snippet = (start > 0 ? '...' : '') +
          content.slice(start, end) +
          (end < content.length ? '...' : '');
        highlights.push(snippet);
        index = lowerContent.indexOf(word, index + 1);
      }
    }

    return highlights;
  }
}

interface DatabaseRow {
  id: string;
  content: string;
  type: string;
  source: string;
  status: string;
  project_path: string;
  session_id: string | null;
  tags: string;
  created_at: number;
  updated_at: number;
  importance: number;
  original_importance: number;
  recall_count: number;
  last_accessed_at: number;
  is_consolidated: number;
  parent_ids: string | null;
  summary: string | null;
  metadata: string | null;
}

/**
 * Create a memory service from environment
 */
export async function createMemoryService(
  projectPath: string,
  env: Record<string, string | undefined> = process.env
): Promise<MemoryService> {
  const service = new MemoryService(projectPath, {
    autoExtract: env.MROUTE_MEMORY_AUTO_EXTRACT !== 'false',
    semanticSearch: env.MROUTE_MEMORY_SEMANTIC !== 'false',
    maxActiveMemories: env.MROUTE_MEMORY_MAX_ACTIVE ? parseInt(env.MROUTE_MEMORY_MAX_ACTIVE) : undefined
  });

  await service.initialize();
  return service;
}

export { EmbeddingService, createEmbeddingService };
