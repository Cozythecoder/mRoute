/**
 * SessionMemory Service - Auto-extract memories from conversation sessions
 * Captures user preferences, feedback, and project references automatically
 */

import { randomUUID } from 'node:crypto';
import type { Memory, MemoryType, SessionMemoryConfig, MemoryExtraction } from './types.js';
import { FileMemoryStorage } from './storage.js';

export interface ConversationMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: Date;
}

export interface SessionContext {
  sessionId: string;
  projectPath: string;
  messages: ConversationMessage[];
  metadata?: Record<string, unknown>;
}

const DEFAULT_CONFIG: SessionMemoryConfig = {
  maxMemories: 100,
  autoExtract: true,
  extractThreshold: 0.7,
  persistPath: ''
};

// Simple extraction patterns - can be enhanced with LLM-based extraction
const EXTRACTION_PATTERNS: Array<{ pattern: RegExp; type: MemoryType; confidence: number }> = [
  // User preferences
  { pattern: /i (?:prefer|like|want|need) (.+)/i, type: 'user', confidence: 0.8 },
  { pattern: /my (?:preference|favorite|choice) is (.+)/i, type: 'user', confidence: 0.9 },
  { pattern: /(?:don't|do not) (?:like|prefer|want) (.+)/i, type: 'user', confidence: 0.8 },
  { pattern: /(?:always|usually) use (.+)/i, type: 'user', confidence: 0.85 },

  // Feedback
  { pattern: /that (?:was|is) (?:helpful|useful|great|good|awesome)/i, type: 'feedback', confidence: 0.75 },
  { pattern: /thanks?(?: you)? (?:for|that)/i, type: 'feedback', confidence: 0.7 },
  { pattern: /(?:not|isn't|doesn't) work/i, type: 'feedback', confidence: 0.8 },
  { pattern: /(?:error|bug|issue|problem) (?:with|in) (.+)/i, type: 'feedback', confidence: 0.85 },

  // Project references
  { pattern: /in this project,? we (?:use|have|do) (.+)/i, type: 'project', confidence: 0.9 },
  { pattern: /this (?:is|uses) (?:a|an) (.+?) (?:project|app|service)/i, type: 'project', confidence: 0.85 },
  { pattern: /(?:architecture|pattern|style) (?:is|uses?) (.+)/i, type: 'project', confidence: 0.9 },
  { pattern: /(?:tech|technology) stack (?:is|includes?) (.+)/i, type: 'project', confidence: 0.9 },

  // References (external resources)
  { pattern: /(?:see|check|look at|read) (.+?) (?:for|to|about)/i, type: 'reference', confidence: 0.7 },
  { pattern: /(?:documentation|docs?|guide) (?:for|at) (.+)/i, type: 'reference', confidence: 0.75 },
  { pattern: /(?:https?:\/\/[^\s]+)/i, type: 'reference', confidence: 0.9 },
];

export class SessionMemory {
  private storage: FileMemoryStorage;
  private config: SessionMemoryConfig;
  private sessionCache: Map<string, Memory[]> = new Map();

  constructor(projectPath: string, config?: Partial<SessionMemoryConfig>) {
    this.storage = new FileMemoryStorage(projectPath);
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  async initialize(): Promise<void> {
    await this.storage.initialize();
  }

  /**
   * Process a conversation session and extract memories
   */
  async processSession(context: SessionContext): Promise<Memory[]> {
    const extractedMemories: Memory[] = [];

    // Analyze each user message for memory-worthy content
    const userMessages = context.messages.filter(m => m.role === 'user');

    for (const message of userMessages) {
      const extractions = await this.extractFromMessage(message.content);

      for (const extraction of extractions) {
        if (extraction.confidence >= this.config.extractThreshold) {
          const memory = await this.createMemory({
            content: extraction.content,
            type: extraction.type,
            source: 'session',
            projectPath: context.projectPath,
            sessionId: context.sessionId,
            tags: extraction.tags,
            metadata: {
              confidence: extraction.confidence,
              reasoning: extraction.reasoning,
              originalMessage: message.content.slice(0, 200)
            }
          });

          extractedMemories.push(memory);
        }
      }
    }

    // Cache session memories
    this.sessionCache.set(context.sessionId, extractedMemories);

    // Prune if over limit
    await this.pruneMemories();

    return extractedMemories;
  }

  /**
   * Manually create a memory from session context
   */
  async remember(
    content: string,
    type: MemoryType,
    sessionId: string,
    projectPath: string,
    tags?: string[],
    metadata?: Record<string, unknown>
  ): Promise<Memory> {
    return this.createMemory({
      content,
      type,
      source: 'session',
      projectPath,
      sessionId,
      tags: tags ?? [],
      metadata
    });
  }

  /**
   * Recall memories relevant to a query
   */
  async recall(query: string, sessionId?: string, limit = 5): Promise<Memory[]> {
    const results = await this.storage.search(query, {
      sources: ['session'],
      limit,
      sessionId
    });

    return results.map(r => r.memory);
  }

  /**
   * Get all session memories for a specific session
   */
  async getSessionMemories(sessionId: string): Promise<Memory[]> {
    // Check cache first
    if (this.sessionCache.has(sessionId)) {
      return this.sessionCache.get(sessionId)!;
    }

    return this.storage.list({
      sources: ['session'],
      sessionId,
      limit: this.config.maxMemories
    });
  }

  /**
   * Get recent session memories across all sessions
   */
  async getRecentMemories(limit = 20): Promise<Memory[]> {
    return this.storage.list({
      sources: ['session'],
      limit,
      status: ['active']
    });
  }

  /**
   * Delete a session memory
   */
  async forget(memoryId: string): Promise<void> {
    await this.storage.delete(memoryId);

    // Remove from cache
    for (const [sessionId, memories] of this.sessionCache.entries()) {
      const filtered = memories.filter(m => m.id !== memoryId);
      if (filtered.length !== memories.length) {
        this.sessionCache.set(sessionId, filtered);
      }
    }
  }

  /**
   * Archive old session memories
   */
  async archiveOld(olderThanDays = 7): Promise<number> {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - olderThanDays);

    const memories = await this.storage.list({ sources: ['session'] });
    let archived = 0;

    for (const memory of memories) {
      if (memory.updatedAt < cutoff && memory.status === 'active') {
        await this.storage.update(memory.id, { status: 'archived' });
        archived++;
      }
    }

    return archived;
  }

  /**
   * Extract memories from a message using patterns
   * Can be enhanced with LLM-based extraction
   */
  private async extractFromMessage(content: string): Promise<MemoryExtraction[]> {
    const extractions: MemoryExtraction[] = [];

    for (const { pattern, type, confidence } of EXTRACTION_PATTERNS) {
      const matches = content.matchAll(new RegExp(pattern, 'gi'));

      for (const match of matches) {
        const extractedContent = match[1] ?? match[0];
        if (extractedContent && extractedContent.length > 10) {
          extractions.push({
            content: extractedContent.slice(0, 500),
            type,
            confidence,
            reasoning: `Pattern match: ${pattern.source}`,
            tags: [type, 'auto-extracted']
          });
        }
      }
    }

    return extractions;
  }

  private async createMemory(params: {
    content: string;
    type: MemoryType;
    source: 'session' | 'durable' | 'team';
    projectPath: string;
    sessionId?: string;
    tags: string[];
    metadata?: Record<string, unknown>;
  }): Promise<Memory> {
    const memory: Memory = {
      id: randomUUID(),
      content: params.content,
      type: params.type,
      source: params.source,
      status: 'active',
      projectPath: params.projectPath,
      sessionId: params.sessionId,
      tags: params.tags,
      createdAt: new Date(),
      updatedAt: new Date(),
      metadata: params.metadata
    };

    await this.storage.save(memory);
    return memory;
  }

  private async pruneMemories(): Promise<void> {
    const allMemories = await this.storage.list({ sources: ['session'] });

    if (allMemories.length > this.config.maxMemories) {
      // Sort by updatedAt, oldest first
      const sorted = allMemories.sort((a, b) => a.updatedAt.getTime() - b.updatedAt.getTime());
      const toDelete = sorted.slice(0, allMemories.length - this.config.maxMemories);

      for (const memory of toDelete) {
        await this.storage.update(memory.id, { status: 'archived' });
      }
    }
  }
}
