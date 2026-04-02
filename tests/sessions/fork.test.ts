/**
 * Session Forking Tests
 * Comprehensive tests for session forking functionality
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { SessionManager } from '@mroute/core';
import type { Session, ISessionStorage, SessionMessage } from '@mroute/core';

// Create a mock storage that tracks forks
function createForkTrackingStorage(): ISessionStorage {
  const sessions = new Map<string, Session>();

  return {
    create: vi.fn(async (session: Session) => {
      sessions.set(session.id, session);
      return session;
    }),

    read: vi.fn(async (id: string) => sessions.get(id)),

    update: vi.fn(async (id: string, updates: Partial<Session>) => {
      const existing = sessions.get(id);
      if (!existing) throw new Error(`Session ${id} not found`);
      const updated = { ...existing, ...updates, metadata: { ...existing.metadata, ...updates.metadata } };
      sessions.set(id, updated as Session);
      return updated as Session;
    }),

    delete: vi.fn(async (id: string) => sessions.delete(id)),

    list: vi.fn(async () => ({
      sessions: Array.from(sessions.values()).map(s => ({
        id: s.id,
        title: s.title,
        description: s.description,
        createdAt: s.createdAt,
        updatedAt: s.updatedAt,
        messageCount: s.metadata.messageCount,
        totalCost: s.metadata.totalCost,
        provider: s.metadata.provider,
        model: s.metadata.model,
        isFork: !!s.parentId,
        parentId: s.parentId,
        tags: s.tags,
        isArchived: s.isArchived,
      })),
      total: sessions.size,
      page: 1,
      pageSize: 20,
    })),

    listForks: vi.fn(async (parentId: string) => {
      return Array.from(sessions.values())
        .filter(s => s.parentId === parentId)
        .map(s => ({
          id: s.id,
          title: s.title,
          description: s.description,
          createdAt: s.createdAt,
          updatedAt: s.updatedAt,
          messageCount: s.metadata.messageCount,
          totalCost: s.metadata.totalCost,
          provider: s.metadata.provider,
          model: s.metadata.model,
          isFork: true,
          parentId: s.parentId,
          tags: s.tags,
          isArchived: s.isArchived,
        }));
    }),

    addMessage: vi.fn(async (sessionId: string, message: SessionMessage) => {
      const session = sessions.get(sessionId);
      if (!session) throw new Error(`Session ${sessionId} not found`);
      session.messages.push(message);
      session.metadata.messageCount = session.messages.length;
      return message;
    }),

    updateMessage: vi.fn(async () => { throw new Error('Not implemented'); }),
    deleteMessage: vi.fn(async () => false),

    fork: vi.fn(async (sourceId: string, newSession: Session) => {
      const source = sessions.get(sourceId);
      if (!source) throw new Error(`Source session ${sourceId} not found`);

      sessions.set(newSession.id, newSession);
      // SessionManager handles forkCount increment via storage.update()
      return newSession;
    }),

    getSyncStatus: vi.fn(async () => ({
      enabled: false,
      syncInProgress: false,
      pendingChanges: 0,
    })),

    exportSession: vi.fn(),
    importSession: vi.fn(),
    close: vi.fn(),
  };
}

describe('Session Forking', () => {
  let manager: SessionManager;
  let storage: ISessionStorage;

  beforeEach(() => {
    storage = createForkTrackingStorage();
    manager = new SessionManager({
      storage,
      defaultProvider: 'anthropic',
      defaultModel: 'claude-3-5-sonnet-20241022',
    });
  });

  afterEach(async () => {
    await manager.close();
  });

  describe('Basic Forking', () => {
    it('should fork a session with all messages by default', async () => {
      const parent = await manager.createSession({
        title: 'Parent Session',
        initialMessages: [
          { role: 'system', content: 'System prompt' },
          { role: 'user', content: 'Message 1' },
          { role: 'assistant', content: 'Response 1' },
          { role: 'user', content: 'Message 2' },
          { role: 'assistant', content: 'Response 2' },
        ],
      });

      const fork = await manager.forkSession(parent.id, {});

      expect(fork.parentId).toBe(parent.id);
      expect(fork.title).toBe('Parent Session (Fork)');
      expect(fork.messages).toHaveLength(5);
      expect(fork.messages[0]!.content).toBe('System prompt');
    });

    it('should fork with custom title', async () => {
      const parent = await manager.createSession({
        title: 'Original Session',
        initialMessages: [{ role: 'user', content: 'Hello' }],
      });

      const fork = await manager.forkSession(parent.id, { title: 'My Custom Fork' });

      expect(fork.title).toBe('My Custom Fork');
    });

    it('should fork with custom description', async () => {
      const parent = await manager.createSession({
        title: 'Parent',
        initialMessages: [{ role: 'user', content: 'Hello' }],
      });

      const fork = await manager.forkSession(parent.id, {
        description: 'Fork for experimentation',
      });

      expect(fork.description).toBe('Fork for experimentation');
    });

    it('should fork with specific number of recent messages', async () => {
      const parent = await manager.createSession({
        title: 'Parent',
        initialMessages: [
          { role: 'user', content: 'Old message' },
          { role: 'assistant', content: 'Old response' },
          { role: 'user', content: 'Recent message' },
          { role: 'assistant', content: 'Recent response' },
        ],
      });

      const fork = await manager.forkSession(parent.id, { includeMessages: 2 });

      expect(fork.messages).toHaveLength(2);
      expect(fork.messages[0]!.content).toBe('Recent message');
      expect(fork.messages[1]!.content).toBe('Recent response');
    });

    it('should fork with zero messages', async () => {
      const parent = await manager.createSession({
        title: 'Parent',
        initialMessages: [
          { role: 'user', content: 'Message' },
          { role: 'assistant', content: 'Response' },
        ],
      });

      const fork = await manager.forkSession(parent.id, { includeMessages: 0 });

      expect(fork.messages).toHaveLength(0);
      expect(fork.metadata.messageCount).toBe(0);
    });

    it('should fork with new provider', async () => {
      const parent = await manager.createSession({
        title: 'Parent',
        provider: 'anthropic',
        model: 'claude-3-5-sonnet-20241022',
        initialMessages: [{ role: 'user', content: 'Hello' }],
      });

      const fork = await manager.forkSession(parent.id, {
        newProvider: 'openai',
        newModel: 'gpt-4o',
      });

      expect(fork.metadata.provider).toBe('openai');
      expect(fork.metadata.model).toBe('gpt-4o');
    });

    it('should inherit parent settings if not specified', async () => {
      const parent = await manager.createSession({
        title: 'Parent',
        provider: 'anthropic',
        model: 'claude-3-opus-20240229',
        temperature: 0.5,
        maxTokens: 2000,
        initialMessages: [{ role: 'user', content: 'Hello' }],
      });

      const fork = await manager.forkSession(parent.id, {});

      expect(fork.metadata.provider).toBe('anthropic');
      expect(fork.metadata.model).toBe('claude-3-opus-20240229');
      expect(fork.metadata.temperature).toBe(0.5);
      expect(fork.metadata.maxTokens).toBe(2000);
    });

    it('should inherit parent tags', async () => {
      const parent = await manager.createSession({
        title: 'Parent',
        tags: ['work', 'important'],
        initialMessages: [{ role: 'user', content: 'Hello' }],
      });

      const fork = await manager.forkSession(parent.id, {});

      expect(fork.tags).toContain('work');
      expect(fork.tags).toContain('important');
    });

    it('should reset cost and token counts in fork', async () => {
      const parent = await manager.createSession({
        title: 'Parent',
        initialMessages: [{ role: 'user', content: 'Hello' }],
      });

      // Add some cost
      await manager.addAssistantResponse(
        parent.id,
        {
          id: 'resp-1',
          content: 'Response',
          usage: { promptTokens: 10, completionTokens: 10, totalTokens: 20 },
          cost: { totalCost: 0.001 },
        },
        'User message'
      );

      const fork = await manager.forkSession(parent.id, {});

      expect(fork.metadata.totalCost).toBe(0);
      expect(fork.metadata.totalTokens).toBe(0);
    });
  });

  describe('Fork Tree Management', () => {
    it('should increment parent fork count', async () => {
      const parent = await manager.createSession({
        title: 'Parent',
        initialMessages: [{ role: 'user', content: 'Hello' }],
      });

      expect(parent.forkCount).toBe(0);

      await manager.forkSession(parent.id, {});

      const updatedParent = await manager.getSession(parent.id);
      expect(updatedParent!.forkCount).toBe(1);
    });

    it('should track multiple forks from same parent', async () => {
      const parent = await manager.createSession({
        title: 'Parent',
        initialMessages: [{ role: 'user', content: 'Hello' }],
      });

      const fork1 = await manager.forkSession(parent.id, { title: 'Fork 1' });
      const fork2 = await manager.forkSession(parent.id, { title: 'Fork 2' });
      const fork3 = await manager.forkSession(parent.id, { title: 'Fork 3' });

      const updatedParent = await manager.getSession(parent.id);
      expect(updatedParent!.forkCount).toBe(3);

      expect(fork1.parentId).toBe(parent.id);
      expect(fork2.parentId).toBe(parent.id);
      expect(fork3.parentId).toBe(parent.id);
    });

    it('should list all forks of a session', async () => {
      const parent = await manager.createSession({
        title: 'Parent',
        initialMessages: [{ role: 'user', content: 'Hello' }],
      });

      await manager.forkSession(parent.id, { title: 'Fork A' });
      await manager.forkSession(parent.id, { title: 'Fork B' });
      await manager.forkSession(parent.id, { title: 'Fork C' });

      const forks = await manager.listForks(parent.id);

      expect(forks).toHaveLength(3);
      expect(forks.map(f => f.title)).toContain('Fork A');
      expect(forks.map(f => f.title)).toContain('Fork B');
      expect(forks.map(f => f.title)).toContain('Fork C');
    });

    it('should mark forks in summary', async () => {
      const parent = await manager.createSession({
        title: 'Parent',
        initialMessages: [{ role: 'user', content: 'Hello' }],
      });

      await manager.forkSession(parent.id, {});

      const list = await manager.listSessions();

      const parentSummary = list.sessions.find(s => s.title === 'Parent');
      const forkSummary = list.sessions.find(s => s.title === 'Parent (Fork)');

      expect(parentSummary!.isFork).toBe(false);
      expect(forkSummary!.isFork).toBe(true);
      expect(forkSummary!.parentId).toBe(parent.id);
    });

    it('should support multi-level forking (fork of fork)', async () => {
      const grandparent = await manager.createSession({
        title: 'Grandparent',
        initialMessages: [
          { role: 'user', content: 'Message 1' },
          { role: 'assistant', content: 'Response 1' },
          { role: 'user', content: 'Message 2' },
        ],
      });

      const parent = await manager.forkSession(grandparent.id, {
        title: 'Parent Fork',
        includeMessages: 2,
      });

      const child = await manager.forkSession(parent.id, {
        title: 'Child Fork',
        includeMessages: 1,
      });

      expect(parent.parentId).toBe(grandparent.id);
      expect(child.parentId).toBe(parent.id);
      expect(child.messages).toHaveLength(1);
    });
  });

  describe('Fork Events', () => {
    it('should emit session:forked event', async () => {
      const parent = await manager.createSession({
        title: 'Parent',
        initialMessages: [{ role: 'user', content: 'Hello' }],
      });

      const eventHandler = vi.fn();
      manager.on('session:forked', eventHandler);

      const fork = await manager.forkSession(parent.id, {});

      expect(eventHandler).toHaveBeenCalledOnce();
      const event = eventHandler.mock.calls[0]![0];
      expect(event.sessionId).toBe(fork.id);
      expect(event.data.sourceId).toBe(parent.id);
    });
  });

  describe('Fork Error Handling', () => {
    it('should throw error when forking non-existent session', async () => {
      await expect(
        manager.forkSession('non-existent', {})
      ).rejects.toThrow('Source session non-existent not found');
    });

    it('should throw error when source session is deleted', async () => {
      const parent = await manager.createSession({
        title: 'Parent',
        initialMessages: [{ role: 'user', content: 'Hello' }],
      });

      await manager.deleteSession(parent.id);

      await expect(
        manager.forkSession(parent.id, {})
      ).rejects.toThrow(`Source session ${parent.id} not found`);
    });
  });

  describe('Fork with Message Timestamps', () => {
    it('should preserve original message timestamps in fork', async () => {
      const oldDate = new Date('2024-01-01T10:00:00Z');
      const parent = await manager.createSession({
        title: 'Parent',
        initialMessages: [
          { role: 'user', content: 'Old message' },
        ],
      });

      // Manually set old timestamp
      const session = await storage.read(parent.id);
      if (session) {
        session.messages[0]!.timestamp = oldDate;
        await storage.update(parent.id, session);
      }

      const fork = await manager.forkSession(parent.id, {});

      // Fork should have new IDs but preserve timestamps
      expect(fork.messages[0]!.timestamp).toEqual(oldDate);
    });

    it('should generate new message IDs for forked messages', async () => {
      const parent = await manager.createSession({
        title: 'Parent',
        initialMessages: [
          { role: 'user', content: 'Message 1' },
          { role: 'assistant', content: 'Response 1' },
        ],
      });

      const originalIds = parent.messages.map(m => m.id);

      const fork = await manager.forkSession(parent.id, {});

      const forkIds = fork.messages.map(m => m.id);

      // All IDs should be different
      forkIds.forEach((id, index) => {
        expect(id).not.toBe(originalIds[index]);
      });
    });
  });

  describe('Fork Independence', () => {
    it('should not affect parent when adding messages to fork', async () => {
      const parent = await manager.createSession({
        title: 'Parent',
        initialMessages: [{ role: 'user', content: 'Hello' }],
      });

      const fork = await manager.forkSession(parent.id, {});

      // Add message to fork
      await manager.addMessage(fork.id, 'user', 'New message in fork');

      const parentAfter = await manager.getSession(parent.id);
      const forkAfter = await manager.getSession(fork.id);

      expect(parentAfter!.messages).toHaveLength(1);
      expect(forkAfter!.messages).toHaveLength(2);
    });

    it('should not affect fork when adding messages to parent', async () => {
      const parent = await manager.createSession({
        title: 'Parent',
        initialMessages: [{ role: 'user', content: 'Hello' }],
      });

      const fork = await manager.forkSession(parent.id, {});

      // Add message to parent
      await manager.addMessage(parent.id, 'user', 'New message in parent');

      const parentAfter = await manager.getSession(parent.id);
      const forkAfter = await manager.getSession(fork.id);

      expect(parentAfter!.messages).toHaveLength(2);
      expect(forkAfter!.messages).toHaveLength(1);
    });

    it('should allow archiving fork independently', async () => {
      const parent = await manager.createSession({
        title: 'Parent',
        initialMessages: [{ role: 'user', content: 'Hello' }],
      });

      const fork = await manager.forkSession(parent.id, {});

      await manager.archiveSession(fork.id);

      const parentAfter = await manager.getSession(parent.id);
      const forkAfter = await manager.getSession(fork.id);

      expect(parentAfter!.isArchived).toBe(false);
      expect(forkAfter!.isArchived).toBe(true);
    });
  });
});
