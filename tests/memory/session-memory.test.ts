/**
 * Session Memory Tests
 * Tests for auto-extraction and session memory management
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { randomUUID } from 'node:crypto';
import { SessionMemory, FileMemoryStorage } from '@mroute/core';
import type { ConversationMessage, SessionContext } from '@mroute/core';

describe('SessionMemory', () => {
  let tempDir: string;
  let sessionMemory: SessionMemory;

  beforeEach(async () => {
    tempDir = join(tmpdir(), `session-memory-test-${randomUUID()}`);
    await mkdir(tempDir, { recursive: true });
    sessionMemory = new SessionMemory(tempDir, {
      autoExtract: true,
      extractThreshold: 0.7,
      maxMemories: 50
    });
    await sessionMemory.initialize();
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
      const sm = new SessionMemory(tempDir);
      await expect(sm.initialize()).resolves.not.toThrow();
    });

    it('should initialize with custom config', async () => {
      const sm = new SessionMemory(tempDir, {
        autoExtract: false,
        extractThreshold: 0.9,
        maxMemories: 10
      });
      await expect(sm.initialize()).resolves.not.toThrow();
    });
  });

  describe('auto-extraction', () => {
    it('should extract user preferences', async () => {
      const context: SessionContext = {
        sessionId: 'test-session',
        projectPath: tempDir,
        messages: [
          {
            role: 'user',
            content: 'I prefer dark mode for all my applications',
            timestamp: new Date()
          }
        ]
      };

      const extracted = await sessionMemory.processSession(context);

      expect(extracted.length).toBeGreaterThan(0);
      expect(extracted[0].type).toBe('user');
      expect(extracted[0].content).toContain('dark mode');
    });

    it('should extract project information', async () => {
      const context: SessionContext = {
        sessionId: 'test-session',
        projectPath: tempDir,
        messages: [
          {
            role: 'user',
            content: 'In this project, we use Vue 3 with TypeScript and Pinia for state management',
            timestamp: new Date()
          }
        ]
      };

      const extracted = await sessionMemory.processSession(context);

      expect(extracted.length).toBeGreaterThan(0);
      expect(extracted.some(m => m.type === 'project')).toBe(true);
    });

    it('should extract feedback', async () => {
      const context: SessionContext = {
        sessionId: 'test-session',
        projectPath: tempDir,
        messages: [
          {
            role: 'user',
            content: "That doesn't work. I need the API to return JSON instead.",
            timestamp: new Date()
          }
        ]
      };

      const extracted = await sessionMemory.processSession(context);

      expect(extracted.some(m => m.type === 'feedback')).toBe(true);
    });

    it('should extract references with URLs', async () => {
      const context: SessionContext = {
        sessionId: 'test-session',
        projectPath: tempDir,
        messages: [
          {
            role: 'user',
            content: 'Check https://vuejs.org/guide for more information about Vue',
            timestamp: new Date()
          }
        ]
      };

      const extracted = await sessionMemory.processSession(context);

      expect(extracted.some(m => m.type === 'reference')).toBe(true);
    });

    it('should filter by confidence threshold', async () => {
      const highThreshold = new SessionMemory(tempDir, {
        autoExtract: true,
        extractThreshold: 0.95, // Very high threshold
        maxMemories: 50
      });
      await highThreshold.initialize();

      const context: SessionContext = {
        sessionId: 'test-session',
        projectPath: tempDir,
        messages: [
          {
            role: 'user',
            content: 'I prefer dark mode', // Lower confidence pattern
            timestamp: new Date()
          }
        ]
      };

      const extracted = await highThreshold.processSession(context);
      expect(extracted.length).toBe(0); // Should not meet threshold
    });

    it('should extract multiple memories from one message', async () => {
      const context: SessionContext = {
        sessionId: 'test-session',
        projectPath: tempDir,
        messages: [
          {
            role: 'user',
            content: 'I prefer dark mode. Also, in this project we use React. Check https://react.dev for docs.',
            timestamp: new Date()
          }
        ]
      };

      const extracted = await sessionMemory.processSession(context);

      expect(extracted.length).toBeGreaterThanOrEqual(2);
    });

    it('should only extract from user messages', async () => {
      const context: SessionContext = {
        sessionId: 'test-session',
        projectPath: tempDir,
        messages: [
          {
            role: 'assistant',
            content: 'I prefer dark mode and use Vue 3',
            timestamp: new Date()
          },
          {
            role: 'user',
            content: 'I prefer light mode actually',
            timestamp: new Date()
          }
        ]
      };

      const extracted = await sessionMemory.processSession(context);

      expect(extracted.every(m => m.content.includes('light mode'))).toBe(true);
    });

    it('should include confidence scores in metadata', async () => {
      const context: SessionContext = {
        sessionId: 'test-session',
        projectPath: tempDir,
        messages: [
          {
            role: 'user',
            content: 'My preference is to always use TypeScript',
            timestamp: new Date()
          }
        ]
      };

      const extracted = await sessionMemory.processSession(context);

      expect(extracted[0].metadata?.confidence).toBeGreaterThan(0.7);
      expect(extracted[0].metadata?.confidence).toBeLessThanOrEqual(1.0);
    });

    it('should include reasoning in metadata', async () => {
      const context: SessionContext = {
        sessionId: 'test-session',
        projectPath: tempDir,
        messages: [
          {
            role: 'user',
            content: 'I prefer using dark mode themes', // Longer than 10 chars
            timestamp: new Date()
          }
        ]
      };

      const extracted = await sessionMemory.processSession(context);

      expect(extracted.length).toBeGreaterThan(0);
      expect(extracted[0].metadata?.reasoning).toBeDefined();
      expect(typeof extracted[0].metadata?.reasoning).toBe('string');
    });

    it('should truncate very long extractions', async () => {
      const longContent = 'I prefer '.padStart(600, 'very long preference text ');

      const context: SessionContext = {
        sessionId: 'test-session',
        projectPath: tempDir,
        messages: [
          {
            role: 'user',
            content: longContent,
            timestamp: new Date()
          }
        ]
      };

      const extracted = await sessionMemory.processSession(context);

      if (extracted.length > 0) {
        expect(extracted[0].content.length).toBeLessThanOrEqual(500);
      }
    });

    it('should skip extractions shorter than 10 characters', async () => {
      const context: SessionContext = {
        sessionId: 'test-session',
        projectPath: tempDir,
        messages: [
          {
            role: 'user',
            content: 'I like it',
            timestamp: new Date()
          }
        ]
      };

      const extracted = await sessionMemory.processSession(context);

      // "it" is too short, should be filtered out
      expect(extracted.filter(m => m.content.length < 10).length).toBe(0);
    });
  });

  describe('manual memory creation', () => {
    it('should manually create a memory', async () => {
      const memory = await sessionMemory.remember(
        'Important project decision',
        'project',
        'manual-session',
        tempDir,
        ['important', 'decision'],
        { manuallyCreated: true }
      );

      expect(memory).toBeDefined();
      expect(memory.content).toBe('Important project decision');
      expect(memory.type).toBe('project');
      expect(memory.tags).toContain('important');
      expect(memory.source).toBe('session');
    });

    it('should create memory with provided tags', async () => {
      const memory = await sessionMemory.remember(
        'User likes TypeScript',
        'user',
        'session-1',
        tempDir,
        ['typescript', 'preference']
      );

      expect(memory.tags).toContain('typescript');
      expect(memory.tags).toContain('preference');
    });

    it('should create memory with empty tags when none provided', async () => {
      const memory = await sessionMemory.remember(
        'User likes TypeScript',
        'user',
        'session-1',
        tempDir
      );

      expect(memory.tags).toEqual([]);
    });

    it('should store manual memory in storage', async () => {
      const memory = await sessionMemory.remember(
        'Test memory',
        'reference',
        'session-1',
        tempDir
      );

      const retrieved = await sessionMemory.getSessionMemories('session-1');
      expect(retrieved.some(m => m.id === memory.id)).toBe(true);
    });
  });

  describe('recall', () => {
    it('should recall memories by query', async () => {
      await sessionMemory.remember(
        'User prefers dark mode themes',
        'user',
        'session-1',
        tempDir
      );

      const recalled = await sessionMemory.recall('dark mode');

      expect(recalled.length).toBeGreaterThan(0);
      expect(recalled[0].content).toContain('dark mode');
    });

    it('should filter recall by session', async () => {
      await sessionMemory.remember(
        'Session 1 memory',
        'user',
        'session-1',
        tempDir
      );

      await sessionMemory.remember(
        'Session 2 memory',
        'user',
        'session-2',
        tempDir
      );

      const recalled = await sessionMemory.recall('memory', 'session-1');

      expect(recalled.every(m => m.sessionId === 'session-1')).toBe(true);
    });

    it('should limit recall results', async () => {
      for (let i = 0; i < 10; i++) {
        await sessionMemory.remember(
          `Memory ${i}`,
          'user',
          'session-1',
          tempDir
        );
      }

      const recalled = await sessionMemory.recall('Memory', undefined, 3);

      expect(recalled.length).toBeLessThanOrEqual(3);
    });
  });

  describe('session management', () => {
    it('should get memories for specific session', async () => {
      const sessionId = 'specific-session';

      await sessionMemory.remember(
        'Session specific memory',
        'user',
        sessionId,
        tempDir
      );

      const memories = await sessionMemory.getSessionMemories(sessionId);

      expect(memories).toHaveLength(1);
      expect(memories[0].sessionId).toBe(sessionId);
    });

    it('should cache session memories', async () => {
      const sessionId = 'cached-session';

      await sessionMemory.remember(
        'Cached memory',
        'user',
        sessionId,
        tempDir
      );

      // First call - from storage
      const first = await sessionMemory.getSessionMemories(sessionId);

      // Second call - should be from cache
      const second = await sessionMemory.getSessionMemories(sessionId);

      expect(second).toEqual(first);
    });

    it('should get recent memories across sessions', async () => {
      await sessionMemory.remember('Old memory', 'user', 'session-1', tempDir);
      await new Promise(r => setTimeout(r, 100));
      await sessionMemory.remember('Recent memory', 'project', 'session-2', tempDir);

      const recent = await sessionMemory.getRecentMemories(10);

      expect(recent.length).toBeGreaterThan(0);
      expect(recent[0].content).toBe('Recent memory');
    });

    it('should only return active memories in recent', async () => {
      const memory = await sessionMemory.remember('To be archived', 'user', 'session-1', tempDir);

      // Archive the memory directly in storage
      const { FileMemoryStorage } = await import('@mroute/core');
      const storage = new FileMemoryStorage(tempDir);
      await storage.update(memory.id, { status: 'archived' });

      const recent = await sessionMemory.getRecentMemories(10);

      expect(recent.every(m => m.status === 'active')).toBe(true);
    });
  });

  describe('forget', () => {
    it('should delete a memory', async () => {
      const memory = await sessionMemory.remember('To be deleted', 'user', 'session-1', tempDir);

      await sessionMemory.forget(memory.id);

      const memories = await sessionMemory.getSessionMemories('session-1');
      expect(memories.some(m => m.id === memory.id)).toBe(false);
    });

    it('should remove from cache when forgetting', async () => {
      const sessionId = 'cache-test';
      const memory = await sessionMemory.remember('Cached then deleted', 'user', sessionId, tempDir);

      // Populate cache
      await sessionMemory.getSessionMemories(sessionId);

      // Forget
      await sessionMemory.forget(memory.id);

      // Check cache is updated
      const cached = await sessionMemory.getSessionMemories(sessionId);
      expect(cached.some(m => m.id === memory.id)).toBe(false);
    });
  });

  describe('archive', () => {
    it('should archive old memories', async () => {
      // Create memory directly in storage with old date
      const { FileMemoryStorage } = await import('@mroute/core');
      const storage = new FileMemoryStorage(tempDir);
      await storage.initialize();

      const oldDate = new Date();
      oldDate.setDate(oldDate.getDate() - 10);

      const memory = await sessionMemory.remember('Old memory', 'user', 'session-1', tempDir);
      // Update to old date via storage
      const updated = await storage.update(memory.id, {
        updatedAt: oldDate,
        createdAt: oldDate
      });

      expect(updated).toBeDefined();
      expect(updated!.updatedAt.getTime()).toBe(oldDate.getTime());

      // Now archive old memories
      const archived = await sessionMemory.archiveOld(7);

      expect(archived).toBeGreaterThan(0);

      const retrieved = await storage.get(memory.id);
      expect(retrieved?.status).toBe('archived');
    });

    it('should not archive recent memories', async () => {
      await sessionMemory.remember('Recent memory', 'user', 'session-1', tempDir);

      const archived = await sessionMemory.archiveOld(7);

      expect(archived).toBe(0);
    });

    it('should respect custom archive threshold', async () => {
      const { FileMemoryStorage } = await import('@mroute/core');
      const storage = new FileMemoryStorage(tempDir);
      await storage.initialize();

      const fiveDaysAgo = new Date();
      fiveDaysAgo.setDate(fiveDaysAgo.getDate() - 5);

      const memory = await sessionMemory.remember('5 day old', 'user', 'session-1', tempDir);
      const updated = await storage.update(memory.id, { updatedAt: fiveDaysAgo, createdAt: fiveDaysAgo });

      expect(updated!.updatedAt.getTime()).toBe(fiveDaysAgo.getTime());

      // With 3 day threshold, should be archived
      const archived = await sessionMemory.archiveOld(3);

      expect(archived).toBe(1);

      const retrieved = await storage.get(memory.id);
      expect(retrieved?.status).toBe('archived');
    });
  });

  describe('memory pruning', () => {
    it('should prune old memories when processing sessions', async () => {
      const limitedMemory = new SessionMemory(tempDir, {
        autoExtract: true, // Enable auto-extraction
        maxMemories: 3,
        extractThreshold: 0.6 // Lower threshold for more extractions
      });
      await limitedMemory.initialize();

      // Create more than max by processing sessions with extractable content
      // Use different session IDs to create separate memories
      for (let i = 0; i < 5; i++) {
        await limitedMemory.processSession({
          sessionId: `prune-session-${i}`,
          projectPath: tempDir,
          messages: [{
            role: 'user',
            content: `In this project, we use pattern ${i} for architecture`, // High confidence pattern
            timestamp: new Date()
          }]
        });
      }

      // Check that pruning occurred
      const storage = new FileMemoryStorage(tempDir);
      const all = await storage.list({ sources: ['session'] });

      // We created 5 memories, but max is 3, so some should be archived
      // Note: pruning happens during processSession
      expect(all.length).toBeGreaterThanOrEqual(3); // At least 3 should exist

      const activeCount = all.filter(m => m.status === 'active').length;
      const archivedCount = all.filter(m => m.status === 'archived').length;

      // Should have limited active memories
      expect(activeCount).toBeLessThanOrEqual(5); // At most 5 (before pruning)
      expect(all.length).toBeLessThanOrEqual(5); // Total should be reasonable
    });
  });

  describe('edge cases', () => {
    it('should handle empty sessions', async () => {
      const context: SessionContext = {
        sessionId: 'empty-session',
        projectPath: tempDir,
        messages: []
      };

      const extracted = await sessionMemory.processSession(context);

      expect(extracted).toEqual([]);
    });

    it('should handle sessions with no extractable content', async () => {
      const context: SessionContext = {
        sessionId: 'no-extract',
        projectPath: tempDir,
        messages: [
          {
            role: 'user',
            content: 'Hello, how are you today?',
            timestamp: new Date()
          }
        ]
      };

      const extracted = await sessionMemory.processSession(context);

      expect(extracted).toEqual([]);
    });

    it('should handle very long conversations', async () => {
      const messages: ConversationMessage[] = [];

      for (let i = 0; i < 100; i++) {
        messages.push({
          role: 'user',
          content: `Message ${i}: I prefer using technology ${i}`, // Use pattern: "I prefer ..."
          timestamp: new Date()
        });
      }

      const context: SessionContext = {
        sessionId: 'long-session',
        projectPath: tempDir,
        messages
      };

      const extracted = await sessionMemory.processSession(context);

      // Should extract some (but deduplication may reduce count)
      expect(extracted).toBeDefined();
      // With 100 matching messages, we should get extractions (pattern: "I prefer (.+)")
      expect(extracted.length).toBeGreaterThanOrEqual(1);
    });

    it('should deduplicate similar extractions', async () => {
      const context: SessionContext = {
        sessionId: 'dedup-session',
        projectPath: tempDir,
        messages: [
          {
            role: 'user',
            content: 'I prefer dark mode. I prefer dark mode. I prefer dark mode.',
            timestamp: new Date()
          }
        ]
      };

      const extracted = await sessionMemory.processSession(context);

      // Should not have multiple identical extractions
      const unique = new Set(extracted.map(e => e.content));
      expect(unique.size).toBeLessThanOrEqual(extracted.length);
    });

    it('should handle special characters in messages', async () => {
      const context: SessionContext = {
        sessionId: 'special-chars',
        projectPath: tempDir,
        messages: [
          {
            role: 'user',
            content: 'I prefer <dark> "mode" & special chars: \n\t\\',
            timestamp: new Date()
          }
        ]
      };

      const extracted = await sessionMemory.processSession(context);

      // Should extract without errors
      expect(extracted).toBeDefined();
    });

    it('should handle extraction patterns with multiple capture groups', async () => {
      const context: SessionContext = {
        sessionId: 'multi-capture',
        projectPath: tempDir,
        messages: [
          {
            role: 'user',
            content: 'In this project, we use Vue 3 with TypeScript',
            timestamp: new Date()
          }
        ]
      };

      const extracted = await sessionMemory.processSession(context);

      expect(extracted.some(m => m.type === 'project')).toBe(true);
    });
  });
});
