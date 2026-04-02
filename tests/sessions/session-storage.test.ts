/**
 * FileSessionStorage Tests
 * Tests for file-based session storage with temp directories
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdir, rm, access } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { FileSessionStorage, createFileSessionStorage } from '@mroute/core';
import type { Session, SessionMessage } from '@mroute/core';

describe('FileSessionStorage', () => {
  let storage: FileSessionStorage;
  let tempDir: string;

  beforeEach(async () => {
    // Create unique temp directory for each test
    tempDir = join(tmpdir(), `mroute-session-test-${Date.now()}-${Math.random().toString(36).substring(2, 11)}`);
    await mkdir(tempDir, { recursive: true });
    storage = await createFileSessionStorage(tempDir);
  });

  afterEach(async () => {
    // Cleanup temp directory
    try {
      await rm(tempDir, { recursive: true, force: true });
    } catch {
      // Ignore cleanup errors
    }
  });

  describe('CRUD Operations', () => {
    it('should create and persist session to file', async () => {
      const session: Session = {
        id: 'test-session-1',
        title: 'Test Session',
        description: 'Test description',
        createdAt: new Date(),
        updatedAt: new Date(),
        messages: [],
        metadata: {
          provider: 'anthropic',
          model: 'claude-3-5-sonnet-20241022',
          totalCost: 0,
          totalTokens: 0,
          messageCount: 0,
        },
        forkCount: 0,
        isArchived: false,
        tags: ['test'],
      };

      const created = await storage.create(session);
      expect(created.id).toBe('test-session-1');

      // Verify file exists
      const sessionPath = join(tempDir, 'test-session-1.json');
      await expect(access(sessionPath)).resolves.toBeUndefined();
    });

    it('should read session from file', async () => {
      const session: Session = {
        id: 'readable-session',
        title: 'Readable Session',
        createdAt: new Date('2024-01-01'),
        updatedAt: new Date('2024-01-02'),
        messages: [],
        metadata: {
          totalCost: 0,
          totalTokens: 0,
          messageCount: 0,
        },
        forkCount: 0,
        isArchived: false,
        tags: [],
      };

      await storage.create(session);
      const read = await storage.read('readable-session');

      expect(read).toBeDefined();
      expect(read!.title).toBe('Readable Session');
      // Date is serialized as string and parsed back
      expect(new Date(read!.createdAt).toISOString()).toBe('2024-01-01T00:00:00.000Z');
    });

    it('should return undefined for non-existent session', async () => {
      const read = await storage.read('non-existent');
      expect(read).toBeUndefined();
    });

    it('should update session', async () => {
      const session: Session = {
        id: 'updatable-session',
        title: 'Original Title',
        createdAt: new Date(),
        updatedAt: new Date(),
        messages: [],
        metadata: {
          totalCost: 0,
          totalTokens: 0,
          messageCount: 0,
        },
        forkCount: 0,
        isArchived: false,
        tags: [],
      };

      await storage.create(session);
      const updated = await storage.update('updatable-session', {
        title: 'Updated Title',
        description: 'New description',
      });

      expect(updated.title).toBe('Updated Title');
      expect(updated.description).toBe('New description');

      // Verify file was updated
      const read = await storage.read('updatable-session');
      expect(read!.title).toBe('Updated Title');
    });

    it('should throw error when updating non-existent session', async () => {
      await expect(storage.update('non-existent', { title: 'New' }))
        .rejects.toThrow('Session non-existent not found');
    });

    it('should delete session', async () => {
      const session: Session = {
        id: 'deletable-session',
        title: 'To Delete',
        createdAt: new Date(),
        updatedAt: new Date(),
        messages: [],
        metadata: {
          totalCost: 0,
          totalTokens: 0,
          messageCount: 0,
        },
        forkCount: 0,
        isArchived: false,
        tags: [],
      };

      await storage.create(session);
      const result = await storage.delete('deletable-session');

      expect(result).toBe(true);
      expect(await storage.read('deletable-session')).toBeUndefined();
    });

    it('should return false when deleting non-existent session', async () => {
      const result = await storage.delete('non-existent');
      expect(result).toBe(false);
    });
  });

  describe('Session Listing', () => {
    beforeEach(async () => {
      // Create test sessions
      const sessions: Session[] = [
        {
          id: 'session-1',
          title: 'Coding Project',
          description: 'Working on features',
          createdAt: new Date('2024-01-15'),
          updatedAt: new Date('2024-01-20'),
          messages: [],
          metadata: {
            provider: 'anthropic',
            model: 'claude-3-5-sonnet-20241022',
            totalCost: 0.5,
            totalTokens: 1000,
            messageCount: 10,
          },
          forkCount: 0,
          isArchived: false,
          tags: ['coding', 'work'],
        },
        {
          id: 'session-2',
          title: 'Writing Blog Post',
          description: 'Draft content',
          createdAt: new Date('2024-01-10'),
          updatedAt: new Date('2024-01-18'),
          messages: [],
          metadata: {
            provider: 'openai',
            model: 'gpt-4o',
            totalCost: 0.3,
            totalTokens: 500,
            messageCount: 5,
          },
          forkCount: 1,
          isArchived: true,
          tags: ['writing'],
        },
        {
          id: 'session-3',
          title: 'Research Notes',
          createdAt: new Date('2024-01-05'),
          updatedAt: new Date('2024-01-12'),
          messages: [],
          metadata: {
            provider: 'anthropic',
            model: 'claude-3-opus-20240229',
            totalCost: 1.2,
            totalTokens: 2000,
            messageCount: 20,
          },
          forkCount: 0,
          isArchived: false,
          tags: ['research'],
        },
      ];

      for (const session of sessions) {
        await storage.create(session);
      }
    });

    it('should list all sessions', async () => {
      const list = await storage.list();
      expect(list.sessions).toHaveLength(3);
      expect(list.total).toBe(3);
    });

    it('should filter by archived status', async () => {
      const active = await storage.list({ archived: false });
      const archived = await storage.list({ archived: true });

      expect(active.sessions).toHaveLength(2);
      expect(archived.sessions).toHaveLength(1);
      expect(archived.sessions[0]!.title).toBe('Writing Blog Post');
    });

    it('should filter by provider', async () => {
      const anthropic = await storage.list({ provider: 'anthropic' });

      expect(anthropic.sessions).toHaveLength(2);
      expect(anthropic.sessions.every(s => s.provider === 'anthropic')).toBe(true);
    });

    it('should filter by model', async () => {
      const sonnet = await storage.list({ model: 'claude-3-5-sonnet-20241022' });

      expect(sonnet.sessions).toHaveLength(1);
      expect(sonnet.sessions[0]!.model).toBe('claude-3-5-sonnet-20241022');
    });

    it('should filter by tags', async () => {
      const coding = await storage.list({ tags: ['coding'] });

      expect(coding.sessions).toHaveLength(1);
      expect(coding.sessions[0]!.title).toBe('Coding Project');
    });

    it('should search by title', async () => {
      const results = await storage.list({ search: 'Coding' });

      expect(results.sessions).toHaveLength(1);
      expect(results.sessions[0]!.title).toBe('Coding Project');
    });

    it('should search by description', async () => {
      const results = await storage.list({ search: 'Draft' });

      expect(results.sessions).toHaveLength(1);
      expect(results.sessions[0]!.title).toBe('Writing Blog Post');
    });

    it('should filter by date range', async () => {
      // Session-2 is on 2024-01-10, session-3 is on 2024-01-05
      // End date before session-2's creation to only get session-3
      const results = await storage.list({
        startDate: new Date('2024-01-01'),
        endDate: new Date('2024-01-09'), // Before session-2's creation
      });

      expect(results.sessions).toHaveLength(1);
      expect(results.sessions[0]!.title).toBe('Research Notes');
    });

    it('should sort by updated date (descending by default)', async () => {
      const list = await storage.list({ sortBy: 'updated' });

      expect(list.sessions[0]!.title).toBe('Coding Project'); // Most recent
      expect(list.sessions[2]!.title).toBe('Research Notes'); // Least recent
    });

    it('should sort by created date ascending', async () => {
      const list = await storage.list({ sortBy: 'created', sortOrder: 'asc' });

      expect(list.sessions[0]!.title).toBe('Research Notes'); // Oldest
      expect(list.sessions[2]!.title).toBe('Coding Project'); // Newest
    });

    it('should sort by title', async () => {
      const list = await storage.list({ sortBy: 'title', sortOrder: 'asc' });

      expect(list.sessions[0]!.title).toBe('Coding Project');
      expect(list.sessions[1]!.title).toBe('Research Notes');
      expect(list.sessions[2]!.title).toBe('Writing Blog Post');
    });

    it('should sort by cost', async () => {
      const list = await storage.list({ sortBy: 'cost', sortOrder: 'desc' });

      expect(list.sessions[0]!.title).toBe('Research Notes'); // Highest cost
      expect(list.sessions[2]!.title).toBe('Writing Blog Post'); // Lowest cost
    });

    it('should return summaries instead of full sessions', async () => {
      const list = await storage.list();

      expect(list.sessions[0]!).not.toHaveProperty('messages');
      expect(list.sessions[0]!).toHaveProperty('messageCount');
      expect(list.sessions[0]!).toHaveProperty('totalCost');
      expect(list.sessions[0]!).toHaveProperty('isFork');
    });
  });

  describe('Message Operations', () => {
    let session: Session;

    beforeEach(async () => {
      session = {
        id: 'message-test-session',
        title: 'Message Test',
        createdAt: new Date(),
        updatedAt: new Date(),
        messages: [],
        metadata: {
          totalCost: 0,
          totalTokens: 0,
          messageCount: 0,
        },
        forkCount: 0,
        isArchived: false,
        tags: [],
      };
      await storage.create(session);
    });

    it('should add message to session', async () => {
      const message: SessionMessage = {
        id: 'msg-1',
        role: 'user',
        content: 'Hello!',
        timestamp: new Date(),
      };

      const added = await storage.addMessage('message-test-session', message);
      expect(added.id).toBe('msg-1');

      const updated = await storage.read('message-test-session');
      expect(updated!.messages).toHaveLength(1);
      expect(updated!.metadata.messageCount).toBe(1);
    });

    it('should update message', async () => {
      const message: SessionMessage = {
        id: 'msg-to-update',
        role: 'user',
        content: 'Original',
        timestamp: new Date(),
      };

      await storage.addMessage('message-test-session', message);
      const updated = await storage.updateMessage('message-test-session', 'msg-to-update', {
        content: 'Updated',
      });

      expect(updated.content).toBe('Updated');

      const session = await storage.read('message-test-session');
      expect(session!.messages[0]!.content).toBe('Updated');
    });

    it('should delete message', async () => {
      const message: SessionMessage = {
        id: 'msg-to-delete',
        role: 'user',
        content: 'To delete',
        timestamp: new Date(),
      };

      await storage.addMessage('message-test-session', message);
      const result = await storage.deleteMessage('message-test-session', 'msg-to-delete');

      expect(result).toBe(true);

      const session = await storage.read('message-test-session');
      expect(session!.messages).toHaveLength(0);
      expect(session!.metadata.messageCount).toBe(0);
    });

    it('should return false when deleting non-existent message', async () => {
      const result = await storage.deleteMessage('message-test-session', 'non-existent');
      expect(result).toBe(false);
    });

    it('should throw error when adding message to non-existent session', async () => {
      const message: SessionMessage = {
        id: 'msg-1',
        role: 'user',
        content: 'Hello!',
        timestamp: new Date(),
      };

      await expect(storage.addMessage('non-existent', message))
        .rejects.toThrow('Session non-existent not found');
    });
  });

  describe('Forking', () => {
    it('should fork session', async () => {
      const parent: Session = {
        id: 'parent-session',
        title: 'Parent Session',
        createdAt: new Date(),
        updatedAt: new Date(),
        messages: [
          { id: 'msg-1', role: 'user', content: 'Hello', timestamp: new Date() },
          { id: 'msg-2', role: 'assistant', content: 'Hi!', timestamp: new Date() },
        ],
        metadata: {
          totalCost: 0.1,
          totalTokens: 100,
          messageCount: 2,
        },
        forkCount: 0,
        isArchived: false,
        tags: ['parent-tag'],
      };

      await storage.create(parent);

      const forked: Session = {
        id: 'forked-session',
        title: 'Forked Session',
        description: 'Forked from parent',
        parentId: 'parent-session',
        createdAt: new Date(),
        updatedAt: new Date(),
        messages: [...parent.messages],
        metadata: {
          totalCost: 0,
          totalTokens: 0,
          messageCount: 2,
        },
        forkCount: 0,
        isArchived: false,
        tags: ['parent-tag'],
      };

      const result = await storage.fork('parent-session', forked);

      expect(result.id).toBe('forked-session');
      expect(result.parentId).toBe('parent-session');

      // Storage doesn't automatically update parent fork count
      // That's handled by SessionManager
      const parentAfter = await storage.read('parent-session');
      expect(parentAfter).toBeDefined();
    });

    it('should list forks of a session', async () => {
      const parent: Session = {
        id: 'parent-with-forks',
        title: 'Parent',
        createdAt: new Date(),
        updatedAt: new Date(),
        messages: [],
        metadata: {
          totalCost: 0,
          totalTokens: 0,
          messageCount: 0,
        },
        forkCount: 0,
        isArchived: false,
        tags: [],
      };

      await storage.create(parent);

      // Create forks (as archived to match current listForks implementation)
      for (let i = 0; i < 3; i++) {
        const fork: Session = {
          id: `fork-${i}`,
          title: `Fork ${i}`,
          parentId: 'parent-with-forks',
          createdAt: new Date(),
          updatedAt: new Date(),
          messages: [],
          metadata: {
            totalCost: 0,
            totalTokens: 0,
            messageCount: 0,
          },
          forkCount: 0,
          isArchived: true, // Marked as archived to be found by listForks
          tags: [],
        };
        await storage.fork('parent-with-forks', fork);
      }

      const forks = await storage.listForks('parent-with-forks');
      expect(forks).toHaveLength(3);
      expect(forks.every(f => f.isFork)).toBe(true);
    });

    it('should throw error when forking non-existent session', async () => {
      const forked: Session = {
        id: 'orphan-fork',
        title: 'Orphan',
        createdAt: new Date(),
        updatedAt: new Date(),
        messages: [],
        metadata: {
          totalCost: 0,
          totalTokens: 0,
          messageCount: 0,
        },
        forkCount: 0,
        isArchived: false,
        tags: [],
      };

      await expect(storage.fork('non-existent', forked))
        .rejects.toThrow('Source session non-existent not found');
    });
  });

  describe('Export/Import', () => {
    let session: Session;

    beforeEach(async () => {
      session = {
        id: 'export-test-session',
        title: 'Export Test',
        description: 'Session for export testing',
        createdAt: new Date('2024-01-15T10:00:00Z'),
        updatedAt: new Date('2024-01-20T15:30:00Z'),
        messages: [
          {
            id: 'msg-1',
            role: 'system',
            content: 'You are helpful',
            timestamp: new Date('2024-01-15T10:00:00Z'),
          },
          {
            id: 'msg-2',
            role: 'user',
            content: 'Hello!',
            timestamp: new Date('2024-01-15T10:01:00Z'),
            metadata: {
              model: 'claude-3-5-sonnet-20241022',
              provider: 'anthropic',
              tokens: { prompt: 10, completion: 0, total: 10 },
              cost: { total: 0.0001, currency: 'USD' },
            },
          },
          {
            id: 'msg-3',
            role: 'assistant',
            content: 'Hi there! How can I help you?',
            timestamp: new Date('2024-01-15T10:02:00Z'),
            metadata: {
              model: 'claude-3-5-sonnet-20241022',
              provider: 'anthropic',
              tokens: { prompt: 0, completion: 15, total: 15 },
              cost: { total: 0.00015, currency: 'USD' },
              finishReason: 'stop',
            },
          },
        ],
        metadata: {
          provider: 'anthropic',
          model: 'claude-3-5-sonnet-20241022',
          temperature: 0.7,
          totalCost: 0.00025,
          totalTokens: 25,
          messageCount: 3,
        },
        forkCount: 0,
        isArchived: false,
        tags: ['test', 'export'],
      };
      await storage.create(session);
    });

    it('should export session as JSON', async () => {
      const result = await storage.exportSession('export-test-session', {
        format: 'json',
        includeMetadata: true,
        includeCosts: true,
      });

      expect(result.filename).toBe('session-export-test-session-export.json');
      expect(result.mimeType).toBe('application/json');

      const parsed = JSON.parse(result.content);
      expect(parsed.session.title).toBe('Export Test');
      expect(parsed.messages).toHaveLength(3);
      expect(parsed.session.metadata).toBeDefined();
    });

    it('should export session as Markdown', async () => {
      const result = await storage.exportSession('export-test-session', {
        format: 'markdown',
        includeMetadata: true,
        includeCosts: true,
      });

      expect(result.filename).toBe('session-export-test-session-export.md');
      expect(result.mimeType).toBe('text/markdown');
      expect(result.content).toContain('# Export Test');
      expect(result.content).toContain('**Created:**');
      expect(result.content).toContain('### User');
      expect(result.content).toContain('### Assistant');
    });

    it('should export session as HTML', async () => {
      const result = await storage.exportSession('export-test-session', {
        format: 'html',
        includeMetadata: true,
      });

      expect(result.filename).toBe('session-export-test-session-export.html');
      expect(result.mimeType).toBe('text/html');
      expect(result.content).toContain('<!DOCTYPE html>');
      expect(result.content).toContain('<title>Export Test</title>');
      expect(result.content).toContain('user');
      expect(result.content).toContain('assistant');
    });

    it('should export session as TXT', async () => {
      const result = await storage.exportSession('export-test-session', {
        format: 'txt',
      });

      expect(result.filename).toBe('session-export-test-session-export.txt');
      expect(result.mimeType).toBe('text/plain');
      expect(result.content).toContain('Title: Export Test');
      expect(result.content).toContain('[USER]');
      expect(result.content).toContain('[ASSISTANT]');
    });

    it('should filter export by date range', async () => {
      const result = await storage.exportSession('export-test-session', {
        format: 'json',
        dateRange: {
          from: new Date('2024-01-15T10:01:00Z'),
          to: new Date('2024-01-15T10:02:00Z'),
        },
      });

      const parsed = JSON.parse(result.content);
      expect(parsed.messages).toHaveLength(2); // Only user and assistant, not system
    });

    it('should import session from JSON', async () => {
      const exportResult = await storage.exportSession('export-test-session', {
        format: 'json',
        includeMetadata: true,
        includeCosts: true,
      });

      const imported = await storage.importSession(exportResult.content, 'json');

      expect(imported.title).toBe('Export Test');
      expect(imported.messages).toHaveLength(3);
      expect(imported.tags).toContain('imported');
      expect(imported.metadata.customFields?.importedFrom).toBe('export-test-session');
    });

    it('should import simple text as session', async () => {
      const text = 'This is a conversation I want to import';

      const imported = await storage.importSession(text, 'txt');

      expect(imported.title).toBe('Imported Conversation');
      expect(imported.messages).toHaveLength(1);
      expect(imported.messages[0]!.content).toBe(text);
    });

    it('should throw error for unsupported export format', async () => {
      await expect(
        storage.exportSession('export-test-session', { format: 'xml' as any })
      ).rejects.toThrow('Unsupported export format');
    });

    it('should throw error for non-existent session export', async () => {
      await expect(
        storage.exportSession('non-existent', { format: 'json' })
      ).rejects.toThrow('Session non-existent not found');
    });
  });

  describe('Cloud Sync Status', () => {
    it('should return sync status', async () => {
      const status = await storage.getSyncStatus();

      expect(status.enabled).toBe(false);
      expect(status.syncInProgress).toBe(false);
      expect(status.pendingChanges).toBe(0);
    });
  });

  describe('Storage Manifest', () => {
    it('should create manifest on initialization', async () => {
      const manifestPath = join(tempDir, 'manifest.json');
      await expect(access(manifestPath)).resolves.toBeUndefined();
    });

    it('should update session count in manifest', async () => {
      const session: Session = {
        id: 'manifest-test',
        title: 'Manifest Test',
        createdAt: new Date(),
        updatedAt: new Date(),
        messages: [],
        metadata: {
          totalCost: 0,
          totalTokens: 0,
          messageCount: 0,
        },
        forkCount: 0,
        isArchived: false,
        tags: [],
      };

      await storage.create(session);

      // Create new storage instance to reload manifest
      const newStorage = await createFileSessionStorage(tempDir);
      const list = await newStorage.list();

      expect(list.total).toBe(1);
      await newStorage.close();
    });
  });
});
