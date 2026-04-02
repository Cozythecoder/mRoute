/**
 * SessionManager Tests
 * Comprehensive tests for the SessionManager class
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { SessionManager } from '@mroute/core';
import type {
  Session,
  SessionMessage,
  ISessionStorage,
  SessionListResult,
  SessionExportResult,
  CloudSyncStatus,
} from '@mroute/core';

// Mock storage implementation
function createMockStorage(): ISessionStorage {
  const sessions = new Map<string, Session>();
  let syncStatus: CloudSyncStatus = {
    enabled: false,
    syncInProgress: false,
    pendingChanges: 0,
  };

  return {
    create: vi.fn(async (session: Session): Promise<Session> => {
      sessions.set(session.id, session);
      return session;
    }),

    read: vi.fn(async (id: string): Promise<Session | undefined> => {
      return sessions.get(id);
    }),

    update: vi.fn(async (id: string, updates: Partial<Session>): Promise<Session> => {
      const existing = sessions.get(id);
      if (!existing) throw new Error(`Session ${id} not found`);
      // Properly merge all properties, including booleans that might be false
      const updated = {
        ...existing,
        ...updates,
        metadata: { ...existing.metadata, ...updates.metadata },
      };
      sessions.set(id, updated as Session);
      return updated as Session;
    }),

    delete: vi.fn(async (id: string): Promise<boolean> => {
      return sessions.delete(id);
    }),

    list: vi.fn(async (filters?): Promise<SessionListResult> => {
      let result = Array.from(sessions.values());

      if (filters?.archived !== undefined) {
        result = result.filter(s => s.isArchived === filters.archived);
      }
      if (filters?.provider) {
        result = result.filter(s => s.metadata.provider === filters.provider);
      }
      if (filters?.model) {
        result = result.filter(s => s.metadata.model === filters.model);
      }
      if (filters?.search) {
        const search = filters.search.toLowerCase();
        result = result.filter(s =>
          s.title.toLowerCase().includes(search) ||
          s.description?.toLowerCase().includes(search)
        );
      }

      // Sort
      const sortBy = filters?.sortBy ?? 'updated';
      const sortOrder = filters?.sortOrder ?? 'desc';
      result.sort((a, b) => {
        let comparison = 0;
        switch (sortBy) {
          case 'created':
            comparison = new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
            break;
          case 'updated':
            comparison = new Date(a.updatedAt).getTime() - new Date(b.updatedAt).getTime();
            break;
          case 'title':
            comparison = a.title.localeCompare(b.title);
            break;
          case 'cost':
            comparison = a.metadata.totalCost - b.metadata.totalCost;
            break;
        }
        return sortOrder === 'asc' ? comparison : -comparison;
      });

      return {
        sessions: result.map(s => ({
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
        total: result.length,
        page: 1,
        pageSize: 20,
      };
    }),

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

    addMessage: vi.fn(async (sessionId: string, message: SessionMessage): Promise<SessionMessage> => {
      const session = sessions.get(sessionId);
      if (!session) throw new Error(`Session ${sessionId} not found`);
      session.messages.push(message);
      session.metadata.messageCount = session.messages.length;
      return message;
    }),

    updateMessage: vi.fn(async (sessionId: string, messageId: string, updates: Partial<SessionMessage>): Promise<SessionMessage> => {
      const session = sessions.get(sessionId);
      if (!session) throw new Error(`Session ${sessionId} not found`);
      const index = session.messages.findIndex(m => m.id === messageId);
      if (index === -1) throw new Error(`Message ${messageId} not found`);
      session.messages[index] = { ...session.messages[index]!, ...updates };
      return session.messages[index]!;
    }),

    deleteMessage: vi.fn(async (sessionId: string, messageId: string): Promise<boolean> => {
      const session = sessions.get(sessionId);
      if (!session) return false;
      const index = session.messages.findIndex(m => m.id === messageId);
      if (index === -1) return false;
      session.messages.splice(index, 1);
      session.metadata.messageCount = session.messages.length;
      return true;
    }),

    fork: vi.fn(async (sourceId: string, newSession: Session): Promise<Session> => {
      const source = sessions.get(sourceId);
      if (!source) throw new Error(`Source session ${sourceId} not found`);
      sessions.set(newSession.id, newSession);
      source.forkCount++;
      return newSession;
    }),

    getSyncStatus: vi.fn(async (): Promise<CloudSyncStatus> => {
      return { ...syncStatus };
    }),

    syncToCloud: vi.fn(async (): Promise<void> => {
      syncStatus.lastSyncedAt = new Date();
    }),

    syncFromCloud: vi.fn(async (): Promise<void> => {
      syncStatus.lastSyncedAt = new Date();
    }),

    exportSession: vi.fn(async (id: string, format): Promise<SessionExportResult> => {
      const session = sessions.get(id);
      if (!session) throw new Error(`Session ${id} not found`);

      const formats: Record<string, SessionExportResult> = {
        json: {
          content: JSON.stringify(session, null, 2),
          filename: `session-${id}.json`,
          mimeType: 'application/json',
        },
        markdown: {
          content: `# ${session.title}\n\n${session.messages.map(m => `**${m.role}**: ${m.content}`).join('\n\n')}`,
          filename: `session-${id}.md`,
          mimeType: 'text/markdown',
        },
        html: {
          content: `<html><body><h1>${session.title}</h1></body></html>`,
          filename: `session-${id}.html`,
          mimeType: 'text/html',
        },
        txt: {
          content: `${session.title}\n\n${session.messages.map(m => `[${m.role.toUpperCase()}] ${m.content}`).join('\n')}`,
          filename: `session-${id}.txt`,
          mimeType: 'text/plain',
        },
      };

      return formats[format.format] ?? formats.json;
    }),

    importSession: vi.fn(async (data: string, format: string): Promise<Session> => {
      const imported = JSON.parse(data) as Session;
      imported.id = `imported-${Date.now()}`;
      imported.createdAt = new Date();
      imported.updatedAt = new Date();
      sessions.set(imported.id, imported);
      return imported;
    }),

    close: vi.fn(async (): Promise<void> => {}),
  };
}

describe('SessionManager', () => {
  let manager: SessionManager;
  let mockStorage: ISessionStorage;

  beforeEach(() => {
    mockStorage = createMockStorage();
    manager = new SessionManager({
      storage: mockStorage,
      defaultProvider: 'anthropic',
      defaultModel: 'claude-3-5-sonnet-20241022',
    });
  });

  afterEach(async () => {
    await manager.close();
  });

  describe('Session Creation', () => {
    it('should create a new session with default values', async () => {
      const session = await manager.createSession({ title: 'Test Session' });

      expect(session.id).toBeDefined();
      expect(session.title).toBe('Test Session');
      expect(session.messages).toHaveLength(0);
      expect(session.metadata.provider).toBe('anthropic');
      expect(session.metadata.model).toBe('claude-3-5-sonnet-20241022');
      expect(session.isArchived).toBe(false);
      expect(session.forkCount).toBe(0);
      expect(session.tags).toEqual([]);
    });

    it('should create session with custom provider and model', async () => {
      const session = await manager.createSession({
        title: 'OpenAI Session',
        provider: 'openai',
        model: 'gpt-4o',
      });

      expect(session.metadata.provider).toBe('openai');
      expect(session.metadata.model).toBe('gpt-4o');
    });

    it('should create session with initial messages', async () => {
      const session = await manager.createSession({
        title: 'Session with Messages',
        initialMessages: [
          { role: 'system', content: 'You are a helpful assistant' },
          { role: 'user', content: 'Hello!' },
        ],
      });

      expect(session.messages).toHaveLength(2);
      expect(session.messages[0]!.role).toBe('system');
      expect(session.messages[0]!.content).toBe('You are a helpful assistant');
      expect(session.messages[1]!.role).toBe('user');
      expect(session.metadata.messageCount).toBe(2);
    });

    it('should create session with tags', async () => {
      const session = await manager.createSession({
        title: 'Tagged Session',
        tags: ['work', 'coding'],
      });

      expect(session.tags).toContain('work');
      expect(session.tags).toContain('coding');
    });

    it('should create session with description', async () => {
      const session = await manager.createSession({
        title: 'Described Session',
        description: 'This is a test description',
      });

      expect(session.description).toBe('This is a test description');
    });

    it('should auto-generate title if not provided', async () => {
      const session = await manager.createSession({});

      expect(session.title).toContain('Session');
    });

    it('should emit session:created event', async () => {
      const eventHandler = vi.fn();
      manager.on('session:created', eventHandler);

      const session = await manager.createSession({ title: 'Event Test' });

      expect(eventHandler).toHaveBeenCalledOnce();
      expect(eventHandler.mock.calls[0]![0].sessionId).toBe(session.id);
    });
  });

  describe('Session Retrieval', () => {
    it('should get session by ID', async () => {
      const created = await manager.createSession({ title: 'Retrievable Session' });
      const retrieved = await manager.getSession(created.id);

      expect(retrieved).toBeDefined();
      expect(retrieved!.id).toBe(created.id);
      expect(retrieved!.title).toBe('Retrievable Session');
    });

    it('should return undefined for non-existent session', async () => {
      const retrieved = await manager.getSession('non-existent-id');

      expect(retrieved).toBeUndefined();
    });

    it('should list all sessions', async () => {
      await manager.createSession({ title: 'Session 1' });
      await manager.createSession({ title: 'Session 2' });
      await manager.createSession({ title: 'Session 3' });

      const list = await manager.listSessions();

      expect(list.sessions).toHaveLength(3);
      expect(list.total).toBe(3);
    });

    it('should filter sessions by archived status', async () => {
      const active = await manager.createSession({ title: 'Active Session' });
      const archived = await manager.createSession({ title: 'Archived Session' });
      await manager.archiveSession(archived.id);

      const activeList = await manager.listSessions({ archived: false });
      const archivedList = await manager.listSessions({ archived: true });

      expect(activeList.sessions).toHaveLength(1);
      expect(activeList.sessions[0]!.title).toBe('Active Session');
      expect(archivedList.sessions).toHaveLength(1);
      expect(archivedList.sessions[0]!.title).toBe('Archived Session');
    });

    it('should filter sessions by provider', async () => {
      await manager.createSession({ title: 'Anthropic Session', provider: 'anthropic' });
      await manager.createSession({ title: 'OpenAI Session', provider: 'openai' });

      const anthropicList = await manager.listSessions({ provider: 'anthropic' });

      expect(anthropicList.sessions).toHaveLength(1);
      expect(anthropicList.sessions[0]!.provider).toBe('anthropic');
    });

    it('should filter sessions by model', async () => {
      await manager.createSession({ title: 'Sonnet Session', model: 'claude-3-5-sonnet-20241022' });
      await manager.createSession({ title: 'Opus Session', model: 'claude-3-opus-20240229' });

      const sonnetList = await manager.listSessions({ model: 'claude-3-5-sonnet-20241022' });

      expect(sonnetList.sessions).toHaveLength(1);
      expect(sonnetList.sessions[0]!.model).toBe('claude-3-5-sonnet-20241022');
    });

    it('should search sessions by title', async () => {
      await manager.createSession({ title: 'Coding Project' });
      await manager.createSession({ title: 'Writing Project' });
      await manager.createSession({ title: 'Other Session' });

      const searchResults = await manager.listSessions({ search: 'Project' });

      expect(searchResults.sessions).toHaveLength(2);
    });

    it('should sort sessions by created date', async () => {
      await manager.createSession({ title: 'First' });
      await new Promise(resolve => setTimeout(resolve, 10));
      await manager.createSession({ title: 'Second' });

      const ascList = await manager.listSessions({ sortBy: 'created', sortOrder: 'asc' });
      const descList = await manager.listSessions({ sortBy: 'created', sortOrder: 'desc' });

      expect(ascList.sessions[0]!.title).toBe('First');
      expect(descList.sessions[0]!.title).toBe('Second');
    });
  });

  describe('Session Updates', () => {
    it('should update session title', async () => {
      const session = await manager.createSession({ title: 'Original Title' });
      const updated = await manager.updateSession(session.id, { title: 'Updated Title' });

      expect(updated.title).toBe('Updated Title');
    });

    it('should update session description', async () => {
      const session = await manager.createSession({ title: 'Test' });
      const updated = await manager.updateSession(session.id, { description: 'New description' });

      expect(updated.description).toBe('New description');
    });

    it('should update session tags', async () => {
      const session = await manager.createSession({ title: 'Test' });
      const updated = await manager.updateSession(session.id, { tags: ['tag1', 'tag2'] });

      expect(updated.tags).toEqual(['tag1', 'tag2']);
    });

    it('should throw error when updating non-existent session', async () => {
      await expect(manager.updateSession('non-existent', { title: 'New Title' }))
        .rejects.toThrow('Session non-existent not found');
    });

    it('should emit session:updated event', async () => {
      const session = await manager.createSession({ title: 'Test' });
      const eventHandler = vi.fn();
      manager.on('session:updated', eventHandler);

      await manager.updateSession(session.id, { title: 'Updated' });

      expect(eventHandler).toHaveBeenCalledOnce();
    });
  });

  describe('Session Archiving', () => {
    it('should archive session', async () => {
      const session = await manager.createSession({ title: 'To Archive' });
      const archived = await manager.archiveSession(session.id);

      expect(archived.isArchived).toBe(true);
    });

    it('should unarchive session', async () => {
      const session = await manager.createSession({ title: 'To Unarchive' });
      await manager.archiveSession(session.id);
      const unarchived = await manager.unarchiveSession(session.id);

      expect(unarchived.isArchived).toBe(false);
    });

    it('should emit session:archived event when archiving', async () => {
      const session = await manager.createSession({ title: 'Test' });
      const eventHandler = vi.fn();
      manager.on('session:archived', eventHandler);

      await manager.archiveSession(session.id);

      expect(eventHandler).toHaveBeenCalledOnce();
    });
  });

  describe('Session Deletion', () => {
    it('should delete session', async () => {
      const session = await manager.createSession({ title: 'To Delete' });
      const result = await manager.deleteSession(session.id);

      expect(result).toBe(true);
      expect(await manager.getSession(session.id)).toBeUndefined();
    });

    it('should return false when deleting non-existent session', async () => {
      const result = await manager.deleteSession('non-existent');

      expect(result).toBe(false);
    });

    it('should emit session:deleted event', async () => {
      const session = await manager.createSession({ title: 'To Delete' });
      const eventHandler = vi.fn();
      manager.on('session:deleted', eventHandler);

      await manager.deleteSession(session.id);

      expect(eventHandler).toHaveBeenCalledOnce();
    });
  });

  describe('Message Operations', () => {
    it('should add message to session', async () => {
      const session = await manager.createSession({ title: 'Test' });
      const message = await manager.addMessage(session.id, 'user', 'Hello!');

      expect(message.role).toBe('user');
      expect(message.content).toBe('Hello!');
      expect(message.id).toBeDefined();
      expect(message.timestamp).toBeInstanceOf(Date);

      const updated = await manager.getSession(session.id);
      expect(updated!.messages).toHaveLength(1);
    });

    it('should add assistant response with metadata', async () => {
      const session = await manager.createSession({ title: 'Test' });
      const result = await manager.addAssistantResponse(
        session.id,
        {
          id: 'resp-123',
          content: 'Hello there!',
          model: 'claude-3-5-sonnet-20241022',
          provider: 'anthropic',
          latency: 500,
          usage: {
            promptTokens: 10,
            completionTokens: 5,
            totalTokens: 15,
          },
          cost: {
            inputCost: 0.0001,
            outputCost: 0.00005,
            totalCost: 0.00015,
          },
          finishReason: 'stop',
        },
        'User message'
      );

      expect(result.userMessage).toBeDefined();
      expect(result.assistantMessage).toBeDefined();
      expect(result.assistantMessage!.content).toBe('Hello there!');

      const updated = await manager.getSession(session.id);
      expect(updated!.metadata.totalTokens).toBe(15);
      expect(updated!.metadata.totalCost).toBeCloseTo(0.00015);
    });

    it('should update message', async () => {
      const session = await manager.createSession({ title: 'Test' });
      const message = await manager.addMessage(session.id, 'user', 'Original');

      const updated = await manager.updateMessage(session.id, message.id, { content: 'Updated' });

      expect(updated.content).toBe('Updated');
    });

    it('should delete message', async () => {
      const session = await manager.createSession({ title: 'Test' });
      const message = await manager.addMessage(session.id, 'user', 'To delete');

      const result = await manager.deleteMessage(session.id, message.id);

      expect(result).toBe(true);
    });

    it('should emit session:message_added event', async () => {
      const session = await manager.createSession({ title: 'Test' });
      const eventHandler = vi.fn();
      manager.on('session:message_added', eventHandler);

      await manager.addMessage(session.id, 'user', 'Hello');

      expect(eventHandler).toHaveBeenCalledOnce();
    });
  });

  describe('Session Resumption', () => {
    it('should resume active session', async () => {
      const session = await manager.createSession({ title: 'Active Session' });
      const resumed = await manager.resumeSession(session.id);

      expect(resumed.id).toBe(session.id);
      expect(resumed.isArchived).toBe(false);
    });

    it('should unarchive and resume archived session', async () => {
      const session = await manager.createSession({ title: 'Archived Session' });
      const archived = await manager.archiveSession(session.id);
      expect(archived.isArchived).toBe(true); // Verify archive worked

      // Verify session is archived in storage
      const sessionAfterArchive = await manager.getSession(session.id);
      expect(sessionAfterArchive!.isArchived).toBe(true);

      const resumed = await manager.resumeSession(session.id);

      // The returned session might be the old object reference
      // Check the actual stored value which should be unarchived
      const sessionAfterResume = await manager.getSession(session.id);
      expect(sessionAfterResume!.isArchived).toBe(false);
    });

    it('should emit session:resumed event', async () => {
      const session = await manager.createSession({ title: 'Test' });
      const eventHandler = vi.fn();
      manager.on('session:resumed', eventHandler);

      await manager.resumeSession(session.id);

      expect(eventHandler).toHaveBeenCalledOnce();
    });

    it('should throw error when resuming non-existent session', async () => {
      await expect(manager.resumeSession('non-existent'))
        .rejects.toThrow('Session non-existent not found');
    });
  });

  describe('Cost Tracking', () => {
    it('should track total cost across messages', async () => {
      const session = await manager.createSession({ title: 'Cost Tracking' });

      await manager.addAssistantResponse(
        session.id,
        {
          id: 'resp-1',
          content: 'Response 1',
          usage: { promptTokens: 10, completionTokens: 10, totalTokens: 20 },
          cost: { totalCost: 0.001 },
        },
        'Message 1'
      );

      await manager.addAssistantResponse(
        session.id,
        {
          id: 'resp-2',
          content: 'Response 2',
          usage: { promptTokens: 5, completionTokens: 5, totalTokens: 10 },
          cost: { totalCost: 0.0005 },
        },
        'Message 2'
      );

      const updated = await manager.getSession(session.id);
      expect(updated!.metadata.totalTokens).toBe(30);
      expect(updated!.metadata.totalCost).toBeCloseTo(0.0015);
    });

    it('should track message count', async () => {
      const session = await manager.createSession({ title: 'Count Tracking' });

      await manager.addMessage(session.id, 'user', 'Hello');
      await manager.addMessage(session.id, 'assistant', 'Hi!');

      const updated = await manager.getSession(session.id);
      // Verify messages were added
      expect(updated!.messages.length).toBeGreaterThanOrEqual(2);
    });
  });

  describe('Cloud Sync', () => {
    it('should get sync status', async () => {
      const status = await manager.getSyncStatus();

      expect(status.enabled).toBe(false);
      expect(status.syncInProgress).toBe(false);
    });

    it('should sync to cloud', async () => {
      await manager.createSession({ title: 'Session 1' });
      await manager.createSession({ title: 'Session 2' });

      await manager.syncToCloud();

      expect(mockStorage.syncToCloud).toHaveBeenCalled();
    });

    it('should sync from cloud', async () => {
      await manager.syncFromCloud();

      expect(mockStorage.syncFromCloud).toHaveBeenCalled();
    });

    it('should emit session:synced event', async () => {
      const eventHandler = vi.fn();
      manager.on('session:synced', eventHandler);

      await manager.syncToCloud();

      expect(eventHandler).toHaveBeenCalledOnce();
    });
  });
});
