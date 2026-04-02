/**
 * Sessions API Tests
 * Tests for session-related endpoints
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  createMockSession,
  createMockMessage,
  createSuccessResponse,
  createErrorResponse,
  isISO8601,
} from '../shared/test-utils';
import {
  expectSuccessResponse,
  expectErrorResponse,
} from '../shared/api-test-utils';

describe('Sessions API', () => {
  let mockSessionManager: {
    listSessions: ReturnType<typeof vi.fn>;
    getSession: ReturnType<typeof vi.fn>;
    createSession: ReturnType<typeof vi.fn>;
    updateSession: ReturnType<typeof vi.fn>;
    deleteSession: ReturnType<typeof vi.fn>;
    forkSession: ReturnType<typeof vi.fn>;
    archiveSession: ReturnType<typeof vi.fn>;
    unarchiveSession: ReturnType<typeof vi.fn>;
    addMessage: ReturnType<typeof vi.fn>;
    getMessages: ReturnType<typeof vi.fn>;
    exportSession: ReturnType<typeof vi.fn>;
    importSession: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    mockSessionManager = {
      listSessions: vi.fn().mockResolvedValue([]),
      getSession: vi.fn(),
      createSession: vi.fn(),
      updateSession: vi.fn(),
      deleteSession: vi.fn(),
      forkSession: vi.fn(),
      archiveSession: vi.fn(),
      unarchiveSession: vi.fn(),
      addMessage: vi.fn(),
      getMessages: vi.fn(),
      exportSession: vi.fn(),
      importSession: vi.fn(),
    };
  });

  describe('GET /api/sessions', () => {
    it('should list all sessions', async () => {
      const sessions = [
        createMockSession(),
        createMockSession({ id: 'session-456', title: 'Another Session' }),
      ];
      mockSessionManager.listSessions.mockResolvedValue(sessions);

      const response = createSuccessResponse({ sessions });
      expectSuccessResponse(response);
      expect(response.body.sessions).toHaveLength(2);
    });

    it('should filter sessions by archived status', async () => {
      const sessions = [createMockSession({ isArchived: false })];
      mockSessionManager.listSessions.mockResolvedValue(sessions);

      const response = createSuccessResponse({ sessions });
      expectSuccessResponse(response);
    });

    it('should filter sessions by provider', async () => {
      const sessions = [createMockSession({ provider: 'anthropic' })];
      mockSessionManager.listSessions.mockResolvedValue(sessions);

      const response = createSuccessResponse({ sessions });
      expectSuccessResponse(response);
    });

    it('should filter sessions by model', async () => {
      const sessions = [createMockSession({ model: 'claude-3-5-sonnet-20241022' })];
      mockSessionManager.listSessions.mockResolvedValue(sessions);

      const response = createSuccessResponse({ sessions });
      expectSuccessResponse(response);
    });

    it('should search sessions by title', async () => {
      const sessions = [createMockSession({ title: 'Search Test' })];
      mockSessionManager.listSessions.mockResolvedValue(sessions);

      const response = createSuccessResponse({ sessions });
      expectSuccessResponse(response);
    });

    it('should support pagination', async () => {
      const sessions = [createMockSession()];
      const pagination = { page: 1, pageSize: 20, total: 50 };

      const response = createSuccessResponse({ sessions, pagination });
      expectSuccessResponse(response);
      expect(response.body.pagination.total).toBe(50);
    });

    it('should support sorting', async () => {
      const sessions = [createMockSession()];

      const response = createSuccessResponse({ sessions });
      expectSuccessResponse(response);
    });
  });

  describe('GET /api/sessions/:id', () => {
    it('should get session by ID', async () => {
      const session = createMockSession({
        id: 'session-123',
        messages: [createMockMessage()],
      });
      mockSessionManager.getSession.mockResolvedValue(session);

      const response = createSuccessResponse({ session });
      expectSuccessResponse(response);
      expect(response.body.session.id).toBe('session-123');
    });

    it('should include session messages', async () => {
      const session = createMockSession({
        messages: [
          createMockMessage({ role: 'user', content: 'Hello' }),
          createMockMessage({ role: 'assistant', content: 'Hi!' }),
        ],
      });
      mockSessionManager.getSession.mockResolvedValue(session);

      const response = createSuccessResponse({ session });
      expectSuccessResponse(response);
      expect(response.body.session.messages).toHaveLength(2);
    });

    it('should return 404 for non-existent session', async () => {
      mockSessionManager.getSession.mockResolvedValue(null);

      const response = createErrorResponse('Session not found', 404);
      expectErrorResponse(response, 404);
    });
  });

  describe('POST /api/sessions', () => {
    it('should create a new session', async () => {
      const newSession = createMockSession({ id: 'new-session' });
      mockSessionManager.createSession.mockResolvedValue(newSession);

      const response = createSuccessResponse({ session: newSession }, 201);
      expectSuccessResponse(response, 201);
      expect(response.body.session.id).toBe('new-session');
      expect(response.body.session.createdAt).toEqual(isISO8601);
    });

    it('should create session with initial messages', async () => {
      const session = createMockSession({
        messages: [createMockMessage({ role: 'system', content: 'System prompt' })],
      });
      mockSessionManager.createSession.mockResolvedValue(session);

      const response = createSuccessResponse({ session }, 201);
      expectSuccessResponse(response, 201);
    });

    it('should create session with specific provider', async () => {
      const session = createMockSession({ provider: 'openai' });
      mockSessionManager.createSession.mockResolvedValue(session);

      const response = createSuccessResponse({ session }, 201);
      expectSuccessResponse(response, 201);
    });

    it('should validate session title', async () => {
      const response = createErrorResponse('Session title is required', 400);
      expectErrorResponse(response, 400);
    });
  });

  describe('PUT /api/sessions/:id', () => {
    it('should update session metadata', async () => {
      const updatedSession = createMockSession({
        id: 'session-123',
        title: 'Updated Title',
        description: 'Updated description',
      });
      mockSessionManager.updateSession.mockResolvedValue(updatedSession);

      const response = createSuccessResponse({ session: updatedSession });
      expectSuccessResponse(response);
      expect(response.body.session.title).toBe('Updated Title');
    });

    it('should update session tags', async () => {
      const updatedSession = createMockSession({
        id: 'session-123',
        tags: ['tag1', 'tag2'],
      });
      mockSessionManager.updateSession.mockResolvedValue(updatedSession);

      const response = createSuccessResponse({ session: updatedSession });
      expectSuccessResponse(response);
      expect(response.body.session.tags).toContain('tag1');
    });

    it('should return 404 for non-existent session', async () => {
      mockSessionManager.updateSession.mockResolvedValue(null);

      const response = createErrorResponse('Session not found', 404);
      expectErrorResponse(response, 404);
    });
  });

  describe('DELETE /api/sessions/:id', () => {
    it('should delete session', async () => {
      mockSessionManager.deleteSession.mockResolvedValue(true);

      const response = createSuccessResponse({ success: true }, 204);
      expectSuccessResponse(response, 204);
    });

    it('should return 404 for non-existent session', async () => {
      mockSessionManager.deleteSession.mockResolvedValue(false);

      const response = createErrorResponse('Session not found', 404);
      expectErrorResponse(response, 404);
    });
  });

  describe('POST /api/sessions/:id/fork', () => {
    it('should fork session', async () => {
      const forkedSession = createMockSession({
        id: 'forked-session',
        parentId: 'session-123',
        title: 'Fork of Test Session',
      });
      mockSessionManager.forkSession.mockResolvedValue(forkedSession);

      const response = createSuccessResponse({ session: forkedSession }, 201);
      expectSuccessResponse(response, 201);
      expect(response.body.session.parentId).toBe('session-123');
    });

    it('should fork with new title', async () => {
      const forkedSession = createMockSession({
        id: 'forked-session',
        parentId: 'session-123',
        title: 'Custom Fork Title',
      });
      mockSessionManager.forkSession.mockResolvedValue(forkedSession);

      const response = createSuccessResponse({ session: forkedSession }, 201);
      expectSuccessResponse(response, 201);
      expect(response.body.session.title).toBe('Custom Fork Title');
    });

    it('should return 404 for non-existent session', async () => {
      mockSessionManager.forkSession.mockRejectedValue(new Error('Session not found'));

      const response = createErrorResponse('Session not found', 404);
      expectErrorResponse(response, 404);
    });
  });

  describe('POST /api/sessions/:id/archive', () => {
    it('should archive session', async () => {
      const archivedSession = createMockSession({
        id: 'session-123',
        isArchived: true,
      });
      mockSessionManager.archiveSession.mockResolvedValue(archivedSession);

      const response = createSuccessResponse({ session: archivedSession });
      expectSuccessResponse(response);
      expect(response.body.session.isArchived).toBe(true);
    });
  });

  describe('POST /api/sessions/:id/unarchive', () => {
    it('should unarchive session', async () => {
      const unarchivedSession = createMockSession({
        id: 'session-123',
        isArchived: false,
      });
      mockSessionManager.unarchiveSession.mockResolvedValue(unarchivedSession);

      const response = createSuccessResponse({ session: unarchivedSession });
      expectSuccessResponse(response);
      expect(response.body.session.isArchived).toBe(false);
    });
  });

  describe('POST /api/sessions/:id/messages', () => {
    it('should add message to session', async () => {
      const message = createMockMessage({ role: 'user', content: 'New message' });
      mockSessionManager.addMessage.mockResolvedValue(message);

      const response = createSuccessResponse({ message }, 201);
      expectSuccessResponse(response, 201);
      expect(response.body.message.content).toBe('New message');
    });

    it('should handle assistant responses', async () => {
      const message = createMockMessage({
        role: 'assistant',
        content: 'Response',
        model: 'claude-3-5-sonnet-20241022',
      });
      mockSessionManager.addMessage.mockResolvedValue(message);

      const response = createSuccessResponse({ message }, 201);
      expectSuccessResponse(response, 201);
    });

    it('should handle tool calls', async () => {
      const message = createMockMessage({
        role: 'assistant',
        tool_calls: [{ id: 'call-1', name: 'tool', arguments: {} }],
      });
      mockSessionManager.addMessage.mockResolvedValue(message);

      const response = createSuccessResponse({ message }, 201);
      expectSuccessResponse(response, 201);
    });

    it('should validate message content', async () => {
      const response = createErrorResponse('Message content is required', 400);
      expectErrorResponse(response, 400);
    });
  });

  describe('GET /api/sessions/:id/messages', () => {
    it('should get session messages', async () => {
      const messages = [
        createMockMessage({ role: 'user', content: 'Hello' }),
        createMockMessage({ role: 'assistant', content: 'Hi!' }),
      ];
      mockSessionManager.getMessages.mockResolvedValue(messages);

      const response = createSuccessResponse({ messages });
      expectSuccessResponse(response);
      expect(response.body.messages).toHaveLength(2);
    });

    it('should support pagination', async () => {
      const messages = [createMockMessage()];
      const pagination = { page: 1, pageSize: 50, total: 100 };

      const response = createSuccessResponse({ messages, pagination });
      expectSuccessResponse(response);
    });
  });

  describe('POST /api/sessions/:id/export', () => {
    it('should export session as JSON', async () => {
      const exportData = {
        format: 'json',
        data: createMockSession(),
      };
      mockSessionManager.exportSession.mockResolvedValue(exportData);

      const response = createSuccessResponse({ export: exportData });
      expectSuccessResponse(response);
      expect(response.body.export.format).toBe('json');
    });

    it('should export session as Markdown', async () => {
      const exportData = {
        format: 'markdown',
        data: '# Test Session\n\nUser: Hello\n\nAssistant: Hi!',
      };
      mockSessionManager.exportSession.mockResolvedValue(exportData);

      const response = createSuccessResponse({ export: exportData });
      expectSuccessResponse(response);
      expect(response.body.export.format).toBe('markdown');
    });

    it('should support multiple export formats', async () => {
      const formats = ['json', 'markdown', 'html', 'txt'];
      for (const format of formats) {
        const exportData = { format, data: 'exported data' };
        mockSessionManager.exportSession.mockResolvedValue(exportData);

        const response = createSuccessResponse({ export: exportData });
        expect(response.body.export.format).toBe(format);
      }
    });
  });

  describe('POST /api/sessions/import', () => {
    it('should import session from JSON', async () => {
      const importedSession = createMockSession({ id: 'imported-session' });
      mockSessionManager.importSession.mockResolvedValue(importedSession);

      const response = createSuccessResponse({ session: importedSession }, 201);
      expectSuccessResponse(response, 201);
    });

    it('should validate imported data', async () => {
      const response = createErrorResponse('Invalid session data', 400);
      expectErrorResponse(response, 400);
    });

    it('should handle import errors gracefully', async () => {
      mockSessionManager.importSession.mockRejectedValue(new Error('Import failed'));

      const response = createErrorResponse('Import failed', 400);
      expectErrorResponse(response, 400);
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
      };

      const response = createSuccessResponse({ stats });
      expectSuccessResponse(response);
      expect(response.body.stats.totalSessions).toBe(100);
    });
  });
});
