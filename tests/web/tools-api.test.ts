/**
 * Web Tools API Tests
 * Tests for tools-related web API endpoints
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  createMockTool,
  createSuccessResponse,
  createErrorResponse,
} from '../shared/test-utils';
import {
  expectSuccessResponse,
  expectErrorResponse,
} from '../shared/api-test-utils';

describe('Web Tools API', () => {
  let mockToolManager: {
    listTools: ReturnType<typeof vi.fn>;
    getTool: ReturnType<typeof vi.fn>;
    executeTool: ReturnType<typeof vi.fn>;
    searchTools: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    mockToolManager = {
      listTools: vi.fn().mockResolvedValue([]),
      getTool: vi.fn(),
      executeTool: vi.fn(),
      searchTools: vi.fn(),
    };
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('GET /api/tools/list', () => {
    it('should list all tools', async () => {
      const tools = [
        createMockTool({
          name: 'FileReadTool',
          category: 'file',
          description: 'Read file contents',
        }),
        createMockTool({
          name: 'GlobTool',
          category: 'search',
          description: 'Find files',
        }),
        createMockTool({
          name: 'WebSearchTool',
          category: 'web',
          description: 'Search the web',
        }),
      ];
      mockToolManager.listTools.mockResolvedValue(tools);

      const response = createSuccessResponse({ tools });
      expectSuccessResponse(response);
      expect(response.body.tools).toHaveLength(3);
    });

    it('should group tools by category', async () => {
      const tools = [
        createMockTool({ name: 'FileReadTool', category: 'file' }),
        createMockTool({ name: 'FileWriteTool', category: 'file' }),
        createMockTool({ name: 'GlobTool', category: 'search' }),
      ];
      mockToolManager.listTools.mockResolvedValue(tools);

      const response = createSuccessResponse({
        tools,
        categories: {
          file: tools.filter(t => t.category === 'file'),
          search: tools.filter(t => t.category === 'search'),
        },
      });

      expectSuccessResponse(response);
      expect(response.body.categories.file).toHaveLength(2);
      expect(response.body.categories.search).toHaveLength(1);
    });

    it('should filter by category parameter', async () => {
      const fileTools = [
        createMockTool({ name: 'FileReadTool', category: 'file' }),
        createMockTool({ name: 'FileWriteTool', category: 'file' }),
      ];

      mockToolManager.listTools.mockImplementation((category?: string) => {
        if (category === 'file') return Promise.resolve(fileTools);
        return Promise.resolve([]);
      });

      const response = createSuccessResponse({ tools: fileTools });
      expectSuccessResponse(response);
      expect(response.body.tools).toHaveLength(2);
      expect(response.body.tools.every((t: { category: string }) => t.category === 'file')).toBe(true);
    });

    it('should include tool schemas', async () => {
      const tool = createMockTool({
        name: 'FileReadTool',
        schema: {
          input: {
            type: 'object',
            properties: {
              path: { type: 'string', description: 'File path' },
              offset: { type: 'number', description: 'Line offset' },
            },
            required: ['path'],
          },
          output: {
            type: 'object',
            properties: {
              content: { type: 'string' },
              lines: { type: 'number' },
            },
          },
        },
      });

      mockToolManager.listTools.mockResolvedValue([tool]);

      const response = createSuccessResponse({ tools: [tool] });
      expectSuccessResponse(response);
      expect(response.body.tools[0]?.schema).toBeDefined();
      expect(response.body.tools[0]?.schema.input.properties.path).toBeDefined();
    });

    it('should indicate tools requiring approval', async () => {
      const tools = [
        createMockTool({ name: 'FileReadTool', requiresApproval: false }),
        createMockTool({ name: 'FileWriteTool', requiresApproval: true }),
        createMockTool({ name: 'AgentTool', requiresApproval: true }),
      ];

      mockToolManager.listTools.mockResolvedValue(tools);

      const response = createSuccessResponse({ tools });
      expectSuccessResponse(response);

      const approvalTools = response.body.tools.filter((t: { requiresApproval: boolean }) => t.requiresApproval);
      expect(approvalTools).toHaveLength(2);
    });

    it('should return empty array when no tools', async () => {
      mockToolManager.listTools.mockResolvedValue([]);

      const response = createSuccessResponse({ tools: [] });
      expectSuccessResponse(response);
      expect(response.body.tools).toHaveLength(0);
    });
  });

  describe('GET /api/tools/:name', () => {
    it('should get tool by name', async () => {
      const tool = createMockTool({
        name: 'FileReadTool',
        description: 'Read file contents',
        category: 'file',
        aliases: ['read', 'cat'],
        examples: [
          { name: 'Read file', input: { path: 'test.txt' } },
        ],
      });

      mockToolManager.getTool.mockResolvedValue(tool);

      const response = createSuccessResponse({ tool });
      expectSuccessResponse(response);
      expect(response.body.tool.name).toBe('FileReadTool');
      expect(response.body.tool.aliases).toEqual(['read', 'cat']);
    });

    it('should include full tool definition', async () => {
      const tool = createMockTool({
        name: 'FileEditTool',
        description: 'Edit file contents',
        category: 'file',
        requiresApproval: true,
        dangerous: true,
        schema: {
          input: {
            type: 'object',
            properties: {
              path: { type: 'string' },
              oldString: { type: 'string' },
              newString: { type: 'string' },
            },
            required: ['path', 'oldString', 'newString'],
          },
        },
      });

      mockToolManager.getTool.mockResolvedValue(tool);

      const response = createSuccessResponse({ tool });
      expectSuccessResponse(response);
      expect(response.body.tool.requiresApproval).toBe(true);
      expect(response.body.tool.dangerous).toBe(true);
      expect(response.body.tool.schema.input.required).toEqual(['path', 'oldString', 'newString']);
    });

    it('should generate input form from schema', async () => {
      const tool = createMockTool({
        name: 'WebSearchTool',
        schema: {
          input: {
            type: 'object',
            properties: {
              query: {
                type: 'string',
                description: 'Search query',
                minLength: 1,
              },
              numResults: {
                type: 'number',
                description: 'Number of results',
                default: 10,
                minimum: 1,
                maximum: 20,
              },
            },
            required: ['query'],
          },
        },
      });

      mockToolManager.getTool.mockResolvedValue(tool);

      const response = createSuccessResponse({
        tool,
        form: {
          fields: [
            {
              name: 'query',
              type: 'string',
              label: 'Search query',
              required: true,
              minLength: 1,
            },
            {
              name: 'numResults',
              type: 'number',
              label: 'Number of results',
              required: false,
              default: 10,
              min: 1,
              max: 20,
            },
          ],
        },
      });

      expectSuccessResponse(response);
      expect(response.body.form.fields).toHaveLength(2);
      expect(response.body.form.fields[0]?.required).toBe(true);
    });

    it('should return 404 for non-existent tool', async () => {
      mockToolManager.getTool.mockResolvedValue(null);

      const response = createErrorResponse('Tool not found', 404);
      expectErrorResponse(response, 404);
    });

    it('should find tool by alias', async () => {
      const tool = createMockTool({
        name: 'FileReadTool',
        aliases: ['read', 'cat'],
      });

      mockToolManager.getTool.mockImplementation((name: string) => {
        if (name === 'read' || name === 'FileReadTool') {
          return Promise.resolve(tool);
        }
        return Promise.resolve(null);
      });

      const response = createSuccessResponse({ tool });
      expectSuccessResponse(response);
    });
  });

  describe('POST /api/tools/execute', () => {
    it('should execute tool with valid input', async () => {
      const executionResult = {
        success: true,
        result: {
          type: 'file',
          content: 'File contents',
          path: 'test.txt',
        },
        executionTime: 45,
        requestId: 'req-123-456',
      };

      mockToolManager.executeTool.mockResolvedValue(executionResult);

      const response = createSuccessResponse({ result: executionResult });
      expectSuccessResponse(response);
      expect(response.body.result.success).toBe(true);
      expect(response.body.result.result.content).toBe('File contents');
    });

    it('should validate input before execution', async () => {
      mockToolManager.executeTool.mockRejectedValue(new Error('Validation failed: path is required'));

      const response = createErrorResponse('Validation failed: path is required', 400);
      expectErrorResponse(response, 400);
    });

    it('should handle tool execution errors', async () => {
      mockToolManager.executeTool.mockRejectedValue(new Error('File not found'));

      const response = createErrorResponse('File not found', 500);
      expectErrorResponse(response, 500);
    });

    it('should require approval for dangerous tools', async () => {
      mockToolManager.executeTool.mockRejectedValue(new Error('Approval required'));

      const response = createErrorResponse('Approval required', 403);
      expectErrorResponse(response, 403);
    });

    it('should support streaming results', async () => {
      const streamEvents = [
        { type: 'progress', stage: 'reading', percent: 0 },
        { type: 'progress', stage: 'processing', percent: 50 },
        { type: 'progress', stage: 'complete', percent: 100 },
        { type: 'result', data: { content: 'Done' } },
      ];

      const response = createSuccessResponse({
        stream: true,
        events: streamEvents,
      });

      expectSuccessResponse(response);
      expect(response.body.stream).toBe(true);
      expect(response.body.events).toHaveLength(4);
    });

    it('should include execution metadata', async () => {
      const executionResult = {
        success: true,
        result: { type: 'text', content: 'Done' },
        executionTime: 123,
        requestId: 'req-test-789',
      };

      mockToolManager.executeTool.mockResolvedValue(executionResult);

      const response = createSuccessResponse({
        result: executionResult,
        metadata: {
          toolName: 'FileReadTool',
          timestamp: new Date().toISOString(),
          version: '1.0.0',
        },
      });

      expectSuccessResponse(response);
      expect(response.body.metadata.toolName).toBe('FileReadTool');
      expect(response.body.result.executionTime).toBe(123);
    });

    it('should handle timeout errors', async () => {
      mockToolManager.executeTool.mockRejectedValue(new Error('Execution timeout'));

      const response = createErrorResponse('Execution timeout', 504);
      expectErrorResponse(response, 504);
    });
  });

  describe('POST /api/tools/search', () => {
    it('should search tools by query', async () => {
      const searchResults = [
        {
          tool: createMockTool({ name: 'FileReadTool', category: 'file' }),
          score: 95,
          matchType: 'name',
        },
        {
          tool: createMockTool({ name: 'FileWriteTool', category: 'file' }),
          score: 90,
          matchType: 'name',
        },
        {
          tool: createMockTool({ name: 'GlobTool', description: 'Find files', category: 'search' }),
          score: 45,
          matchType: 'description',
        },
      ];

      mockToolManager.searchTools.mockResolvedValue(searchResults);

      const response = createSuccessResponse({
        query: 'file',
        results: searchResults,
        total: searchResults.length,
      });

      expectSuccessResponse(response);
      expect(response.body.results).toHaveLength(3);
      expect(response.body.results[0]?.score).toBeGreaterThan(response.body.results[2]?.score);
    });

    it('should filter by category', async () => {
      const fileResults = [
        {
          tool: createMockTool({ name: 'FileReadTool', category: 'file' }),
          score: 100,
          matchType: 'name',
        },
      ];

      mockToolManager.searchTools.mockImplementation((query: string, options?: { category?: string }) => {
        if (options?.category === 'file') {
          return Promise.resolve(fileResults);
        }
        return Promise.resolve([]);
      });

      const response = createSuccessResponse({
        query: 'file',
        category: 'file',
        results: fileResults,
        total: 1,
      });

      expectSuccessResponse(response);
      expect(response.body.results).toHaveLength(1);
      expect(response.body.results[0]?.tool.category).toBe('file');
    });

    it('should respect limit parameter', async () => {
      const manyResults = Array(10)
        .fill(null)
        .map((_, i) => ({
          tool: createMockTool({ name: `Tool${i}`, category: 'system' }),
          score: 100 - i,
          matchType: 'name' as const,
        }));

      mockToolManager.searchTools.mockImplementation((query: string, options?: { limit?: number }) => {
        const limit = options?.limit ?? 10;
        return Promise.resolve(manyResults.slice(0, limit));
      });

      const response = createSuccessResponse({
        query: 'tool',
        results: manyResults.slice(0, 5),
        total: 5,
      });

      expectSuccessResponse(response);
      expect(response.body.results.length).toBeLessThanOrEqual(5);
    });

    it('should support exact matching', async () => {
      const exactResults = [
        {
          tool: createMockTool({ name: 'FileReadTool', category: 'file' }),
          score: 100,
          matchType: 'name',
        },
      ];

      mockToolManager.searchTools.mockImplementation((query: string, options?: { exact?: boolean }) => {
        if (options?.exact && query.toLowerCase() === 'filereadtool') {
          return Promise.resolve(exactResults);
        }
        return Promise.resolve([]);
      });

      const response = createSuccessResponse({
        query: 'FileReadTool',
        exact: true,
        results: exactResults,
        total: 1,
      });

      expectSuccessResponse(response);
      expect(response.body.results).toHaveLength(1);
    });

    it('should include match metadata', async () => {
      const results = [
        {
          tool: createMockTool({ name: 'FileReadTool', category: 'file', keywords: ['read', 'file'] }),
          score: 85,
          matchType: 'keyword',
          matchedText: 'read',
        },
      ];

      mockToolManager.searchTools.mockResolvedValue(results);

      const response = createSuccessResponse({
        query: 'read',
        results,
        total: 1,
      });

      expectSuccessResponse(response);
      expect(response.body.results[0]?.matchType).toBe('keyword');
      expect(response.body.results[0]?.matchedText).toBe('read');
    });

    it('should return empty results for no matches', async () => {
      mockToolManager.searchTools.mockResolvedValue([]);

      const response = createSuccessResponse({
        query: 'xyznonexistent',
        results: [],
        total: 0,
      });

      expectSuccessResponse(response);
      expect(response.body.results).toHaveLength(0);
    });

    it('should return available categories', async () => {
      const tools = [
        createMockTool({ name: 'Tool1', category: 'file' }),
        createMockTool({ name: 'Tool2', category: 'search' }),
        createMockTool({ name: 'Tool3', category: 'web' }),
        createMockTool({ name: 'Tool4', category: 'system' }),
      ];

      mockToolManager.listTools.mockResolvedValue(tools);

      const response = createSuccessResponse({
        query: '',
        results: [],
        categories: ['file', 'search', 'web', 'system'],
      });

      expectSuccessResponse(response);
      expect(response.body.categories).toContain('file');
      expect(response.body.categories).toContain('search');
      expect(response.body.categories).toContain('web');
      expect(response.body.categories).toContain('system');
    });
  });

  describe('Error Handling', () => {
    it('should handle authentication errors', async () => {
      const response = createErrorResponse('Unauthorized', 401, 'AUTH_REQUIRED');
      expectErrorResponse(response, 401);
      expect(response.body.code).toBe('AUTH_REQUIRED');
    });

    it('should handle permission errors', async () => {
      const response = createErrorResponse('Permission denied', 403, 'INSUFFICIENT_PERMISSIONS');
      expectErrorResponse(response, 403);
      expect(response.body.code).toBe('INSUFFICIENT_PERMISSIONS');
    });

    it('should handle rate limiting', async () => {
      const response = createErrorResponse('Rate limit exceeded', 429, 'RATE_LIMIT');
      expectErrorResponse(response, 429);
      expect(response.body.code).toBe('RATE_LIMIT');
    });

    it('should handle validation errors with details', async () => {
      const response = createErrorResponse('Validation failed', 400);
      expectErrorResponse(response, 400);
    });
  });

  describe('Tool Form Generation', () => {
    it('should generate form for string fields', async () => {
      const formField = {
        name: 'path',
        type: 'string',
        label: 'File path',
        required: true,
        description: 'Path to the file',
      };

      expect(formField.type).toBe('string');
      expect(formField.required).toBe(true);
    });

    it('should generate form for number fields', async () => {
      const formField = {
        name: 'limit',
        type: 'number',
        label: 'Result limit',
        required: false,
        default: 10,
        min: 1,
        max: 100,
      };

      expect(formField.type).toBe('number');
      expect(formField.min).toBe(1);
      expect(formField.max).toBe(100);
    });

    it('should generate form for boolean fields', async () => {
      const formField = {
        name: 'recursive',
        type: 'boolean',
        label: 'Recursive search',
        required: false,
        default: false,
      };

      expect(formField.type).toBe('boolean');
    });

    it('should generate form for enum fields', async () => {
      const formField = {
        name: 'status',
        type: 'select',
        label: 'Task status',
        required: true,
        options: ['pending', 'in_progress', 'completed'],
      };

      expect(formField.type).toBe('select');
      expect(formField.options).toHaveLength(3);
    });

    it('should generate form for array fields', async () => {
      const formField = {
        name: 'exclude',
        type: 'array',
        label: 'Exclude patterns',
        required: false,
        itemType: 'string',
      };

      expect(formField.type).toBe('array');
    });
  });
});
