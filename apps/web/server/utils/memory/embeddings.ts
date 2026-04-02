/**
 * Memory Embeddings - Vector embedding generation for semantic search
 * Uses Anthropic API for high-quality embeddings with local fallback
 */

import { join } from 'node:path';
import { homedir } from 'node:os';
import Database from 'better-sqlite3';

/** Calculate cosine similarity between two vectors */
function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length !== b.length) {
    throw new Error('Vectors must have same length');
  }

  let dotProduct = 0;
  let normA = 0;
  let normB = 0;

  for (let i = 0; i < a.length; i++) {
    dotProduct += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }

  if (normA === 0 || normB === 0) {
    return 0;
  }

  return dotProduct / (Math.sqrt(normA) * Math.sqrt(normB));
}

export interface EmbeddingConfig {
  /** Provider for embeddings: 'anthropic', 'openai', 'local', 'ollama' */
  provider: 'anthropic' | 'openai' | 'local' | 'ollama';
  /** Model name for the provider */
  model: string;
  /** API key (for cloud providers) */
  apiKey?: string;
  /** Base URL for Ollama */
  baseUrl?: string;
  /** Embedding dimension */
  dimensions: number;
  /** Maximum batch size for embedding requests */
  batchSize: number;
}

export interface Embedding {
  /** The memory ID this embedding belongs to */
  memoryId: string;
  /** Vector embedding values */
  vector: number[];
  /** Model used to generate embedding */
  model: string;
  /** Timestamp of generation */
  generatedAt: Date;
  /** Content hash for invalidation detection */
  contentHash: string;
}

export interface SearchResult {
  memoryId: string;
  score: number;
  vector: number[];
}

const DEFAULT_CONFIG: EmbeddingConfig = {
  provider: 'local',
  model: 'local-384',
  dimensions: 384,
  batchSize: 100
};

/**
 * Simple hash function for content validation
 */
function hashContent(content: string): string {
  let hash = 0;
  for (let i = 0; i < content.length; i++) {
    const char = content.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash;
  }
  return hash.toString(36);
}

/**
 * Local embedding generation using simple TF-IDF-like approach
 * Generates 384-dimensional vectors based on word frequencies
 */
function generateLocalEmbedding(content: string): number[] {
  const dimensions = 384;
  const vector = new Array(dimensions).fill(0);

  // Normalize content
  const normalized = content.toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const words = normalized.split(' ').filter(w => w.length > 2);

  // Generate word-based embeddings using hashing trick
  for (const word of words) {
    // Use multiple hash positions for each word
    for (let i = 0; i < 3; i++) {
      const hash = hashString(`${word}_${i}`);
      const index = Math.abs(hash) % dimensions;
      const weight = Math.log(1 + words.filter(w => w === word).length);
      vector[index] += weight * (hash > 0 ? 1 : -1);
    }
  }

  // Add n-gram features for better semantic matching
  for (let i = 0; i < words.length - 1; i++) {
    const bigram = `${words[i]}_${words[i + 1]}`;
    const hash = hashString(bigram);
    const index = Math.abs(hash) % dimensions;
    vector[index] += 0.5;
  }

  // Normalize to unit length
  const magnitude = Math.sqrt(vector.reduce((sum, v) => sum + v * v, 0));
  if (magnitude > 0) {
    return vector.map(v => v / magnitude);
  }

  return vector;
}

/**
 * Simple string hash for embedding generation
 */
function hashString(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = ((hash << 5) - hash) + str.charCodeAt(i);
    hash = hash & hash;
  }
  return hash;
}

/**
 * Generate embeddings using Anthropic API
 */
async function generateAnthropicEmbedding(
  content: string,
  apiKey: string,
  model: string = 'claude-3-5-sonnet-20241022'
): Promise<number[]> {
  const response = await fetch('https://api.anthropic.com/v1/embeddings', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-API-Key': apiKey,
      'anthropic-version': '2023-06-01'
    },
    body: JSON.stringify({
      model,
      input: content.slice(0, 8000), // Limit input size
      encoding_format: 'float'
    })
  });

  if (!response.ok) {
    throw new Error(`Anthropic embedding failed: ${response.statusText}`);
  }

  const data = await response.json() as { embedding: number[] };
  return data.embedding;
}

/**
 * Generate embeddings using OpenAI API
 */
