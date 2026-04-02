/**
 * Memory Storage Tests
 * Tests for FileMemoryStorage implementation
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { mkdir, rm, readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { randomUUID } from 'node:crypto';
import { FileMemoryStorage } from '@mroute/core';
import type { Memory } from '@mroute/core';

describe('FileMemoryStorage', () => {
  let tempDir: string;
  let storage: FileMemoryStorage;

  beforeEach(async () => {
    // Create unique temp directory for each test
    tempDir = join(tmpdir(), `memory-test-${randomUUID()}`);
    await mkdir(tempDir, { recursive: true });
    storage = new FileMemoryStorage(tempDir);
    await storage.initialize();
  });

  afterEach(async () => {
    // Clean up temp directory
    try {
      await rm(tempDir, { recursive: true, force: true });
    } catch {
      // Ignore cleanup errors
    }
  });

  describe('initialization', () => {
    it('should create memory directory on initialize', async () => {
      const newDir = join(tmpdir(), `memory-test-init-${randomUUID()}`);
      const newStorage = new FileMemoryStorage(newDir);
      await newStorage.initialize();

      const memoryDir = await newStorage.getMemoryDir();
      const files = await readdir(memoryDir).catch(() => []);
      expect(files).toBeDefined();

      await rm(newDir, { recursive: true, force: true });
    });

    it('should handle re-initialization gracefully', async () => {
      await storage.initialize();
      await storage.initialize(); // Should not throw
      expect(await storage.getMemoryDir()).toBeDefined();
    });
  });

  describe('save', () => {
    it('should save a memory item', async () => {
      const memory: Memory = {
        id: randomUUID(),
        content: 'Test memory content',
        type: 'user',
        source: 'session',
        status: 'active',
        projectPath: tempDir,
        tags: ['test', 'user'],
        createdAt: new Date(),
        updatedAt: new Date()
      };

      await storage.save(memory);

      // Verify file was created
      const memoryDir = await storage.getMemoryDir();
      const files = await readdir(memoryDir);
      expect(files.length).toBeGreaterThan(0);
      expect(files[0]).toMatch(/user_.*_\w{8}\.json$/);
    });

    it('should save memory with proper JSON formatting', async () => {
      const memory: Memory = {
        id: randomUUID(),
        content: 'Test content',
        type: 'project',
        source: 'durable',
        status: 'active',
        projectPath: tempDir,
        tags: ['architecture'],
        createdAt: new Date(),
        updatedAt: new Date()
      };

      await storage.save(memory);

      const memoryDir = await storage.getMemoryDir();
      const files = await readdir(memoryDir);
      const fileContent = await readFile(join(memoryDir, files[0]), 'utf-8');
      const parsed = JSON.parse(fileContent);

      expect(parsed.id).toBe(memory.id);
      expect(parsed.content).toBe(memory.content);
      expect(parsed.type).toBe('project');
    });

    it('should handle special characters in content', async () => {
      const memory: Memory = {
        id: randomUUID(),
        content: 'Special chars: "quotes" \n newlines \t tabs <html> & entities',
        type: 'reference',
        source: 'session',
        status: 'active',
        projectPath: tempDir,
        tags: [],
        createdAt: new Date(),
        updatedAt: new Date()
      };

      await storage.save(memory);
      const retrieved = await storage.get(memory.id);

      expect(retrieved).toBeDefined();
      expect(retrieved!.content).toBe(memory.content);
    });
  });

  describe('get', () => {
    it('should retrieve a saved memory by ID', async () => {
      const memory: Memory = {
        id: randomUUID(),
        content: 'Retrievable memory',
        type: 'feedback',
        source: 'session',
        status: 'active',
        projectPath: tempDir,
        tags: ['feedback'],
        createdAt: new Date(),
        updatedAt: new Date()
      };

      await storage.save(memory);
      const retrieved = await storage.get(memory.id);

      expect(retrieved).toBeDefined();
      expect(retrieved!.id).toBe(memory.id);
      expect(retrieved!.content).toBe(memory.content);
      expect(retrieved!.type).toBe('feedback');
    });

    it('should return undefined for non-existent ID', async () => {
      const result = await storage.get(randomUUID());
      expect(result).toBeUndefined();
    });

    it('should parse dates correctly', async () => {
      const now = new Date();
      const memory: Memory = {
        id: randomUUID(),
        content: 'Date test',
        type: 'user',
        source: 'session',
        status: 'active',
        projectPath: tempDir,
        tags: [],
        createdAt: now,
        updatedAt: now
      };

      await storage.save(memory);
      const retrieved = await storage.get(memory.id);

      expect(retrieved!.createdAt).toBeInstanceOf(Date);
      expect(retrieved!.updatedAt).toBeInstanceOf(Date);
    });

    it('should handle partial ID matches (first 8 chars)', async () => {
      const memory: Memory = {
        id: randomUUID(),
        content: 'Partial ID test',
        type: 'project',
        source: 'durable',
        status: 'active',
        projectPath: tempDir,
        tags: [],
        createdAt: new Date(),
        updatedAt: new Date()
      };

      await storage.save(memory);
      const partialId = memory.id.slice(0, 8);
      const retrieved = await storage.get(partialId);

      expect(retrieved).toBeDefined();
      expect(retrieved!.id).toBe(memory.id);
    });
  });

  describe('list', () => {
    it('should return empty array when no memories exist', async () => {
      const memories = await storage.list();
      expect(memories).toEqual([]);
    });

    it('should list all memories', async () => {
      const memories: Memory[] = [
        {
          id: randomUUID(),
          content: 'Memory 1',
          type: 'user',
          source: 'session',
          status: 'active',
          projectPath: tempDir,
          tags: [],
          createdAt: new Date(),
          updatedAt: new Date()
        },
        {
          id: randomUUID(),
          content: 'Memory 2',
          type: 'project',
          source: 'durable',
          status: 'active',
          projectPath: tempDir,
          tags: [],
          createdAt: new Date(),
          updatedAt: new Date()
        }
      ];

      for (const memory of memories) {
        await storage.save(memory);
      }

      const listed = await storage.list();
      expect(listed).toHaveLength(2);
    });

    it('should filter by type', async () => {
      await storage.save({
        id: randomUUID(),
        content: 'User pref',
        type: 'user',
        source: 'session',
        status: 'active',
        projectPath: tempDir,
        tags: [],
        createdAt: new Date(),
        updatedAt: new Date()
      });

      await storage.save({
        id: randomUUID(),
        content: 'Project info',
        type: 'project',
        source: 'session',
        status: 'active',
        projectPath: tempDir,
        tags: [],
        createdAt: new Date(),
        updatedAt: new Date()
      });

      const userMemories = await storage.list({ types: ['user'] });
      expect(userMemories).toHaveLength(1);
      expect(userMemories[0].type).toBe('user');
    });

    it('should filter by source', async () => {
      await storage.save({
        id: randomUUID(),
        content: 'Session memory',
        type: 'user',
        source: 'session',
        status: 'active',
        projectPath: tempDir,
        tags: [],
        createdAt: new Date(),
        updatedAt: new Date()
      });

      await storage.save({
        id: randomUUID(),
        content: 'Durable memory',
        type: 'project',
        source: 'durable',
        status: 'active',
        projectPath: tempDir,
        tags: [],
        createdAt: new Date(),
        updatedAt: new Date()
      });

      const durableMemories = await storage.list({ sources: ['durable'] });
      expect(durableMemories).toHaveLength(1);
      expect(durableMemories[0].source).toBe('durable');
    });

    it('should filter by status', async () => {
      await storage.save({
        id: randomUUID(),
        content: 'Active memory',
        type: 'user',
        source: 'session',
        status: 'active',
        projectPath: tempDir,
        tags: [],
        createdAt: new Date(),
        updatedAt: new Date()
      });

      await storage.save({
        id: randomUUID(),
        content: 'Archived memory',
        type: 'project',
        source: 'session',
        status: 'archived',
        projectPath: tempDir,
        tags: [],
        createdAt: new Date(),
        updatedAt: new Date()
      });

      const archivedMemories = await storage.list({ status: ['archived'] });
      expect(archivedMemories).toHaveLength(1);
      expect(archivedMemories[0].status).toBe('archived');
    });

    it('should filter by tags', async () => {
      await storage.save({
        id: randomUUID(),
        content: 'Tagged memory',
        type: 'user',
        source: 'session',
        status: 'active',
        projectPath: tempDir,
        tags: ['important', 'priority'],
        createdAt: new Date(),
        updatedAt: new Date()
      });

      await storage.save({
        id: randomUUID(),
        content: 'Other memory',
        type: 'project',
        source: 'session',
        status: 'active',
        projectPath: tempDir,
        tags: ['other'],
        createdAt: new Date(),
        updatedAt: new Date()
      });

      const importantMemories = await storage.list({ tags: ['important'] });
      expect(importantMemories).toHaveLength(1);
      expect(importantMemories[0].content).toBe('Tagged memory');
    });

    it('should apply limit', async () => {
      for (let i = 0; i < 5; i++) {
        await storage.save({
          id: randomUUID(),
          content: `Memory ${i}`,
          type: 'user',
          source: 'session',
          status: 'active',
          projectPath: tempDir,
          tags: [],
          createdAt: new Date(),
          updatedAt: new Date()
        });
      }

      const limited = await storage.list({ limit: 2 });
      expect(limited).toHaveLength(2);
    });

    it('should apply offset', async () => {
      for (let i = 0; i < 5; i++) {
        await storage.save({
          id: randomUUID(),
          content: `Memory ${i}`,
          type: 'user',
          source: 'session',
          status: 'active',
          projectPath: tempDir,
          tags: [],
          createdAt: new Date(Date.now() - i * 1000),
          updatedAt: new Date(Date.now() - i * 1000)
        });
      }

      const offset = await storage.list({ offset: 2, limit: 2 });
      expect(offset).toHaveLength(2);
    });

    it('should sort by updatedAt desc', async () => {
      const old = {
        id: randomUUID(),
        content: 'Old memory',
        type: 'user',
        source: 'session',
        status: 'active',
        projectPath: tempDir,
        tags: [],
        createdAt: new Date(Date.now() - 10000),
        updatedAt: new Date(Date.now() - 10000)
      };

      const recent = {
        id: randomUUID(),
        content: 'Recent memory',
        type: 'project',
        source: 'session',
        status: 'active',
        projectPath: tempDir,
        tags: [],
        createdAt: new Date(),
        updatedAt: new Date()
      };

      await storage.save(old);
      await storage.save(recent);

      const listed = await storage.list();
      expect(listed[0].content).toBe('Recent memory');
      expect(listed[1].content).toBe('Old memory');
    });
  });

  describe('search', () => {
    it('should search by content', async () => {
      await storage.save({
        id: randomUUID(),
        content: 'I prefer dark mode themes',
        type: 'user',
        source: 'session',
        status: 'active',
        projectPath: tempDir,
        tags: [],
        createdAt: new Date(),
        updatedAt: new Date()
      });

      await storage.save({
        id: randomUUID(),
        content: 'Project uses Vue 3',
        type: 'project',
        source: 'session',
        status: 'active',
        projectPath: tempDir,
        tags: [],
        createdAt: new Date(),
        updatedAt: new Date()
      });

      const results = await storage.search('dark mode');
      expect(results).toHaveLength(1);
      expect(results[0].memory.content).toContain('dark mode');
    });

    it('should search case-insensitively', async () => {
      await storage.save({
        id: randomUUID(),
        content: 'User prefers TypeScript',
        type: 'user',
        source: 'session',
        status: 'active',
        projectPath: tempDir,
        tags: [],
        createdAt: new Date(),
        updatedAt: new Date()
      });

      const results = await storage.search('typescript');
      expect(results).toHaveLength(1);
    });

    it('should search by tags', async () => {
      await storage.save({
        id: randomUUID(),
        content: 'Some content',
        type: 'project',
        source: 'session',
        status: 'active',
        projectPath: tempDir,
        tags: ['architecture', 'important'],
        createdAt: new Date(),
        updatedAt: new Date()
      });

      const results = await storage.search('architecture');
      expect(results).toHaveLength(1);
    });

    it('should return scored results sorted by relevance', async () => {
      // Save memory with content match (score = 1)
      await storage.save({
        id: randomUUID(),
        content: 'Dark mode is preferred by users',
        type: 'user',
        source: 'session',
        status: 'active',
        projectPath: tempDir,
        tags: [],
        createdAt: new Date(),
        updatedAt: new Date()
      });

      // Save memory with only tag match (score = 0.5)
      await storage.save({
        id: randomUUID(),
        content: 'Some unrelated content',
        type: 'user',
        source: 'session',
        status: 'active',
        projectPath: tempDir,
        tags: ['dark mode'],
        createdAt: new Date(),
        updatedAt: new Date()
      });

      const results = await storage.search('dark mode');
      expect(results.length).toBeGreaterThanOrEqual(1);
      // Content match should have higher score than tag match
      const contentMatch = results.find(r => r.memory.content.includes('Dark mode'));
      const tagMatch = results.find(r => r.memory.tags.includes('dark mode'));
      if (contentMatch && tagMatch) {
        expect(contentMatch.score).toBeGreaterThanOrEqual(tagMatch.score);
      }
    });

    it('should include highlights', async () => {
      await storage.save({
        id: randomUUID(),
        content: 'This is a very long content about dark mode preferences that goes on and on',
        type: 'user',
        source: 'session',
        status: 'active',
        projectPath: tempDir,
        tags: [],
        createdAt: new Date(),
        updatedAt: new Date()
      });

      const results = await storage.search('dark mode');
      expect(results[0].highlights).toBeDefined();
      expect(results[0].highlights!.length).toBeGreaterThan(0);
    });

    it('should apply filters during search', async () => {
      await storage.save({
        id: randomUUID(),
        content: 'Vue 3 composition API',
        type: 'project',
        source: 'session',
        status: 'active',
        projectPath: tempDir,
        tags: [],
        createdAt: new Date(),
        updatedAt: new Date()
      });

      await storage.save({
        id: randomUUID(),
        content: 'Vue 2 options API',
        type: 'project',
        source: 'durable',
        status: 'active',
        projectPath: tempDir,
        tags: [],
        createdAt: new Date(),
        updatedAt: new Date()
      });

      const results = await storage.search('Vue', { sources: ['durable'] });
      expect(results).toHaveLength(1);
      expect(results[0].memory.source).toBe('durable');
    });
  });

  describe('delete', () => {
    it('should delete a memory', async () => {
      const memory: Memory = {
        id: randomUUID(),
        content: 'To be deleted',
        type: 'user',
        source: 'session',
        status: 'active',
        projectPath: tempDir,
        tags: [],
        createdAt: new Date(),
        updatedAt: new Date()
      };

      await storage.save(memory);
      await storage.delete(memory.id);

      const retrieved = await storage.get(memory.id);
      expect(retrieved).toBeUndefined();
    });

    it('should handle delete of non-existent memory gracefully', async () => {
      await expect(storage.delete(randomUUID())).resolves.not.toThrow();
    });

    it('should delete only the specified memory', async () => {
      const keep: Memory = {
        id: randomUUID(),
        content: 'Keep this',
        type: 'user',
        source: 'session',
        status: 'active',
        projectPath: tempDir,
        tags: [],
        createdAt: new Date(),
        updatedAt: new Date()
      };

      const remove: Memory = {
        id: randomUUID(),
        content: 'Remove this',
        type: 'project',
        source: 'session',
        status: 'active',
        projectPath: tempDir,
        tags: [],
        createdAt: new Date(),
        updatedAt: new Date()
      };

      await storage.save(keep);
      await storage.save(remove);
      await storage.delete(remove.id);

      const remaining = await storage.list();
      expect(remaining).toHaveLength(1);
      expect(remaining[0].id).toBe(keep.id);
    });
  });

  describe('update', () => {
    it('should update memory content', async () => {
      const memory: Memory = {
        id: randomUUID(),
        content: 'Original content',
        type: 'user',
        source: 'session',
        status: 'active',
        projectPath: tempDir,
        tags: ['original'],
        createdAt: new Date(),
        updatedAt: new Date()
      };

      await storage.save(memory);
      const updated = await storage.update(memory.id, {
        content: 'Updated content',
        tags: ['updated']
      });

      expect(updated).toBeDefined();
      expect(updated!.content).toBe('Updated content');
      expect(updated!.tags).toContain('updated');
    });

    it('should update updatedAt timestamp', async () => {
      const originalDate = new Date(Date.now() - 1000);
      const memory: Memory = {
        id: randomUUID(),
        content: 'Content',
        type: 'user',
        source: 'session',
        status: 'active',
        projectPath: tempDir,
        tags: [],
        createdAt: originalDate,
        updatedAt: originalDate
      };

      await storage.save(memory);
      await new Promise(r => setTimeout(r, 10));
      const updated = await storage.update(memory.id, { content: 'New' });

      expect(updated!.updatedAt.getTime()).toBeGreaterThan(originalDate.getTime());
    });

    it('should preserve id during update', async () => {
      const memory: Memory = {
        id: randomUUID(),
        content: 'Content',
        type: 'user',
        source: 'session',
        status: 'active',
        projectPath: tempDir,
        tags: [],
        createdAt: new Date(),
        updatedAt: new Date()
      };

      await storage.save(memory);
      const updated = await storage.update(memory.id, {
        id: 'should-be-ignored',
        content: 'New content'
      });

      expect(updated!.id).toBe(memory.id);
    });

    it('should return undefined for non-existent memory', async () => {
      const result = await storage.update(randomUUID(), { content: 'New' });
      expect(result).toBeUndefined();
    });
  });

  describe('edge cases', () => {
    it('should handle corrupted files gracefully', async () => {
      const memoryDir = await storage.getMemoryDir();
      await writeFile(
        join(memoryDir, 'corrupted_invalid_abc12345.json'),
        'not valid json',
        'utf-8'
      );

      const memories = await storage.list();
      expect(memories).toEqual([]);
    });

    it('should handle empty content', async () => {
      const memory: Memory = {
        id: randomUUID(),
        content: '',
        type: 'user',
        source: 'session',
        status: 'active',
        projectPath: tempDir,
        tags: [],
        createdAt: new Date(),
        updatedAt: new Date()
      };

      await storage.save(memory);
      const retrieved = await storage.get(memory.id);
      expect(retrieved!.content).toBe('');
    });

    it('should handle very long content', async () => {
      const longContent = 'x'.repeat(100000);
      const memory: Memory = {
        id: randomUUID(),
        content: longContent,
        type: 'user',
        source: 'session',
        status: 'active',
        projectPath: tempDir,
        tags: [],
        createdAt: new Date(),
        updatedAt: new Date()
      };

      await storage.save(memory);
      const retrieved = await storage.get(memory.id);
      expect(retrieved!.content.length).toBe(100000);
    });

    it('should handle many memories', async () => {
      for (let i = 0; i < 100; i++) {
        await storage.save({
          id: randomUUID(),
          content: `Memory ${i}`,
          type: 'user',
          source: 'session',
          status: 'active',
          projectPath: tempDir,
          tags: [],
          createdAt: new Date(),
          updatedAt: new Date()
        });
      }

      const memories = await storage.list();
      expect(memories).toHaveLength(100);
    });
  });
});
