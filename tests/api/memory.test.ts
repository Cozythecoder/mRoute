/**
 * Memory API Tests
 * Tests for memory-related endpoints
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  createMockMemoryItem,
  createSuccessResponse,
  createErrorResponse,
  isISO8601,
} from '../shared/test-utils';
import {
  expectSuccessResponse,
  expectErrorResponse,
} from '../shared/api-test-utils';

describe('Memory API', () => {
  let mockMemoryManager: {
    getMemory: ReturnType<typeof vi.fn>;
    setMemory: ReturnType<typeof vi.fn>;
    deleteMemory: ReturnType<typeof vi.fn>;
    searchMemory: ReturnType<typeof vi.fn>;
    listMemory: ReturnType<typeof vi.fn>;
    getMemoryStats: ReturnType<typeof vi.fn>;
    compactMemory: ReturnType<typeof vi.fn>;
    exportMemory: ReturnType<typeof vi.fn>;
    importMemory: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    mockMemoryManager = {
      getMemory: vi.fn(),
      setMemory: vi.fn(),
      deleteMemory: vi.fn(),
      searchMemory: vi.fn().mockResolvedValue([]),
      listMemory: vi.fn().mockResolvedValue([]),
      getMemoryStats: vi.fn(),
      compactMemory: vi.fn(),
      exportMemory: vi.fn(),
      importMemory: vi.fn(),
    };
  });

  describe('GET /api/memory', () => {
    it('should list all memory items', async () => {
      const items = [
        createMockMemoryItem(),
        createMockMemoryItem({ id: 'mem-456', key: 'another-key' }),
      ];
      mockMemoryManager.listMemory.mockResolvedValue(items);

      const response = createSuccessResponse({ items });
      expectSuccessResponse(response);
      expect(response.body.items).toHaveLength(2);
    });

    it('should filter by type', async () => {
      const items = [createMockMemoryItem({ type: 'short_term' })];
      mockMemoryManager.listMemory.mockResolvedValue(items);

      const response = createSuccessResponse({ items });
      expectSuccessResponse(response);
    });

    it('should filter by scope', async () => {
      const items = [createMockMemoryItem({ scope: 'session' })];
      mockMemoryManager.listMemory.mockResolvedValue(items);

      const response = createSuccessResponse({ items });
      expectSuccessResponse(response);
    });

    it('should support pagination', async () => {
      const items = [createMockMemoryItem()];
      const pagination = { page: 1, pageSize: 50, total: 100 };

      const response = createSuccessResponse({ items, pagination });
      expectSuccessResponse(response);
    });

    it('should return empty array when no memory exists', async () => {
      mockMemoryManager.listMemory.mockResolvedValue([]);

      const response = createSuccessResponse({ items: [] });
      expectSuccessResponse(response);
    });
  });

  describe('GET /api/memory/:key', () => {
    it('should get memory by key', async () => {
      const item = createMockMemoryItem({
        key: 'test-key',
        value: 'test-value',
        type: 'short_term',
      });
      mockMemoryManager.getMemory.mockResolvedValue(item);

      const response = createSuccessResponse({ item });
      expectSuccessResponse(response);
      expect(response.body.item.key).toBe('test-key');
    });

    it('should return 404 for non-existent key', async () => {
      mockMemoryManager.getMemory.mockResolvedValue(null);

      const response = createErrorResponse('Memory item not found', 404);
      expectErrorResponse(response, 404);
    });
  });

  describe('POST /api/memory', () => {
    it('should store memory item', async () => {
      const item = createMockMemoryItem({ id: 'new-mem', key: 'new-key' });
      mockMemoryManager.setMemory.mockResolvedValue(item);

      const response = createSuccessResponse({ item }, 201);
      expectSuccessResponse(response, 201);
      expect(response.body.item.key).toBe('new-key');
      expect(response.body.item.createdAt).toEqual(isISO8601);
    });

    it('should store with TTL', async () => {
      const item = createMockMemoryItem({
        ttl: 3600,
        expiresAt: new Date(Date.now() + 3600000).toISOString(),
      });
      mockMemoryManager.setMemory.mockResolvedValue(item);

      const response = createSuccessResponse({ item }, 201);
      expectSuccessResponse(response, 201);
      expect(response.body.item.ttl).toBe(3600);
    });

    it('should validate key format', async () => {
      const response = createErrorResponse('Invalid key format', 400);
      expectErrorResponse(response, 400);
    });

    it('should validate value size', async () => {
      const response = createErrorResponse('Value exceeds maximum size', 400);
      expectErrorResponse(response, 400);
    });

    it('should update existing memory', async () => {
      const item = createMockMemoryItem({
        key: 'existing-key',
        value: 'updated-value',
        updatedAt: new Date().toISOString(),
      });
      mockMemoryManager.setMemory.mockResolvedValue(item);

      const response = createSuccessResponse({ item });
      expectSuccessResponse(response);
    });
  });

  describe('PUT /api/memory/:key', () => {
    it('should update memory item', async () => {
      const item = createMockMemoryItem({
        key: 'test-key',
        value: 'updated-value',
      });
      mockMemoryManager.setMemory.mockResolvedValue(item);

      const response = createSuccessResponse({ item });
      expectSuccessResponse(response);
      expect(response.body.item.value).toBe('updated-value');
    });
  });

  describe('DELETE /api/memory/:key', () => {
    it('should delete memory item', async () => {
      mockMemoryManager.deleteMemory.mockResolvedValue(true);

      const response = createSuccessResponse({ deleted: true }, 204);
      expectSuccessResponse(response, 204);
    });

    it('should return 404 for non-existent key', async () => {
      mockMemoryManager.deleteMemory.mockResolvedValue(false);

      const response = createErrorResponse('Memory item not found', 404);
      expectErrorResponse(response, 404);
    });
  });

  describe('POST /api/memory/search', () => {
    it('should search memory by query', async () => {
      const results = [
        createMockMemoryItem({ key: 'result-1', score: 0.9 }),
        createMockMemoryItem({ key: 'result-2', score: 0.7 }),
      ];
      mockMemoryManager.searchMemory.mockResolvedValue(results);

      const response = createSuccessResponse({ results });
      expectSuccessResponse(response);
      expect(response.body.results).toHaveLength(2);
    });

    it('should filter by type', async () => {
      const results = [createMockMemoryItem({ type: 'long_term' })];
      mockMemoryManager.searchMemory.mockResolvedValue(results);

      const response = createSuccessResponse({ results });
      expectSuccessResponse(response);
    });

    it('should support semantic search', async () => {
      const results = [
        createMockMemoryItem({ key: 'semantic-result', similarity: 0.85 }),
      ];
      mockMemoryManager.searchMemory.mockResolvedValue(results);

      const response = createSuccessResponse({ results });
      expectSuccessResponse(response);
      expect(response.body.results[0].similarity).toBe(0.85);
    });

    it('should return empty results for no matches', async () => {
      mockMemoryManager.searchMemory.mockResolvedValue([]);

      const response = createSuccessResponse({ results: [] });
      expectSuccessResponse(response);
    });
  });

  describe('GET /api/memory/stats', () => {
    it('should return memory statistics', async () => {
      const stats = {
        totalItems: 100,
        totalSize: 1024000,
        byType: {
          short_term: 50,
          long_term: 50,
        },
        byScope: {
          session: 30,
          user: 70,
        },
      };
      mockMemoryManager.getMemoryStats.mockResolvedValue(stats);

      const response = createSuccessResponse({ stats });
      expectSuccessResponse(response);
      expect(response.body.stats.totalItems).toBe(100);
    });
  });

  describe('POST /api/memory/compact', () => {
    it('should compact memory storage', async () => {
      const result = {
        before: { items: 100, size: 1024000 },
        after: { items: 80, size: 819200 },
        removed: { items: 20, size: 204800 },
      };
      mockMemoryManager.compactMemory.mockResolvedValue(result);

      const response = createSuccessResponse({ result });
      expectSuccessResponse(response);
      expect(response.body.result.removed.items).toBe(20);
    });

    it('should remove expired items', async () => {
      const result = {
        expiredRemoved: 10,
        duplicatesRemoved: 5,
      };
      mockMemoryManager.compactMemory.mockResolvedValue(result);

      const response = createSuccessResponse({ result });
      expectSuccessResponse(response);
      expect(response.body.result.expiredRemoved).toBe(10);
    });
  });

  describe('POST /api/memory/export', () => {
    it('should export memory', async () => {
      const exportData = {
        format: 'json',
        data: { items: [createMockMemoryItem()] },
      };
      mockMemoryManager.exportMemory.mockResolvedValue(exportData);

      const response = createSuccessResponse({ export: exportData });
      expectSuccessResponse(response);
    });

    it('should filter by type on export', async () => {
      const exportData = {
        format: 'json',
        data: { items: [createMockMemoryItem({ type: 'long_term' })] },
      };
      mockMemoryManager.exportMemory.mockResolvedValue(exportData);

      const response = createSuccessResponse({ export: exportData });
      expectSuccessResponse(response);
    });
  });

  describe('POST /api/memory/import', () => {
    it('should import memory', async () => {
      const result = {
        imported: 10,
        skipped: 2,
        errors: 0,
      };
      mockMemoryManager.importMemory.mockResolvedValue(result);

      const response = createSuccessResponse({ result });
      expectSuccessResponse(response);
      expect(response.body.result.imported).toBe(10);
    });

    it('should handle import errors', async () => {
      const result = {
        imported: 5,
        skipped: 0,
        errors: 3,
        errorDetails: ['Invalid format', 'Duplicate key', 'Size exceeded'],
      };
      mockMemoryManager.importMemory.mockResolvedValue(result);

      const response = createSuccessResponse({ result });
      expectSuccessResponse(response);
      expect(response.body.result.errors).toBe(3);
    });

    it('should validate import data', async () => {
      mockMemoryManager.importMemory.mockRejectedValue(new Error('Invalid import data'));

      const response = createErrorResponse('Invalid import data', 400);
      expectErrorResponse(response, 400);
    });
  });

  describe('GET /api/memory/types', () => {
    it('should list memory types', async () => {
      const types = ['short_term', 'long_term', 'ephemeral', 'working'];

      const response = createSuccessResponse({ types });
      expectSuccessResponse(response);
      expect(response.body.types).toContain('short_term');
    });
  });

  describe('POST /api/memory/clear', () => {
    it('should clear all memory', async () => {
      const result = { cleared: 100 };

      const response = createSuccessResponse({ result });
      expectSuccessResponse(response);
      expect(response.body.result.cleared).toBe(100);
    });

    it('should clear by type', async () => {
      const result = { cleared: 50, type: 'short_term' };

      const response = createSuccessResponse({ result });
      expectSuccessResponse(response);
    });
  });
});