async function generateOpenAIEmbedding(
  content: string,
  apiKey: string,
  model: string = 'text-embedding-3-small'
): Promise<number[]> {
  const response = await fetch('https://api.openai.com/v1/embeddings', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`
    },
    body: JSON.stringify({
      model,
      input: content.slice(0, 8000),
      encoding_format: 'float'
    })
  });

  if (!response.ok) {
    throw new Error(`OpenAI embedding failed: ${response.statusText}`);
  }

  const data = await response.json() as { data: Array<{ embedding: number[] }> };
  return data.data[0]!.embedding;
}

/**
 * Generate embeddings using local Ollama
 */
async function generateOllamaEmbedding(
  content: string,
  baseUrl: string = 'http://localhost:11434',
  model: string = 'nomic-embed-text'
): Promise<number[]> {
  const response = await fetch(`${baseUrl}/api/embeddings`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      prompt: content.slice(0, 8000)
    })
  });

  if (!response.ok) {
    throw new Error(`Ollama embedding failed: ${response.statusText}`);
  }

  const data = await response.json() as { embedding: number[] };
  return data.embedding;
}

/**
 * Embedding Service - Manages vector embedding generation and storage
 */
export class EmbeddingService {
  private config: EmbeddingConfig;
  private db: Database.Database | null = null;
  private dbPath: string;

  constructor(
    projectPath: string,
    config?: Partial<EmbeddingConfig>
  ) {
    this.config = { ...DEFAULT_CONFIG, ...config };
    const normalizedPath = projectPath.replace(/[^a-zA-Z0-9]/g, '_');
    this.dbPath = join(
      homedir(),
      '.claude',
      'projects',
      normalizedPath,
      'memory-vectors.db'
    );
  }

  async initialize(): Promise<void> {
    this.db = new Database(this.dbPath);

    // Create tables
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS embeddings (
        memory_id TEXT PRIMARY KEY,
        vector BLOB NOT NULL,
        model TEXT NOT NULL,
        content_hash TEXT NOT NULL,
        generated_at INTEGER NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_generated_at ON embeddings(generated_at);
      CREATE INDEX IF NOT EXISTS idx_content_hash ON embeddings(content_hash);

      -- Metadata table for tracking
      CREATE TABLE IF NOT EXISTS embedding_metadata (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );
    `);

    // Store config
    const stmt = this.db.prepare(`
      INSERT OR REPLACE INTO embedding_metadata (key, value)
      VALUES (?, ?)
    `);
    stmt.run('config', JSON.stringify(this.config));
  }

  /**
   * Generate embedding for content
   */
  async generateEmbedding(content: string): Promise<number[]> {
    const trimmed = content.trim();

    if (!trimmed) {
      return new Array(this.config.dimensions).fill(0);
    }

    switch (this.config.provider) {
      case 'anthropic':
        if (!this.config.apiKey) throw new Error('Anthropic API key required');
        return generateAnthropicEmbedding(trimmed, this.config.apiKey, this.config.model);

      case 'openai':
        if (!this.config.apiKey) throw new Error('OpenAI API key required');
        return generateOpenAIEmbedding(trimmed, this.config.apiKey, this.config.model);

      case 'ollama':
        return generateOllamaEmbedding(trimmed, this.config.baseUrl, this.config.model);

      case 'local':
      default:
        return generateLocalEmbedding(trimmed);
    }
  }

  /**
   * Generate embeddings for multiple items in batch
   */
  async generateBatch(contents: string[]): Promise<number[][]> {
    const embeddings: number[][] = [];

    for (const content of contents) {
      try {
        const embedding = await this.generateEmbedding(content);
        embeddings.push(embedding);
      } catch (error) {
        console.error('Failed to generate embedding:', error);
        // Return zero vector on failure
        embeddings.push(new Array(this.config.dimensions).fill(0));
      }
    }

    return embeddings;
  }

  /**
   * Store embedding for a memory
   */
  async storeEmbedding(
    memoryId: string,
    content: string,
    vector: number[]
  ): Promise<void> {
    if (!this.db) throw new Error('Database not initialized');

    const contentHash = hashContent(content);
    const buffer = Buffer.from(new Float32Array(vector).buffer);

    const stmt = this.db.prepare(`
      INSERT OR REPLACE INTO embeddings (memory_id, vector, model, content_hash, generated_at)
      VALUES (?, ?, ?, ?, ?)
    `);

    stmt.run(
      memoryId,
      buffer,
      this.config.model,
      contentHash,
      Date.now()
    );
  }

  /**
   * Get stored embedding for a memory
   */
  async getEmbedding(memoryId: string): Promise<Embedding | undefined> {
    if (!this.db) throw new Error('Database not initialized');

    const row = this.db.prepare('SELECT * FROM embeddings WHERE memory_id = ?')
      .get(memoryId) as {
        memory_id: string;
        vector: Buffer;
        model: string;
        content_hash: string;
        generated_at: number;
      } | undefined;

    if (!row) return undefined;

    const floatArray = new Float32Array(
      row.vector.buffer,
      row.vector.byteOffset,
      row.vector.byteLength / 4
    );

    return {
      memoryId: row.memory_id,
      vector: Array.from(floatArray),
      model: row.model,
      contentHash: row.content_hash,
      generatedAt: new Date(row.generated_at)
    };
  }

  /**
   * Check if embedding needs regeneration (content changed)
   */
  async needsRegeneration(memoryId: string, content: string): Promise<boolean> {
    const existing = await this.getEmbedding(memoryId);
    if (!existing) return true;

    const currentHash = hashContent(content);
    return existing.contentHash !== currentHash;
  }

  /**
   * Search for similar memories using vector similarity
   */
  async searchSimilar(
    queryVector: number[],
    options: {
      threshold?: number;
      limit?: number;
      excludeIds?: string[];
    } = {}
  ): Promise<SearchResult[]> {
    if (!this.db) throw new Error('Database not initialized');

    const { threshold = 0.5, limit = 10, excludeIds = [] } = options;

    // Get all embeddings
    const rows = this.db.prepare('SELECT memory_id, vector FROM embeddings')
      .all() as Array<{ memory_id: string; vector: Buffer }>;

    const results: SearchResult[] = [];

    for (const row of rows) {
      if (excludeIds.includes(row.memory_id)) continue;

      const floatArray = new Float32Array(
        row.vector.buffer,
        row.vector.byteOffset,
        row.vector.byteLength / 4
      );

      const vector = Array.from(floatArray);
      const similarity = cosineSimilarity(queryVector, vector);

      if (similarity >= threshold) {
        results.push({
          memoryId: row.memory_id,
          score: similarity,
          vector
        });
      }
    }

    // Sort by similarity score descending
    results.sort((a, b) => b.score - a.score);

    return results.slice(0, limit);
  }

  /**
   * Delete embedding for a memory
   */
  async deleteEmbedding(memoryId: string): Promise<void> {
    if (!this.db) throw new Error('Database not initialized');

    this.db.prepare('DELETE FROM embeddings WHERE memory_id = ?').run(memoryId);
  }

  /**
   * Get all embeddings for batch operations
   */
  async getAllEmbeddings(): Promise<Embedding[]> {
    if (!this.db) throw new Error('Database not initialized');

    const rows = this.db.prepare('SELECT * FROM embeddings').all() as Array<{
      memory_id: string;
      vector: Buffer;
      model: string;
      content_hash: string;
      generated_at: number;
    }>;

    return rows.map(row => {
      const floatArray = new Float32Array(
        row.vector.buffer,
        row.vector.byteOffset,
        row.vector.byteLength / 4
      );

      return {
        memoryId: row.memory_id,
        vector: Array.from(floatArray),
        model: row.model,
        contentHash: row.content_hash,
        generatedAt: new Date(row.generated_at)
      };
    });
  }

  /**
   * Calculate similarity between two memory embeddings
   */
  async calculateSimilarity(memoryId1: string, memoryId2: string): Promise<number> {
    const embedding1 = await this.getEmbedding(memoryId1);
    const embedding2 = await this.getEmbedding(memoryId2);

    if (!embedding1 || !embedding2) return 0;

    return cosineSimilarity(embedding1.vector, embedding2.vector);
  }

  /**
   * Get embedding statistics
   */
  async getStats(): Promise<{
    totalEmbeddings: number;
    model: string;
    dimensions: number;
    oldestEmbedding?: Date;
    newestEmbedding?: Date;
  }> {
    if (!this.db) throw new Error('Database not initialized');

    const count = this.db.prepare('SELECT COUNT(*) as count FROM embeddings')
      .get() as { count: number };

    const oldest = this.db.prepare('SELECT MIN(generated_at) as date FROM embeddings')
      .get() as { date: number } | undefined;

    const newest = this.db.prepare('SELECT MAX(generated_at) as date FROM embeddings')
      .get() as { date: number } | undefined;

    return {
      totalEmbeddings: count.count,
      model: this.config.model,
      dimensions: this.config.dimensions,
      oldestEmbedding: oldest?.date ? new Date(oldest.date) : undefined,
      newestEmbedding: newest?.date ? new Date(newest.date) : undefined
    };
  }

  /**
   * Clean up old embeddings that are no longer needed
   */
  async cleanup(olderThanDays: number = 30): Promise<number> {
    if (!this.db) throw new Error('Database not initialized');

    const cutoff = Date.now() - (olderThanDays * 24 * 60 * 60 * 1000);

    const result = this.db.prepare(
      'DELETE FROM embeddings WHERE generated_at < ?'
    ).run(cutoff);

    return result.changes;
  }

  /**
   * Close database connection
   */
  async close(): Promise<void> {
    if (this.db) {
      this.db.close();
      this.db = null;
    }
  }
}

/**
 * Create an embedding service from environment
 */
export async function createEmbeddingService(
  projectPath: string,
  env: Record<string, string | undefined> = process.env
): Promise<EmbeddingService> {
  // Determine best available provider
  let provider: EmbeddingConfig['provider'] = 'local';
  let apiKey: string | undefined;
  let model: string | undefined;
  let baseUrl: string | undefined;

  if (env.ANTHROPIC_API_KEY) {
    provider = 'anthropic';
    apiKey = env.ANTHROPIC_API_KEY;
    model = 'claude-3-5-sonnet-20241022';
  } else if (env.OPENAI_API_KEY) {
    provider = 'openai';
    apiKey = env.OPENAI_API_KEY;
    model = 'text-embedding-3-small';
  } else if (env.OLLAMA_BASE_URL) {
    provider = 'ollama';
    baseUrl = env.OLLAMA_BASE_URL;
    model = 'nomic-embed-text';
  }

  const service = new EmbeddingService(projectPath, {
    provider,
    apiKey,
    model,
    baseUrl,
    dimensions: 384,
    batchSize: 100
  });

  await service.initialize();
  return service;
}
