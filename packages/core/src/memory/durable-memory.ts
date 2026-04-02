/**
 * DurableMemory Service - Long-term memory extraction and management
 * Promotes session memories to durable knowledge, updates Magic Docs
 */

import { randomUUID } from 'node:crypto';
import { readFile, writeFile, access } from 'node:fs/promises';
import { join } from 'node:path';
import type { Memory, MemoryType, DurableMemoryConfig, MagicDocUpdate } from './types.js';
import { FileMemoryStorage } from './storage.js';

const DEFAULT_CONFIG: DurableMemoryConfig = {
  magicDocPath: 'CLAUDE.md',
  autoUpdateMagicDoc: true,
  extractionModel: 'claude-3-5-sonnet-20241022',
  minConfidence: 0.8
};

interface ExtractionCandidate {
  content: string;
  type: MemoryType;
  confidence: number;
  reasoning: string;
  sourceMemoryId: string;
}

export class DurableMemory {
  private storage: FileMemoryStorage;
  private config: DurableMemoryConfig;

  constructor(projectPath: string, config?: Partial<DurableMemoryConfig>) {
    this.storage = new FileMemoryStorage(projectPath);
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  async initialize(): Promise<void> {
    await this.storage.initialize();
  }

  /**
   * Extract durable memories from session memories
   * Uses heuristics/LLM to identify high-value knowledge
   */
  async extractDurableMemories(sessionMemories: Memory[]): Promise<Memory[]> {
    const candidates = await this.identifyCandidates(sessionMemories);
    const extracted: Memory[] = [];

    for (const candidate of candidates) {
      if (candidate.confidence >= this.config.minConfidence) {
        const memory = await this.promoteToDurable(candidate);
        extracted.push(memory);
      }
    }

    return extracted;
  }

  /**
   * Promote a session memory to durable status
   */
  async promote(memoryId: string): Promise<Memory | undefined> {
    const memory = await this.storage.get(memoryId);
    if (!memory) return undefined;

    // Update to durable source and promoted status
    const updated = await this.storage.update(memoryId, {
      source: 'durable',
      status: 'promoted',
      updatedAt: new Date()
    });

    return updated;
  }

  /**
   * Create a manual durable memory
   */
  async create(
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
      source: 'durable',
      status: 'active',
      projectPath,
      tags: tags ?? [type, 'manual'],
      createdAt: new Date(),
      updatedAt: new Date(),
      ...(metadata !== undefined && { metadata })
    };

    await this.storage.save(memory);
    return memory;
  }

  /**
   * Search durable memories
   */
  async search(query: string, limit = 10): Promise<Memory[]> {
    const results = await this.storage.search(query, {
      sources: ['durable'],
      limit,
      status: ['active', 'promoted']
    });

    return results.map(r => r.memory);
  }

  /**
   * List all durable memories
   */
  async list(filter?: { type?: MemoryType; tags?: string[] }): Promise<Memory[]> {
    return this.storage.list({
      sources: ['durable'],
      ...(filter?.type && { types: [filter.type] }),
      ...(filter?.tags && { tags: filter.tags }),
      status: ['active', 'promoted'],
      limit: 1000
    });
  }

  /**
   * Update Magic Doc (CLAUDE.md) with extracted memories
   */
  async updateMagicDoc(projectPath: string): Promise<MagicDocUpdate[]> {
    if (!this.config.autoUpdateMagicDoc) {
      return [];
    }

    const updates: MagicDocUpdate[] = [];
    const magicDocPath = join(projectPath, this.config.magicDocPath);

    // Check if CLAUDE.md exists
    try {
      await access(magicDocPath);
    } catch {
      // Create initial CLAUDE.md if it doesn't exist
      await this.createMagicDoc(magicDocPath);
    }

    // Read current content
    let content = await readFile(magicDocPath, 'utf-8');

    // Get promoted memories
    const memories = await this.storage.list({
      sources: ['durable'],
      status: ['promoted'],
      limit: 100
    });

    // Group by type for different sections
    const byType = new Map<MemoryType, Memory[]>();
    for (const memory of memories) {
      const list = byType.get(memory.type) ?? [];
      list.push(memory);
      byType.set(memory.type, list);
    }

    // Update project preferences section
    if (byType.has('project')) {
      const projectMemories = byType.get('project')!;
      const section = this.buildProjectSection(projectMemories);
      content = this.updateSection(content, 'Project Preferences', section);

      updates.push({
        section: 'Project Preferences',
        content: section,
        memories: projectMemories.map(m => m.id),
        appliedAt: new Date()
      });
    }

    // Update user preferences section
    if (byType.has('user')) {
      const userMemories = byType.get('user')!;
      const section = this.buildUserSection(userMemories);
      content = this.updateSection(content, 'User Preferences', section);

      updates.push({
        section: 'User Preferences',
        content: section,
        memories: userMemories.map(m => m.id),
        appliedAt: new Date()
      });
    }

    // Update references section
    if (byType.has('reference')) {
      const refMemories = byType.get('reference')!;
      const section = this.buildReferenceSection(refMemories);
      content = this.updateSection(content, 'References', section);

      updates.push({
        section: 'References',
        content: section,
        memories: refMemories.map(m => m.id),
        appliedAt: new Date()
      });
    }

    // Write updated content
    await writeFile(magicDocPath, content, 'utf-8');

    // Mark memories as synced
    for (const memory of memories) {
      await this.storage.update(memory.id, { status: 'synced' });
    }

    return updates;
  }

