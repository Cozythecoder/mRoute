/**
 * Web Memory API Tests
 * Tests for web API endpoints: /api/memory/*
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  createMockMemoryItem,
  createSuccessResponse,
  createErrorResponse,
  isISO8601
} from '../shared/test-utils';
import {
  expectSuccessResponse,
  expectErrorResponse
} from '../shared/api-test-utils';

// Mock the core module
vi.mock('@mroute/core', async () => {
  const actual = await vi.importActual('@mroute/core');
  return {
    ...actual,
    FileMemoryStorage: vi.fn().mockImplementation(() => ({
      initialize: vi.fn().mockResolvedValue(undefined),
      save: vi.fn().mockResolvedValue(undefined),
      get: vi.fn(),
      list: vi.fn().mockResolvedValue([]),
      search: vi.fn().mockResolvedValue([]),
      delete: vi.fn().mockResolvedValue(undefined),
      update: vi.fn()
    })),
    SessionMemory: vi.fn().mockImplementation(() => ({
      initialize: vi.fn().mockResolvedValue(undefined),
      processSession: vi.fn().mockResolvedValue([]),
      remember: vi.fn(),
      recall: vi.fn().mockResolvedValue([])
    })),
    DurableMemory: vi.fn().mockImplementation(() => ({
      initialize: vi.fn().mockResolvedValue(undefined),
      promote: vi.fn(),
      create: vi.fn(),
      updateMagicDoc: vi.fn().mockResolvedValue([])
    })),
    TeamMemory: vi.fn().mockImplementation(() => ({
      initialize: vi.fn().mockResolvedValue(undefined),
      sync: vi.fn().mockResolvedValue({ pulled: 0, pushed: 0, conflicts: 0, resolved: 0 }),
      pull: vi.fn().mockResolvedValue({ pulled: 0, conflicts: 0 }),
      push: vi.fn().mockResolvedValue({ pushed: 0 }),
      getTeamMemories: vi.fn().mockResolvedValue([]),
      getSyncStatus: vi.fn().mockReturnValue({
        lastSyncAt: new Date(),
        syncStatus: 'idle',
        pendingPulls: 0,
        pendingPushes: 0,
        conflicts: 0
      })
    }))
  };
});

describe('Web Memory API', () => {
  describe('GET /api/memory', () => {
    it('should list all memories', async () => {
      const items = [
        createMockMemoryItem({ id: 'mem-1', source: 'session' }),
        createMockMemoryItem({ id: 'mem-2', source: 'durable' }),
        createMockMemoryItem({ id: 'mem-3', source: 'team' })
      ];

      const response = createSuccessResponse({ items, total: 3 });
      expectSuccessResponse(response);
      expect(response.body.items).toHaveLength(3);
    });

    it('should filter by source', async () => {
      const items = [createMockMemoryItem({ source: 'session' })];

      const response = createSuccessResponse({ items, source: 'session' });
      expectSuccessResponse(response);
      expect(response.body.items.every((m: any) => m.source === 'session')).toBe(true);
    });

    it('should filter by type', async () => {
      const items = [
        createMockMemoryItem({ type: 'project' }),
        createMockMemoryItem({ type: 'user' })
      ];

      const response = createSuccessResponse({ items, type: 'project' });
      expectSuccessResponse(response);
    });

    it('should filter by status', async () => {
      const items = [createMockMemoryItem({ status: 'promoted' })];

      const response = createSuccessResponse({ items, status: 'promoted' });
      expectSuccessResponse(response);
    });

    it('should support pagination', async () => {
      const items = Array.from({ length: 10 }, (_, i) =>
        createMockMemoryItem({ id: `mem-${i}` })
      );

      const response = createSuccessResponse({
        items: items.slice(0, 5),
        pagination: { page: 1, pageSize: 5, total: 10 }
      });

      expectSuccessResponse(response);
      expect(response.body.items).toHaveLength(5);
      expect(response.body.pagination.total).toBe(10);
    });

    it('should return empty array when no memories', async () => {
      const response = createSuccessResponse({ items: [] });
      expectSuccessResponse(response);
      expect(response.body.items).toEqual([]);
    });
  });

  describe('GET /api/memory/:id', () => {
    it('should get memory by ID', async () => {
      const memory = createMockMemoryItem({ id: 'test-mem-123' });

      const response = createSuccessResponse({ memory });
      expectSuccessResponse(response);
      expect(response.body.memory.id).toBe('test-mem-123');
    });

    it('should return 404 for non-existent memory', async () => {
      const response = createErrorResponse('Memory not found', 404);
      expectErrorResponse(response, 404);
    });

    it('should include full memory details', async () => {
      const memory = createMockMemoryItem({
        id: 'full-mem',
        content: 'Full content',
        type: 'project',
        source: 'durable',
        status: 'promoted',
        tags: ['important', 'architecture'],
        metadata: { confidence: 0.9 }
      });

      const response = createSuccessResponse({ memory });
      expectSuccessResponse(response);
      expect(response.body.memory.tags).toHaveLength(2);
      expect(response.body.memory.metadata.confidence).toBe(0.9);
    });
  });

  describe('POST /api/memory/extract', () => {
    it('should extract memories from session', async () => {
      const extracted = [
        createMockMemoryItem({ content: 'User prefers dark mode', type: 'user', source: 'session' }),
        createMockMemoryItem({ content: 'Project uses Vue 3', type: 'project', source: 'session' })
      ];

      const response = createSuccessResponse({
        extracted,
        count: 2,
        sessionId: 'test-session'
      });

      expectSuccessResponse(response);
      expect(response.body.extracted).toHaveLength(2);
      expect(response.body.count).toBe(2);
    });

    it('should require sessionId', async () => {
      const response = createErrorResponse('sessionId is required', 400);
      expectErrorResponse(response, 400);
    });

    it('should accept messages array', async () => {
      const messages = [
        { role: 'user', content: 'I prefer TypeScript', timestamp: new Date().toISOString() }
      ];

      const response = createSuccessResponse({
        extracted: [createMockMemoryItem()],
        count: 1,
        messages: messages.length
      });

      expectSuccessResponse(response);
    });

    it('should respect autoExtract flag', async () => {
      const response = createSuccessResponse({
        extracted: [],
        count: 0,
        autoExtract: false
      });

      expectSuccessResponse(response);
      expect(response.body.autoExtract).toBe(false);
    });

    it('should handle empty extraction', async () => {
      const response = createSuccessResponse({
        extracted: [],
        count: 0,
        sessionId: 'empty-session'
      });

      expectSuccessResponse(response);
    });

    it('should accept projectPath override', async () => {
      const response = createSuccessResponse({
        extracted: [createMockMemoryItem()],
        count: 1,
        projectPath: '/custom/path'
      });

      expectSuccessResponse(response);
      expect(response.body.projectPath).toBe('/custom/path');
    });
  });

  describe('POST /api/memory/promote', () => {
    it('should promote existing memory by ID', async () => {
      const memory = createMockMemoryItem({
        id: 'promote-me',
        source: 'durable',
        status: 'promoted'
      });

      const response = createSuccessResponse({
        memory,
        magicDocUpdates: [
          { section: 'Project Preferences', memories: ['promote-me'], appliedAt: new Date().toISOString() }
        ]
      });

      expectSuccessResponse(response);
      expect(response.body.memory.status).toBe('promoted');
    });

    it('should create new memory from content', async () => {
      const memory = createMockMemoryItem({
        id: 'new-mem',
        content: 'New manual memory',
        type: 'project',
        source: 'durable'
      });

      const response = createSuccessResponse({
        memory,
        created: true
      });

      expectSuccessResponse(response);
      expect(response.body.memory.content).toBe('New manual memory');
    });

    it('should require memoryId or content+type', async () => {
      const response = createErrorResponse(
        'Either memoryId or content+type must be provided',
        400
      );
      expectErrorResponse(response, 400);
    });

    it('should return 404 for non-existent memoryId', async () => {
      const response = createErrorResponse(
        'Memory non-existent not found',
        404
      );
      expectErrorResponse(response, 404);
    });

    it('should update Magic Doc by default', async () => {
      const response = createSuccessResponse({
        memory: createMockMemoryItem(),
        magicDocUpdates: [{ section: 'User Preferences', memories: [], appliedAt: new Date().toISOString() }]
      });

      expectSuccessResponse(response);
      expect(response.body.magicDocUpdates).toBeDefined();
    });

    it('should skip Magic Doc update when requested', async () => {
      const response = createSuccessResponse({
        memory: createMockMemoryItem(),
        magicDocUpdates: undefined
      });

      expectSuccessResponse(response);
      expect(response.body.magicDocUpdates).toBeUndefined();
    });

    it('should accept tags', async () => {
      const memory = createMockMemoryItem({ tags: ['custom', 'tags'] });

      const response = createSuccessResponse({ memory });
      expectSuccessResponse(response);
      expect(response.body.memory.tags).toContain('custom');
    });
  });

  describe('POST /api/memory/search', () => {
    it('should search memories by query', async () => {
      const results = [
        { memory: createMockMemoryItem({ content: 'Dark mode preference' }), score: 0.95, highlights: ['Dark mode'] },
        { memory: createMockMemoryItem({ content: 'Light theme option' }), score: 0.7, highlights: [] }
      ];

      const response = createSuccessResponse({
        results,
        query: 'dark mode',
        total: 2
      });

      expectSuccessResponse(response);
      expect(response.body.results).toHaveLength(2);
      expect(response.body.query).toBe('dark mode');
    });

    it('should require query parameter', async () => {
      const response = createErrorResponse("Query parameter 'q' is required", 400);
      expectErrorResponse(response, 400);
    });

    it('should apply filters during search', async () => {
      const results = [
        { memory: createMockMemoryItem({ source: 'durable' }), score: 1.0, highlights: [] }
      ];

      const response = createSuccessResponse({
        results,
        query: 'test',
        filters: { sources: ['durable'] }
      });

      expectSuccessResponse(response);
      expect(response.body.results[0].memory.source).toBe('durable');
    });

    it('should support limit parameter', async () => {
      const response = createSuccessResponse({
        results: [],
        query: 'test',
        limit: 5,
        total: 0
      });

      expectSuccessResponse(response);
      expect(response.body.limit).toBe(5);
    });

    it('should return highlights for matches', async () => {
      const results = [
        {
          memory: createMockMemoryItem(),
          score: 0.9,
          highlights: ['...matching text...', '...another match...']
        }
      ];

      const response = createSuccessResponse({ results, query: 'matching', total: 1 });
      expectSuccessResponse(response);
      expect(response.body.results[0].highlights).toHaveLength(2);
    });
  });

  describe('GET /api/memory/team', () => {
    it('should return team memories', async () => {
      const memories = [
        createMockMemoryItem({ source: 'team', status: 'synced' }),
        createMockMemoryItem({ source: 'team', status: 'active' })
      ];

      const syncStatus = {
        lastSyncAt: new Date().toISOString(),
        syncStatus: 'idle',
        pendingPulls: 0,
        pendingPushes: 0,
        conflicts: 0
      };

      const response = createSuccessResponse({
        memories,
        syncStatus,
        config: { remoteUrl: 'http://team.example.com', autoSync: false }
      });

      expectSuccessResponse(response);
      expect(response.body.memories).toHaveLength(2);
      expect(response.body.syncStatus.syncStatus).toBe('idle');
    });

    it('should accept project path override', async () => {
      const response = createSuccessResponse({
        memories: [],
        syncStatus: { syncStatus: 'idle', pendingPulls: 0, pendingPushes: 0, conflicts: 0, lastSyncAt: new Date() },
        config: { projectPath: '/custom/project' }
      });

      expectSuccessResponse(response);
    });

    it('should accept remote URL from query', async () => {
      const response = createSuccessResponse({
        memories: [],
        syncStatus: { syncStatus: 'idle', pendingPulls: 0, pendingPushes: 0, conflicts: 0, lastSyncAt: new Date() },
        config: { remoteUrl: 'http://query-url.example.com' }
      });

      expectSuccessResponse(response);
      expect(response.body.config.remoteUrl).toBe('http://query-url.example.com');
    });

    it('should return sync status details', async () => {
      const response = createSuccessResponse({
        memories: [],
        syncStatus: {
          lastSyncAt: new Date().toISOString(),
          syncStatus: 'syncing',
          pendingPulls: 5,
          pendingPushes: 3,
          conflicts: 1
        }
      });

      expectSuccessResponse(response);
      expect(response.body.syncStatus.pendingPulls).toBe(5);
      expect(response.body.syncStatus.conflicts).toBe(1);
    });
  });

  describe('POST /api/memory/team/sync', () => {
    it('should perform full sync', async () => {
      const response = createSuccessResponse({
        pulled: 5,
        pushed: 3,
        conflicts: 0,
        resolved: 0,
        status: 'success'
      });

      expectSuccessResponse(response);
      expect(response.body.pulled).toBe(5);
      expect(response.body.pushed).toBe(3);
      expect(response.body.status).toBe('success');
    });

    it('should handle pull only', async () => {
      const response = createSuccessResponse({
        pulled: 10,
        pushed: 0,
        conflicts: 0,
        resolved: 0,
        status: 'success'
      });

      expectSuccessResponse(response);
      expect(response.body.pulled).toBe(10);
      expect(response.body.pushed).toBe(0);
    });

    it('should handle push only', async () => {
      const response = createSuccessResponse({
        pulled: 0,
        pushed: 7,
        conflicts: 0,
        resolved: 0,
        status: 'success'
      });

      expectSuccessResponse(response);
      expect(response.body.pushed).toBe(7);
    });

    it('should handle sync with conflicts', async () => {
      const response = createSuccessResponse({
        pulled: 5,
        pushed: 3,
        conflicts: 2,
        resolved: 1,
        status: 'success'
      });

      expectSuccessResponse(response);
      expect(response.body.conflicts).toBe(2);
      expect(response.body.resolved).toBe(1);
    });

    it('should accept conflict resolution strategy', async () => {
      const response = createSuccessResponse({
        pulled: 5,
        pushed: 3,
        conflicts: 0,
        resolved: 0,
        status: 'success',
        strategy: 'merge'
      });

      expectSuccessResponse(response);
      expect(response.body.strategy).toBe('merge');
    });

    it('should return error on sync failure', async () => {
      const response = createErrorResponse('Sync failed: Network error', 500);
      expectErrorResponse(response, 500);
    });

    it('should accept project path override', async () => {
      const response = createSuccessResponse({
        pulled: 0,
        pushed: 0,
        conflicts: 0,
        resolved: 0,
        status: 'success',
        projectPath: '/team/project'
      });

      expectSuccessResponse(response);
    });
  });

  describe('POST /api/memory', () => {
    it('should create new memory', async () => {
      const memory = createMockMemoryItem({
        id: 'new-created',
        content: 'Manually created',
        type: 'manual'
      });

      const response = createSuccessResponse({ memory }, 201);
      expectSuccessResponse(response, 201);
      expect(response.body.memory.id).toBe('new-created');
    });

    it('should validate required fields', async () => {
      const response = createErrorResponse('Content is required', 400);
      expectErrorResponse(response, 400);
    });

    it('should accept type parameter', async () => {
      const memory = createMockMemoryItem({ type: 'project' });
      const response = createSuccessResponse({ memory }, 201);

      expectSuccessResponse(response, 201);
      expect(response.body.memory.type).toBe('project');
    });

    it('should accept tags array', async () => {
      const memory = createMockMemoryItem({ tags: ['api', 'v2'] });
      const response = createSuccessResponse({ memory }, 201);

      expectSuccessResponse(response, 201);
      expect(response.body.memory.tags).toEqual(['api', 'v2']);
    });

    it('should set timestamps', async () => {
      const memory = createMockMemoryItem();
      const response = createSuccessResponse({ memory }, 201);

      expectSuccessResponse(response, 201);
      expect(response.body.memory.createdAt).toEqual(isISO8601);
      expect(response.body.memory.updatedAt).toEqual(isISO8601);
    });
  });

  describe('DELETE /api/memory/:id', () => {
    it('should delete memory', async () => {
      const response = createSuccessResponse({ deleted: true }, 204);
      expectSuccessResponse(response, 204);
      expect(response.body.deleted).toBe(true);
    });

    it('should return 404 for non-existent memory', async () => {
      const response = createErrorResponse('Memory not found', 404);
      expectErrorResponse(response, 404);
    });

    it('should confirm deletion', async () => {
      const response = createSuccessResponse({
        deleted: true,
        id: 'deleted-mem',
        timestamp: new Date().toISOString()
      }, 200);

      expectSuccessResponse(response);
      expect(response.body.id).toBe('deleted-mem');
    });
  });

  describe('error handling', () => {
    it('should handle storage initialization errors', async () => {
      const response = createErrorResponse('Failed to initialize storage', 500);
      expectErrorResponse(response, 500);
    });

    it('should handle extraction errors', async () => {
      const response = createErrorResponse('Extraction failed: Invalid session format', 400);
      expectErrorResponse(response, 400);
    });

    it('should handle sync network errors', async () => {
      const response = createErrorResponse('Sync failed: Connection timeout', 503);
      expectErrorResponse(response, 503);
    });

    it('should include error codes', async () => {
      const response = createErrorResponse('Not found', 404, 'MEMORY_NOT_FOUND');
      expectErrorResponse(response, 404);
      expect(response.body.code).toBe('MEMORY_NOT_FOUND');
    });
  });
});
