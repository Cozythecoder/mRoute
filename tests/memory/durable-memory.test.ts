/**
 * Durable Memory Tests
 * Tests for long-term memory extraction and Magic Doc (CLAUDE.md) promotion
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdir, rm, readFile, writeFile, access } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { randomUUID } from 'node:crypto';
import { DurableMemory, FileMemoryStorage } from '@mroute/core';
import type { Memory, MemoryType } from '@mroute/core';

describe('DurableMemory', () => {
  let tempDir: string;
  let durableMemory: DurableMemory;

  beforeEach(async () => {
    tempDir = join(tmpdir(), `durable-memory-test-${randomUUID()}`);
    await mkdir(tempDir, { recursive: true });
    durableMemory = new DurableMemory(tempDir, {
      magicDocPath: 'CLAUDE.md',
      autoUpdateMagicDoc: true,
      minConfidence: 0.8
    });
    await durableMemory.initialize();
  });

  afterEach(async () => {
    try {
      await rm(tempDir, { recursive: true, force: true });
    } catch {
      // Ignore cleanup errors
    }
  });

  describe('initialization', () => {
    it('should initialize with default config', async () => {
      const dm = new DurableMemory(tempDir);
      await expect(dm.initialize()).resolves.not.toThrow();
    });

    it('should initialize with custom config', async () => {
      const dm = new DurableMemory(tempDir, {
        magicDocPath: 'CUSTOM.md',
        autoUpdateMagicDoc: false,
        minConfidence: 0.9
      });
      await expect(dm.initialize()).resolves.not.toThrow();
    });
  });

  describe('extractDurableMemories', () => {
    it('should extract high-confidence session memories', async () => {
      const sessionMemories: Memory[] = [
        {
          id: randomUUID(),
          content: 'Project uses Vue 3 with Composition API',
          type: 'project',
          source: 'session',
          status: 'active',
          projectPath: tempDir,
          tags: ['project', 'auto-extracted'],
          createdAt: new Date(),
          updatedAt: new Date(),
          metadata: { confidence: 0.9, reasoning: 'Type-based extraction' }
        }
      ];

      const extracted = await durableMemory.extractDurableMemories(sessionMemories);

      expect(extracted.length).toBeGreaterThan(0);
      expect(extracted[0].source).toBe('durable');
      expect(extracted[0].status).toBe('promoted');
    });

    it('should filter by confidence threshold', async () => {
      const sessionMemories: Memory[] = [
        {
          id: randomUUID(),
          content: 'Low confidence memory',
          type: 'feedback',
          source: 'session',
          status: 'active',
          projectPath: tempDir,
          tags: [],
          createdAt: new Date(),
          updatedAt: new Date(),
          metadata: { confidence: 0.5 }
        }
      ];

      const extracted = await durableMemory.extractDurableMemories(sessionMemories);

      expect(extracted).toHaveLength(0);
    });

    it('should skip already durable memories', async () => {
      const sessionMemories: Memory[] = [
        {
          id: randomUUID(),
          content: 'Already durable',
          type: 'project',
          source: 'durable', // Already durable
          status: 'active',
          projectPath: tempDir,
          tags: [],
          createdAt: new Date(),
          updatedAt: new Date(),
          metadata: { confidence: 0.9 }
        }
      ];

      const extracted = await durableMemory.extractDurableMemories(sessionMemories);

      expect(extracted).toHaveLength(0);
    });

    it('should assign higher scores to project type memories', async () => {
      const sessionMemories: Memory[] = [
        {
          id: randomUUID(),
          content: 'Project architecture uses microservices',
          type: 'project',
          source: 'session',
          status: 'active',
          projectPath: tempDir,
          tags: [],
          createdAt: new Date(),
          updatedAt: new Date(),
          metadata: { confidence: 0.8 }
        },
        {
          id: randomUUID(),
          content: 'That was helpful',
          type: 'feedback',
          source: 'session',
          status: 'active',
          projectPath: tempDir,
          tags: [],
          createdAt: new Date(),
          updatedAt: new Date(),
          metadata: { confidence: 0.8 }
        }
      ];

      const extracted = await durableMemory.extractDurableMemories(sessionMemories);

      // Project type should have higher confidence
      const projectMemory = extracted.find(m => m.type === 'project');
      const feedbackMemory = extracted.find(m => m.type === 'feedback');

      if (projectMemory && feedbackMemory) {
        expect(projectMemory.metadata?.confidence).toBeGreaterThan(
          feedbackMemory.metadata?.confidence as number
        );
      }
    });

    it('should give boost for detailed content', async () => {
      const sessionMemories: Memory[] = [
        {
          id: randomUUID(),
          content: 'a'.repeat(150), // Long content
          type: 'project',
          source: 'session',
          status: 'active',
          projectPath: tempDir,
          tags: [],
          createdAt: new Date(),
          updatedAt: new Date(),
          metadata: { confidence: 0.75 }
        }
      ];

      const extracted = await durableMemory.extractDurableMemories(sessionMemories);

      expect(extracted.length).toBeGreaterThan(0);
    });

    it('should boost recent memories slightly', async () => {
      const sessionMemories: Memory[] = [
        {
          id: randomUUID(),
          content: 'Recent project change',
          type: 'project',
          source: 'session',
          status: 'active',
          projectPath: tempDir,
          tags: [],
          createdAt: new Date(), // Just created
          updatedAt: new Date(),
          metadata: { confidence: 0.75 }
        }
      ];

      const extracted = await durableMemory.extractDurableMemories(sessionMemories);

      expect(extracted.length).toBeGreaterThan(0);
    });

    it('should archive source memories after promotion', async () => {
      const storage = new FileMemoryStorage(tempDir);
      await storage.initialize();

      const sourceMemory: Memory = {
        id: randomUUID(),
        content: 'Important project info',
        type: 'project',
        source: 'session',
        status: 'active',
        projectPath: tempDir,
        tags: [],
        createdAt: new Date(),
        updatedAt: new Date(),
        metadata: { confidence: 0.9 }
      };

      await storage.save(sourceMemory);

      await durableMemory.extractDurableMemories([sourceMemory]);

      // Source should now be archived
      const retrieved = await storage.get(sourceMemory.id);
      expect(retrieved?.status).toBe('archived');
    });
  });

  describe('promote', () => {
    it('should promote session memory to durable', async () => {
      const storage = new FileMemoryStorage(tempDir);
      await storage.initialize();

      const memory: Memory = {
        id: randomUUID(),
        content: 'To be promoted',
        type: 'user',
        source: 'session',
        status: 'active',
        projectPath: tempDir,
        tags: [],
        createdAt: new Date(),
        updatedAt: new Date()
      };

      await storage.save(memory);

      const promoted = await durableMemory.promote(memory.id);

      expect(promoted).toBeDefined();
      expect(promoted!.source).toBe('durable');
      expect(promoted!.status).toBe('promoted');
    });

    it('should return undefined for non-existent memory', async () => {
      const result = await durableMemory.promote(randomUUID());
      expect(result).toBeUndefined();
    });

    it('should update timestamp on promotion', async () => {
      const storage = new FileMemoryStorage(tempDir);
      await storage.initialize();

      const oldDate = new Date(Date.now() - 1000);
      const memory: Memory = {
        id: randomUUID(),
        content: 'Old memory',
        type: 'user',
        source: 'session',
        status: 'active',
        projectPath: tempDir,
        tags: [],
        createdAt: oldDate,
        updatedAt: oldDate
      };

      await storage.save(memory);
      await new Promise(r => setTimeout(r, 10));

      const promoted = await durableMemory.promote(memory.id);

      expect(promoted!.updatedAt.getTime()).toBeGreaterThan(oldDate.getTime());
    });
  });

  describe('create', () => {
    it('should create manual durable memory', async () => {
      const memory = await durableMemory.create(
        'Manual project preference',
        'project',
        tempDir,
        ['manual', 'important'],
        { manuallyCreated: true }
      );

      expect(memory).toBeDefined();
      expect(memory.content).toBe('Manual project preference');
      expect(memory.type).toBe('project');
      expect(memory.source).toBe('durable');
      expect(memory.tags).toContain('manual');
      expect(memory.metadata?.manuallyCreated).toBe(true);
    });

    it('should create with default tags', async () => {
      const memory = await durableMemory.create(
        'User preference',
        'user',
        tempDir
      );

      expect(memory.tags).toContain('user');
      expect(memory.tags).toContain('manual');
    });

    it('should save created memory to storage', async () => {
      const memory = await durableMemory.create(
        'Test content',
        'reference',
        tempDir
      );

      const storage = new FileMemoryStorage(tempDir);
      const retrieved = await storage.get(memory.id);
      expect(retrieved).toBeDefined();
      expect(retrieved!.content).toBe('Test content');
    });
  });

  describe('search', () => {
    it('should search durable memories', async () => {
      await durableMemory.create(
        'User prefers dark mode themes',
        'user',
        tempDir
      );

      await durableMemory.create(
        'Project uses Vue 3',
        'project',
        tempDir
      );

      const results = await durableMemory.search('dark mode');

      expect(results.length).toBeGreaterThan(0);
      expect(results[0].content).toContain('dark mode');
    });

    it('should limit search results', async () => {
      for (let i = 0; i < 15; i++) {
        await durableMemory.create(
          `Memory ${i}`,
          'project',
          tempDir
        );
      }

      const results = await durableMemory.search('Memory', 5);

      expect(results.length).toBeLessThanOrEqual(5);
    });

    it('should only search active and promoted memories', async () => {
      const storage = new FileMemoryStorage(tempDir);
      await storage.initialize();

      const active = await durableMemory.create('Active memory', 'user', tempDir);
      const archived = await durableMemory.create('Archived memory', 'user', tempDir);

      // Archive one
      await storage.update(archived.id, { status: 'archived' });

      const results = await durableMemory.search('memory');

      expect(results.some(m => m.id === active.id)).toBe(true);
      expect(results.some(m => m.id === archived.id)).toBe(false);
    });
  });

  describe('list', () => {
    it('should list all durable memories', async () => {
      await durableMemory.create('Memory 1', 'user', tempDir);
      await durableMemory.create('Memory 2', 'project', tempDir);

      const memories = await durableMemory.list();

      expect(memories.length).toBeGreaterThanOrEqual(2);
    });

    it('should filter by type', async () => {
      await durableMemory.create('User pref', 'user', tempDir);
      await durableMemory.create('Project info', 'project', tempDir);

      const userMemories = await durableMemory.list({ type: 'user' });

      expect(userMemories.every(m => m.type === 'user')).toBe(true);
    });

    it('should filter by tags', async () => {
      await durableMemory.create('Tagged', 'user', tempDir, ['important']);
      await durableMemory.create('Untagged', 'user', tempDir);

      const filtered = await durableMemory.list({ tags: ['important'] });

      expect(filtered.length).toBe(1);
      expect(filtered[0].tags).toContain('important');
    });
  });

  describe('updateMagicDoc', () => {
    it('should create CLAUDE.md if it does not exist', async () => {
      const magicDocPath = join(tempDir, 'CLAUDE.md');

      await durableMemory.create('Project uses Vue 3', 'project', tempDir);
      await durableMemory.promote((await durableMemory.list())[0].id);

      await durableMemory.updateMagicDoc(tempDir);

      const exists = await access(magicDocPath).then(() => true).catch(() => false);
      expect(exists).toBe(true);
    });

    it('should update existing CLAUDE.md', async () => {
      const magicDocPath = join(tempDir, 'CLAUDE.md');

      // Create initial file
      await writeFile(magicDocPath, '# CLAUDE.md\n\nInitial content\n', 'utf-8');

      await durableMemory.create('Project uses TypeScript', 'project', tempDir);
      const memories = await durableMemory.list();
      if (memories.length > 0) {
        await durableMemory.promote(memories[0].id);
      }

      await durableMemory.updateMagicDoc(tempDir);

      const content = await readFile(magicDocPath, 'utf-8');
      expect(content).toContain('Project Preferences');
    });

    it('should return updates made', async () => {
      await durableMemory.create('User likes dark mode', 'user', tempDir);
      await durableMemory.create('Project info', 'project', tempDir);

      const memories = await durableMemory.list();
      for (const memory of memories) {
        await durableMemory.promote(memory.id);
      }

      const updates = await durableMemory.updateMagicDoc(tempDir);

      expect(updates.length).toBeGreaterThan(0);
      expect(updates[0].section).toBeDefined();
      expect(updates[0].content).toBeDefined();
      expect(updates[0].memories).toBeInstanceOf(Array);
    });

    it('should mark memories as synced after update', async () => {
      const storage = new FileMemoryStorage(tempDir);
      await storage.initialize();

      const memory = await durableMemory.create('To sync', 'project', tempDir);
      await durableMemory.promote(memory.id);

      await durableMemory.updateMagicDoc(tempDir);

      const retrieved = await storage.get(memory.id);
      expect(retrieved?.status).toBe('synced');
    });

    it('should update Project Preferences section', async () => {
      await durableMemory.create('Uses pnpm for package management', 'project', tempDir);
      const memories = await durableMemory.list();
      await durableMemory.promote(memories[0].id);

      await durableMemory.updateMagicDoc(tempDir);

      const content = await readFile(join(tempDir, 'CLAUDE.md'), 'utf-8');
      expect(content).toContain('## Project Preferences');
      expect(content).toContain('Uses pnpm');
    });

    it('should update User Preferences section', async () => {
      await durableMemory.create('Prefers 2-space indentation', 'user', tempDir, ['style']);
      const memories = await durableMemory.list();
      await durableMemory.promote(memories[0].id);

      await durableMemory.updateMagicDoc(tempDir);

      const content = await readFile(join(tempDir, 'CLAUDE.md'), 'utf-8');
      expect(content).toContain('## User Preferences');
    });

    it('should update References section', async () => {
      await durableMemory.create('Check https://vuejs.org for Vue docs', 'reference', tempDir);
      const memories = await durableMemory.list();
      await durableMemory.promote(memories[0].id);

      await durableMemory.updateMagicDoc(tempDir);

      const content = await readFile(join(tempDir, 'CLAUDE.md'), 'utf-8');
      expect(content).toContain('## References');
      expect(content).toContain('vuejs.org');
    });

    it('should format references as markdown links', async () => {
      await durableMemory.create('Documentation at https://example.com/docs', 'reference', tempDir);
      const memories = await durableMemory.list();
      await durableMemory.promote(memories[0].id);

      await durableMemory.updateMagicDoc(tempDir);

      const content = await readFile(join(tempDir, 'CLAUDE.md'), 'utf-8');
      expect(content).toMatch(/\[.*\]\(https:\/\/example\.com\/docs\)/);
    });

    it('should return empty array when autoUpdateMagicDoc is disabled', async () => {
      const dm = new DurableMemory(tempDir, {
        autoUpdateMagicDoc: false,
        minConfidence: 0.8
      });
      await dm.initialize();

      const updates = await dm.updateMagicDoc(tempDir);
      expect(updates).toEqual([]);
    });

    it('should group user preferences by tag', async () => {
      await durableMemory.create('Prefers dark mode', 'user', tempDir, ['theme']);
      await durableMemory.create('Uses 2-space indent', 'user', tempDir, ['style']);

      const memories = await durableMemory.list();
      for (const memory of memories) {
        await durableMemory.promote(memory.id);
      }

      await durableMemory.updateMagicDoc(tempDir);

      const content = await readFile(join(tempDir, 'CLAUDE.md'), 'utf-8');
      expect(content).toContain('### Theme');
      expect(content).toContain('### Style');
    });

    it('should not duplicate sections', async () => {
      // Create CLAUDE.md with existing section
      await writeFile(
        join(tempDir, 'CLAUDE.md'),
        '# CLAUDE.md\n\n## Project Preferences\n\nExisting content\n\n---\n',
        'utf-8'
      );

      await durableMemory.create('New project info', 'project', tempDir);
      const memories = await durableMemory.list();
      await durableMemory.promote(memories[0].id);

      await durableMemory.updateMagicDoc(tempDir);

      const content = await readFile(join(tempDir, 'CLAUDE.md'), 'utf-8');
      const matches = content.match(/## Project Preferences/g);
      expect(matches?.length).toBe(1);
    });
  });

  describe('getReadyForPromotion', () => {
    it('should get active durable memories', async () => {
      await durableMemory.create('Ready 1', 'project', tempDir);
      await durableMemory.create('Ready 2', 'user', tempDir);

      const ready = await durableMemory.getReadyForPromotion();

      expect(ready.length).toBe(2);
    });

    it('should not include already promoted memories', async () => {
      const storage = new FileMemoryStorage(tempDir);
      await storage.initialize();

      const memory = await durableMemory.create('Promoted', 'project', tempDir);
      await storage.update(memory.id, { status: 'promoted' });

      const ready = await durableMemory.getReadyForPromotion();

      expect(ready.some(m => m.id === memory.id)).toBe(false);
    });

    it('should not include archived memories', async () => {
      const storage = new FileMemoryStorage(tempDir);
      await storage.initialize();

      const memory = await durableMemory.create('Archived', 'project', tempDir);
      await storage.update(memory.id, { status: 'archived' });

      const ready = await durableMemory.getReadyForPromotion();

      expect(ready.some(m => m.id === memory.id)).toBe(false);
    });
  });

  describe('delete', () => {
    it('should delete durable memory', async () => {
      const memory = await durableMemory.create('To delete', 'user', tempDir);

      await durableMemory.delete(memory.id);

      const storage = new FileMemoryStorage(tempDir);
      const retrieved = await storage.get(memory.id);
      expect(retrieved).toBeUndefined();
    });

    it('should handle deleting non-existent memory', async () => {
      await expect(durableMemory.delete(randomUUID())).resolves.not.toThrow();
    });
  });

  describe('edge cases', () => {
    it('should handle empty session memories', async () => {
      const extracted = await durableMemory.extractDurableMemories([]);
      expect(extracted).toEqual([]);
    });

    it('should handle very long memory content', async () => {
      const longContent = 'Important info: '.repeat(1000);

      const sessionMemories: Memory[] = [{
        id: randomUUID(),
        content: longContent,
        type: 'project',
        source: 'session',
        status: 'active',
        projectPath: tempDir,
        tags: [],
        createdAt: new Date(),
        updatedAt: new Date(),
        metadata: { confidence: 0.9 }
      }];

      const extracted = await durableMemory.extractDurableMemories(sessionMemories);

      expect(extracted.length).toBeGreaterThan(0);
    });

    it('should handle concurrent updates', async () => {
      const memory = await durableMemory.create('Concurrent', 'project', tempDir);

      // Simulate concurrent promotions
      const promises = [
        durableMemory.promote(memory.id),
        durableMemory.promote(memory.id)
      ];

      const results = await Promise.all(promises);

      // At least one should succeed
      expect(results.some(r => r !== undefined)).toBe(true);
    });

    it('should preserve metadata during promotion', async () => {
      const storage = new FileMemoryStorage(tempDir);
      await storage.initialize();

      const memory: Memory = {
        id: randomUUID(),
        content: 'With metadata',
        type: 'user',
        source: 'session',
        status: 'active',
        projectPath: tempDir,
        tags: ['test'],
        createdAt: new Date(),
        updatedAt: new Date(),
        metadata: { custom: 'value', confidence: 0.9 }
      };

      await storage.save(memory);

      const promoted = await durableMemory.promote(memory.id);

      expect(promoted!.metadata?.custom).toBe('value');
    });

    it('should handle CLAUDE.md with no sections', async () => {
      // Create CLAUDE.md without standard structure
      await writeFile(join(tempDir, 'CLAUDE.md'), 'Plain text content', 'utf-8');

      await durableMemory.create('Project info', 'project', tempDir);
      const memories = await durableMemory.list();
      await durableMemory.promote(memories[0].id);

      // Should not throw
      await expect(durableMemory.updateMagicDoc(tempDir)).resolves.not.toThrow();
    });
  });
});