  /**
   * Get durable memories ready for Magic Doc promotion
   */
  async getReadyForPromotion(): Promise<Memory[]> {
    return this.storage.list({
      sources: ['durable'],
      status: ['active'],
      limit: 100
    });
  }

  /**
   * Delete a durable memory
   */
  async delete(memoryId: string): Promise<void> {
    await this.storage.delete(memoryId);
  }

  private async identifyCandidates(sessionMemories: Memory[]): Promise<ExtractionCandidate[]> {
    const candidates: ExtractionCandidate[] = [];

    for (const memory of sessionMemories) {
      // Skip if already durable
      if (memory.source === 'durable') continue;

      // Calculate durability score
      const score = this.calculateDurabilityScore(memory);

      if (score >= this.config.minConfidence) {
        candidates.push({
          content: memory.content,
          type: memory.type,
          confidence: score,
          reasoning: this.getReasoning(memory),
          sourceMemoryId: memory.id
        });
      }
    }

    // Sort by confidence
    candidates.sort((a, b) => b.confidence - a.confidence);

    return candidates;
  }

  private calculateDurabilityScore(memory: Memory): number {
    let score = 0;

    // Base confidence from extraction
    const confidence = memory.metadata?.confidence;
    if (typeof confidence === 'number') {
      score += confidence * 0.5;
    }

    // Type-based scoring
    switch (memory.type) {
      case 'project':
        score += 0.3; // Project info is highly durable
        break;
      case 'user':
        score += 0.2; // User preferences are important
        break;
      case 'reference':
        score += 0.25; // References are durable
        break;
      case 'feedback':
        score += 0.1; // Feedback less durable
        break;
    }

    // Length factor - longer, more detailed memories score higher
    if (memory.content.length > 100) {
      score += 0.1;
    }

    // Recency boost
    const age = Date.now() - memory.createdAt.getTime();
    const ageDays = age / (1000 * 60 * 60 * 24);
    if (ageDays < 1) {
      score += 0.05; // Recent memories get small boost
    }

    return Math.min(score, 1.0);
  }

  private getReasoning(memory: Memory): string {
    const reasons: string[] = [];

    if (memory.metadata?.reasoning) {
      reasons.push(String(memory.metadata.reasoning));
    }

    reasons.push(`Type: ${memory.type}`);
    const conf = memory.metadata?.confidence;
    reasons.push(`Source confidence: ${typeof conf === 'number' ? conf : 'unknown'}`);

    return reasons.join(', ');
  }

  private async promoteToDurable(candidate: ExtractionCandidate): Promise<Memory> {
    const memory: Memory = {
      id: randomUUID(),
      content: candidate.content,
      type: candidate.type,
      source: 'durable',
      status: 'promoted',
      projectPath: '', // Will be set when promoted
      tags: [candidate.type, 'durable', 'auto-extracted'],
      createdAt: new Date(),
      updatedAt: new Date(),
      metadata: {
        confidence: candidate.confidence,
        reasoning: candidate.reasoning,
        sourceMemoryId: candidate.sourceMemoryId
      }
    };

    await this.storage.save(memory);

    // Archive the source memory
    await this.storage.update(candidate.sourceMemoryId, { status: 'archived' });

    return memory;
  }

  private async createMagicDoc(path: string): Promise<void> {
    const content = `# CLAUDE.md

This file contains project-specific knowledge and preferences learned during AI-assisted development sessions.

## Project Preferences

<!-- Auto-populated from durable memories -->

## User Preferences

<!-- Auto-populated from user memories -->

## References

<!-- Auto-populated from reference memories -->

---
*This file is automatically updated by mRoute memory system.*
`;

    await writeFile(path, content, 'utf-8');
  }

  private updateSection(content: string, sectionName: string, newSection: string): string {
    const sectionRegex = new RegExp(`(## ${sectionName}\\n)(.*?)(?=\\n## |\\n---|$)`, 's');

    if (sectionRegex.test(content)) {
      return content.replace(sectionRegex, `$1${newSection}\n\n`);
    } else {
      // Add section before the closing ---
      const closingIndex = content.lastIndexOf('---');
      if (closingIndex !== -1) {
        return content.slice(0, closingIndex) + `\n## ${sectionName}\n\n${newSection}\n\n` + content.slice(closingIndex);
      }
      return content + `\n\n## ${sectionName}\n\n${newSection}\n`;
    }
  }

  private buildProjectSection(memories: Memory[]): string {
    const items = memories.map(m => `- ${m.content}`);
    return items.join('\n');
  }

  private buildUserSection(memories: Memory[]): string {
    const byTag = new Map<string, Memory[]>();

    for (const memory of memories) {
      const tag = memory.tags.find(t => t !== 'user') ?? 'general';
      const list = byTag.get(tag) ?? [];
      list.push(memory);
      byTag.set(tag, list);
    }

    const sections: string[] = [];
    for (const [tag, tagMemories] of byTag.entries()) {
      sections.push(`### ${tag.charAt(0).toUpperCase() + tag.slice(1)}`);
      for (const memory of tagMemories) {
        sections.push(`- ${memory.content}`);
      }
      sections.push('');
    }

    return sections.join('\n');
  }

  private buildReferenceSection(memories: Memory[]): string {
    const items = memories.map(m => {
      const url = m.content.match(/https?:\/\/[^\s]+/)?.[0];
      if (url) {
        return `- [${m.content.slice(0, 50).replace(url, '').trim() || 'Link'}](${url})`;
      }
      return `- ${m.content}`;
    });
    return items.join('\n');
  }
}
