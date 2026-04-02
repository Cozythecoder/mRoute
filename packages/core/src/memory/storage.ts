/**
 * Memory System - File-based storage implementation
 * Stores memories in ~/.claude/projects/{project}/memory/
 */

import { mkdir, readFile, writeFile, readdir, unlink } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { homedir } from 'node:os';
import type { Memory, MemoryFilter, MemorySearchResult, MemoryStorage } from './types.js';

function getMemoryDir(projectPath: string): string {
  const normalizedPath = projectPath.replace(/[^a-zA-Z0-9]/g, '_');
  return join(homedir(), '.claude', 'projects', normalizedPath, 'memory');
}

function memoryToFilename(memory: Memory): string {
  const timestamp = memory.createdAt.toISOString().replace(/[:.]/g, '-');
  return `${memory.type}_${timestamp}_${memory.id.slice(0, 8)}.json`;
}

function parseMemoryFilename(filename: string): { type: string; id: string } | null {
  const match = filename.match(/^([a-z]+)_\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}Z_([a-f0-9]{8})\.json$/);
  if (!match) return null;
  return { type: match[1]!, id: match[2]! };
}

export class FileMemoryStorage implements MemoryStorage {
  private projectPath: string;
  private memoryDir: string;

  constructor(projectPath: string) {
    this.projectPath = resolve(projectPath);
    this.memoryDir = getMemoryDir(this.projectPath);
  }

  async initialize(): Promise<void> {
    await mkdir(this.memoryDir, { recursive: true });
  }

  async save(memory: Memory): Promise<void> {
    await this.initialize();
    const filename = memoryToFilename(memory);
    const filepath = join(this.memoryDir, filename);
    await writeFile(filepath, JSON.stringify(memory, null, 2), 'utf-8');
  }

  async get(id: string): Promise<Memory | undefined> {
    const files = await readdir(this.memoryDir).catch(() => []);

    for (const file of files) {
      if (!file.endsWith('.json')) continue;
      const parsed = parseMemoryFilename(file);
      if (parsed && parsed.id === id.slice(0, 8)) {
        const filepath = join(this.memoryDir, file);
        const content = await readFile(filepath, 'utf-8');
        const memory = JSON.parse(content) as Memory;
        memory.createdAt = new Date(memory.createdAt);
        memory.updatedAt = new Date(memory.updatedAt);
        return memory;
      }
    }

    return undefined;
  }

  async list(filter?: MemoryFilter): Promise<Memory[]> {
    await this.initialize();
    const files = await readdir(this.memoryDir).catch(() => [] as string[]);
    const memories: Memory[] = [];

    for (const file of files) {
      if (!file.endsWith('.json')) continue;

      try {
        const filepath = join(this.memoryDir, file);
        const content = await readFile(filepath, 'utf-8');
        const memory = JSON.parse(content) as Memory;
        memory.createdAt = new Date(memory.createdAt);
        memory.updatedAt = new Date(memory.updatedAt);

        if (this.matchesFilter(memory, filter)) {
          memories.push(memory);
        }
      } catch {
        // Skip corrupted files
      }
    }

    // Sort by updatedAt desc
    memories.sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());

    // Apply limit and offset
    const offset = filter?.offset ?? 0;
    const limit = filter?.limit ?? memories.length;
    return memories.slice(offset, offset + limit);
  }

  async search(query: string, filter?: MemoryFilter): Promise<MemorySearchResult[]> {
    const memories = await this.list(filter);
    const results: MemorySearchResult[] = [];

    const lowerQuery = query.toLowerCase();

    for (const memory of memories) {
      const contentScore = memory.content.toLowerCase().includes(lowerQuery) ? 1 : 0;
      const tagScore = memory.tags.some(tag => tag.toLowerCase().includes(lowerQuery)) ? 0.5 : 0;
      const typeScore = memory.type.toLowerCase().includes(lowerQuery) ? 0.3 : 0;

      const score = contentScore + tagScore + typeScore;

      if (score > 0) {
        results.push({
          memory,
          score,
          highlights: this.extractHighlights(memory.content, lowerQuery)
        });
      }
    }

    // Sort by score desc
    results.sort((a, b) => b.score - a.score);
    return results;
  }

  async delete(id: string): Promise<void> {
    const files = await readdir(this.memoryDir).catch(() => []);

    for (const file of files) {
      if (!file.endsWith('.json')) continue;
      const parsed = parseMemoryFilename(file);
      if (parsed && parsed.id === id.slice(0, 8)) {
        const filepath = join(this.memoryDir, file);
        await unlink(filepath);
        return;
      }
    }
  }

  async update(id: string, updates: Partial<Memory>): Promise<Memory | undefined> {
    const memory = await this.get(id);
    if (!memory) return undefined;

    // Delete old file
    await this.delete(id);

    // Update memory
    const updated: Memory = {
      ...memory,
      ...updates,
      id: memory.id,
      updatedAt: new Date()
    };

    // Save new file
    await this.save(updated);
    return updated;
  }

  private matchesFilter(memory: Memory, filter?: MemoryFilter): boolean {
    if (!filter) return true;

    if (filter.types && !filter.types.includes(memory.type)) return false;
    if (filter.sources && !filter.sources.includes(memory.source)) return false;
    if (filter.status && !filter.status.includes(memory.status)) return false;
    if (filter.tags && !filter.tags.some(tag => memory.tags.includes(tag))) return false;
    if (filter.sessionId && memory.sessionId !== filter.sessionId) return false;

    if (filter.searchQuery) {
      const query = filter.searchQuery.toLowerCase();
      const contentMatch = memory.content.toLowerCase().includes(query);
      const tagMatch = memory.tags.some(tag => tag.toLowerCase().includes(query));
      const typeMatch = memory.type.toLowerCase().includes(query);
      if (!contentMatch && !tagMatch && !typeMatch) return false;
    }

    return true;
  }

  private extractHighlights(content: string, query: string): string[] {
    const highlights: string[] = [];
    const lowerContent = content.toLowerCase();
    let index = lowerContent.indexOf(query);

    while (index !== -1 && highlights.length < 3) {
      const start = Math.max(0, index - 30);
      const end = Math.min(content.length, index + query.length + 30);
      const snippet = (start > 0 ? '...' : '') +
        content.slice(start, end) +
        (end < content.length ? '...' : '');
      highlights.push(snippet);
      index = lowerContent.indexOf(query, index + 1);
    }

    return highlights;
  }

  async getMemoryDir(): Promise<string> {
    return this.memoryDir;
  }
}
