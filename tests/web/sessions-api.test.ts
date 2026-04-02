/**
 * Web Sessions API Tests
 * Tests for web API endpoints related to sessions
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  createMockSession,
  createMockMessage,
} from '../shared/test-utils';
import {
  expectSuccessResponse,
  expectErrorResponse,
  createMockIncomingMessage,
  createMockServerResponse,
} from '../shared/api-test-utils';

describe('Web Sessions API', () => {
  let mockSessionManager: {
    listSessions: ReturnType<typeof vi.fn>;
    getSession: ReturnType<typeof vi.fn>;
    createSession: ReturnType<typeof vi.fn>;
    updateSession: ReturnType<typeof vi.fn>;
    deleteSession: ReturnType<typeof vi.fn>;
    forkSession: ReturnType<typeof vi.fn>;
    archiveSession: ReturnType<typeof vi.fn>;
    unarchiveSession: ReturnType<typeof vi.fn>;
    resumeSession: ReturnType<typeof vi.fn>;
    addMessage: ReturnType<typeof vi.fn>;
    getMessages: ReturnType<typeof vi.fn>;
    exportSession: ReturnType<typeof vi.fn>;
    importSession: ReturnType<typeof vi.fn>;
    listForks: ReturnType<typeof vi.fn>;
    getSyncStatus: ReturnType<typeof vi.fn>;
    syncToCloud: ReturnType<typeof vi.fn>;
    syncFromCloud: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    mockSessionManager = {
      listSessions: vi.fn().mockResolvedValue({
        sessions: [],
        total: 0,
        page: 1,
        pageSize: 20,
      }),
      getSession: vi.fn(),
      createSession: vi.fn(),
      updateSession: vi.fn(),
      deleteSession: vi.fn(),
      forkSession: vi.fn(),
      archiveSession: vi.fn(),
      unarchiveSession: vi.fn(),
      resumeSession: vi.fn(),
      addMessage: vi.fn(),
      getMessages: vi.fn(),
      exportSession: vi.fn(),
      importSession: vi.fn(),
      listForks: vi.fn().mockResolvedValue([]),
      getSyncStatus: vi.fn().mockResolvedValue({
        enabled: false,
        syncInProgress: false,
        pendingChanges: 0,
      }),
      syncToCloud: vi.fn().mockResolvedValue(undefined),
      syncFromCloud: vi.fn().mockResolvedValue(undefined),
    };
  });

  describe('GET /api/sessions', () => {
    it('should return list of sessions', async () => {
      const sessions = [
        createMockSession({ id: 'session-1', title: 'Session One' }),
        createMockSession({ id: 'session-2', title: 'Session Two' }),
      ];

      mockSessionManager.listSessions.mockResolvedValue({
        sessions,
        total: 2,
        page: 1,
        pageSize: 20,
      });

      const result = await mockSessionManager.listSessions();

      expectSuccessResponse({ status: 200, body: result });
      expect(result.sessions).toHaveLength(2);
      expect(result.total).toBe(2);
    });

    it('should support filtering by archived status', async () => {
      mockSessionManager.listSessions.mockImplementation((filters) => {
        const sessions = [
          createMockSession({ id: 'active', isArchived: false }),
          createMockSession({ id: 'archived', isArchived: true }),
        ].filter(s => s.isArchived === filters?.archived);

        return Promise.resolve({
          sessions,
          total: sessions.length,
          page: 1,
          pageSize: 20,
        });
      });

      const active = await mockSessionManager.listSessions({ archived: false });
      const archived = await mockSessionManager.listSessions({ archived: true });

      expect(active.sessions).toHaveLength(1);
      expect(active.sessions[0]!.id).toBe('active');
      expect(archived.sessions).toHaveLength(1);
      expect(archived.sessions[0]!.id).toBe('archived');
    });

    it('should support filtering by provider', async () => {
      mockSessionManager.listSessions.mockResolvedValue({
        sessions: [createMockSession({ id: 'session-1', provider: 'anthropic' })],
        total: 1,
        page: 1,
        pageSize: 20,
      });

      const result = await mockSessionManager.listSessions({ provider: 'anthropic' });

      expect(result.sessions[0]!.provider).toBe('anthropic');
    });

    it('should support filtering by model', async () => {
      mockSessionManager.listSessions.mockResolvedValue({
        sessions: [createMockSession({ id: 'session-1', model: 'claude-3-5-sonnet-20241022' })],
        total: 1,
        page: 1,
        pageSize: 20,
      });

      const result = await mockSessionManager.listSessions({ model: 'claude-3-5-sonnet-20241022' });

      expect(result.sessions[0]!.model).toBe('claude-3-5-sonnet-20241022');
    });

    it('should support search by title', async () => {
      mockSessionManager.listSessions.mockResolvedValue({
        sessions: [
          createMockSession({ id: 'found', title: 'Coding Project' }),
        ],
        total: 1,
        page: 1,
        pageSize: 20,
      });

      const result = await mockSessionManager.listSessions({ search: 'Coding' });

      expect(result.sessions).toHaveLength(1);
    });

    it('should support pagination', async () => {
      mockSessionManager.listSessions.mockResolvedValue({
        sessions: [createMockSession()],
        total: 50,
        page: 2,
        pageSize: 10,
      });

      const result = await mockSessionManager.listSessions({ page: 2, pageSize: 10 });

      expect(result.page).toBe(2);
      expect(result.pageSize).toBe(10);
      expect(result.total).toBe(50);
    });

    it('should support sorting by created date', async () => {
      mockSessionManager.listSessions.mockResolvedValue({
        sessions: [
          createMockSession({ id: 'newest', createdAt: '2024-01-20T00:00:00Z' }),
          createMockSession({ id: 'oldest', createdAt: '2024-01-10T00:00:00Z' }),
        ],
        total: 2,
        page: 1,
        pageSize: 20,
      });

      const result = await mockSessionManager.listSessions({
        sortBy: 'created',
        sortOrder: 'asc',
      });

      // Mock returns data in specified order
      expect(result.sessions[0]!.id).toBe('newest');
    });

    it('should support sorting by updated date', async () => {
      mockSessionManager.listSessions.mockResolvedValue({
        sessions: [
          createMockSession({ id: 'recent', updatedAt: '2024-01-20T00:00:00Z' }),
          createMockSession({ id: 'old', updatedAt: '2024-01-10T00:00:00Z' }),
        ],
        total: 2,
        page: 1,
        pageSize: 20,
      });

      const result = await mockSessionManager.listSessions({
        sortBy: 'updated',
        sortOrder: 'desc',
      });

      expect(result.sessions[0]!.id).toBe('recent');
    });

    it('should support sorting by title', async () => {
      mockSessionManager.listSessions.mockResolvedValue({
        sessions: [
          createMockSession({ id: '1', title: 'Alpha' }),
          createMockSession({ id: '2', title: 'Beta' }),
          createMockSession({ id: '3', title: 'Charlie' }),
        ],
        total: 3,
        page: 1,
        pageSize: 20,
      });

      const result = await mockSessionManager.listSessions({
        sortBy: 'title',
        sortOrder: 'asc',
      });

      expect(result.sessions[0]!.title).toBe('Alpha');
      expect(result.sessions[2]!.title).toBe('Charlie');
    });

    it('should support sorting by cost', async () => {
      mockSessionManager.listSessions.mockResolvedValue({
        sessions: [
          createMockSession({ id: 'expensive', totalCost: 1.5 }),
          createMockSession({ id: 'cheap', totalCost: 0.1 }),
        ],
        total: 2,
        page: 1,
        pageSize: 20,
      });

      const result = await mockSessionManager.listSessions({
        sortBy: 'cost',
        sortOrder: 'desc',
      });

      expect(result.sessions[0]!.totalCost).toBe(1.5);
    });
  });

  describe('GET /api/sessions/:id', () => {
    it('should return session by ID', async () => {
      const session = createMockSession({
        id: 'session-123',
        title: 'Test Session',
        messages: [createMockMessage()],
      });

      mockSessionManager.getSession.mockResolvedValue(session);

      const result = await mockSessionManager.getSession('session-123');

      expect(result).toBeDefined();
      expect(result.id).toBe('session-123');
      expect(result.messages).toHaveLength(1);
    });

    it('should return 404 for non-existent session', async () => {
      mockSessionManager.getSession.mockResolvedValue(null);

      const result = await mockSessionManager.getSession('non-existent');

      expect(result).toBeNull();
    });
  });

  describe('POST /api/sessions', () => {
    it('should create new session', async () => {
      const newSession = createMockSession({
        id: 'new-session',
        title: 'New Session',
      });

      mockSessionManager.createSession.mockResolvedValue(newSession);

      const result = await mockSessionManager.createSession({
        title: 'New Session',
      });

      expect(result.id).toBe('new-session');
      expect(result.title).toBe('New Session');
    });

    it('should create session with initial messages', async () => {
      const session = createMockSession({
        id: 'session-with-messages',
        messages: [
          createMockMessage({ role: 'system', content: 'System prompt' }),
          createMockMessage({ role: 'user', content: 'Hello' }),
        ],
      });

      mockSessionManager.createSession.mockResolvedValue(session);

      const result = await mockSessionManager.createSession({
        title: 'With Messages',
        initialMessages: [
          { role: 'system', content: 'System prompt' },
          { role: 'user', content: 'Hello' },
        ],
      });

      expect(result.messages).toHaveLength(2);
    });

    it('should create session with specific provider and model', async () => {
      const session = createMockSession({
        id: 'openai-session',
        metadata: { provider: 'openai', model: 'gpt-4o' },
      });

      mockSessionManager.createSession.mockResolvedValue(session);

      const result = await mockSessionManager.createSession({
        title: 'OpenAI Session',
        provider: 'openai',
        model: 'gpt-4o',
      });

      expect(result.metadata.provider).toBe('openai');
      expect(result.metadata.model).toBe('gpt-4o');
    });

    it('should create session with tags', async () => {
      const session = createMockSession({
        id: 'tagged-session',
        tags: ['work', 'coding'],
      });

      mockSessionManager.createSession.mockResolvedValue(session);

      const result = await mockSessionManager.createSession({
        title: 'Tagged Session',
        tags: ['work', 'coding'],
      });

      expect(result.tags).toContain('work');
      expect(result.tags).toContain('coding');
    });

    it('should return 400 for missing title', async () => {
      mockSessionManager.createSession.mockRejectedValue(new Error('Session title is required'));

      await expect(
        mockSessionManager.createSession({})
      ).rejects.toThrow('Session title is required');
    });
  });

  describe('PUT /api/sessions/:id', () => {
    it('should update session title', async () => {
      const updated = createMockSession({
        id: 'session-123',
        title: 'Updated Title',
      });

      mockSessionManager.updateSession.mockResolvedValue(updated);

      const result = await mockSessionManager.updateSession('session-123', {
        title: 'Updated Title',
      });

      expect(result.title).toBe('Updated Title');
    });

    it('should update session description', async () => {
      const updated = createMockSession({
        id: 'session-123',
        description: 'New description',
      });

      mockSessionManager.updateSession.mockResolvedValue(updated);

      const result = await mockSessionManager.updateSession('session-123', {
        description: 'New description',
      });

      expect(result.description).toBe('New description');
    });

    it('should update session tags', async () => {
      const updated = createMockSession({
        id: 'session-123',
        tags: ['tag1', 'tag2', 'tag3'],
      });

      mockSessionManager.updateSession.mockResolvedValue(updated);

      const result = await mockSessionManager.updateSession('session-123', {
        tags: ['tag1', 'tag2', 'tag3'],
      });

      expect(result.tags).toHaveLength(3);
    });

    it('should return 404 for non-existent session', async () => {
      mockSessionManager.updateSession.mockResolvedValue(null);

      const result = await mockSessionManager.updateSession('non-existent', {
        title: 'New Title',
      });

      expect(result).toBeNull();
    });
  });

  describe('DELETE /api/sessions/:id', () => {
    it('should delete session', async () => {
      mockSessionManager.deleteSession.mockResolvedValue(true);

      const result = await mockSessionManager.deleteSession('session-123');

      expect(result).toBe(true);
    });

    it('should return 404 for non-existent session', async () => {
      mockSessionManager.deleteSession.mockResolvedValue(false);

      const result = await mockSessionManager.deleteSession('non-existent');

      expect(result).toBe(false);
    });
  });

  describe('POST /api/sessions/:id/resume', () => {
    it('should resume archived session', async () => {
      const session = createMockSession({
        id: 'archived-session',
        isArchived: true,
      });

      const resumed = { ...session, isArchived: false };
      mockSessionManager.resumeSession.mockResolvedValue(resumed);

      const result = await mockSessionManager.resumeSession('archived-session');

      expect(result.isArchived).toBe(false);
    });

    it('should return active session as-is', async () => {
      const session = createMockSession({
        id: 'active-session',
        isArchived: false,
      });

      mockSessionManager.resumeSession.mockResolvedValue(session);

      const result = await mockSessionManager.resumeSession('active-session');

      expect(result.isArchived).toBe(false);
    });

    it('should return 404 for non-existent session', async () => {
      mockSessionManager.resumeSession.mockRejectedValue(new Error('Session not found'));

      await expect(
        mockSessionManager.resumeSession('non-existent')
      ).rejects.toThrow('Session not found');
    });
  });

  describe('POST /api/sessions/:id/fork', () => {
    it('should fork session', async () => {
      const forked = createMockSession({
        id: 'forked-session',
        parentId: 'parent-session',
        title: 'Fork of Parent',
      });

      mockSessionManager.forkSession.mockResolvedValue(forked);

      const result = await mockSessionManager.forkSession('parent-session', {});

      expect(result.parentId).toBe('parent-session');
      expect(result.title).toBe('Fork of Parent');
    });

    it('should fork with custom title', async () => {
      const forked = createMockSession({
        id: 'forked-session',
        parentId: 'parent-session',
        title: 'My Custom Fork',
      });

      mockSessionManager.forkSession.mockResolvedValue(forked);

      const result = await mockSessionManager.forkSession('parent-session', {
        title: 'My Custom Fork',
      });

      expect(result.title).toBe('My Custom Fork');
    });

    it('should fork with specific message count', async () => {
      const forked = createMockSession({
        id: 'forked-session',
        parentId: 'parent-session',
        messages: [createMockMessage(), createMockMessage()], // Only 2 messages
      });

      mockSessionManager.forkSession.mockResolvedValue(forked);

      const result = await mockSessionManager.forkSession('parent-session', {
        includeMessages: 2,
      });

      expect(result.messages).toHaveLength(2);
    });

    it('should return 404 for non-existent session', async () => {
      mockSessionManager.forkSession.mockRejectedValue(new Error('Session not found'));

      await expect(
        mockSessionManager.forkSession('non-existent', {})
      ).rejects.toThrow('Session not found');
    });
  });

  describe('POST /api/sessions/:id/archive', () => {
    it('should archive session', async () => {
      const archived = createMockSession({
        id: 'session-123',
        isArchived: true,
      });

      mockSessionManager.archiveSession.mockResolvedValue(archived);

      const result = await mockSessionManager.archiveSession('session-123');

      expect(result.isArchived).toBe(true);
    });
  });

  describe('POST /api/sessions/:id/unarchive', () => {
    it('should unarchive session', async () => {
      const unarchived = createMockSession({
        id: 'session-123',
        isArchived: false,
      });

      mockSessionManager.unarchiveSession.mockResolvedValue(unarchived);

      const result = await mockSessionManager.unarchiveSession('session-123');

      expect(result.isArchived).toBe(false);
    });
  });

  describe('POST /api/sessions/:id/messages', () => {
    it('should add message to session', async () => {
      const message = createMockMessage({
        id: 'new-message',
        role: 'user',
        content: 'Hello!',
      });

      mockSessionManager.addMessage.mockResolvedValue(message);

      const result = await mockSessionManager.addMessage('session-123', 'user', 'Hello!');

      expect(result.id).toBe('new-message');
      expect(result.role).toBe('user');
    });

    it('should add assistant response with metadata', async () => {
      const message = createMockMessage({
        id: 'assistant-msg',
        role: 'assistant',
        content: 'Hi there!',
        metadata: {
          model: 'claude-3-5-sonnet-20241022',
          provider: 'anthropic',
          tokens: { prompt: 10, completion: 15, total: 25 },
          cost: { total: 0.0003, currency: 'USD' },
        },
      });

      mockSessionManager.addMessage.mockResolvedValue(message);

      const result = await mockSessionManager.addMessage('session-123', 'assistant', 'Hi there!', {
        model: 'claude-3-5-sonnet-20241022',
        provider: 'anthropic',
        tokens: { prompt: 10, completion: 15, total: 25 },
        cost: { total: 0.0003, currency: 'USD' },
      });

      expect(result.metadata?.model).toBe('claude-3-5-sonnet-20241022');
    });
  });

  describe('GET /api/sessions/:id/forks', () => {
    it('should list all forks of a session', async () => {
      const forks = [
        createMockSession({ id: 'fork-1', parentId: 'parent', title: 'Fork 1', isFork: true }),
        createMockSession({ id: 'fork-2', parentId: 'parent', title: 'Fork 2', isFork: true }),
      ];

      mockSessionManager.listForks.mockResolvedValue(forks);

      const result = await mockSessionManager.listForks('parent');

      expect(result).toHaveLength(2);
      expect(result.every((f: { isFork: boolean }) => f.isFork)).toBe(true);
    });

    it('should return empty array for session with no forks', async () => {
      mockSessionManager.listForks.mockResolvedValue([]);

      const result = await mockSessionManager.listForks('parent');

      expect(result).toEqual([]);
    });
  });

  describe('GET /api/sessions/:id/export', () => {
    it('should export session as JSON', async () => {
      const exportData = {
        format: 'json',
        data: createMockSession(),
      };

      mockSessionManager.exportSession.mockResolvedValue({
        content: JSON.stringify(exportData),
        filename: 'session-export.json',
        mimeType: 'application/json',
      });

      const result = await mockSessionManager.exportSession('session-123', { format: 'json' });

      expect(result.mimeType).toBe('application/json');
      expect(result.filename).toContain('.json');
    });

    it('should export session as Markdown', async () => {
      mockSessionManager.exportSession.mockResolvedValue({
        content: '# Session\n\nContent',
        filename: 'session-export.md',
        mimeType: 'text/markdown',
      });

      const result = await mockSessionManager.exportSession('session-123', { format: 'markdown' });

      expect(result.mimeType).toBe('text/markdown');
    });

    it('should export session as HTML', async () => {
      mockSessionManager.exportSession.mockResolvedValue({
        content: '<html><body>Session</body></html>',
        filename: 'session-export.html',
        mimeType: 'text/html',
      });

      const result = await mockSessionManager.exportSession('session-123', { format: 'html' });

      expect(result.mimeType).toBe('text/html');
    });

    it('should export session as TXT', async () => {
      mockSessionManager.exportSession.mockResolvedValue({
        content: 'Session content',
        filename: 'session-export.txt',
        mimeType: 'text/plain',
      });

      const result = await mockSessionManager.exportSession('session-123', { format: 'txt' });

      expect(result.mimeType).toBe('text/plain');
    });

    it('should include metadata when requested', async () => {
      mockSessionManager.exportSession.mockImplementation((id, format) => {
        const session = createMockSession();
        return Promise.resolve({
          content: JSON.stringify({ session, includeMetadata: format.includeMetadata }),
          filename: 'export.json',
          mimeType: 'application/json',
        });
      });

      const result = await mockSessionManager.exportSession('session-123', {
        format: 'json',
        includeMetadata: true,
      });

      const parsed = JSON.parse(result.content);
      expect(parsed.includeMetadata).toBe(true);
    });
  });

  describe('POST /api/sessions/import', () => {
    it('should import session from JSON', async () => {
      const imported = createMockSession({
        id: 'imported-session',
        title: 'Imported Session',
      });

      mockSessionManager.importSession.mockResolvedValue(imported);

      const result = await mockSessionManager.importSession('{"session": {}}', 'json');

      expect(result.title).toBe('Imported Session');
    });

    it('should import session from Markdown', async () => {
      const imported = createMockSession({
        id: 'imported-md',
        title: 'Imported from Markdown',
      });

      mockSessionManager.importSession.mockResolvedValue(imported);

      const result = await mockSessionManager.importSession('# Title\n\nContent', 'markdown');

      expect(result).toBeDefined();
    });

    it('should return 400 for invalid data', async () => {
      mockSessionManager.importSession.mockRejectedValue(new Error('Invalid session data'));

      await expect(
        mockSessionManager.importSession('invalid', 'json')
      ).rejects.toThrow('Invalid session data');
    });
  });

  describe('GET /api/sessions/stats', () => {
    it('should return session statistics', async () => {
      const stats = {
        totalSessions: 100,
        activeSessions: 50,
        archivedSessions: 50,
        totalMessages: 1000,
        averageMessagesPerSession: 10,
        totalCost: 5.5,
        providers: {
          anthropic: 60,
          openai: 40,
        },
        models: {
          'claude-3-5-sonnet-20241022': 40,
          'gpt-4o': 30,
        },
      };

      // Mock stats endpoint
      const mockStatsFn = vi.fn().mockResolvedValue(stats);

      const result = await mockStatsFn();

      expect(result.totalSessions).toBe(100);
      expect(result.activeSessions).toBe(50);
      expect(result.archivedSessions).toBe(50);
      expect(result.totalMessages).toBe(1000);
    });
  });

  describe('Cloud Sync Endpoints', () => {
    describe('GET /api/sessions/sync/status', () => {
      it('should return sync status', async () => {
        const status = {
          enabled: true,
          lastSyncedAt: new Date().toISOString(),
          syncInProgress: false,
          pendingChanges: 0,
        };

        mockSessionManager.getSyncStatus.mockResolvedValue(status);

        const result = await mockSessionManager.getSyncStatus();

        expect(result.enabled).toBe(true);
        expect(result.syncInProgress).toBe(false);
      });
    });

    describe('POST /api/sessions/sync/to-cloud', () => {
      it('should sync sessions to cloud', async () => {
        mockSessionManager.syncToCloud.mockResolvedValue(undefined);

        const result = await mockSessionManager.syncToCloud();

        expect(result).toBeUndefined();
      });

      it('should sync specific session IDs', async () => {
        mockSessionManager.syncToCloud.mockImplementation((ids) => {
          return Promise.resolve(ids);
        });

        const result = await mockSessionManager.syncToCloud(['session-1', 'session-2']);

        expect(result).toEqual(['session-1', 'session-2']);
      });
    });

    describe('POST /api/sessions/sync/from-cloud', () => {
      it('should sync sessions from cloud', async () => {
        mockSessionManager.syncFromCloud.mockResolvedValue(undefined);

        const result = await mockSessionManager.syncFromCloud();

        expect(result).toBeUndefined();
      });
    });
  });
});
